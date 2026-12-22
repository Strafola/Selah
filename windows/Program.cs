namespace Selah;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        ApplicationConfiguration.Initialize();
        // A second launch signals the existing window, even during initialization.
        using var show = new EventWaitHandle(false, EventResetMode.AutoReset,
            @"Local\Selah-9ae7a9ff-1436-4fd5-9b59-a861bbb28dbb", out bool first);
        if (!first)
        {
            show.Set();
            return;
        }

        using var reader = new ReaderWindow();
        RegisteredWaitHandle? listener = null;
        reader.Shown += (_, _) =>
        {
            var ui = SynchronizationContext.Current!;
            listener = ThreadPool.RegisterWaitForSingleObject(show, (_, _) =>
                ui.Post(_ => reader.RestoreReader(), null), null, Timeout.Infinite, false);
        };
        try { Application.Run(reader); }
        finally { listener?.Unregister(null); }
    }

    internal static readonly string DataFolder = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Selah");

    internal static Stream Resource(string name) =>
        typeof(Program).Assembly.GetManifestResourceStream("Selah." + name)
        ?? throw new InvalidDataException($"Missing embedded file {name}.");

    // WebView2 maps this directory only. Study notes and the profile stay outside it.
    internal static async Task<string> InstallReaderAsync()
    {
        var directory = Directory.CreateDirectory(Path.Combine(DataFolder, "reader")).FullName;
        string temporary = Path.Combine(directory, Path.GetRandomFileName());
        try
        {
            using var html = Resource("index.html");
            await using (var file = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write,
                             FileShare.None, 81920, FileOptions.Asynchronous))
                await html.CopyToAsync(file);

            File.Move(temporary, Path.Combine(directory, "index.html"), overwrite: true);
            return directory;
        }
        finally { File.Delete(temporary); }
    }
}
