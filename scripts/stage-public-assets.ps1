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
  "BingSiteAuth.xml",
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

# The sharing kit (docs/sharing: logos, flyers, QR cards, letters) at
# /admin/kit/, on beta and production. Everything under /admin is behind
# Cloudflare Access on both hosts, so only Mike can open it. files.json is
# the list the admin page's Sharing kit tile draws (assets/admin-kit.js).
$kitSrc = Join-Path $repoRoot "docs/sharing"
$kitDst = Join-Path $target "admin/kit"
New-Item -ItemType Directory -Force -Path $kitDst | Out-Null
function Get-KitDocs($pdfDir, $odtDir, $rel, $odtRel, $suffix) {
  Get-ChildItem -File $pdfDir -Filter *.pdf | Sort-Object Name | ForEach-Object {
    $base = $_.BaseName
    $kind = $base -replace '^(Happening-Now|The-Gnus)-', ''
    if ($suffix) { $kind = $kind -replace ("-" + [regex]::Escape($suffix) + '$'), '' }
    $odt = Join-Path $odtDir ($base + ".odt")
    [ordered]@{
      kind = $kind
      pdf = $rel + $_.Name
      jpg = $(if (Test-Path (Join-Path $pdfDir ($base + ".jpg"))) { $rel + $base + ".jpg" } else { $null })
      odt = $(if (Test-Path $odt) { $odtRel + $base + ".odt" } else { $null })
    }
  }
}
$sets = @()
$logoDirs = Get-ChildItem -Directory (Join-Path $kitSrc "logos") | Sort-Object { if ($_.Name -eq "gnu") { 0 } else { 1 } }, Name
foreach ($d in $logoDirs) {
  $id = $d.Name
  $out = Join-Path $kitDst ("logos/" + $id)
  New-Item -ItemType Directory -Force -Path $out | Out-Null
  Get-ChildItem -File $d.FullName | Where-Object { $_.Extension -in ".pdf", ".odt", ".png", ".svg", ".jpg" } | Copy-Item -Destination $out
  $rel = "logos/$id/"
  $sets += [ordered]@{
    id = $id
    logo = $rel + "logo-$id.png"
    docs = @(Get-KitDocs $d.FullName $d.FullName $rel $rel $id)
    images = @(
      [ordered]@{ name = "Logo (PNG)"; href = $rel + "logo-$id.png" },
      [ordered]@{ name = "Logo (SVG)"; href = $rel + "logo-$id.svg" },
      [ordered]@{ name = "QR code (PNG)"; href = $rel + "qr-$id.png" }
    ) | Where-Object { Test-Path (Join-Path $kitDst $_.href) }
  }
}
New-Item -ItemType Directory -Force -Path (Join-Path $kitDst "Templates") | Out-Null
Get-ChildItem -File $kitSrc | Where-Object { $_.Extension -in ".pdf", ".jpg" } | Copy-Item -Destination $kitDst
Get-ChildItem -File (Join-Path $kitSrc "Templates") -Filter *.odt | Copy-Item -Destination (Join-Path $kitDst "Templates")
# Product Hunt art (docs/sharing/tools/product-hunt.js) beside the posts text.
$phDst = Join-Path $kitDst "product-hunt"
New-Item -ItemType Directory -Force -Path $phDst | Out-Null
$phImages = @(Get-ChildItem -File (Join-Path $kitSrc "product-hunt") -Filter *.png | Sort-Object Name | ForEach-Object {
  Copy-Item $_.FullName -Destination $phDst
  [ordered]@{ name = "Product Hunt: " + ($_.BaseName -replace '^gallery-\d-', '' -replace '-240$', ' 240px'); href = "product-hunt/" + $_.Name }
})
$sets += [ordered]@{ id = "plain"; logo = $null; docs = @(Get-KitDocs $kitSrc (Join-Path $kitSrc "Templates") "" "Templates/" $null); images = $phImages }
[System.IO.File]::WriteAllText((Join-Path $kitDst "files.json"), (ConvertTo-Json -Depth 6 -Compress ([ordered]@{ sets = $sets })))

# /admin/build.json for the admin's Upkeep tile: this build, MAINTENANCE.md,
# the deploy tools, and what still points at happening-now.net.
node (Join-Path $PSScriptRoot "admin-build-info.mjs") $target

# Production cuts <!-- beta-only --> blocks from every page; beta keeps them.
if (-not $IncludeUnreleased) {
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
