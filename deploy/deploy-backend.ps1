param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^[a-z0-9][a-z0-9-]*$')]
    [string]$AppName
)

$ErrorActionPreference = 'Stop'
$flyCommand = Get-Command flyctl -ErrorAction SilentlyContinue
if (-not $flyCommand) { $flyCommand = Get-Command fly -ErrorAction SilentlyContinue }
if (-not $flyCommand) { throw 'Install Fly CLI and run fly auth login first.' }

# App, secrets and the iad volume must already exist. This script does not create them.
Push-Location (Join-Path $PSScriptRoot '../backend')
try {
    & $flyCommand.Source deploy --remote-only --ha=false --strategy immediate --app $AppName
    if ($LASTEXITCODE -ne 0) { throw "Fly deploy failed with exit code $LASTEXITCODE" }
    & $flyCommand.Source status --app $AppName
    if ($LASTEXITCODE -ne 0) { throw "Fly status failed with exit code $LASTEXITCODE" }
} finally {
    Pop-Location
}
