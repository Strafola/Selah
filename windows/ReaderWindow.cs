using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;

namespace Selah;

internal sealed class ReaderWindow : Form
{
    private const string Host = "selah.example";
    private const string Origin = "https://" + Host;
    private readonly WebView2 view;
    private readonly Icon appIcon;
    private Tray? tray;
    private readonly Lazy<Voice> voice = new(() => new Voice());
    private readonly SemaphoreSlim voiceGate = new(1, 1);
    private CancellationTokenSource? speaking;

    internal ReaderWindow()
    {
        Text = "Selah · Scripture breaks";
        using var iconStream = Program.Resource("ico");
        appIcon = new Icon(iconStream);
        Icon = appIcon;

        BackColor = Color.FromArgb(21, 26, 39);
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(420, 500);
        var work = Screen.FromPoint(Cursor.Position).WorkingArea;
        Size = new Size(Math.Min(LogicalToDeviceUnits(1250), work.Width - 24),
                        Math.Min(LogicalToDeviceUnits(860), work.Height - 24));
        // The single-file runtime extracts the native loader into its own
        // directory. Point WebView2 there before creating the first control.
        if (AppContext.GetData("NATIVE_DLL_SEARCH_DIRECTORIES") is string paths)
        {
            var folder = paths.Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries)
                .FirstOrDefault(path => Path.IsPathFullyQualified(path) &&
                    File.Exists(Path.Combine(path, "WebView2Loader.dll")));
            if (folder != null) CoreWebView2Environment.SetLoaderDllFolderPath(folder);
        }
        view = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = BackColor };
        Controls.Add(view);
    }

    protected override async void OnShown(EventArgs e)
    {
        base.OnShown(e);
        try
        {
            tray = new Tray(this, appIcon);
            string reader = await Program.InstallReaderAsync();
            if (IsDisposed) return;
            var environment = await CoreWebView2Environment.CreateAsync(
                userDataFolder: Path.Combine(Program.DataFolder, "profile"));
            if (IsDisposed) return;
            await view.EnsureCoreWebView2Async(environment);
            if (IsDisposed) return;

            var core = view.CoreWebView2;
            core.SetVirtualHostNameToFolderMapping(Host, reader, CoreWebView2HostResourceAccessKind.Deny);
            core.Settings.AreHostObjectsAllowed = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.IsWebMessageEnabled = true;
            view.AllowExternalDrop = false;
            core.DocumentTitleChanged += (_, _) =>
            {
                // Alt+Tab can show "Break ready" without a desktop notification.
                if (IsReader(core.Source) && core.DocumentTitle.Length > 0)
                    Text = core.DocumentTitle;
            };
            core.NavigationStarting += (_, args) =>
            {
                if (IsReader(args.Uri)) return;
                args.Cancel = true;
                if (args.IsUserInitiated) OpenLink(args.Uri);
            };
            core.NewWindowRequested += (_, args) =>
            {
                args.Handled = true;
                if (args.IsUserInitiated) OpenLink(args.Uri);
            };
            core.WebMessageReceived += (_, args) =>
            {
                if (!IsReader(args.Source)) return;
                if (args.WebMessageAsJson.StartsWith("\"voice", StringComparison.Ordinal))
                {
                    string message = args.TryGetWebMessageAsString();
                    if (message == "voice-stop") speaking?.Cancel();
                    else if (message.StartsWith("voice:", StringComparison.Ordinal)) ReadVerse(message);
                    return;
                }
                if (args.WebMessageAsJson == "\"cancel\"") tray?.Cancel();
                if (args.WebMessageAsJson == "\"remind\"" &&
                    (WindowState == FormWindowState.Minimized || ActiveForm != this))
                    tray?.Remind();
            };
            core.DownloadStarting += SaveBackup;
            // A new build gets a fresh document while keeping the storage origin.
            core.Navigate($"{Origin}/index.html?v={typeof(Program).Module.ModuleVersionId:N}");
            view.Focus();
        }
        catch (Exception error) when (!IsDisposed)
        {
            var description = error is WebView2RuntimeNotFoundException
                ? "Install the Microsoft Edge WebView2 Evergreen Runtime, then open Selah again."
                : error.Message;
            MessageBox.Show(this, "Selah could not start.\n\n" + description, "Selah",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
        catch (Exception) when (IsDisposed) { /* Closed during async initialization. */ }
    }

    // Each response is tagged so that an old verse can never play after Stop,
    // a chapter change or a new Listen. Keep inference off the window thread.
    private async void ReadVerse(string message)
    {
        var parts = message.Split(':', 3);
        if (parts.Length != 3 || !int.TryParse(parts[1], out int id) || id < 1 ||
            parts[2].Length is < 1 or > 2048) return;
        speaking?.Cancel();
        using var request = new CancellationTokenSource();
        speaking = request;
        var cancel = request.Token;
        string samples = "";
        try
        {
            await voiceGate.WaitAsync(cancel);
            try
            {
                samples = await Task.Run(() =>
                    Convert.ToBase64String(voice.Value.Render(parts[2], cancel)), cancel);
            }
            finally { voiceGate.Release(); }
        }
        catch (OperationCanceledException) { return; }
        catch (Exception ex)
        {
            // On a PC without the native runtime, ask for an installed offline
            // voice. Never switch voices halfway through a passage.
            if (!voice.IsValueCreated) samples = "unavailable";
            Debug.WriteLine(ex.Message);
        }
        finally { if (speaking == request) speaking = null; }

        if (cancel.IsCancellationRequested || IsDisposed || Disposing) return;
        try
        {
            var core = view.CoreWebView2;
            if (core != null && IsReader(core.Source))
                core.PostWebMessageAsString($"voice:{id}:{samples}");
        }
        catch (InvalidOperationException) { /* WebView closed during synthesis. */ }
        catch (COMException) { /* The renderer has exited. */ }
    }

    private static bool IsReader(string value) =>
        Uri.TryCreate(value, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps &&
        uri.IsDefaultPort && uri.Host == Host && uri.UserInfo.Length == 0 &&
        uri.AbsolutePath == "/index.html";

    private void OpenLink(string value)
    {
        if (!Uri.TryCreate(value, UriKind.Absolute, out var uri) || uri.Scheme != Uri.UriSchemeHttps ||
            uri.Host.Length == 0 || uri.Host == Host || uri.UserInfo.Length != 0) return;
        try { Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true }); }
        catch (Win32Exception)
        {
            BeginInvoke(() => MessageBox.Show(this, "Windows could not open your default browser.", "Selah"));
        }
    }

    private void SaveBackup(object? sender, CoreWebView2DownloadStartingEventArgs args)
    {
        // The study export is a locally generated JSON blob. File import uses
        // the reader's normal HTML file picker, with no native file privileges.
        if (!args.DownloadOperation.Uri.StartsWith("blob:" + Origin + "/", StringComparison.Ordinal) ||
            !args.ResultFilePath.EndsWith(".json", StringComparison.OrdinalIgnoreCase))
        {
            args.Cancel = true;
            return;
        }
        args.Handled = true;
        var deferral = args.GetDeferral();
        // WebView2 events cannot run a nested modal message loop synchronously.
        BeginInvoke(() =>
        {
            using (deferral)
            using (var dialog = new SaveFileDialog {
                Title = "Save study backup", Filter = "Study backup (*.json)|*.json",
                FileName = "Selah-study.json", DefaultExt = "json", OverwritePrompt = true
            })
            {
                if (dialog.ShowDialog(this) == DialogResult.OK) args.ResultFilePath = dialog.FileName;
                else args.Cancel = true;
            }
        });
    }

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(nint window, int command);

    internal void RestoreReader()
    {
        if (IsDisposed || Disposing) return;
        if (WindowState == FormWindowState.Minimized) ShowWindow(Handle, 9 /* SW_RESTORE */);
        Activate();
        view.Focus();
    }

    protected override void OnActivated(EventArgs e)
    {
        base.OnActivated(e);
        tray?.Cancel();
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            speaking?.Cancel();
            // Allow an in-flight native call to finish during process shutdown.
            if (voice.IsValueCreated && voiceGate.CurrentCount == 1) voice.Value.Dispose();
            tray?.Dispose();
            tray = null;
        }
        base.Dispose(disposing);
        if (disposing) appIcon.Dispose();
    }
}
