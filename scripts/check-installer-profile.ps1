param(
  [string]$PublishedInstallerDir = $env:TINO_PUBLISHED_INSTALLER_DIR,
  [string]$PublishedVersion = $env:TINO_PUBLISHED_VERSION
)

$ErrorActionPreference = "Stop"
if (-not $IsWindows -or $env:GITHUB_ACTIONS -ne "true" -or $env:RUNNER_ENVIRONMENT -ne "github-hosted" -or -not $env:RUNNER_TEMP) {
  throw "Run this installer test only on a GitHub-hosted Windows runner."
}

# Build as the runner. Only the fixtures and binaries below are needed by the disposable user.
$version = [version](Get-Content -Raw -LiteralPath "apps/desktop/package.json" | ConvertFrom-Json).version
$nextPatch = [version]"$($version.Major).$($version.Minor).$($version.Build + 1)"
$stage = (New-Item -ItemType Directory -Path (Join-Path $env:ProgramData "tino-$([guid]::NewGuid())")).FullName
$output = Join-Path $stage "upgrade"
$installVersion = $version
$upgrade = $nextPatch
if ($PublishedInstallerDir) {
  if (-not $PublishedVersion) { throw "TINO_PUBLISHED_VERSION is required with the published installer." }
  $installVersion = [version]$PublishedVersion
  if ($installVersion -gt $version) { throw "Published version $installVersion is newer than package version $version." }
  if ($installVersion -lt $version) {
    # The public version is older than this checkout: upgrade it directly to the local package built in this run.
    New-Item -ItemType Directory -Force -Path $output | Out-Null
    $localOutput = (Resolve-Path "apps/desktop/out/installer").Path
    foreach ($name in @("latest.yml", "Tino-Setup-$version.exe", "Tino-Setup-$version.exe.blockmap")) {
      $source = Join-Path $localOutput $name
      if (-not (Test-Path -LiteralPath $source -PathType Leaf)) { throw "Local package $name not found in $localOutput; run npm run dist first." }
      Copy-Item -LiteralPath $source -Destination $output
    }
    $upgrade = $version
    Write-Host "Upgrade rehearsal: published $installVersion -> local package $upgrade."
  }
}
if (-not (Test-Path -LiteralPath (Join-Path $output "latest.yml") -PathType Leaf)) {
  npm exec --offline --workspace @tino/desktop -- electron-builder --win --config electron-builder.yml --publish never "-c.extraMetadata.version=$upgrade" "-c.directories.output=$output"
  if ($LASTEXITCODE -ne 0) { throw "Could not build the upgrade installer ($upgrade)." }
}

$installerName = "Tino-Setup-$installVersion.exe"
if ($PublishedInstallerDir) {
  # Card 398: the manual release rehearsal starts from the installer published on GitHub, never from the local build.
  $installerSource = Join-Path $PublishedInstallerDir $installerName
  $sumsFile = Join-Path $PublishedInstallerDir "SHA256SUMS.txt"
  if (-not (Test-Path -LiteralPath $installerSource -PathType Leaf)) { throw "Published installer not found: $installerSource" }
  if (-not (Test-Path -LiteralPath $sumsFile -PathType Leaf)) { throw "Published SHA256SUMS.txt not found: $sumsFile" }
  $lines = @(Get-Content -LiteralPath $sumsFile | Where-Object { $_ -match "^[0-9a-fA-F]{64}\s+\*?$([regex]::Escape($installerName))$" })
  if ($lines.Count -ne 1) { throw "Expected one SHA256SUMS.txt line for $installerName, found $($lines.Count)." }
  $expected = ($lines[0] -split "\s+", 2)[0].ToUpperInvariant()
  $actual = (Get-FileHash -LiteralPath $installerSource -Algorithm SHA256).Hash
  if ($actual -ne $expected) { throw "SHA-256 mismatch for published $installerName`: expected $expected, got $actual." }
  Write-Host "PASS: published $installerName matches SHA256SUMS.txt (SHA-256 $actual)."
} else {
  $installerSource = "apps/desktop/out/installer/$installerName"
}
Copy-Item -LiteralPath $installerSource -Destination $stage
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
    "-NoProfile", "-NonInteractive", "-File", "check-installer-data.ps1", "$installVersion", "$upgrade"
  ) -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru -Wait
  Get-Content -LiteralPath $stdout,$stderr
  if ($child.ExitCode -ne 0) { throw "Profile check failed ($($child.ExitCode))." }
} finally {
  Remove-LocalUser -SID $user.SID
}
