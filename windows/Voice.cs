using Microsoft.ML.OnnxRuntime;
using Microsoft.ML.OnnxRuntime.Tensors;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Selah;

// Kokoro 1.0, CPU only. No network voice, microphone, user notes or audio files.
// Keep one session for the window. VoiceBuffer starts it off the UI thread.
internal sealed class Voice : IDisposable
{
    private readonly InferenceSession model;
    private readonly byte[] styles;
    private readonly Dictionary<char, long> tokens;
    private readonly Dictionary<string, string> sounds = new(StringComparer.Ordinal);
    private static readonly Regex Parts = new(@"[a-z]+(?:'[a-z]+)*|[0-9]+(?:,[0-9]{3})*|[.,;:!?—…]", RegexOptions.Compiled);

    private static byte[] Bytes(string name)
    {
        using var file = Program.Resource(name);
        var data = new byte[file.Length];
        file.ReadExactly(data);
        return data;
    }

    internal Voice()
    {
        using var tokenizer = JsonDocument.Parse(Bytes("tokenizer"));
        tokens = tokenizer.RootElement.GetProperty("model").GetProperty("vocab")
            .EnumerateObject().ToDictionary(p => p.Name[0], p => p.Value.GetInt64());
        using var reader = new StreamReader(Program.Resource("pronunciations"));
        while (reader.ReadLine() is string line)
        {
            int tab = line.IndexOf('\t');
            sounds.Add(line[..tab], line[(tab + 1)..]);
        }
        styles = Bytes("heart");
        OrtEnv.Instance().DisableTelemetryEvents();
        using var options = new SessionOptions
        {
            IntraOpNumThreads = Math.Clamp(Environment.ProcessorCount / 2, 1, 4),
            InterOpNumThreads = 1,
            EnableMemoryPattern = false
        };
        options.AddSessionConfigEntry("session.intra_op.allow_spinning", "0");
        model = new InferenceSession(Bytes("kokoro"), options);
    }

    // Keep each model call short, preferring clause boundaries to a mid-sentence pause.
    internal IEnumerable<string> Phrases(string text)
    {
        text = Regex.Replace(text.ToLowerInvariant().Normalize(NormalizationForm.FormD), @"[\u0300-\u036f]", "")
            .Replace('’', '\'').Replace("æ", "ae").Replace("œ", "oe");
        var line = new StringBuilder();
        foreach (Match match in Parts.Matches(text))
        {
            var word = match.Value;
            if (!char.IsAsciiLetterOrDigit(word[0]))
            {
                if (line.Length == 0) continue;
                if (char.IsPunctuation(line[^1])) line.Length--;
                line.Append(word);
                if (line.Length >= 136)
                {
                    yield return line.ToString();
                    line.Clear();
                }
                continue;
            }
            // Missing pronunciations must never silently omit a word of Scripture.
            if (!sounds.TryGetValue(word, out var ipa)) throw new InvalidDataException("Missing pronunciation.");
            if (line.Length + ipa.Length > 250)
            {
                yield return line.ToString();
                line.Clear();
            }
            if (line.Length != 0) line.Append(' ');
            line.Append(ipa);
        }
        if (line.Length > 0) yield return line.ToString();
    }

    internal byte[] Render(string text, CancellationToken cancel)
    {
        using var output = new MemoryStream();
        using var writer = new BinaryWriter(output);
        foreach (string phrase in Phrases(text))
        {
            cancel.ThrowIfCancellationRequested();
            // The model expects a zero boundary token at each end and a style
            // vector indexed by the unpadded phoneme count.
            long[] ids = new long[phrase.Length + 2];
            for (int i = 0; i < phrase.Length; i++) ids[i + 1] = tokens[phrase[i]];
            var style = new float[256];
            Buffer.BlockCopy(styles, Math.Min(phrase.Length, 509) * 1024, style, 0, 1024);
            var inputs = new[] {
                NamedOnnxValue.CreateFromTensor("input_ids", new DenseTensor<long>(ids, [1, ids.Length])),
                NamedOnnxValue.CreateFromTensor("style", new DenseTensor<float>(style, [1, 256])),
                NamedOnnxValue.CreateFromTensor("speed", new DenseTensor<float>(new float[] { 0.96f }, [1]))
            };
            // Abandon obsolete preparation promptly when the selection changes.
            using var options = new RunOptions();
            using var registration = cancel.Register(() => options.Terminate = true);
            using var result = model.Run(inputs, model.OutputNames, options);
            cancel.ThrowIfCancellationRequested();
            var samples = ((DenseTensor<float>)result.First().AsTensor<float>()).Buffer.Span;
            // Smooth the ends of each 24 kHz mono clip to avoid clicks.
            for (int i = 0; i < samples.Length; i++)
            {
                float fade = Math.Min(1f, Math.Min(i, samples.Length - 1 - i) / 144f);
                writer.Write((short)(Math.Clamp(samples[i], -1f, 1f) * fade * 30000));
            }
        }
        return output.ToArray();
    }

    public void Dispose() => model.Dispose();
}
