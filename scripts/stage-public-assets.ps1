# -IncludeUnreleased: also stage the things listed in $unreleased below.
# deploy-beta passes it; deploy-prod never does. That is the whole launch
# switch: to launch something, take it out of $unreleased.
param([switch]$IncludeUnreleased)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$target = Join-Path $repoRoot ".deploy-public"

if (Test-Path $target) {
  Remove-Item -Recurse -Force $target
}
New-Item -ItemType Directory -Path $target | Out-Null

$publicFiles = @(
  "_headers",
  "_redirects",
  "index.html",
  "weather.html",
  "markets.html",
  "settings.html",
  "privacy.html",
  "terms.html",
  "sources.html",
  "feedback.html",
  "admin.html",
  "widget.html",
  "404.html",
  "status.json",
  "android.html",
  "about.html",
  "robots.txt",
  "sitemap.xml",
  "manifest.json",
  "sw.js",
  # IndexNow ownership-proof file. The filename IS the key; content matches.
  # Bing & Yandex fetch /<key>.txt to verify before accepting submissions.
  "a696f0db77a904974a99a9fa08cd18bb.txt"
)

foreach ($file in $publicFiles) {
  $src = Join-Path $repoRoot $file
  if (-not (Test-Path $src)) {
    throw "Required deploy file not found: $file"
  }
  Copy-Item -Path $src -Destination $target -Force
}

$publicDirs = @("assets", "data", ".well-known")
foreach ($dir in $publicDirs) {
  $srcDir = Join-Path $repoRoot $dir
  if (Test-Path $srcDir) {
    Copy-Item -Path $srcDir -Destination $target -Recurse -Force
  }
}

# Things that are built and committed but not public yet. Production deploys
# strip whatever is listed here; beta (-IncludeUnreleased) keeps it, so it can
# be tried first. Stripping means three things, so that a production page
# neither loads nor describes something that is not launched:
#   1. the file or folder is removed;
#   2. every block of staged HTML between
#        <!-- unreleased: <the same path> -->  and  <!-- /unreleased -->
#      is cut out, markers included;
#   3. every remaining line of staged HTML that mentions the path is removed
#      (its <script> tag).
#
#   (nothing held back right now; settings sync launched 2026-11-18)
$unreleased = @()
if (-not $IncludeUnreleased) {
  foreach ($item in $unreleased) {
    $path = Join-Path $target $item
    if (Test-Path $path) { Remove-Item -Recurse -Force $path }
    $block = "(?s)[ \t]*<!-- unreleased: " + [regex]::Escape($item) + " -->.*?<!-- /unreleased -->[ \t]*\r?\n?"
    $mention = "(?m)^.*" + [regex]::Escape($item) + ".*\r?\n"
    Get-ChildItem -Path $target -Filter *.html | ForEach-Object {
      $html = [System.IO.File]::ReadAllText($_.FullName)
      $kept = [regex]::Replace($html, $block, "")
      $kept = [regex]::Replace($kept, $mention, "")
      if ($kept -ne $html) { [System.IO.File]::WriteAllText($_.FullName, $kept) }
    }
  }
}

