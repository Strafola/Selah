#Requires -Version 7.0
$ErrorActionPreference = 'Stop'
$zip = Resolve-Path 'dist/Selah-v2.0-Windows-x64.zip'
$expected = ((Get-Content "$zip.sha256" -Raw) -split '\s+')[0]
if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $expected) { throw 'Invalid ZIP digest' }
$root = Join-Path ([IO.Path]::GetTempPath()) ("Selah test " + [guid]::NewGuid())
$profilePath = Join-Path $root 'test data'
$oldData = $env:SELAH_DATA
$app = $null
try {
    Expand-Archive -LiteralPath $zip -DestinationPath $root
    $exe = Join-Path $root 'Selah/Selah.exe'
    if ((Get-Item $exe).VersionInfo.ProductVersion -ne '2.0.0') { throw 'Unexpected product version' }
    $env:SELAH_DATA = $profilePath
    $app = Start-Process -FilePath $exe -WorkingDirectory $root -PassThru
    $until = [datetime]::UtcNow.AddSeconds(40)
    do {
        Start-Sleep -Milliseconds 300
        $app.Refresh()
        if ($app.HasExited) { throw "Selah exited during startup ($($app.ExitCode))" }
        if ($app.MainWindowTitle -match 'Welcome to Selah|What Jesus promises' -and
            $app.Responding -and (Test-Path (Join-Path $profilePath 'study.db'))) {
            Write-Host "Started $($app.MainWindowTitle) using the extracted Windows package"
            return
        }
    } while ([datetime]::UtcNow -lt $until)
    throw "No reader window appeared. Last title was $($app.MainWindowTitle)"
} finally {
    $env:SELAH_DATA = $oldData
    if ($app -and !$app.HasExited) {
        $app.Kill()
        $app.WaitForExit()
    }
    if (Test-Path $root) { Remove-Item -LiteralPath $root -Recurse -Force }
}
