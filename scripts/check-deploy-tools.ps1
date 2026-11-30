# Are the build/deploy tools current? Exit 0 = yes, 1 = something is behind.
#
#   pwsh -File scripts/check-deploy-tools.ps1
#
# esbuild is pinned in package.json. wrangler is NOT: deploy-prod/beta/worker
# call the global install (npm -g), which drifts silently, so it is checked
# with -g. Run by the deploy scripts before anything ships, and monthly by the
# Projects Dashboard (MAINTENANCE.md). If it fails: update, re-run the tests,
# deploy to beta first, then production.
$repoRoot = Split-Path -Parent $PSScriptRoot
Push-Location $repoRoot
try {
  $behind = $false
  npm outdated esbuild;       if ($LASTEXITCODE -ne 0) { $behind = $true }
  npm outdated -g wrangler;   if ($LASTEXITCODE -ne 0) { $behind = $true }
}
finally { Pop-Location }

if ($behind) {
  Write-Host "Deploy tools are behind (listed above). Update: npm update esbuild / npm install -g wrangler@latest"
  exit 1
}
Write-Host "Deploy tools are current."
exit 0
