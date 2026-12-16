$ErrorActionPreference = "Stop"
if (-not $IsWindows -or $env:GITHUB_ACTIONS -ne "true" -or $env:RUNNER_ENVIRONMENT -ne "github-hosted" -or -not $env:RUNNER_TEMP) {
  throw "Run this installer test only on a GitHub-hosted Windows runner."
}

# Build as the runner. Only the fixtures and binaries below are needed by the disposable user.
$version = [version](Get-Content -Raw -LiteralPath "apps/desktop/package.json" | ConvertFrom-Json).version
$upgrade = "$($version.Major).$($version.Minor).$($version.Build + 1)"
$stage = (New-Item -ItemType Directory -Path (Join-Path $env:ProgramData "tino-$([guid]::NewGuid())")).FullName
$output = Join-Path $stage "upgrade"
npm exec --offline --workspace @tino/desktop -- electron-builder --win --config electron-builder.yml --publish never "-c.extraMetadata.version=$upgrade" "-c.directories.output=$output"
if ($LASTEXITCODE -ne 0) { throw "Could not build the upgrade installer ($upgrade)." }

Copy-Item -LiteralPath "apps/desktop/out/installer/Tino-Setup-$version.exe" -Destination $stage
Copy-Item -LiteralPath (Get-Command node.exe).Source -Destination $stage
Copy-Item -LiteralPath "scripts/check-installer-data.ps1","scripts/smoke-installer-update.ts","scripts/smoke-installer-command.ts","scripts/smoke-update-language.ts","scripts/smoke-packaged.ts","scripts/temp-dir.ts" -Destination $stage
Copy-Item -Recurse -LiteralPath "packages/server/scripts/fixtures/vault/cursos" -Destination $stage
$modules = New-Item -ItemType Directory -Path (Join-Path $stage "node_modules")
Copy-Item -Recurse -LiteralPath "node_modules/zod" -Destination $modules.FullName

$name = "João Silva"
$password = ConvertTo-SecureString ("T!7a" + [guid]::NewGuid().ToString("N")) -AsPlainText -Force
$user = New-LocalUser -Name $name -Password $password
try {
  Add-LocalGroupMember -SID "S-1-5-32-545" -Member $user
  $credential = [pscredential]::new("$env:COMPUTERNAME\$name", $password)
  $stdout = Join-Path $env:RUNNER_TEMP "tino-profile.out"
  $stderr = Join-Path $env:RUNNER_TEMP "tino-profile.err"
  $child = Start-Process -FilePath (Join-Path $PSHOME "pwsh.exe") -Credential $credential -LoadUserProfile -WindowStyle Hidden -WorkingDirectory $stage -ArgumentList @(
    "-NoProfile", "-NonInteractive", "-File", "check-installer-data.ps1", "$version", "$upgrade"
  ) -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru -Wait
  Get-Content -LiteralPath $stdout,$stderr
  if ($child.ExitCode -ne 0) { throw "Profile check failed ($($child.ExitCode))." }
} finally {
  Remove-LocalUser -SID $user.SID
}
