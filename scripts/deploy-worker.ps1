Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$workerDir = Join-Path (Split-Path -Parent $PSScriptRoot) "cloudflare-sync-worker"

# Fresh deploy tools, same rule as deploy-prod.ps1 (which also calls this
# script, so the check runs twice there: a few seconds, and the standalone
# path stays covered).
& (Join-Path $PSScriptRoot "check-deploy-tools.ps1")
if ($LASTEXITCODE -ne 0) { throw "Not deploying: update the tools above, re-test, deploy-beta, then retry." }

Push-Location $workerDir
try {
  wrangler deploy
}
finally {
  Pop-Location
}
