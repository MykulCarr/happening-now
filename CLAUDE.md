# THE GNUS! (was HAPPENING NOW) — project instructions

A live, public news/weather/stocks dashboard at **happening-now.net**.
**Renamed The Gnus on 2026-12-13** (wordmark `THE GNUS!`, the gnu is the main
logo). Phase 1 (name and logo, same address) is done; phase 2 moves the site
to **thegnus.net** (registered 2026-12-13): see `docs/rename-plan.md`.
**Phase 2 went live 2026-12-13: the site is on thegnus.net and
happening-now.net 301s to it** (`wrangler.old-domain.jsonc`;
`npm run test:move`). The old domain **lapses 2027-04-09 on purpose** (Mike,
2026-12-20); what still lives on it is listed in `docs/rename-plan.md`.
**Nothing on thegnus.net may trust happening-now.net** once a stranger can
buy it: the settings hand-off (`/carry` + `look.js`), its `ALLOWED_ORIGINS`
entries and its CSP `connect-src` entry were removed 2026-12-20, and
`test:move` fails if any comes back. Gotcha from the switch: `wrangler deploy` does not
drop a zone route it no longer lists, so the redirect Worker could not claim
`happening-now.net/*`; the route was re-pointed through the Cloudflare API. Never
rename the sync salt, localStorage keys or `data-site="happening-now"`. Static
HTML/CSS/JS deployed to Cloudflare Workers assets, installable as a PWA, plus a
companion Worker (`cloudflare-sync-worker/`) that fetches and caches RSS feeds
the browser can't reach directly (CORS).

This is **in production**. It has a signed-off launch checklist, a rollback
runbook and an ops monitoring checklist in `docs/`. Treat changes accordingly.

## Layout

- `index.html`, `weather.html`, `markets.html` — the three real pages. Markets was
  "Stocks" until 2026-11-16: `/stocks` 301s to `/markets`, and only the page
  name and URL changed. `assets/stocks.js`, the `stocks` config keys, the
  Settings tab id and the analytics page name keep the old word on purpose
  (saved settings and past counts depend on them)
- `settings.html` — source picker / preferences; marked `noindex`, not in sitemap
- `sources.html`, `privacy.html`, `terms.html` — public info + legal
- `assets/` — all JS and CSS. `common*.js` is shared; the rest is per-page.
  **Stylesheets (split 2026-11-17):** `styles.css` holds everything shared;
  `news.css`, `weather.css`, `markets.css` and `settings.css` hold rules only
  that page can use, and each page links its own right after `styles.css`. A
  rule moved only where no other page or script names its classes and no
  later shared rule styles the same elements (moving a rule to a page file
  puts it after every shared rule, which changes who wins). When unsure, put
  it in `styles.css`. After moving rules between files, run
  `node scripts/css-compare.mjs` (dev server on 8091): it compares every
  element's computed style on all 12 pages, 3 themes, 5 widths against the
  last commit and must report no differences
- `assets/logo.css` — the reader's logo drawn big (class `hn-logo`, follows
  `data-logo` like the top bar's `.hn-dot`): the page headings on desktop
  (>980px), Settings > General, the Today view header (with a big clock and
  the address, for lobby screens) and the admin header. Linked on those
  pages only. Added 2026-12-09 (option A of the bigger-logos mock-up); the
  Android widget (1.8) has the bluebird in its top row, logo only on the 4x5
  because the name doesn't fit beside its big clock
- `assets/topbar.css` — every rule for the top bar and its clock and weather
  (`.hn-*` plus the classes only `infobar.js` uses), split out of
  `styles.css` on 2026-12-09 in original order and linked right after it on
  every page with a top bar (not `widget.html`). A rule that styles the top
  bar *and* something else stays in `styles.css`
- `assets/common-feeds.js` — feed downloading and parsing (`fetchRssItems`,
  `fetchNewsItems`, cooldowns, the feed repairs), split out of `common.js`
  on 2026-11-17. Loaded right after `common.js` on the five pages that show
  feeds (News, Weather, Markets, Settings, Today); the cache it uses stays in
  `common.js` because stock quotes share it
