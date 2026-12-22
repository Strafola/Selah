# The app stores its profile under LocalAppData. Run only on a fresh hosted runner.
#Requires -Version 7.0
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if (-not $IsWindows -or $env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
    throw 'This smoke test requires an isolated GitHub-hosted Windows runner.'
}

$release = Join-Path $PSScriptRoot '../release'
$exe = (Resolve-Path -LiteralPath (Join-Path $release 'windows/Selah.exe')).Path
$expected = (Get-Content (Join-Path $PSScriptRoot '../package.json') -Raw | ConvertFrom-Json).version
$product = (Get-Item -LiteralPath $exe).VersionInfo.ProductVersion
if (($product -split '\+')[0] -ne $expected) { throw "Expected Selah $expected, found $product." }
Write-Host "Verified Windows product version $expected."
$html = Join-Path $release 'Selah-KJV.html'
$data = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Selah'
if (Test-Path -LiteralPath $data) { throw 'Expected a fresh runner with no prior Selah profile.' }

# Check both Microsoft Edge Update registration locations on x64 Windows.
$key = 'Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
$installed = $false
foreach ($root in 'HKLM:\SOFTWARE\WOW6432Node', 'HKCU:\Software') {
    $path = Join-Path $root $key
    if (-not (Test-Path -LiteralPath $path)) { continue }
    $version = (Get-Item -LiteralPath $path).GetValue('pv')
    if ($version -and [version]$version -gt [version]'0.0.0.0') { $installed = $true }
}
if (-not $installed) {
    $installer = Join-Path $env:RUNNER_TEMP 'MicrosoftEdgeWebview2Setup.exe'
    Invoke-WebRequest -Uri 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile $installer
    $signature = Get-AuthenticodeSignature -LiteralPath $installer
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'CN=Microsoft Corporation,') {
        throw 'The WebView2 bootstrapper did not have a valid Microsoft signature.'
    }
    $setup = Start-Process -FilePath $installer -ArgumentList '/silent', '/install' -PassThru -Wait
    if ($setup.ExitCode -ne 0) { throw "WebView2 installation failed with exit code $($setup.ExitCode)." }
}

$voice = Start-Process -FilePath $exe -ArgumentList '--check-voice' -PassThru
try {
    if (-not $voice.WaitForExit(90000)) {
        $voice.Kill($true)
        throw 'Offline speech test timed out.'
    }
    if ($voice.ExitCode -ne 0) { throw "Offline speech test failed with exit code $($voice.ExitCode)." }
    Write-Host 'Synthesized Psalm 23:1 from the embedded voice.'
} finally {
    $voice.Dispose()
}

