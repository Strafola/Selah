# The app stores its profile under LocalAppData. Run only on a fresh hosted runner.
#Requires -Version 7.0
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if (-not $IsWindows -or $env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
    throw 'This smoke test requires an isolated GitHub-hosted Windows runner.'
}

$release = Join-Path $PSScriptRoot '../release'
$exe = (Resolve-Path -LiteralPath (Join-Path $release 'windows/Selah.exe')).Path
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
