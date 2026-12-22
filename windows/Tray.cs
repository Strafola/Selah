using System.Runtime.InteropServices;

namespace Selah;

// Native notification flags provide a silent balloon without changing system
// sound settings. No keyboard hooks or game-process access are involved.
internal sealed class Tray : NativeWindow, IDisposable
{
    private readonly ReaderWindow reader;
    private readonly ContextMenuStrip menu = new();
    private readonly ToolStripMenuItem shortcut = new("Enable Ctrl+Alt+S for this session");
    private readonly uint taskbarCreated = RegisterWindowMessage("TaskbarCreated");
    private NotifyData icon;
    private bool installed, pending;
    private long lastOpen;

    internal Tray(ReaderWindow reader, Icon appIcon)
    {
        this.reader = reader;
        CreateHandle(new CreateParams { Caption = "Selah notifications" });
        icon = new NotifyData {
            Size = (uint)Marshal.SizeOf<NotifyData>(), Window = Handle, Id = 1,
            Callback = CallbackMessage, Icon = appIcon.Handle, Tip = "Selah · Scripture breaks",
            Text = "", Title = "Selah · Scripture break", Version = 4
        };
        menu.Items.Add("Show Selah", null, (_, _) => reader.RestoreReader());
        shortcut.Click += (_, _) => ToggleShortcut();
        menu.Items.Add(shortcut);
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Quit Selah", null, (_, _) => reader.Close());
        Install();
    }

    private void Install()
    {
        // Explorer can recreate the taskbar, including after a DPI change.
        icon.Flags = Flags.Message | Flags.Icon | Flags.Tip | Flags.ShowTip;
        installed = Shell_NotifyIcon(Notify.Add, ref icon) || Shell_NotifyIcon(Notify.Modify, ref icon);
        if (installed) Shell_NotifyIcon(Notify.SetVersion, ref icon);
    }

    internal void Remind()
    {
        if (!installed) Install();
        if (!installed || pending) return;
        icon.Flags = Flags.Info;
        icon.InfoFlags = 0x10 | 0x80; // NIIF_NOSOUND | NIIF_RESPECT_QUIET_TIME
        icon.Text = "Your next passage is ready. Read when you have a moment.";
        pending = Shell_NotifyIcon(Notify.Modify, ref icon);
    }

    internal void Cancel()
    {
        if (!pending) return;
        pending = false;
        icon.Flags = Flags.Info;
        icon.Text = "";
        Shell_NotifyIcon(Notify.Modify, ref icon);
    }

    private void ToggleShortcut()
    {
        if (shortcut.Checked)
        {
            UnregisterHotKey(Handle, 1);
            shortcut.Checked = false;
        }
        else if (RegisterHotKey(Handle, 1, 0x4000 | 0x02 | 0x01, (uint)Keys.S)) // NOREPEAT, CTRL, ALT
            shortcut.Checked = true;
        else
            MessageBox.Show("Ctrl+Alt+S is unavailable. You can still use Alt+Tab to switch to Selah.",
                "Selah", MessageBoxButtons.OK, MessageBoxIcon.Information);
    }

    protected override void WndProc(ref Message message)
    {
        if (message.Msg == 0x0312 && message.WParam == 1) // WM_HOTKEY
        {
            if (Form.ActiveForm == reader && reader.WindowState != FormWindowState.Minimized)
                reader.WindowState = FormWindowState.Minimized;
            else reader.RestoreReader();
            return;
        }
        if (message.Msg == CallbackMessage)
        {
            switch (message.LParam.ToInt64() & 0xffff)
            {
                case 0x007b: // WM_CONTEXTMENU
                    SetForegroundWindow(Handle); // Explicitly requested menu, never on a reminder.
                    menu.Show(Cursor.Position);
                    break;
                case 0x0202: // WM_LBUTTONUP
                case 0x0400: // NIN_SELECT
                case 0x0401: // NIN_KEYSELECT
                case 0x0405: // NIN_BALLOONUSERCLICK
                    long now = Environment.TickCount64;
                    if (now - lastOpen > 400 || lastOpen == 0)
                    {
                        lastOpen = now;
                        reader.RestoreReader();
                    }
                    break;
            }
            return;
        }
        if (taskbarCreated != 0 && message.Msg == taskbarCreated) Install();
        base.WndProc(ref message);
    }

    public void Dispose()
    {
        if (shortcut.Checked) UnregisterHotKey(Handle, 1);
        if (installed) Shell_NotifyIcon(Notify.Delete, ref icon);
        menu.Dispose();
        DestroyHandle();
    }

    private const uint CallbackMessage = 0x8003;
    private enum Notify : uint { Add = 0, Modify = 1, Delete = 2, SetVersion = 4 }
    [System.Flags]
    private enum Flags : uint { Message = 1, Icon = 2, Tip = 4, Info = 16, ShowTip = 128 }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct NotifyData
    {
        internal uint Size;
        internal nint Window;
        internal uint Id;
        internal Flags Flags;
        internal uint Callback;
        internal nint Icon;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] internal string Tip;
        internal uint State, StateMask;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] internal string Text;
        internal uint Version;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)] internal string Title;
        internal uint InfoFlags;
        internal Guid Guid;
        internal nint BalloonIcon;
    }

    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    private static extern bool Shell_NotifyIcon(Notify operation, ref NotifyData data);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern uint RegisterWindowMessage(string name);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(nint hwnd);

    [DllImport("user32.dll")]
    private static extern bool RegisterHotKey(nint hwnd, int id, uint modifiers, uint key);

    [DllImport("user32.dll")]
    private static extern bool UnregisterHotKey(nint hwnd, int id);
}