# Windows PowerShell supplies the in-box .NET Framework UI Automation assemblies.
# Use the packaged WebView's physical screen bounds, without moving the mouse.
$layout = {
    param([long] $handle)
    $ErrorActionPreference = 'Stop'
    Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
    $window = [Windows.Automation.AutomationElement]::FromHandle([IntPtr]$handle)
    function Find-Control([string] $name) {
        $condition = [Windows.Automation.PropertyCondition]::new(
            [Windows.Automation.AutomationElement]::NameProperty, $name)
        $end = [DateTime]::UtcNow.AddSeconds(8)
        do {
            $element = $window.FindFirst([Windows.Automation.TreeScope]::Descendants, $condition)
            if ($element -and !$element.Current.BoundingRectangle.IsEmpty) { return $element }
            Start-Sleep -Milliseconds 100
        } while ([DateTime]::UtcNow -lt $end)
        throw "Missing control in Selah.exe: $name"
    }
    function Invoke-Control([string] $name) {
        $element = Find-Control $name
        $pattern = $null
        if ($element.TryGetCurrentPattern([Windows.Automation.InvokePattern]::Pattern, [ref]$pattern)) {
            $pattern.Invoke()
        } elseif ($element.TryGetCurrentPattern([Windows.Automation.ExpandCollapsePattern]::Pattern, [ref]$pattern)) {
            # WebView2 exposes the Color button with aria-expanded as an expandable control.
            $pattern.Expand()
        } elseif ($element.TryGetCurrentPattern([Windows.Automation.TogglePattern]::Pattern, [ref]$pattern)) {
            $pattern.Toggle()
        } else {
            $supported = $element.GetSupportedPatterns().ProgrammaticName -join ', '
            throw "Cannot activate $name ($($element.Current.LocalizedControlType)). Supported patterns: $supported"
        }
    }
    function Test-Row([string[]] $names) {
        $previous = $null
        foreach ($name in $names) {
            $rect = (Find-Control $name).Current.BoundingRectangle
            if (!$previous) { $center = $rect.Top + $rect.Height / 2 }
            # Adjacent controls can share one pixel when UIA rounds outwards.
            if ([Math]::Abs($rect.Top + $rect.Height / 2 - $center) -gt 1 -or
                ($previous -and $previous.Right - $rect.Left -gt 1)) {
                throw "Misaligned or overlapping controls in Selah.exe: $names at $name ($rect)"
            }
            $previous = $rect
        }
        Write-Output "Aligned within one pixel: $names"
    }
    $tabs = 'What Jesus promises', 'Bible reader', 'Bookshelf'
    Test-Row $tabs
    Test-Row 'Help', 'Reminders', 'Saved'
    Invoke-Control 'Reminders'
    Invoke-Control 'Turn on reminders'
    Invoke-Control 'Pause'
    Invoke-Control 'Resume'
    Invoke-Control 'Turn off'
    [void](Find-Control 'Turn on reminders')
    Invoke-Control 'Close'
    Write-Output 'Started, paused, resumed and stopped reminders.'
    Invoke-Control 'Bookshelf'
    Test-Row 'Find a book', 'Filter books'
    Invoke-Control 'Bible reader'
    Test-Row 'Search', 'History', 'Study', ('AKJV ' + [char]0x25BE)
    Test-Row 'Bookmark', 'Highlight', 'Color', 'Share'
    Invoke-Control 'Color'
    Test-Row 'Yellow', 'Coral', 'Blue', 'Purple', 'Pink', 'Orange'
    Invoke-Control 'Close colors'
    Test-Row 'Bookmark', 'Highlight', 'Color', 'Share'
    $studyOpen = [Windows.Automation.PropertyCondition]::new(
        [Windows.Automation.AutomationElement]::NameProperty, 'Close study')
    if (!$window.FindFirst([Windows.Automation.TreeScope]::Descendants, $studyOpen)) { Invoke-Control 'Study' }
    [void](Find-Control 'Verse note')
    Invoke-Control 'Backup'
    [void](Find-Control 'Save study file JSON')
    [void](Find-Control 'Merge a study file JSON')
    Invoke-Control 'Close'
    Write-Output 'Verified verse notes and the study backup dialog.'
    Test-Row 'Whole Chapter', 'One section'
    $window.GetCurrentPattern([Windows.Automation.TransformPattern]::Pattern).Resize(710, 660)
    # Wait for WebView2 to switch to its two-row header after the native resize.
    $end = [DateTime]::UtcNow.AddSeconds(5)
    while ((Find-Control 'Bible reader').Current.BoundingRectangle.Top -lt
           (Find-Control 'Help').Current.BoundingRectangle.Bottom) {
        if ([DateTime]::UtcNow -ge $end) { throw 'The narrow header did not wrap.' }
        Start-Sleep -Milliseconds 100
    }
    Test-Row $tabs
    Test-Row 'Help', 'Reminders', 'Saved'
    Test-Row 'Whole Chapter', 'One section'
}

$first = $null
$second = $null
try {
    $first = Start-Process -FilePath $exe -PassThru
    $timeout = [Diagnostics.Stopwatch]::StartNew()
    # A passage title comes from JavaScript running inside the embedded WebView.
    # The initial WinForms title and the HTML loading title must not pass.
    $passage = '^(?:What Jesus promises|.+\d+:\d+(?:[–-]\d+)?)\s+·\s+Selah$'
    do {
        Start-Sleep -Milliseconds 250
        $first.Refresh()
        if ($first.HasExited) { throw "Selah exited during startup with code $($first.ExitCode)." }
        $title = $first.MainWindowTitle
        if ($timeout.Elapsed.TotalSeconds -ge 90) { throw "No passage loaded. Last window title was '$title'." }
    } until ($title -match $passage)

    $extracted = Join-Path $data 'reader/index.html'
    if (-not (Test-Path -LiteralPath $extracted -PathType Leaf)) { throw 'The offline reader was not extracted.' }
    if ((Get-FileHash -LiteralPath $html).Hash -ne (Get-FileHash -LiteralPath $extracted).Hash) {
        throw 'The extracted reader differs from the standalone build.'
    }

    $second = Start-Process -FilePath $exe -PassThru
    if (-not $second.WaitForExit(15000) -or $second.ExitCode -ne 0) { throw 'The second launch failed to exit cleanly.' }
    $first.Refresh()
    if ($first.HasExited -or $first.MainWindowTitle -notmatch $passage) { throw 'The original reader lost its passage.' }
    Write-Host "Loaded $($first.MainWindowTitle) and verified single-instance startup."
    $check = Start-Job -PSVersion 5.1 -ScriptBlock $layout -ArgumentList $first.MainWindowHandle.ToInt64()
    try {
        if (-not (Wait-Job $check -Timeout 40)) { throw 'Packaged layout test timed out.' }
        Receive-Job $check -ErrorAction Stop
        if ($check.State -ne 'Completed') { throw "Packaged layout test ended with state $($check.State)." }
    } finally {
        Remove-Job $check -Force
    }
} finally {
    # Only manage the two processes launched by this script.
    foreach ($process in $second, $first) {
        if ($null -eq $process) { continue }
        if (-not $process.HasExited) {
            [void]$process.CloseMainWindow()
            if (-not $process.WaitForExit(5000)) { $process.Kill($true) }
        }
        $process.Dispose()
    }
}