- `assets/common-location.js` (ZIP / city lookups, the "viewing another
  place" banner, the shared location picker) and `assets/common-sources.js`
  (local-station and topic catalogs, nearest places, `openSourcePicker`),
  split out of `common.js` on 2026-12-09. Same shape as `common-feeds.js`:
  an IIFE that takes common.js's helpers from `window.App` and adds its own
  functions back. `common-location.js` loads right after `common.js` on
  every page; `common-sources.js` right after that, only on News, Weather,
  Markets, Settings and `widget.html`. Read `App.cfg` in them, never a
  captured copy (saveConfig replaces it)
- **Page scripts split by feature (2026-11-17).** `settings.js` +
  `settings-install.js`, `settings-markets.js`, `settings-stock-lookup.js`,
  `settings-nav.js` (the menu; standalone, never touches cfg);
  `weather.js` + `weather-map.js`, `weather-alerts-ticker.js`; `stocks.js` +
  `markets-movers.js`, `markets-news.js`, `markets-watchlist.js` (the
  watchlist's glance tiles that open in place, #meaas design C, 2026-12-12;
  their 52-week range, volume, kind and session times come from
  `watchExtras` in the Worker's `markets.js`, so they appear only once the
  Worker is deployed) (`markets-calendar.js` is
  standalone and shares nothing; its data is `/v1/markets/calendar`,
  `cloudflare-sync-worker/src/calendar.mjs`, which reads BEA's iCalendar and
  parses the Fed's FOMC page — `npm run test:calendar`). Each part is an IIFE loaded **just
  before** its main script and shares state through one object,
  `window.App.settingsPage` / `weatherPage` / `marketsPage` (called `S`): the
  main script puts its helpers there, exposes changing variables through
  getter/setter accessors (`S.cfg` on Settings, which replaces `cfg` on
  every save; `S.lastGeo` on Weather; `S.newsMode` on Markets), and takes the
  parts' functions back near its top. A part must never read `S.<thing>` at
  load time (the main script has not run yet), only inside handlers and
  functions. A new part goes in the page's HTML before the main script and
  in `sw.js`
- `assets/quote-popup.js` + `quote-popup.css` — the price-and-charts pop-up
  (2026-11-18), standalone and loaded on Markets and the Today view:
  `App.quotePopup.open({ symbol, title, money, unit, newsUrl, pin, compact })`.
  Watchlist rows and board tiles open it (tiles chart by the `symbol` field
  the snapshot now carries; a tile without one still opens its news). All
  four ranges are Yahoo v8 chart calls through `/v1/rss/raw`; a field Yahoo
  doesn't send is left out, never filled in. Designed in a mock-up Mike
  approved: phone bottom sheet, desktop dialog, Today view all four charts
  `into: element` draws the compact card on a page instead of a dialog:
  `/widget?w=quote&s=NVDA`, which the Android widget app (1.4+) opens in its
  reader screen when a watchlist row is tapped (`openQuote` in `Render.kt`)
- `assets/settings-sync.js` — optional "sync settings to a file" extra (see below)
- `assets/settings-backup.js` — backup and transfer for every browser: save a
  dated backup file, load one back, or make a **transfer link** (settings
  packed after the `#` of `/settings#import=...`). Firefox and Safari have no
  way to write back to a picked file and Mozilla has said it will not add one,
  so this is their route. **The first `<script>` in `settings.html`'s `<head>`
  lifts the link's payload out of the address before the analytics tags run**;
  a script can read the fragment even though servers never see it. Keep that
  script first. What was last backed up lives in `hn_backup_v1`, outside `cfg`
- `assets/cloud-sync.js` + `cloudflare-sync-worker/src/sync.mjs` — settings
  sync by sync code, end-to-end encrypted (the browser derives id, auth and an
  AES key from the code; the Worker stores only ciphertext in the D1 `sync`
  table). **Launched 2026-11-18** (privacy wording approved by Mike that
  day). Design, exactly what is stored and the privacy-policy wording are in
  `docs/cloud-sync.md`; read it before touching either file.
  `npm run test:sync` forces every Worker branch. It is the **second**
  browser-to-us write; see "Privacy posture" below
- `about.html` (`/about`) — what the site is, a dated "What's new" list and a
  how-to for every feature; linked from every footer. The pop-up
  "what's new" card (`assets/whats-new.js`) was removed on 2026-12-09 at
  Mike's request: not needed until the site has a real audience. It is in
  git history before that date if wanted back. Announce things on the
  About page only
- `widget.html` + `assets/widget.js` — standalone widget pages. `/widget?w=all`
  is the **Today view** (weather, headlines by category, markets + watchlist);
  `w=weather|headlines|markets|watchlist` are the single ones
- **Outlets per news category (#hgcjt, 2026-12-12, option A of
  `docs/topic-picker-mockup/`).** `cfg.topicSources` holds a list only for
  categories the reader changed; any other category follows
  `data/topic-sources.json`, so outlets added there reach untouched readers.
  `App.getTopicSources(id)` (common-sources.js) is the one reader (the grid,
  the ticker's first 4, the Today view and the widget link all go through
  top-feeds.js); `embed` comes from the curated entry, never from saved
  settings. Settings: `assets/settings-topic-sources.js` (tap a name in the
  tab-order list); Browse is `NewsPicker.open({ topic })`, which offers only
  that category's curated list. Up to 8 per category
- `assets/setup-tour.js` + `setup-tour.css` — the welcome card and setup
  tour (#yygsk, 2026-12-13, from `docs/setup-tour-mockup/`, Mike's answers
  1a, 2b, 3 as is, 4a, 5 About only, 6 yes). `topbar.js` loads it only on a
  first visit (no `jas_cfg_v3`, no `jas_welcomed_v1`, no `hn_tour_v1`; never
  on Settings) or from a `[data-setup-tour]` button (About). "Don't show
  this again" is `hn_tour_v1`, outside `cfg` like `hn_sync_prefs_v1`. Every
  step saves at once; Skip restores the step's starting cfg. Not on the
  Today view or in the app
- `assets/top-feeds.js` — `App.getTopFeedsForScope`, the "top outlets for one
  news category" picker shared by the news ticker and the Today view. One
  definition on purpose; don't re-copy it into either caller
- `android-widget/` — the native Android home-screen widget app (Kotlin, no
  libraries; its own README). It reads the same public endpoints as the site
  and gets its settings from the Today page's "Send to phone widget" button,
  which only appears with `?send=hnwidget|hnwidgetdebug` (the app adds it).
  That link carries lat/lon to an app on the same phone, never to a server.
  `docs/android-widget-mockup/` is the design it was built from. Since 1.11
  (2026-12-10, from the approved "Widget app settings" mock-up) its main
  screen opens Town / News / Watchlist screens of their own, and "Keep in
  step with the site" reads the reader's encrypted sync copy with their
  sync code (`Follow.kt`), **read-only**: see `docs/cloud-sync.md`
- `android.html` (`/android`) — the widget app's download page. The signed APK
  and `version.json` live in `assets/widget-app/`, written there by
  `scripts/release-widget.ps1` and committed on purpose (a deploy from a fresh
  clone must ship the same file; the signing key is not in the repo: it and
  its `keystore.properties` live in `~/.secrets/news-pages/`, read by
  `android-widget/app/build.gradle.kts`; the old in-repo fallback was
  dropped 2026-12-07). The
  service worker skips that folder. Launched 2026-11-15. The holding
  mechanism it used is still there for the next thing: anything listed in
  `$unreleased` in `scripts/stage-public-assets.ps1` is stripped by
  `deploy-prod` and kept by `deploy-beta` (which passes `-IncludeUnreleased`).
  Stripping removes the file, every HTML line that mentions it, and every
  HTML block between `<!-- unreleased: <path> -->` and `<!-- /unreleased -->`,
  so a production page neither loads nor describes an unlaunched feature
- `assets/widget-link.js` — pairs this browser with the widget app and shows
  the "Update phone widget" bar when settings differ from what the widget
  was last sent. Pairing (`hn_widget_link_v1`: link scheme, the app's private
  code, a fingerprint of what was sent) lives outside `cfg` for the same
  reason as `hn_sync_prefs_v1`: it is per-browser and must never travel in a
  settings export. An unpaired browser does nothing, so ordinary visitors
  never see any of it. `App.getNewsCategories` (top-feeds.js) is the one list
  of news tabs both this and the Today view use
  It also drives the widget section in Settings > System. The Settings
  widget section asks `App.widgetLink.published()`, which
  is null wherever `assets/widget-app/version.json` is absent (how it all
  stayed hidden on production before launch)
- `cloudflare-sync-worker/src/index.js` — routing for every `/v1/*` endpoint
- `cloudflare-sync-worker/src/markets.js` — the cached board snapshot, and the
  one Yahoo v8 chart reader both it and the watchlist use
- `cloudflare-sync-worker/src/quotes.js` — `/v1/stocks/quotes`, the per-symbol
  cached watchlist quotes (see "Stock quotes" below)
- `_headers` — security headers incl. CSP. `_redirects` — 301s for `/x.html` → `/x`
- `scripts/` — deploy tooling (PowerShell + one esbuild script)

No build step for source. The files you edit are the files that ship; minification
happens only inside the staged deploy bundle.

## Running and testing changes

Serve the repo root over HTTP — `file://` breaks fetch and the service worker.
All internal nav/footer links (topbar, footer) point at **clean paths**
(`/weather`, not `weather.html`), matching production and `_redirects` — so
use the clean-URL dev server, which resolves `/weather` → `weather.html` the
same way Cloudflare does, or nav clicks will 404:

```powershell
python scripts/dev-server.py 8080
```

Plain `python -m http.server 8080` still works for loading a page directly by
its `.html` filename, but clicking nav links from it will 404.

The pages call the **production** Worker for feed, stock and market data even
when served locally, so the widgets work without running anything else. That
depends on **port 8080** — the Worker's `ALLOWED_ORIGINS` lists only
`localhost:8080` and `127.0.0.1:8080`, so serving on any other port gets a CORS
refusal on every `/v1` call.

**Always check a phone-width viewport (~390px) before calling UI work done** —
this is used on a phone as an installed PWA at least as much as on desktop.

If you change the service worker or cached assets, hard-reload (or unregister the
SW) when testing; a stale SW will happily serve you the old build and make a
working fix look broken.

### Checking a phone viewport from a headless browser

Two traps that both produce confident, wrong answers:

- **`--window-size` can't go below ~500 CSS px on Windows.** Chrome clamps the
  window but still crops the screenshot to what you asked for, so a "390px"
  capture is really a 390px crop of a 504px layout — every page looks like it
  overflows on a phone. Use CDP `Emulation.setDeviceMetricsOverride`
  (`{width:390,height:844,deviceScaleFactor:2,mobile:true}`) for a real 390px
  viewport.
- **A plain `Page.navigate` re-runs the memory-cached scripts**, so edits to
  `assets/*.js` silently aren't under test — the symptom is a change that
  "doesn't work" while `curl` shows the new code being served. Follow the
  navigate with `Page.reload {ignoreCache:true}`, and set
  `Network.setBypassServiceWorker` — the dev cache key is a literal
  `__BUILD_ID__`, so it never rotates locally.

## Gotchas that have actually bitten

- **Internal links must use clean paths (`/weather`), never `.html`.** The
  topbar (`scripts/topbar-template.html` + its dev-time fallback
  `assets/topbar.js`, plus the legacy renderer in `assets/common.js`) and
  every page's footer used to link to `index.html`/`weather.html`/etc.
  Those still worked — `_redirects` 301s them to the clean path — but it meant
  the site perpetually re-fed Google its own non-canonical URLs, which is
  exactly what Search Console's "Page with redirect" report was flagging
  (2026-09-21). A 301 target is for outside links and old bookmarks; a site's
  *own* nav should link straight to the canonical path so neither Googlebot
  nor a real visitor ever takes the redirect hop. Test locally with
  `scripts/dev-server.py`, not plain `python -m http.server` — see "Running
  and testing changes" above.
- **New public files don't ship unless you list them.** `scripts/stage-public-assets.ps1`
  copies an explicit `$publicFiles` allow-list (plus the `assets/`, `data/`,
  `.well-known/` directories). Add a new top-level file to that array or it
  silently never reaches production.
- **`sw.js` and `.well-known/security.txt` contain placeholders** (`__BUILD_ID__`,
  `__EXPIRES__`) that are substituted at stage time. Don't "fix" them in source.
- **Page assets are stamped with the build id at stage time (2026-12-09).**
  `stage-public-assets.ps1` turns `assets/common.js` into
  `assets/common.js?v=<build>` in every staged page, so a browser holding an
  hour-cached old file can't mix it with a new page script (that blanked the
  Weather forecasts once). Source HTML stays unstamped; `sw.js` stores the
  files without `?v`. A script one page adds at run time is not stamped.
- **`/v1/rss/raw` identifies honestly first, then retries as Chrome.** It
  used to send only a Chrome User-Agent, and on 2026-10-18 that was what got
  39 feeds blocked: the WordPress-hosted nonprofits (Texas Tribune,
  CalMatters, VTDigger, WyoFile, CT Mirror, MinnPost...) share a 403
  "Checking your browser..." wall (`/__challenge/probes.js`) aimed at clients
  that claim to be a browser and can't run JavaScript. Measured from a Worker
  IP across all 471 feeds: Chrome UA 420 worked, the honest
  `happening-now.net feed reader` UA 457 (renamed `thegnus.net feed reader` on 2026-12-13; CalMatters, VTDigger, WyoFile, CT Mirror, MinnPost, CBC, ProPublica, NPR, Ars, the Verge and the Texas Tribune all checked fine after). Only CBC (and Yahoo's JSON) need the
  browser UA, and they're in `BROWSER_FIRST_HOSTS`. All of it lives in
  `fetchFeedUpstream` in `upstream-headers.mjs` — don't go back to a single
  disguised UA.
- **Some publishers block Cloudflare Worker IPs.** PBS NewsHour had to be swapped
  for ProPublica for exactly this reason (`fb3ca6e`). If a feed works in a browser
  but 403s from the Worker, that's the cause — replace the source rather than retry.
- **Prefer publisher-direct RSS over Google News query URLs** — those proved
  unreliable and were removed in `40e537f`.
- **The RSS cache-buster is named `_hn`, and it must never collide with a real
  feed parameter.** It used to be `t`. TownNews search feeds — the whole
  `/search/?f=rss&t=article&c=news` family, nine papers and stations in
  `data/local-stations.json` — use `t` for *type*, so `&t=<timestamp>` overrode
  `t=article` and the endpoint answered with a valid, completely empty feed.
  Nothing errored; Madison, St. Louis, Manchester, Wilmington and Pittsburgh
  just quietly showed no local news. Separately, some hosts reject *any*
  unrecognised param (Vox Media — The Verge and Eater — plus Business Insider
  and hnrss.org, which 404/502), so `fetchRssItems` retries the untouched URL
  when the busted one fails and known offenders are listed in
  `NO_CACHE_BUST_HOSTS` to skip the wasted round trip.
- **`/v1/rss/raw` must answer `application/xml`, never the upstream
  Content-Type.** canarymedia.com serves a perfectly valid feed as `text/html`;
  echoing that label made our *own* Cloudflare zone treat the proxied response
  as a web page and append its tracking beacon after `</rss>`. That trailing
  junk is not well-formed XML, so browser DOMParser rejected the whole document
  and the Climate tab rendered nothing — while every curl-and-grep check
  reported 100 healthy items.
- **CSP lives in `_headers`.** Any new third-party endpoint needs adding there or
  it'll be blocked in production but fine locally.
- **Never write a bare `/v1/...` path.** Every first-party route must be built
  from `API_ORIGIN` (`assets/common.js`), which is empty in production and
  absolute on localhost. A literal path works in production and silently 404s in
  local dev. That used to be invisible, because RSS fell through to a
  third-party proxy while the news page's own health probe reported the proxy
  "unreachable" when it was fine; with that fallback gone the symptom is now
  simply that no feeds load locally. Five copies of this bug had accumulated
  — `RSS_PROXY_BASE` plus a hand-written probe URL in `news.js`, `stocks.js` and
  `weather.js` and the `PROXY` const in `source-search.js`. They now all read
  `App.RSS_PROXY_BASE`; keep it that way rather than re-typing the path.
- **Settings is a side menu, one section at a time (2026-12-09, Mike chose it
  from mock-ups; it replaced five tabs of collapsible sections).**
  `assets/settings-nav.js` builds the menu from the markup: each
  `.settingsTabContent` is a group (`data-tab`, `data-label`) and each
  section's `<h2 class="collapsibleHeader" data-section data-nav>` is one
  entry. A new section needs only those attributes; keep `data-section`
  unique. The old class names stayed so nothing else had to move. On a phone
  (≤760px) the menu is its own screen. The open section lives in
  `sessionStorage` (`hn_settings_section_v1`): kept for the visit, fresh next
  time. The address keeps `#news` / `#stocks` / ..., which other pages link
  to; `#<data-section>` opens one section (the news page's Sources button
  uses it), and the address then reads `#<group>` again. Transfer and sync links open their own System section. Lists on this
  page reorder with ↑/↓ buttons, never drag (touch has no drag-and-drop).
  General's controls are buttons with `data-cfg` + `data-value`, wired once
  in `settings.js` (the `configButtons` block).
- **The reader's logo is `data-logo` on `<html>` (`cfg.logo`, 2026-12-09).**
  **The main logo is the gnu** since the rename (2026-12-13; the bluebird
  2026-12-09 to 12-13, still a choice and kept by readers who picked it): it
  is `assets/icons/icon.svg`, the favicon, every app icon PNG, the social
  card (`og-image.svg`) and the default `cfg.logo`. Settings > General also
  offers `classic` (the old concentric-square mark, now
  `assets/logos/classic.svg`, still hidden on phones) and the five other
  ideas in `assets/logos/<id>.svg`; **The top bar shows the gnu** (`.hn-dot`
  = `icons/icon.svg`, Mike, 2026-12-13) except on phones (≤760px), where it
  shows the reader's set (no page pictures there; end of `topbar.css`), as do the Today view and admin
  headers (`.hn-logo.siteLogo`); the reader's set draws only the page
  pictures and the Settings preview. "Show it big" under the picker
  (`assets/settings-logo-show.js`, standalone) shows each logo full size
  for showing off; it reads the picker buttons, so a new logo needs
  nothing extra there. To change the main logo, run
  `node docs/sharing/tools/make-icons.js <id> assets/icons` (the maskable
  icons keep the art inside Android's round crop) and move the
  `og-image.svg` mark. A new logo = its SVG in `assets/logos/`,
  its id in the `normalizeConfig` pattern in `common.js`, a rule in both
  `topbar.css` and `logo.css`, a button in `settings.html` and a line in `sw.js`. The
  Android widget app (`android-widget/`) has the bluebird as its launcher
  icon since 1.7 (adaptive icon in `res/mipmap-anydpi/`, tile colour
  `ic_launcher_bg`). All seven
  logos are on the admin page's Examples tile, and the marketing plan on
  its Marketing plan tile (the design canvases were retired 2026-12-09)
- **Page icons (2026-12-10, from the page-icons mock-up Mike approved).**
  On desktop News, Weather and Markets, the picture beside the heading is
  `.pageHeadLogo[data-page]` (no longer `.hn-logo`), drawn from
  `assets/logos/pages/<logo>-<page>.svg` by rules in `logo.css`. The
  Sunrise set instead follows the reader's sky: `App.setSky` in
  `common-weather.js`, called by the top bar's weather (`infobar.js`), sets
  `data-sky` on `<html>` (clear, partly, cloudy, rain, snow, storm, night),
  and `logo.css` picks `pages/sky-<sky>.svg`. The lineup is now classic,
  sunrise, on-air, cardinal, bluebird, vixen, wolf, gnu (scoop and
  hummingbird retired; a saved one falls back to the bluebird). A new set
  needs its three page SVGs, rules in `logo.css`, and lines in `sw.js`.
  The drawings were made by a Python script during the mock-up, not kept
  in the repo; edit the SVGs directly.
  Since 2026-12-10 (#smh0w) they are 59px on desktop and 30px on tablets (761-980px); phones (≤760px) never show them (#q07d6, 2026-12-12),
  and Settings > General can hide them (`cfg.pageIcons` ->
  `data-page-icons="off"`, set by `look.js` too); the side-by-side heading
  layout in `logo.css` applies only while they show. Every set is on the
  admin Examples tile. On a computer, pointing at one scales it to 3x
  (pure CSS at the end of `logo.css`), extras and alert badge included.
- **No shake between pages (2026-12-10, #ltwba).** Three causes, all fixed;
  keep them fixed. (1) The reader's look (`data-theme`, `data-logo`,
  `data-text-size`, ...) is set by `assets/look.js`, loaded **first in
  `<head>`, not deferred**, on every page; `common.js` is deferred, so
  pages used to paint once in the default look and snap (logo grew, bar
  re-centered, light themes flashed dark). Its rules must match
  `normalizeConfig` / `applyThemeDensity`. (2) The top bar's clock and
  weather hosts hold their filled size while `:empty` (end of
  `topbar.css`); re-measure if the bar's contents change. (3) The view
  transition never morphs the top bar's frame and cross-fades the page in
  150ms (it used to slide and fade through dark); Reduced effects and
  `prefers-reduced-motion` turn it off. `header#topbar` transitions only
  `top`, never `all`. Firefox has no cross-page transitions, so (1) and
  (2) are its whole fix. Check with a frame-by-frame recording (CDP
  `Page.startScreencast`) of a nav click on a **staged** build: the dev
  server builds the top bar in JS and flashes the legacy one first.
- **Hover hints (#xshhy, 2026-12-10).** `assets/hints.js` (News, Weather,
  Markets, Today view) holds one table of selector -> hint and applies it
  to controls drawn later too; it never overwrites a `title`. A new control
  on those pages gets its line there. Settings explains its controls in
  words beside each, so it doesn't load it. Hints must be true: check what
  the control really does or offers.
- **Dateline (2026-12-10, option D of the "Page heading fillers" mock-up).**
  `assets/dateline.js` fills `.pageDateline` (two spans: long form for
  wide screens, sized by `cqi` in `styles.css`; short form in its own row
  under 981px) on News, Weather and Markets, and gives the Today view
  `App.dateline.text()` for its header line. Saved location, never a GPS
  lookup; without one it names the town the top bar's weather shows
  (`weatherDefault`), and "National edition" only if that fails. Its date
  uses `cfg.timezone`, the same zone as the top bar's clock (#bklwy).
- **The top bar's clock (#bklwy, 2026-12-12, Mike chose (c)).** Time with
  seconds plus a short date, nothing else, in `cfg.timezone`. Phone: a
  line under the name; 761-980px: centered above the weather; from 981px
  one rule: in the row, centered in the gap between the links and the
  weather, never hidden. Below 1200px the seconds hide (`.time-sec`, a
  span `infobar.js` makes); below 1080px Settings and Location show only
  their icons so the weather card keeps 270px.
- **The logo's pop-up (#288qn, 2026-12-13).** Pointing at the top bar's
  logo *picture* (`.hn-dot`; the name only goes home) on a computer (hover + fine pointer, >760px) opens a card with the
  gnu big and a short credo; `topbar.js` fetches `assets/logo-pop.js` on
  the first hover only, and the card's CSS is at the end of `topbar.css`.
  The card goes on `<body>` because the bar's backdrop-filter would trap a
  fixed element. Phones get nothing (a tap goes home). Off with
  `cfg.logoPop` (Settings > General > Logo card, or the card's own "Don't
  show this card"). Keep its words in step with About's credo.
- **Page pictures that change on their own (#vhi6p, 2026-12-13).**
  `assets/page-extras.js` (News, Weather, Markets, /admin) puts one extra
  over `.pageHeadLogo`: an override for the day > a holiday hat fitted per
  set (`FIT`, from `docs/changing-icons-mockup/round2.html`) > the US market
  pill on Markets (NYSE hours, holidays and early closes, computed) > dawn /
  dusk / night > the season. **Admin round 1 (2026-12-13):** the admin
  **Page pictures** tile (`assets/admin-extras.js`) edits a schedule
  (holiday dates, hats, on/off, Mike's own holidays, the hours, each kind
  on/off, any number of dated overrides), stored in KV
  `page-extras-schedule` (`cloudflare-sync-worker/src/extras.mjs`, which
  validates every field) and read by every page at `/v1/extras`; with
  nothing stored, `DEFAULT` in `page-extras.js` is the calendar. Alerts hide it (CSS). Sunrise
  gets only the market pill. `cfg.pageExtras` turns it off. A new logo set
  needs its three `FIT` lines. `npm run test:page-extras` checks the NYSE
  calendar against the published 2026 and 2027 ones.
- **Alert page icons (2026-12-10).** `assets/page-alerts.js` (loaded on
  News, Weather, Markets) sets `data-alert` on `<html>` (`news`,
  `weather`, `down`, `up`) from data the page already fetched: a local NWS
  alert rated Severe/Extreme that hasn't ended (`weather.js`), the S&P 500
  moving 3%+ on a weekday (`stocks.js`, snapshot key `sp500`), or two
  national/international ticker outlets saying "breaking" within 30
  minutes (`news.js`). News also reads `/v1/breaking`, the admin switch
  (`cloudflare-sync-worker/src/breaking.mjs`, KV key `breaking`, 24h max),
  set from the admin Status tile through `POST /v1/admin/breaking` (Access
  JWT plus same-origin check; `npm run test:admin` covers it). `logo.css`
  swaps the bluebird and gnu to `logos/alerts/<set>-<kind>.svg` and puts
  `badge-<kind>.svg` over every other set. A market halt can't be detected
  from the snapshot, so there is no alert for one.
- **Text size is CSS `zoom` on `<html>` (`data-text-size`, `cfg.textSize`).**
  The site is sized in px, so a font-size change only ever reached ~18 rules
  (the old, never-exposed `data-font-size`). zoom scales like the browser's
  own zoom: cards keep their proportions and auto-fill grids drop columns.
  Media queries do not see it, so check a new layout at "Larger" on a phone.
- **`saveConfig` fires `hn:config-saved`; Reset fires `hn:config-reset`.** These
  are how `settings-sync.js` hears about changes. Wrapping `window.App.saveConfig`
  would miss the saves made *inside* `common.js` (the source pickers call the
  module-local function), which is why the event is dispatched from `saveConfig`
  itself. Keep it there.
- **Sync-to-file is Chromium-only by nature.** `assets/settings-sync.js` uses the
  File System Access API; Firefox and every browser on iOS have no
  `showSaveFilePicker`, and the UI is expected to say so and fall back to
  the backup file and transfer link in `settings-backup.js` (the old Export/Import JSON
  paste box is gone). The file handle lives in IndexedDB, so clearing site data
  loses it (the file survives, it just has to be re-picked). Writing needs a user
  gesture for permission, so background auto-sync only writes when permission is
  already `granted` — never call `requestPermission` from a background save. Its
  prefs live in their own `hn_sync_prefs_v1` localStorage key, deliberately
  outside the config: they're per-browser and must not travel in an export.
- **Picking a sync file must never write on its own.** `showSaveFilePicker` is
  a *write* gesture, but it's also how a user reaches a file that already
  exists — so the first version destroyed a real backup: Stop syncing (which
  forgets the handle) left re-picking the file as the only way back, and that
  wrote the current config, which after a reset meant defaults over the backup.
  `choose()` now connects, peeks at the file, and asks before overwriting
  anything that parses as settings; declining leaves it **paused** so the
  background auto-write can't finish the job. Reconnecting is a separate
  button on `showOpenFilePicker`, which cannot write. Keep those two paths
  distinct.
- **The GA4 tag must stay inline in `<head>` on every page.** It was first built
  as a tidy `assets/analytics.js` that injected the tag at runtime; hits fired
  correctly, but GA4 reported "tag not installed" because Google's detection
  scans the served HTML source and found nothing. Don't refactor it back out
  into a shared file.

## Privacy posture — what leaves a visitor's browser

Audited 2026-08-27. The site collects **nothing** about visitors server-side: no
cookies of its own, no accounts, and KV holds only the market snapshot,
quote cache and feed-sweep state. Settings
live in three `localStorage` keys and never leave the device unless the
reader turns on sync (encrypted; see "The second write" below) —
`settings-sync.js` writes to a file the user picked and has no network code
at all.

**The one exception (2026-10-18): "Report a problem."** The ⚑ on each
headline (`assets/report.js`) POSTs `{ feed, article, reason }` to
`/v1/report` (`cloudflare-sync-worker/src/reports.mjs`), stored in the
`hn-reports` D1 database and summarised in the digest email. It is the only
browser-to-us write, and it is shaped to stay boring: a fixed reason list and
**no free-text field** (nothing personal can be typed in, nothing to spam),
the row keeps the UTC day only — never IP, User-Agent or time — our-origin
only, once per article per browser (`hn_reported_v1`, outside the config),
a daily cap, and 90-day deletion. Its sibling is the one-question survey on
`/feedback` (`assets/feedback.js` → `/v1/pulse`, `pulse` table): yes /
somewhat / no plus which of news/weather/stocks, same rules, once per 30
days per browser (`hn_pulse_v1`). Free text deliberately goes by `mailto:`
from the reader's own mail app, so it never reaches our servers.
`privacy.html` describes exactly this; if
the payload grows, the policy changes in the same commit. Don't add a
free-text box, and don't add a second browser write without the same audit.
`npm run test:reports` forces every branch against a stand-in D1; run the
real SQL with `wrangler d1 execute hn-reports --remote` after touching it.

**The second write (2026-11-18): settings sync**, off unless the reader turns
it on (`assets/cloud-sync.js` → `/v1/sync`, `sync` table). The server gets
only AES ciphertext plus an id derived from the sync code, a counter and the
first/last saved dates — never the code, IP, User-Agent or time of day.
Unused copies go after 180 days. `privacy.html` "Syncing Your Settings"
describes exactly this; same rule — if the payload grows, the policy changes
in the same commit. Since 2026-12-10 the sealed copy also holds `widget` (what "Send to
phone widget" sends), and the Android app may `get` it: the Worker lets an
origin-less request through only with the app's User-Agent and only for
`get`. Don't widen that to writes.

**Anonymous usage counts — now site-analytics (switched 2026-10-25).** Every
public page loads `https://analytics.thegnus.net/analytics.js` with
`data-site="happening-now"` and a `data-page` name (`news`, `weather`, ...;
without it the homepage would count as `home`). That collector is the
owner's separate **site-analytics** project, generalised from this site's
old `usage.js` / `usage.mjs` / `visitors.mjs` (counters plus a one-UTC-day
visitor hash). It is not ours to edit from here; its numbers are on
`analytics.thegnus.net/admin` behind Access. What it counts is
**declared in our markup**, so nothing is counted that isn't labelled:

- `data-analytics-tab="x"` on a tab → a move to `page:x` (ticker scopes and
  topic tabs in `news.js`, market groups in `stocks.js`, Settings tabs);
- `data-analytics="x"` on a button → a tap; on a `<select>` it sends
  `x-<value>` (`layer-...`, `sort-...`);
- any outbound link → its hostname only.

Names must be tokens (`a-z0-9-`, ≤24 chars, letter first) or they are
silently skipped. **`widget.html` is the exception to the script tag**:
`widget.js` adds the collector itself (page `today` for `w=all`,
`widget-<name>` otherwise) and skips `w=quote`, because the Android app shows
that card in its own reader screen and the privacy policy says the app has
no analytics. Don't move it into the HTML. Widget taps are `widget-*`
(`widget-update`, `widget-send-today`, ...). Dropped in the switch: the Settings watchlist add/remove
count (it came from `hn:config-saved`, which the collector can't hear). The
old history was exported to `backups/` (git-ignored, OEMMEO only) before the
`usage`/`visitors`/`salts` tables were retired; the tables are still in D1,
empty of salt. `/admin` keeps only the Cloudflare view
(`assets/admin-analytics.js`, one GraphQL request per view, since parallel
queries exhausted the API's rate budget). CSP allows the collector in
`script-src` and `connect-src`. Off for GPC/DNT, webdriver and localhost.

Keep it that way. Two rules follow from the audit:

- **Never point client code at a third-party asset host.** It is not the obvious
  trackers that leak; it is the convenient ones. Source icons used to come
  straight from `google.com/s2/favicons`, which handed Google one request per
  news source per reader — carrying the reader's IP and a happening-now.net
  referrer, and so building a per-visitor record of *which outlets they read*.
  That was more identifying than the GA4 tag, and it wasn't in the privacy
  policy. It now goes through `/v1/favicon`. Fonts, icons, embeds and image CDNs
  are all the same trap: proxy them or self-host them.
- **Prefer the Worker as a shield.** `/v1/rss/raw` sends a synthetic User-Agent
  and forwards none of the visitor's headers, so publishers and Yahoo see the
  Worker rather than readers. That is a real privacy feature — don't "fix" it by
  passing headers through.

What still legitimately leaves the browser, and why:

| Destination | Carries | Why |
| --- | --- | --- |
| `googletagmanager.com` | cookieless GA4 ping | analytics; consent denied by default and never granted |
| Cloudflare | hosting + RUM | operational |
| `api.open-meteo.com`, `geocoding-api.open-meteo.com`, `api.weather.gov` | lat/lon | forecasts and alerts |
| `api.zippopotam.us` | ZIP | ZIP → coordinates |
| `api.bigdatacloud.net`, `nominatim.openstreetmap.org` | lat/lon | reverse geocoding |
| `embed.windy.com` | lat/lon in an **iframe** URL, plus IP and referrer | radar map — **click-to-load**, see below; nothing is requested until asked |
| publisher CDN | image request | the Comic widget only (`news.js`) — headline cards load no publisher images |
| ~~`api.codetabs.com`, `corsproxy.io`~~ | — | **removed 2026-09-12.** No third-party proxy is in the path any more; see "Feed resilience" below |
| `duckduckgo.com` | the query | `form-action`, only on an explicit search |

`/v1/state/<namespace>` is a dormant route from the sync-worker heritage that the
site never calls. It is bearer-token protected — verified live, it answers 401.
Don't remove the token check to "simplify" it.

`observability` is on in `wrangler.jsonc`, so Cloudflare retains Worker request
logs, and those URLs include `?symbols=NVDA,MSFT,...`. That is the one place
per-visitor data gets written down.

### What the CSP allows, and why

Tightened 2026-09-12. It had been `default-src 'self' https:` with
`connect-src 'self' https:` and `frame-src 'self' https:` — which let the page
talk to, and embed, any host on the internet. It documented nothing and
stopped nothing. It now names every origin the client actually reaches:

| Directive | Allowed beyond `'self'` | Why |
| --- | --- | --- |
| `script-src` | `static.cloudflareinsights.com`, `*.googletagmanager.com` | RUM beacon (injected by the CF edge, so it never appears in a local build) and the GA4 tag |
| `connect-src` | `thegnus.net`, `cloudflareinsights.com`, `static.cloudflareinsights.com`, `*.googletagmanager.com`, `*.google-analytics.com`, `*.analytics.google.com`, `api.open-meteo.com`, `geocoding-api.open-meteo.com`, `api.weather.gov`, `api.zippopotam.us`, `api.bigdatacloud.net`, `nominatim.openstreetmap.org` | the Worker plus the six geo/weather APIs the browser calls directly |
| `frame-src` | `embed.windy.com` | the radar map, the only iframe on the site |
| `img-src` | `https:` (wildcard) | **deliberate** — the Comic widget renders images from whatever webcomic host a feed names, so the set is unknowable. Images can't execute; this is the cheap wildcard |
| `font-src` | *(nothing)* | system fonts only |
| `media-src` | `blob:` | no `<audio>`/`<video>` anywhere |

`'unsafe-inline'` stays on `script-src` and `style-src`: the GA4 tag must be
inline in `<head>` on every page, and JS sets inline styles throughout. A
nonce can't come from a static `_headers` file — it would need the Worker to
rewrite every HTML response.

Things that are **not** in the policy because nothing reaches them:
`cdn.jsdelivr.net` was allowed for scripts and styles and is referenced
nowhere. The code for `www.alphavantage.co`, `cloud.iexapis.com`,
`newsapi.org`, `gnews.io`, `mediastack.com` and FMP's "demo" key was removed
on 2026-11-17: every key was empty (FMP's demo key answered 401), so none of
it could run. Every stock and feed call that looks third-party goes through
`/v1/rss/raw`, which is `'self'`.

**`https://thegnus.net` is listed in `connect-src` even though it is
`'self'` in production.** That is for previews: a staged build served from
127.0.0.1 still calls the production Worker for `/v1` data (`API_ORIGIN` in
`assets/common.js`), which is cross-origin there. Note `wrangler dev` rewrites
that entry to the dev origin in the response header, so it cannot be used to
test the real policy — serve `.deploy-public` with the header applied verbatim
instead.

Verified in headless Chrome at a real 390px viewport: all seven pages clean,
with the ZIP → `zippopotam` → `open-meteo` → `weather.gov` chain, the Windy
frame, and the three geocoders all exercised. Plus a negative test — the
policy actually refuses `api.codetabs.com`, an arbitrary host, an unlisted CDN
script and a non-Windy iframe. A policy that allows everything also reports
zero violations, so re-run the negative half whenever this changes.

### The weather map is gated — keep it that way

The Windy embed is the one remaining third party that gets a viewer's location,
and an iframe is the worst shape for it: the coordinates are in the URL, and the
frame can set its own cookies. So `weatherMapWrap` **ships with `isGated`** in
`weather.html` and the iframe sits on `about:blank` until someone clicks.

The default lives in the markup, not in JS, deliberately — the same reasoning as
the collapsed News settings sections. A JS failure then leaves the map unloaded
rather than silently loading a third party.

Three things not to "tidy up":

- `updateMap()` and `scheduleMapLoad()` both check `mapConsented`. The second
  check is not redundant: `scheduleMapLoad` also starts an IntersectionObserver
  and an idle timer, and neither should exist for a map nobody asked for.
- **Changing the layer dropdown or hitting Recenter lifts the gate for that
  visit.** Those are explicit interactions with the map, and leaving them as
  dead controls is worse. They do *not* persist the choice — only the checkbox
  does.
- The remembered answer is `hn_map_consent_v1` in localStorage, **not** in
  `cfg`. It must not travel in a settings export: importing someone else's
  config should never silently grant a third party access to a new browser.
  Same reasoning as `hn_sync_prefs_v1`.

Verified at a real 390px viewport: gated on first visit with zero windy.com
requests, one request after the click, gated again on reload when the box was
left unticked, auto-loading once ticked, and still unloaded when the radar card
is hidden in Settings.

### Map pin and zoom (2026-10-18)

The Windy URL asks for `marker=true`, and zoom **10** when the location
came from the device GPS (`lastGeo.precise`, from `resolvePreferredLocation`'s
`device-*` sources) versus **8** for a ZIP or city, which only knows the town
centre. The consent text and privacy policy say plainly that a GPS location
reaches Windy exactly.

**Distance rings were removed on 2026-12-01 (#i5mzs).** They were an SVG
over the frame, sized for the view we *asked* Windy for. Windy is
cross-origin, so we can never see its pan or zoom: a transparent shield
tried to hide the rings on the first gesture, but Windy is usable before its
`load` event, and Mike zoomed out to the whole US with the rings still
reading 3 / 5 / 10 mi around the wrong spot, on phone and desktop. Don't bring
them back unless there is a way to read the map's real view (Windy's own
scale bar, or a map we draw ourselves). The old code is in git history
before that date.

### Source icons: `/v1/favicon`

`cloudflare-sync-worker/src/favicon.js` proxies Google's favicon service, with a
7-day edge cache and a 30-day browser cache. Google still sees which domains the
site shows icons for, in aggregate, but can no longer tie any of it to a reader.

**Self-hosting the publishers' own icons was measured and rejected** — don't
re-propose it without new numbers. From a Worker IP: `bbc.com/favicon.ico` is
39 KB and `arstechnica.com` 41 KB against Google's 285 bytes,
`propublica.org` answers with a 272-byte stub, and Gray-owned stations
(`wilx.com`) **502** outright, the same block that affects their RSS. Normalising
that spread down to the 14–18px these render at needs Cloudflare Image Resizing,
a paid feature. Through Google, `wilx.com` returns a working 7 KB icon.

Both call sites go through `App.faviconUrl(siteOrHostname, size)` — the news card
header in `common.js` and the stocks news list in `stocks.js`, which used to
build the URL inline. Keep it that way, and note the route is built from
`API_ORIGIN` like every other first-party path: a bare `/v1/favicon` works in
production and 404s every icon in local dev.

## Stock quotes

**Real data or nothing — site-wide (2026-11-18).** For seven months, from
the first commit, three things on the live site were made up and looked
real: the movers cards' charts (random numbers), an Economic Calendar (five
invented events), and the weather map's legend (colours that contradicted
Windy's own scale, and sources it never used: "satellite imagery",
"monitoring stations", "NOAA radar"). The charts are now a month of real
closes from Yahoo's spark endpoint (`markets-movers.js`, one call per 20
symbols); the calendar and legend are gone, and the map credits Windy,
whose own scale bar is the legend. Rules:

- Never ship a placeholder, sample or approximated value as if it were
  real. Show nothing, or say plainly what it is.
- If a placeholder is unavoidable while building, put `PLACEHOLDER-DATA`
  plus what would make it real in a comment on that line. Beta may carry
  it; **`scripts/check-real-data.mjs` (run first by `deploy-prod.ps1`)
  refuses to deploy** while any marker, `Math.random`, or mock / fake /
  dummy / demo-data wording is in shipped code. A line that genuinely
  needs one says `real-data-ok: <why>`. Don't weaken the check to get a
  deploy through.
- The check cannot see invented content that is not labelled — the legend
  had no giveaway words. Any hand-typed number, legend, count or "source:"
  claim must be checked against the real thing before it ships, and
  re-checked when the thing it describes changes (the lev, below).
- Currencies die: the Bulgarian lev went with Bulgaria's euro switch on
  2026-01-01 and sat on the board as a dead symbol until 2026-11-18. The
  snapshot's `count` below `expected` is the tell.

Two different shapes, for two different problems:

- **The board** (`/v1/markets/snapshot`) is a fixed list, so it's one cached
  bundle in KV, built by `markets.js` and shared by every visitor.
- **The watchlist** (`/v1/stocks/quotes?symbols=A,B,C`) can't be — its symbols
  are whatever each visitor added — so `quotes.js` caches **per symbol** with a
  5-minute freshness window instead. Two people holding NVDA cost one upstream
  call between them, and the browser makes one request rather than one per row.
  **That cache is the Cache API, not KV (2026-12-14):** every refresh was a
  KV write, the phone widget alone made ~860 a day, and Cloudflare warned the
  account's 1,000 free daily writes were half gone. `npm run test:quotes`
  fails if quotes touch KV again.

Both need the browser User-Agent — Yahoo answers a bare API client from a Worker
IP with an error page rather than JSON. They parse the same `meta` block through
the same `quoteFromMeta`, but they fetch differently:

- The board uses Yahoo's **v7 `spark`** endpoint, which takes many symbols per
  call and needs no crumb. **The cap is exactly 20 symbols — 21 answers 400**,
  verified from a Worker IP. Raising `SPARK_BATCH` past 20 doesn't fail loudly;
  it silently drops a whole batch of twenty tiles. 149 symbols is 8 calls, which
  is what makes the board affordable — a Worker request may only make 50
  subrequests on the free plan, so one-call-per-symbol could never have grown
  past ~45 tiles.
- **The watchlist holds up to 18 (`App.WATCHLIST_MAX`, 2026-12-09)**, because
  it is the one thing in Markets whose cost grows with what a reader adds
  (board tiles cost nothing extra: one shared snapshot). Settings refuses a
  19th; older, longer lists keep every entry but only the first 18 load,
  with a note. Its **charts are one batched call**: `App.fetchSparkCandles`
  (common-stocks.js) asks Yahoo's spark for 5 days at 30 minutes, 20
  symbols per call, for stocks, futures and crypto alike; the old
  per-stock chain (Twelve Data, then Yahoo chart) only fills gaps. That took
  a cold Markets load with 18 stocks from 60 API calls to 33.
- The watchlist prices stay on **v8 `chart`**, one symbol at a time, via the exported
  `fetchYahooChartQuote`.

**The board catalog lives in two files that must agree**: `INSTRUMENTS` in the
Worker's `markets.js` (which owns the Yahoo symbol) and `MARKET_INDEX_DEFS` in
`assets/common.js` (which owns `type`/`region` for the Settings picker and the
session dot). A key in one and not the other is a permanently empty tile, or a
fetched quote nothing renders. Every `region` on a `global-indices` entry also
needs a row in `EXCHANGE_HOURS` in `assets/stocks.js`, or its dot reads CLOSED
around the clock.

**New catalog keys must default to hidden.** Both `normalizeConfig` (common.js)
and `getConfiguredIndices` (stocks.js) append keys a saved config has never seen;
both used to append them **visible**. That was harmless when the catalog gained
one index at a time — going from 23 to 101 would have buried every existing
six-tile board under ninety-five uninvited ones.

**Currencies are live FX quotes, not reference rates.** They were on
open.er-api.com, whose free tier publishes once a day, which is why they used to
render a "daily rate" label where every other tile shows a percentage. They're
Yahoo `USD<code>=X` symbols now, batched with everything else, so they carry a
real move and a 24/5 session dot. Verify a new code through the proxy before
adding it, the same way feeds are checked:

```bash
curl -s 'https://happening-now.net/v1/rss/raw?url=<urlencoded yahoo spark url>' | head -c 300
```

**Don't put Finnhub back at the front of the watchlist.** `fetchYahooBatchQuotes`
was a stub returning `null` (Yahoo's v7 *quote* endpoint needs an authenticated
crumb — note that v7 *spark*, used by the board, does not), which sent every
symbol down the browser fallback chain starting at Finnhub — 60 calls a minute
shared by all visitors. The four
default symbols alone drew 429s on a single page load. `/v1/stocks/quote`
(singular, Finnhub-backed) is still there as the per-symbol fallback for whatever
the batch misses; that's the only job it should have.

The gainers / losers / trending widgets still fan out over `POPULAR_STOCKS`
through Finnhub, but only after both Yahoo movers and FMP have failed, so it's a
rare path rather than a per-load one.

## News source picker (all four scopes)

**Local / State joined the same picker on 2026-10-18.** `App.openSourcePicker`
(common.js) is now a thin wrapper that hands `localSources`/`regionalSources`
to `assets/news-picker.js`, with the data coming from
`assets/news-picker-local.js` (curated outlets for the reader's city/state,
and the nearest covered places when theirs isn't, located by
`resolvePickerGeo`). Add/remove saves at once; there is no "Save
selection" any more. "Add all suggested" reproduces what the old picker
pre-ticked. **Closing with nothing saved sets `*SourcesSkipped`**, which is
what the old Skip button did and is what stops the news page re-opening the
picker on every visit. Up to 8 per scope (news.js shows the first 8). The
place search (`source-search.js`) lives inside the picker
now and is loaded on the news page too. Bing searches were dropped (that
helper had returned nothing for months; Bing/Google/Yahoo news RSS block
Worker IPs). Local feeds are NOT vetted for paywalls the way the national
catalog is, so the picker doesn't claim they're free.

### National / International

Rebuilt 2026-10-18. Settings > News leads with **National News** and
**International News**: a compact list per scope (favicon, name, −/+ headline
count, ↑/↓, ✕) and a **Browse sources** button that opens
`assets/news-picker.js` (+ `news-picker.css`). The picker browses
`data/news-sources.json`, filters by beat (national) or region
(international), and a tap on any source **peeks**: its five latest real
headlines plus "N stories in the last 24 hours · newest Xh ago", measured live
from the same `App.fetchRssItems` path the news page uses.

Rules that matter:

- **Free to read, full stop.** No meters, no premium-article mix. The
  catalog's `_meta.excluded` lists what was rejected and why (BBC: US paywall
  since June 2025; CS Monitor: 5-article meter) — check it before "adding
  back" a big name. A clearly-labelled, off-by-default "free articles each
  month" tier was floated and **declined on 2026-10-21** — readers would hit
  the meter within days and the ⚑ "paywalled" reports would fill up with it.
  Don't re-propose it without a reader asking. Do **not** build anything that
  circumvents a meter (archive links, full-text fetching).
- **Peek numbers are measured, never typed in.** That's the honesty of it.
  Don't add hand-written "posts daily" claims to the catalog.
- **The six-per-scope defaults live twice**: `default: true` in the catalog and
  `DEFAULT_CONFIG.widgets` in `common.js` (a first visit can't wait on a fetch).
  Keep them in step. Existing visitors' saved lists are never rewritten.
- **These lists save immediately**, like Local and State beside them. The old
  editor waited for Save Changes with no unsaved-changes warning.
- Reordering is ↑/↓ buttons because HTML5 drag-and-drop never fires on touch.
- **Probe every new feed with *and* without the `_hn` cache-buster.** The Hill
  answers a busted URL with a valid one-item feed (100 without), so nothing
  errors and the retry never fires. CBS, NBC, Vox, UN News, Politico Europe and
  AllAfrica return empty. All are in `NO_CACHE_BUST_HOSTS`.
- **Check freshness, not just parsing.** CNN's RSS parses perfectly and its
  newest item is from 2023. `check-feeds` now reports `STALE` (newest dated
  item older than 14 days) alongside `DEAD`. A stale feed can be a quiet
  section rather than a dead one — Sci.News stopped posting archaeology for a
  month in Sept–Oct 2026 while the rest of the site carried on.

## Local news coverage list

`data/local-stations.json` is the curated per-state/per-city feed list behind the
Local News picker. It documents its own rules in `_meta.howToAdd` — read that
before adding. The one that matters most: **verify every candidate feed through
the Worker proxy**, not just in a browser —

```bash
curl -s 'https://happening-now.net/v1/rss/raw?url=<urlencoded>' | grep -c '<item'
```

Zero means skip it. Feed families that work: Nexstar (`/feed/`), Scripps
(`/news.rss`), TownNews (`/search/?f=rss&t=article&c=news`), Arc
(`/arc/outboundfeeds/rss/`), and the States Newsroom nonprofits (`/feed/`).
Families that reliably fail through the proxy: Gannett (`/rss/`) and Gray
(`/arcio/rss/`).

### Reddit: gone (2026-11-18)

Reddit ended its RSS feeds on **2026-11-13** (announced in r/modnews on
2026-09-30; the public data API closes by March 2027). Every `.rss` URL,
including `subreddits/search.rss`, started answering 404/429/502 from Worker
IPs *and* from home, so it was removed everywhere: the picker's Reddit group,
the keyword search in `source-search.js` with its safety filter, the ~170
curated `subreddits` lists in `local-stations.json` and two AI-tab feeds.
`normalizeConfig` drops any saved `reddit.com` feed from Local / State, since
it can only ever be an empty slot. Don't re-add Reddit without an official,
keyless feed coming back; if it does, the old filter (camelCase splitting,
anchored blocklist, relevance check, all of which fixed real leaks) is in git
history before this date.

### Other things live under this zone — don't break them

`happening-now.net` is shared. **`flights.happening-now.net`** is FlightTrack,
which runs its own `server.js` and only borrows the subdomain — it never calls
`/v1/*`. It used to be served from the MEOOEM laptop; on 2026-08-26 it moved to
OEMMEO, so every part of happening-now now lives on this machine. It reaches the
internet through a cloudflared tunnel rather than Cloudflare's edge, so it is
the one piece that does **not** come back with `scripts/deploy-prod.ps1` — see
`C:\TEMP\Projectslighttrack\deploy\` for how it is installed. AstroLAB is fully separate (own Cloudflare
project, own repo). Worker routes are `happening-now.net/*` and
`happening-now.net/v1/*`, which match the apex hostname only, so subdomains are
untouched by anything here.

The one way to break them from this repo is the shared Worker: `/v1/rss`,
`/v1/stocks` and `/v1/favicon` all live in `cloudflare-sync-worker`, and a
module that throws at *import* time takes the whole Worker down, not just the
feature that imported it. That's why `curate.js` imports `cloudflare:email`
lazily inside the send path rather than at the top of the file. Keep optional
extras behind lazy imports.

### Feeds rot — re-check them

```bash
npm run check-feeds        # or: node scripts/check-feeds.mjs --json
```

Exits non-zero if anything is dead and shouts if a place is left with **no**
working feed. Worth running before any release that touches the list, and
periodically regardless: an audit on 2026-07-26 found **33 of 249 feeds (13%)
had died** since they were added, and four cities — Atlanta included — were
serving nothing at all. Nothing surfaced it; the page just quietly showed less.

It reports rather than edits, deliberately: dropping a source is an editorial
call, and a feed can 500 for a day without being dead.

**Counting `<item>` is not the same question as "does it render".** The browser
parses with `DOMParser`, and one XML error voids the *whole* document — so a
feed can serve a hundred valid items and still show zero headlines. That gap
hid three live breakages at once (canarymedia.com, lwlies.com, and ktla.com,
whose channel title contains a bare `&` — that one blanked all of Los Angeles).
`cloudflare-sync-worker/src/feed-health.mjs` is the single definition of a
usable feed, shared by `check-feeds`, `curate-report` and the digest email so
they can't disagree. It mirrors the repairs `assets/common-feeds.js` applies before
parsing — leading blank lines, junk after the closing root tag, bare
ampersands, undeclared namespace prefixes — so anything the browser fixes is
not reported, and anything it chokes on is. **Keep the two in step**;
`common-feeds.js` is a browser IIFE with no exports, so the copy is deliberate.

The digest email (`cloudflare-sync-worker/src/curate.js`) sweeps **both**
catalogs. It used to check only `local-stations.json`, which is why five topic
feeds rotted with nothing reporting it. At ~400 feeds and `BATCH = 40` a full
sweep is ~10 daily firings, so the digest arrives every week and a half rather
than weekly — raise `BATCH` toward the 50-subrequest cap or fire the cron twice
a day to tighten that.

**Anything that asks "is this feed usable?" must send `RSS_FETCH_HEADERS`**
(`cloudflare-sync-worker/src/upstream-headers.mjs`). Sharing `feed-health.mjs`
is not enough — a verdict only judges bytes somebody already fetched, and the
fetch is where the two checkers diverged. The digest used to fetch publishers
**direct** with its own `happening-now-curator/1.0` UA while the site goes
through `/v1/rss/raw` with a browser UA, and from Worker IPs publishers treat
those as different clients. The 2026-09-12 digest was wrong both ways at once:
of the 18 feeds it flagged, **17 were healthy** (nine NBC O&Os "403", six
TownNews papers "401/451/404" — WAF signatures, not outages) and it **missed 7
genuinely dead feeds**, including two cities serving nothing. The two-day
verify phase cannot catch this: it re-probes with the same headers, and a WAF
rule reproduces perfectly on day two. Don't add a third fetch path.

Corollary: a digest row is a *lead*, not a verdict. Re-probe it through the
proxy before editing the catalog — `scripts/check-feeds.mjs` is the arbiter,
and it reports `emptyBlocks` for places left with no working feed at all,
which is the line that actually matters.

**That corollary is now enforced in code (2026-09-18).** Matching the headers
was not enough: the 2026-09-12 digest reported 21 feeds and *every one* was
healthy. Two more things were wrong, both fixed in `curate.js`:

- **The two phases asked the same question.** `scan` probes the publisher
  direct; `verify` used to re-probe the same way a day later, which confirms a
  WAF rule rather than clearing it. `verify` now calls `probeViaSite`, going
  through `/v1/rss/raw?...&nostale=1` — the site's own path, the same arbiter
  `check-feeds.mjs` uses. A row must fail a direct probe **and** fail through
  the site, on two different days, before it is emailed. This is not the
  "third fetch path" warned about above; it is the site's path, used as the
  final gate.
- **Findings outlived the catalog.** A full sweep spans ~10 daily firings, so
  feeds fixed mid-sweep were still emailed days later. Three of the 21 rows
  were feeds already replaced in `a209b0a` — including TribLive's old `/rss/`
  URL, which had simply moved to `/feed/`. The scan phase now prunes
  `findings` to what the freshly-fetched catalog still lists.

Replayed against those 21 rows, the gates drop 3 as unlisted and clear 18 via
the site path: the digest reports **zero**. If a digest still surprises you,
re-probe by hand before editing anything — the failures are intermittent and
were not reproducible from a Worker IP by any client shape, including the old
curator UA.

### Feed resilience: the Worker keeps the last good copy

`/v1/rss/raw` stores every healthy feed response in the Cloudflare **Cache
API** and serves that copy when the publisher is down, rate-limiting, or
blocking Cloudflare Worker IPs (`cloudflare-sync-worker/src/rss-cache.mjs`,
24h TTL). That replaced `api.codetabs.com`, which sat behind the first-party
route as a CORS fallback until 2026-09-12.

Why the cache is the more reliable design, so nobody re-adds a public proxy:

- codetabs was **down (522) for the whole day** that was measured, and
  `corsproxy.io` answered 403. Free public proxies are not a safety net.
- Every feed that reached the dead fallback paid a **9s timeout** first, so
  the fallback made outages slower rather than shorter.
- It could never cover the outage that matters most — **this Worker being
  unavailable** — because the site's own pages are served by Workers too. So
  it only ever covered "publisher blocks Worker IPs", which a cached copy
  covers *and* extends to publisher outages and transient 5xx.
- It handed a third party each reader's IP and the list of feeds they read,
  which the privacy posture above is explicitly against.

Two things not to break:

- **Cache API, not KV.** KV allows 1,000 writes/day on the free plan and a
  single popular feed on a 120s cache would burn that by itself. The cost is
  that entries are per-colo, so a reader in a cold data centre may have no
  stale copy — partial cover, but no quota risk and no third party.
- **`&nostale=1` must stay on the health checkers.** `scripts/check-feeds.mjs`
  sends it, and it turns the fallback off for that request. Without it the
  sweep gets handed a cached copy of a feed that died days ago and reports it
  healthy — the same blind spot the curator User-Agent had, reintroduced from
  the other end. Readers get the cache; the thing that decides what is broken
  never does. (`curate.js`'s scan phase fetches publishers directly; its verify
  phase goes through the proxy and sends `nostale=1` for this exact reason.)

  Note `nostale=1` is not a *cold* fetch: `/v1/rss/raw` fetches upstream with
  `cf: { cacheEverything: true, cacheTtl: 120 }`, so a feed pulled by anyone in
  the last two minutes is answered from Cloudflare's edge cache. 120s is far too
  short to hide a dead feed, so it doesn't affect health sweeps — but to test
  whether a publisher is blocking Worker IPs *right now*, add a unique `_hn`
  value to the target URL so the edge cache key differs **and send
  `nostale=1`**: for readers the Worker strips `_hn` (below), so only a
  health-check request still carries it upstream.

**Three things the proxy does for readers, not for health checks
(2026-11-17).** All live in `rss-cache.mjs` and are forced by
`npm run test:rss-cache`:

- **One key per feed.** The browser adds `_hn=<time>` to most feed URLs.
  The proxy used to key its stored last-good copy on that full address, so a
  copy saved on one visit could never be found on the next: the fallback
  above only ever worked for the few hosts in `NO_CACHE_BUST_HOSTS`. It now
  keys on `withoutBuster(target)` and fetches that address upstream too, so
  the 120s edge cache is shared between readers.
- **Feeds only.** `mayPassThrough` refuses anything that is not an XML
  document, except JSON from `query1/query2.finance.yahoo.com` (the Markets
  page's quotes, charts, movers and symbol search). Before, the route fetched
  any public web page for anyone, on the free-plan quota the site also runs
  on. An empty but real feed still passes, so the sweep can name it. The
  Cloudflare rate-limit rule on `/v1/rss/raw` is the other half.
- **Trimmed.** `trimForReaders` sends the first 30 items and drops
  `<content:encoded>` from any item that also has a `<description>`
  (Axios: 1,092 KB to 179 KB). Health checks get the untouched feed.

Tested against every catalog feed through a local `wrangler dev`, both as a
health check and as a reader (`HN_PROXY="http://127.0.0.1:8787/v1/rss/raw?nostale=0&url="`,
where `nostale=0` comes first and wins): no real feed refused, none broken by
the trim.

`npm run test:rss-cache` exercises the logic against a stubbed Cache API —
including that a bot-wall page can never become the stored "good" copy, and
that a throwing cache can't take the request down with it. Run it after
touching `rss-cache.mjs`. Responses carry `X-HN-Cache: live|stale`, so which
path served a feed is visible from `curl -I`.

After changing that file, regenerate the public list on `sources.html`:

```bash
npm run coverage
```

That rewrites the block between the `coverage:start`/`coverage:end` markers from
the JSON, so the page can't drift from the data. It's written into the committed
HTML rather than rendered client-side so crawlers can see the city names.

## Trouble notices (2026-12-09)

What readers see when something fails, designed on a canvas Mike approved
(since retired; every notice is drawn live on the admin page's Examples tile).

- **`404.html`**: Cloudflare serves it for any address with no file
  (`not_found_handling: "404-page"` in `wrangler.jsonc`, production and
  beta), with a real 404 status. It can be served at any depth, so every
  path in it is absolute (`/assets/...`); it is `noindex`.
- **`assets/site-status.js` + `site-status.css`** (News, Weather, Markets;
  loaded right after `common.js`). It watches our own `/v1` calls only
  (it wraps `fetch` but never changes a call), and when one fails in a way
  our API never answers (a network error, or a response that is not our
  JSON) it asks `/v1/health`. Our JSON = fine; text with `1027` =
  Cloudflare's free daily limit (100,000 Worker requests; resets 00:00 UTC,
  shown in the reader's time zone); anything else = our service is down
  (retries every minute). Offline comes from the browser. A normal visit
  costs no extra request. Our API's own JSON errors (a publisher down) are
  left to the card: `news.js` shows "<source> isn't picking up", unless
  `App.siteStatus.problem()` says the trouble is ours.
- Static pages never count toward the limit (no Worker script in front
  of them), so pages, `404.html` and `status.json` load on a limit day.
- **Posting a notice (admin round 2, 2026-12-13):** from the admin Status
  tile: headline, message, "Show for 2 hours ... 3 days", "Take it down".
  Stored in KV `notice` (`cloudflare-sync-worker/src/notice.mjs`, always
  with an end time, 14 days at most), read at `/v1/notice`. **`status.json`
  stays as the fallback** (fill `message`, optional `title`, `until` and
  deploy): it is static, so it loads on a limit day when `/v1` can't. The
  admin one wins while both are up. Either hides itself after `until`.
- Priority: offline, then limit, then down, then a posted notice.

## Ops reminders

The two things here that fail *silently* get an email, sent by
`cloudflare-sync-worker/src/reminders.mjs`:

- the **weekly / monthly / quarterly check-ins** in
  `docs/ops-monitoring-checklist.md`, which were backed only by
  `docs/happening-now-ops-checkins.ics` — if that calendar was never imported,
  nothing ever asked for them, and the omission looked exactly like everything
  being fine;
- **`.well-known/security.txt`**, whose RFC 9116 `Expires` is stamped at deploy
  time. Any deploy re-stamps it a year out, so it self-heals — but a year
  without one leaves an expired, invalid file that simply stops counting.
  Warning starts 60 days out and repeats weekly.

**It rides on the existing daily curation cron rather than getting its own.**
A second scheduled task is one more thing that can quietly stop firing with
nobody noticing; riding along means it is exactly as reliable as the digest,
and dies loudly with it. It is best-effort on a separate `waitUntil` with its
own `catch`, so neither job can take the other down.

**`npm run test:reminders` forces every check to fire**, and that is the point
of it. A reminder that only ever reports "nothing due" is indistinguishable
from a broken one, so every branch — each period rollover, the expiry window,
the already-expired wording, the repeat-suppression window — is provoked on
demand rather than waited for. Run it after touching `reminders.mjs`.

Deliberately **not** covered: feed rot. The digest it rides on already owns
that question, and a second checker asking it would reproduce the exact
disagreement documented in `upstream-headers.mjs`.

Mail for both the digest and the reminders goes through
`cloudflare-sync-worker/src/mailer.mjs`, which keeps the lazy
`cloudflare:email` import in one place — a static top-level import would take
the whole Worker down if the binding were ever misconfigured.

## The admin page (`/admin`, behind Access)

**A side menu since 2026-12-13** (Mike: like Settings', phones too): the
tiles are rows in `.adSide`, a column that stays in view on a computer, with
the open section beside it (Status when the address names none). On a phone
the menu is its own screen and a section opens full width with "← Menu".

Tiles in two groups, the site first (Mike asked, 2026-12-09):

- **The site:** *Status* (does `/v1/health` answer, is a notice posted in
  `status.json`, and today's Worker requests against the 100,000 free
  daily allowance from `/v1/admin/today` → `workersToday` in
  `cf-analytics.mjs`); *Examples* (every trouble bar drawn by the real
  `App.siteStatus.example()` in `site-status.js`, the news-card notices,
  the 404 page in a **sandboxed** frame so it runs no scripts and is never
  counted as a visit, and all seven logos); *Sharing kit* (`admin-kit.js`, see "Sharing material" below).
  All of it lives in `assets/admin-status.js`.
  *Marketing plan* is static text in a `<template>` in `admin.html`
  itself, **not** in a script: `/admin` is behind Access, `/assets/` is
  public. Keep anything private out of `assets/`.
- **Readers and traffic:** reports, useful, Cloudflare, feed sweep.

**Feeds tile (admin round 3, 2026-12-13, `assets/admin-feeds.js`):** every
catalog feed with its last verdict, kept in KV `curate:checks` by the daily
sweep (`recordChecks` in `curate.js`: `[day, problem, "direct"|"site",
newest story ms]`), stale by `STALE_DAYS` (now exported from
`feed-health.mjs` with `newestItemMs`, which `check-feeds.mjs` imports), places
with no working feed, and the market board's missing symbols (`boardHealth`
in `markets.js`). "Re-check now" is `POST /v1/admin/feeds/check`: catalog
feeds only, through `probeViaSite`, the sweep's own final judge.

**Upkeep tile (admin round 4, 2026-12-13, `assets/admin-upkeep.js`):**
domain expiry from Verisign's public RDAP and security.txt's Expires, read
live (`cloudflare-sync-worker/src/upkeep.mjs`, `/v1/admin/renewals`); the
rest is `/admin/build.json`, written by `scripts/admin-build-info.mjs`
during staging: MAINTENANCE.md parsed, `npm outdated` for the deploy tools,
and what still points at happening-now.net (a search of the repo; its
`LEAVING` list). "Run now" (`POST /v1/admin/probe`) fetches only https
thegnus.net / happening-now.net addresses.

**Content (admin round 5, 2026-12-13, `cloudflare-sync-worker/src/content.mjs`):**
Reports groups can be marked handled or "drop" (KV `reports:handled`); a mark
stands until a newer report arrives (the summary now carries each group's
`last` day). The catalogs are files, so a drop request is made visible by
`scripts/check-admin-requests.mjs` (a MAINTENANCE.md `run:` check the
dashboard runs), which fails until a session takes the feed out of
`data/*.json`. **What's new** entries written on the admin tile
(`assets/admin-whatsnew.js`, KV `whatsnew`, public `/v1/whatsnew`) are added
to About's list by `assets/whats-new-live.js`, text only; the entries in
about.html stay there for crawlers.

Everything shown is escaped through `esc()`; `/v1/admin/*` checks the
Access JWT in `admin.mjs` before any route, so a new admin route goes
after that check.

## Sharing material and the admin kit

`docs/sharing/` holds the flyers, QR business cards (3.5 x 2 in, ten a
page), letters and ready-to-paste posts for telling people about the site:
plain versions (editable `.odt` in `Templates/`), and a full set per logo
idea in `logos/<id>/`. Its README says how to rebuild them
(`docs/sharing/tools`, which also test-scans every QR code). Claims in
them are checked against what the site does; keep them true.

The admin page's **Sharing kit** tile shows them, on beta and live: pick a
logo set, see each document's first page, open or download the PDF and the
.odt (`assets/admin-kit.js`). Staging copies `docs/sharing` to
`/admin/kit/` with a `files.json` list. **Everything under `/admin/` is
behind Access on both hosts** (checked 2026-12-09: `/admin/x.pdf` answers
302 to the login), and `sw.js` never caches `/admin/*`. Keep private files
under `/admin/`, never `/assets/`. The first-page pictures (`<name>.jpg`
beside each PDF) come from `sh docs/sharing/tools/make-previews.sh` (uses
LibreOffice); rerun it after rebuilding the kit. The admin header's
"Open live / beta admin" button jumps between the two admin pages.

## Deploying

```powershell
pwsh -File scripts/deploy-prod.ps1
```

**Try it on beta first** (2026-10-18):

```powershell
pwsh -File scripts/deploy-beta.ps1
```

Puts the working tree on **https://beta.happening-now.net**, behind the same
Cloudflare Access login as `/admin` (the "HN Admin" app covers the whole beta
host). Same staging and minification as production, so it tests what would
ship. Beta is fully separate: its own Workers (`news-pages-beta`,
`happening-now-sync-beta`), its own KV namespace and D1 database
(`hn-reports-beta`), **no cron and no `send_email` binding**, so it can never
email the digest, and the deploy skips IndexNow and Wayback. The beta site is a
Workers custom domain; `scripts/site-router.js` hands `/v1/*` to the beta API
over a service binding, so the beta API has no public address. Pages still
call the *production* Worker from localhost, so local dev is unchanged.
GA4 does record your beta visits (hostname `beta.happening-now.net`); filter
that hostname in GA if it ever matters.

Needs `npm install` once (esbuild). It stages, minifies, `wrangler deploy`s, pings
IndexNow and archives URLs to the Wayback Machine. To inspect what would ship
without deploying, run `scripts/stage-public-assets.ps1` alone. Rollback procedure:
`docs/rollback-runbook.md`.

## STATUS.md: rewrite it with every commit-worthy change

Not just at "done for now". The dashboard marks it stale the moment a
commit is newer than its `updated:` date, and sessions that ended without
the wrap-up left it two days behind (2026-11-18). So whenever work here gets
committed, rewrite `updated:`, `next:` and `blocked:` in the same commit.
Don't auto-stamp the date with a git hook: a fresh date over a stale `next:`
would hide the drift the dashboard is there to catch.

## YOUR-TURN.md (git-ignored)

Steps only Mike can do (sign-ins, Search Console checks, decisions) live in
`YOUR-TURN.md`, which is git-ignored. Add a line whenever you need him; cross
one off (`[x]`) once it's done: check it yourself when you can (a file, a URL,
a log line); when you can't, his saying it's done is the check.
Project work stays in `TODO.md`.

## Dashboard sync

Tracked in the Projects Dashboard as `news-pages`.

`TODO.md` here is **generated** by the dashboard's sync and is gitignored.
Edit the checkbox lines freely; never touch the `<!-- id: -->` comments, and
don't add prose around them — only checklist lines survive a sync.

Before concluding sync is broken: check the sync log
(`~/.projects-dashboard/sync.log` on Windows, `~/.config/projects-dashboard/`
on Linux). A machine can have more than one clone of the dashboard repo, and
only the one holding `sync/config.local.json` is the live sync install — a
missing config or a stale `data.json` in another clone means nothing.

This project also used to live at `C:\TEMP\Sites\news-pages`. That clone is
orphaned as of 2026-07-26; `C:\TEMP\Projects\happening-now` is canonical.
