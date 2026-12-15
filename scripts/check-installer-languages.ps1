$ErrorActionPreference = "Stop"
if (-not $IsWindows -or $env:GITHUB_ACTIONS -ne "true" -or $env:RUNNER_ENVIRONMENT -ne "github-hosted" -or -not $env:RUNNER_TEMP) {
  throw "Run this installer language test only on a GitHub-hosted Windows runner."
}

# O instalador segue o idioma do Windows: padrão pelo idioma do runner e o outro idioma pelo /LANG do NSIS.
$version = [version](Get-Content -Raw -LiteralPath "apps/desktop/package.json" | ConvertFrom-Json).version
$installer = (Resolve-Path "apps/desktop/out/installer/Tino-Setup-$version.exe").Path
$installDir = Join-Path $env:LOCALAPPDATA "Programs\Tino"
$uninstaller = Join-Path $installDir "Uninstall Tino.exe"
if (Test-Path -LiteralPath $installDir) { throw "Expected a fresh runner without Tino installed." }

[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$portuguese = (Get-UICulture).Name -like "pt*"
$titles = @{ pt_BR = "Instala" + [char]0x00E7 + [char]0x00E3 + "o do Tino"; en_US = "Tino Setup" }
function Invoke-Language([string]$name, [string]$languageArgument, [string]$expectedTitle) {
  if (Test-Path -LiteralPath $installDir) { throw "Tino was not uninstalled before $name." }
  $arguments = @()
  if ($languageArgument) { $arguments += "/LANG=$languageArgument" }
  $process = Start-Process -FilePath $installer -ArgumentList $arguments -PassThru
  $title = ""
  $deadline = [DateTime]::UtcNow.AddSeconds(40)
  while ($title -eq "" -and -not $process.HasExited -and [DateTime]::UtcNow -lt $deadline) {
    $process.Refresh()
    $title = $process.MainWindowTitle.Trim()
    if ($title -eq "") { Start-Sleep -Milliseconds 100 }
  }
  if (-not $process.WaitForExit(180000)) { throw "The $name installer did not finish." }
  if ($process.ExitCode -ne 0) { throw "The $name installer exited with code $($process.ExitCode)." }
  if ($title -ne $expectedTitle) { throw "Expected the $name installer window title '$expectedTitle', got '$title'." }
  Write-Host "PASS: $name installer showed '$title'."

  Get-Process -Name "Tino" -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep -Seconds 2
  if (-not (Test-Path -LiteralPath (Join-Path $installDir "Tino.exe") -PathType Leaf)) {
    throw "The $name installer did not install Tino in $installDir."
  }
  $uninstall = Start-Process -FilePath $uninstaller -ArgumentList "/currentuser /S" -NoNewWindow -Wait -PassThru
  if ($uninstall.ExitCode -ne 0) { throw "The $name uninstaller exited with code $($uninstall.ExitCode)." }
  $deadline = [DateTime]::UtcNow.AddSeconds(60)
  while (Test-Path -LiteralPath $installDir) {
    if ([DateTime]::UtcNow -ge $deadline) { throw "The $name uninstaller left $installDir behind." }
    Start-Sleep -Milliseconds 500
  }
  Write-Host "PASS: $name install and uninstall left no program folder."
}

if ($portuguese) {
  Invoke-Language "pt-BR (Windows)" "" $titles.pt_BR
  Invoke-Language "en-US (/LANG=1033)" "1033" $titles.en_US
} else {
  Invoke-Language "en-US (Windows)" "" $titles.en_US
  Invoke-Language "pt-BR (/LANG=1046)" "1046" $titles.pt_BR
}
