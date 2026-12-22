using System.Diagnostics;

namespace Selah;

// One engine per window. The UI can request a clip before Listen is pressed.
// Preparing and playing the same text share both the work and the result.
internal sealed class VoiceBuffer : IDisposable
{
    private readonly Task<Voice?> engine = Task.Run(Load);
    private Task<string> render = Task.FromResult("");
    private CancellationTokenSource? pending;
    private string? requested;

    // Only the serial render worker touches these. Replaying the current clip
    // stays fast even after the next one has already been buffered.
    private readonly Queue<(string Text, string Samples)> recent = new();

    private static Voice? Load()
    {
        try { return new Voice(); }
        catch (Exception ex)
        {
            Debug.WriteLine(ex.Message);
            return null; // The reader can still use an installed offline voice.
        }
    }

    // Called on the window thread. Serialize access to the model without
    // blocking the window, including when someone skips through many verses.
    internal Task<string> GetAsync(string text)
    {
        if (text == requested && (!render.IsCompleted || render.Result.Length != 0))
            return render;

        Stop();
        requested = text;
        pending = new CancellationTokenSource();
        var cancel = pending.Token;
        var previous = render;
        render = Task.Run(async () =>
        {
            await previous;
            if (cancel.IsCancellationRequested) return "";
            foreach (var clip in recent)
                if (clip.Text == text) return clip.Samples;

            var voice = await engine;
            if (voice is null) return "unavailable";
            try
            {
                cancel.ThrowIfCancellationRequested();
                string samples = Convert.ToBase64String(voice.Render(text, cancel));
                if (samples.Length > 0)
                {
                    if (recent.Count == 2) recent.Dequeue();
                    recent.Enqueue((text, samples));
                }
                return samples;
            }
            catch (OperationCanceledException) { return ""; }
            catch (Exception ex)
            {
                if (!cancel.IsCancellationRequested) Debug.WriteLine(ex.Message);
                return "";
            }
        });
        return render;
    }

    internal void Stop()
    {
        requested = null;
        if (pending == null) return;
        pending.Cancel();
        pending.Dispose();
        pending = null;
    }

    public void Dispose()
    {
        Stop();
        // Never dispose an ONNX session while a worker is still using it.
        _ = Task.WhenAll(engine, render).ContinueWith(_ => engine.Result?.Dispose(), TaskScheduler.Default);
    }
}