# Beta only, for good: the sharing kit (docs/sharing: logos, flyers, QR
# cards, letters) at /admin-kit/, linked from the admin page. The beta host is
# behind Cloudflare Access, so only Mike sees it; production gets neither the
# files nor the link (the <!-- beta-only --> blocks are cut from its HTML).
if ($IncludeUnreleased) {
  $kitSrc = Join-Path $repoRoot "docs/sharing"
  $kitDst = Join-Path $target "admin-kit"
  New-Item -ItemType Directory -Force -Path $kitDst | Out-Null
  $sections = @()
  $groups = @(@{ Name = "Plain (no logo)"; Dir = $kitSrc; Rel = "" }, @{ Name = "Editable templates"; Dir = (Join-Path $kitSrc "Templates"); Rel = "Templates/" })
  Get-ChildItem -Directory (Join-Path $kitSrc "logos") | ForEach-Object { $groups += @{ Name = "Logo: " + $_.Name; Dir = $_.FullName; Rel = "logos/" + $_.Name + "/"; Logo = "logos/" + $_.Name + "/logo-" + $_.Name + ".png" } }
  foreach ($g in $groups) {
    if (-not (Test-Path $g.Dir)) { continue }
    $files = Get-ChildItem -File $g.Dir | Where-Object { $_.Extension -in ".pdf", ".odt", ".png", ".svg" }
    if (-not $files) { continue }
    $out = Join-Path $kitDst $g.Rel
    New-Item -ItemType Directory -Force -Path $out | Out-Null
    $files | Copy-Item -Destination $out
    $img = if ($g.ContainsKey("Logo")) { "<img src=""$($g.Logo)"" width=""56"" height=""56"" alt="""">" } else { "" }
    $links = ($files | ForEach-Object { "<li><a href=""$($g.Rel)$($_.Name)"">$($_.Name)</a></li>" }) -join ""
    $sections += "<section>$img<h2>$($g.Name)</h2><ul>$links</ul></section>"
  }
  $kitPage = @"
<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Sharing kit - Admin</title>
<style>body{margin:0;background:#0c3142;color:#e6f1f5;font:16px/1.5 system-ui,sans-serif}main{max-width:1100px;margin:0 auto;padding:24px 16px}a{color:#4ade80}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px}section{background:#12384a;border-radius:16px;padding:16px}h2{margin:8px 0;font-size:18px}ul{margin:0;padding-left:18px}li{padding:4px 0}</style></head>
<body><main><p><a href="/admin">&larr; Admin</a></p><h1>Sharing kit</h1><p>Edit the .odt files in LibreOffice; print the .pdf files. Source: docs/sharing in the repo (its README says how to rebuild). Beta only.</p>
<div class="grid">$($sections -join "`n")</div></main></body></html>
"@
  [System.IO.File]::WriteAllText((Join-Path $kitDst "index.html"), $kitPage)
} else {
  Get-ChildItem -Path $target -Filter *.html | ForEach-Object {
    $html = [System.IO.File]::ReadAllText($_.FullName)
    $kept = [regex]::Replace($html, "(?s)[ \t]*<!-- beta-only -->.*?<!-- /beta-only -->[ \t]*\r?\n?", "")
    if ($kept -ne $html) { [System.IO.File]::WriteAllText($_.FullName, $kept) }
  }
}

# Inject the static topbar HTML into every .html so the topbar paints with
# its full structure on first paint, eliminating the brief flash that occurs
# when topbar.js builds it post-load. topbar.js detects the existing markup
# and skips the build, only attaching handlers + applying user pageVisibility.
$topbarTemplate = Join-Path $PSScriptRoot "topbar-template.html"
if (Test-Path $topbarTemplate) {
  $topbarHtml = Get-Content -Path $topbarTemplate -Raw
  $needle = '<header id="topbar"></header>'
  $replacement = '<header id="topbar" class="hn-topbar">' + $topbarHtml + '</header>'
  foreach ($file in $publicFiles) {
    if (-not $file.EndsWith(".html")) { continue }
    $stagedHtml = Join-Path $target $file
    if (-not (Test-Path $stagedHtml)) { continue }
    $content = Get-Content -Path $stagedHtml -Raw
    if ($content.Contains($needle)) {
      $content.Replace($needle, $replacement) | Set-Content -Path $stagedHtml -Encoding UTF8 -NoNewline
    }
  }
}

# Force a fresh service worker version on every deploy to avoid stale asset caches.
$buildId = (Get-Date).ToUniversalTime().ToString("yyyyMMddHHmmss")
$stagedSw = Join-Path $target "sw.js"
if (Test-Path $stagedSw) {
  (Get-Content -Path $stagedSw -Raw).Replace("__BUILD_ID__", $buildId) | Set-Content -Path $stagedSw -Encoding UTF8
}

# Stamp every page's own scripts and stylesheets with the build id
# (assets/common.js -> assets/common.js?v=<build>). Assets are cached by
# address for an hour, so without it a browser could run a new page script
# against an old common.js after a deploy; on 2026-12-09 that blanked the
# Weather forecasts. A link that already carries a ?query is left alone.
$assetRef = '((?:src|href)="/?assets/[^"?#]+\.(?:js|css))"'
Get-ChildItem -Path $target -Filter *.html | ForEach-Object {
  $html = [System.IO.File]::ReadAllText($_.FullName)
  $stamped = [regex]::Replace($html, $assetRef, ('$1?v=' + $buildId + '"'))
  if ($stamped -ne $html) { [System.IO.File]::WriteAllText($_.FullName, $stamped) }
}

# Auto-renew the security.txt Expires field on every deploy. RFC 9116 requires
# a future date; rather than hand-manage it once a year, set it to midnight
# UTC one year from today on each stage. As long as we deploy at least
# annually (which we do constantly), the file never goes stale.
$stagedSecurityTxt = Join-Path $target ".well-known/security.txt"
if (Test-Path $stagedSecurityTxt) {
  $invariant = [System.Globalization.CultureInfo]::InvariantCulture
  $expires = [DateTime]::UtcNow.Date.AddYears(1).ToString("yyyy-MM-ddTHH:mm:ss.fffZ", $invariant)
  (Get-Content -Path $stagedSecurityTxt -Raw).Replace("__EXPIRES__", $expires) | Set-Content -Path $stagedSecurityTxt -Encoding UTF8 -NoNewline
}

# Minify JS/CSS in the staged bundle (sources stay readable; only deploy is minified).
# Requires devDependency esbuild — installed via `npm install` in repo root.
$minifyScript = Join-Path $PSScriptRoot "minify-deploy.mjs"
if (Test-Path $minifyScript) {
  $nodeModulesEsbuild = Join-Path $repoRoot "node_modules/esbuild"
  if (Test-Path $nodeModulesEsbuild) {
    & node $minifyScript
    if ($LASTEXITCODE -ne 0) {
      throw "Minification failed (exit $LASTEXITCODE). Inspect output above."
    }
  } else {
    Write-Warning "Skipping minify: node_modules/esbuild not found. Run 'npm install' in repo root."
  }
}

Write-Host "Staged deploy bundle at $target"
