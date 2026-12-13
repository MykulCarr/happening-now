# Put the current working tree on beta.thegnus.net. Production is not
# touched: different Workers, different KV and D1, no cron, no email.
#
#   pwsh -File scripts/deploy-beta.ps1
#
# Unlike deploy-prod.ps1 this does NOT ping IndexNow or the Wayback Machine:
# beta is behind Cloudflare Access and must never be announced to search
# engines or archived.
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot

# 0. Beta may carry a marked placeholder while something is being built, so
#    this only reports. deploy-prod.ps1 runs the same check and refuses.
node (Join-Path $PSScriptRoot "check-real-data.mjs") --warn

# 0b. Report stale deploy tools (deploy-prod.ps1 refuses on the same check).
& (Join-Path $PSScriptRoot "check-deploy-tools.ps1")
if ($LASTEXITCODE -ne 0) { Write-Warning "Deploy tools are behind; production will refuse until they are updated." }

# 1. Same staging and minification as production, so beta tests what would ship.
& (Join-Path $PSScriptRoot "stage-public-assets.ps1") -IncludeUnreleased   # beta shows what production holds back

# 2. The beta API first: the site Worker's service binding points at it.
Push-Location (Join-Path $repoRoot "cloudflare-sync-worker")
try { wrangler deploy --env beta } finally { Pop-Location }

# 3. The beta site (beta.thegnus.net), then the old beta address, which
#    301s to it and serves /carry (wrangler.old-domain.jsonc).
Push-Location $repoRoot
try {
  wrangler deploy --env beta
  wrangler deploy -c wrangler.old-domain.jsonc --env beta
} finally { Pop-Location }

Write-Host ""
Write-Host "Beta is live at https://beta.thegnus.net (Cloudflare Access login)."
