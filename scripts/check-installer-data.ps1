param([version]$version, [version]$upgradeVersion)
$ErrorActionPreference = "Stop"

if (-not $IsWindows -or $env:GITHUB_ACTIONS -ne "true" -or $env:RUNNER_ENVIRONMENT -ne "github-hosted" -or -not $env:RUNNER_TEMP) {
  throw "Run this installer test only on a GitHub-hosted Windows runner."
}

function Invoke-SilentInstaller($file, $arguments) {
  $process = Start-Process -FilePath $file -ArgumentList $arguments -WindowStyle Hidden -Wait -PassThru
  if ($process.ExitCode -ne 0) {
    throw "$file exited with code $($process.ExitCode)."
  }
}

function Assert-InstalledVersion($expected) {
  if (-not (Test-Path -LiteralPath $installedExe -PathType Leaf) -or -not (Test-Path -LiteralPath $uninstaller -PathType Leaf)) {
    throw "The installer did not put Tino and its uninstaller in $installDir."
  }
  $entry = Get-ItemProperty -Path "$uninstallRegistry\*" | Where-Object {
    $_.DisplayName -in @("Tino", "Tino $($_.DisplayVersion)")
  }
  if (@($entry).Count -ne 1 -or $entry.DisplayVersion -ne $expected) {
    throw "Expected Tino $expected at $installDir. Registered version: $($entry.DisplayVersion)."
  }
}

function Assert-StudyData($phase) {
  foreach ($file in $studyHashes.Keys) {
    $path = Join-Path $dataDir $file
    if (-not (Test-Path -LiteralPath $path -PathType Leaf) -or (Get-FileHash -LiteralPath $path).Hash -ne $studyHashes[$file]) {
      throw "Study data changed during ${phase}: $file."
    }
  }
}

$env:USERPROFILE = [Environment]::GetFolderPath("UserProfile")
$env:LOCALAPPDATA = [Environment]::GetFolderPath("LocalApplicationData")
$env:APPDATA = [Environment]::GetFolderPath("ApplicationData")
if ([Environment]::UserName -ne "João Silva" -or (Split-Path $env:USERPROFILE -Leaf) -ne "João Silva" -or
    -not $env:LOCALAPPDATA.StartsWith("$env:USERPROFILE\") -or -not $env:APPDATA.StartsWith("$env:USERPROFILE\")) {
  throw "Expected a separate Windows profile with spaces and accents."
}
$env:TEMP = $env:TMP = Join-Path $env:LOCALAPPDATA "Temp"
New-Item -ItemType Directory -Force -Path $env:TEMP | Out-Null
$env:Path = "$PSScriptRoot;$env:Path"
$installer = Join-Path $PSScriptRoot "Tino-Setup-$version.exe"
$root = (New-Item -ItemType Directory -Path (Join-Path $env:TEMP "tino-installer-$([guid]::NewGuid())")).FullName
$installDir = Join-Path $root "Tino App"
# Match the server's default vault path on this disposable runner.
$dataDir = node -p "require('node:path').join(require('node:os').homedir(), 'Documents', 'Tino')"
if ($LASTEXITCODE -ne 0 -or -not $dataDir -or (Test-Path -LiteralPath $dataDir)) {
  throw "Expected the runner's default study directory to be absent: $dataDir."
}
$upgradeOutput = Join-Path $PSScriptRoot "upgrade"
$installedExe = Join-Path $installDir "Tino.exe"
$uninstaller = Join-Path $installDir "Uninstall Tino.exe"
$uninstallRegistry = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall"

# NSIS expects /D last with the absolute path unquoted, even when it contains spaces.
Invoke-SilentInstaller $installer "/S /D=$installDir"
Assert-InstalledVersion $version

New-Item -ItemType Directory -Path $dataDir | Out-Null
Copy-Item -Recurse -LiteralPath (Join-Path $PSScriptRoot "cursos") -Destination $dataDir
Set-Content -LiteralPath (Join-Path $dataDir "perfil.md") -Value "---`nupdatedAt: 2026-12-12`n---`n`n# CI student" -Encoding utf8
Set-Content -LiteralPath (Join-Path $dataDir "progresso.json") -Value '{"version":1,"lessons":{}}' -Encoding utf8
$studyHashes = @{}
foreach ($file in @("perfil.md", "progresso.json")) {
  $studyHashes[$file] = (Get-FileHash -LiteralPath (Join-Path $dataDir $file)).Hash
}
Write-Host "PASS: installed Tino $version and seeded study data in $dataDir."

node ./smoke-installer-update.ts "$installedExe" "$upgradeOutput" "$upgradeVersion" "$dataDir" "$root"
if ($LASTEXITCODE -ne 0) {
  throw "The installed app did not finish the automatic-update check."
}
$studyHashes["conversas/cursos/exemplo.jsonl"] = (Get-FileHash -LiteralPath (Join-Path $root "conversation.snapshot")).Hash
$deadline = [DateTime]::UtcNow.AddMinutes(2)
while ($true) {
  try {
    Assert-InstalledVersion $upgradeVersion
    break
  } catch {
    if ([DateTime]::UtcNow -ge $deadline) { throw }
    Start-Sleep -Seconds 1
  }
}
Assert-StudyData "upgrade"
node ./smoke-packaged.ts "$installedExe"
if ($LASTEXITCODE -ne 0) {
  throw "The upgraded Tino installation did not start successfully."
}
Write-Host "PASS: automatically upgraded to Tino $upgradeVersion, preserved study data and started the installed app."

Invoke-SilentInstaller $uninstaller "/currentuser /S"
if (Test-Path -LiteralPath $installedExe) {
  throw "The uninstaller left Tino.exe in the installation directory."
}
Assert-StudyData "uninstall"
Write-Host "PASS: uninstalled Tino and preserved study data."
