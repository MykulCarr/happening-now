# Notes

## 2027-01-02 — Cotton re-check came up early (#oppn4)

- Not decided, no code changed: the re-check is for 2027-01-05 or later, and markets have been shut since Dec 31 (they reopen Monday, Jan 4). Board still 147 of 148; Yahoo's `CT=F` still has no price, though its daily history is filled in through Dec 31.
- #78tnt stays open for the real check: run `node scripts/check-board-count.mjs`; if cotton is still missing, the likely fix is the dated-contract idea in the monthly check-in entry below.

## 2027-01-02 — The January update is live (#er17v)

- Mike ran the production deploy at 1:19 pm (build `20270102181906`). Checked
  afterwards: every top-level script and stylesheet, `sw.js` and six pages on
  thegnus.net are byte-identical to the staged build, the widget APK matches
  the committed 1.14, the privacy wording is there, and `check-live` is 18 of 18.
- The API Worker was not redeployed and did not need it: no change to its code
  since its Dec 28 deploy.
- Next: the cotton tile, on or after 2027-01-05 (#78tnt); still 147 of 148.

## 2027-01-02 — Mike OKd the deploy; it still has to be run (#er17v)

Mike tried widget app 1.14 on his phone and answered "deploy live". The
unattended worker may not deploy to production, so nothing is live yet: the
command is his open Your-turn step, or any session he starts can run
`pwsh -File scripts/deploy-prod.ps1`. Checked first: all tests, the real-data
check, deploy tools and npm audit pass, and the staged bundle holds the signed
1.14 APK, its privacy wording and its What's new line. Afterwards,
`https://thegnus.net/assets/widget-app/version.json` must say 1.14.

## 2027-01-02 — Ready to deploy, waiting on Mike (#er17v)

- Not deployed: it waits on his phone test of widget 1.14 (his open step, #jqcz5). Beta was built from the same site files and APK as the current commit; production still serves 1.13.
- Pre-deploy checks pass: `npm test`, `check-real-data`, `npm audit` (0), deploy tools current. Re-run them if the deploy is days away.
- Cotton still missing (147 of 148); its re-check stays on or after 2027-01-05 (#78tnt).

## 2027-01-02 — Widget app 1.14 is built and on beta (#r0ka2)

- Signed 1.14 (versionCode 17, same key as 1.13) is in `assets/widget-app/`; About's What's new has a January 2027 line. Not in production: waits on Mike trying it on his phone. The privacy wording is not live yet either, and goes out in the same deploy.
- Checked on the emulator (no phone was plugged in): installs over 1.13 and keeps its settings; the medium and full-page widgets draw weather, news and watchlist. Android's list of tap targets (`adb shell dumpsys activity intents`) shows `from=widget` on the home, weather and stock links and on no publisher link. `npm test`'s ten suites pass.
- "Can't load widget" came up once, after two installs seconds apart while Android was still starting: the launcher was looking for the 1.13 file, already replaced. It cleared after a restart and a single install.

## 2027-01-02 — The Weather page's moon phase was days off (#riyi5)

- `moonPhaseText` in `weather.js` mixed two Julian-day formulas, so the moon's age came out days wrong (Waning Crescent on Dec 28, when it was Waning Gibbous). It now works out the real moon-sun angle (Meeus, ch. 48); New, Full and the quarters show for about 12 hours either side of the exact moment.
- Checked against all 99 US Naval Observatory phases for 2026 and 2027: every one right, and right again 18 hours before and after. In Chrome at 390px and 1440px, with the clock set to Dec 28, 7 pm ET: Waning Gibbous. `npm test` passes.

## 2027-01-02 — The old top bar's rules are out of styles.css (#n6wgb)

- `styles.css` 4,278 -> 3,983 lines, ceiling lowered: 45 rules for the pre-`topbar.js` top bar (`.topbarInner`, `.brand*`, `.nav*`, `.btnMain` and friends, `.topClock*`, `.topWeather*`, `.weatherTemp`...) and a duplicate `pulse` animation a later one already overrode. Each name checked against every page and script. `.searchBar` stays: today's bar uses it.
- `css-compare`, all 12 pages in 9 states: no differences. Four states had differed in a first run with pages only partly loaded; repeated twice each at full load, clean. `npm test`'s ten suites pass. On beta, not in production.
- Left over, not touched: the old bar's weather code in `common-weather.js` (it looks for `#topWeather`, which no page has), and about 65 other class names in `styles.css` that a name search finds nowhere (old watchlist editor, market picker, stock lookup); some may be built at run time, so check each.

## 2027-01-02 — Monthly check-in (#fx9uu)

- Headers and CSP: live CSP is identical to `_headers`. Eleven public pages loaded in Chrome at 390px with no violations, including the weather and location services and the Windy map after its click; unlisted hosts, a script and an iframe were still refused. Not tested: the Google Analytics tag, because this PC's DNS does not resolve www.googletagmanager.com.
- Rollback: drilled for real on the two beta Workers, one version back and then restored (confirmed). Production untouched; its earlier versions are listed. The runbook still told you to verify on happening-now.net; now thegnus.net.
- APIs: 18 of 18 live addresses, the six weather and location services, Windy, an RSS feed, Yahoo spark and chart, Finnhub fallback, calendar and favicons all answer. Spot checks, not a load or quota test. `npm test` passes.
- Board 147 of 148: cotton is missing. Yahoo's `CT=F` comes back with no price and the wrong exchange (NYM), while the contract itself (`CTH27.NYB`) is priced. Left alone: a dated contract would expire in March. Re-check is in TODO.md. Checked again later on 2027-01-02 (markets shut since Dec 31, so not a fair test yet): still 147. If it is still missing on or after 2027-01-05, the lasting fix looks like working out the current contract from the date: Mar, May, Jul and Dec 2027 and Mar 2028 (`CTH27`, `CTK27`, `CTN27`, `CTZ27`, `CTH28`, all `.NYB`) are all priced through the proxy.

## 2027-01-02 — Monthly clean-up pass (#g3mmk)

- `weather.js` 1,632 -> 1,346 lines: its own old copy of the location picker is gone. It only ran if `App.openLocationPicker` was missing, and `common-location.js` loads before it on the page.
- `settings.css` 1,553 -> 1,217 lines: rules for the retired watchlist editor, tabs and market-strip picker, whose class names appear in no page or script. `css-compare settings`: no differences in all 9 states. Both files are under the 1,500 target, so their ceilings are gone; only `styles.css` is still over (#n6wgb).
- Timers: everything that fetches already rested while hidden. The top bar clock, the dateline's midnight check and Markets' "Updated ... ago" now do too. The Worker has one daily cron; the widget asks Android for a refresh every 30 minutes, the most often Android allows.
- Deleted `.wrangler` (both), `.deploy-public` and the Android build output and Gradle cache (about 34 MB). Left alone: `docs/sharing/tools` scratch (`art/`, `kit/`, `node_modules/`, about 38 MB), rebuildable per its README.
- Checked Weather and Markets at 390 and 1440px (clock ticks, rests and catches up; change location works) and `npm test`'s ten suites. On beta, not in production yet.
- Test trap: eight headless Chromes on one dev server drop stylesheets and scripts, and the comparison then reports hundreds of false differences. Use one server per browser, four at most, and check the element counts agree.

## 2026-12-28 (night) — common.js: dead code out instead of a split (#p1vuc)

- 1,525 -> 1,184 lines, deletions only: the pre-`topbar.js` top bar with its clock and weather, `createPageHeader`, and unused copies of the location helpers (the working ones are in `common-weather.js`). `App.renderTopbar` and `App.createPageHeader` are gone; nothing called them.
- Compared all 13 pages before and after at 390 and 1440px: same top bar, headings and content, no errors; ZIP, reverse geocoding and time zone answers the same. File-size check passes. Live 2026-12-28; checked on thegnus.net, no errors.
- Left over: about 19 rules for the old top bar in the stylesheets (`.topbarInner`, `.topClock*`, `.topWeather*`, `.navCenter`); check each is unused before trimming styles.css.

## 2026-12-28 (later) — Weekly check-in, two Madison sources, phone dateline fixed

- Weekly check-in, the parts a session can do, all pass: 18 of 18 live addresses, certificates (to Feb 2027, self-renewing), domains (thegnus.net to 2027-12-13), board 148 of 148, no reader reports, no notice posted, feeds swept today. Left for Mike (YOUR-TURN.md): Cloudflare traffic, Search Console, Bing. `last:` was stuck at 12-03 although Mike ticked a check-in made on Dec 22; now 12-22, and it moves again when he has done these.
- The phone spot-check found News, Weather and Markets 8px too wide at 390px: the dateline with the default town, New York City. Side lines can shrink now and a long town wraps. Checked at 320 to 1440px and at Larger text.
- Madison gained FOX 47 (local-only feed) and Isthmus. Passed over: Channel 3000 and WMTV 15 (lots of out-of-town stories), Cap Times (mostly opinion), Madison365 (some national wire), Tone Madison (stopped in April).
- `styles.css` and `settings.css` lost their runs of empty lines (no rule touched), ceilings lowered. The file-size check still fails on `common.js` (1,525 lines, limit 1,500; already over before today): it needs a real split, in TODO.md. Commit 9450676 wrongly says the check passes.
- Search Console report (Mike pasted counts, not addresses): 8 redirects, 6 noindex, 2 alternate canonical, 1 404, 2 crawled-not-indexed. All 8 sitemap pages answer 200 with their own canonical, and http forwards to https now. The 6 noindex ones are /settings, /feedback and /widget?w=all in http and https: intended. The 404 is analytics.thegnus.net/ (the collector has no home page) and the two crawled-not-indexed are the widget app's APK and version.json: all harmless. Cloudflare tile works again, Bing clean, so the weekly check-in is done. Flyers are on hold (Mike). Our last `.html` links (weather in the top bar, "set location") now use clean paths. www.thegnus.net had no DNS record; Mike added it and a redirect rule, checked: it 301s to thegnus.net keeping the path. The admin Cloudflare tile failed because its token only covered happening-now.net; Mike added thegnus.net to it (confirmed working).
- PageSpeed (Mike ran it): phone 86, desktop 98, SEO 100. The page body started at opacity 0 for a 0.4s fade, so Chrome did not count its text until news.js rewrote the ticker message; the fade is gone. New `--linkText` per theme (styles.css) for the open tab, footer, page-heading and tour links: use it for orange text, `--accent` for fills. Lighthouse accessibility 96 -> 100. The phone score itself barely moved in local runs: on a first visit the largest text is the welcome card, which only appears after the scripts. Then Markets, Weather and Settings: `--up` / `--down` per theme for price moves, `--orange-deep` behind white text. News, Markets, Weather and Settings have no contrast failures in the three themes at 390 and 1440px (gradient backgrounds the tool cannot judge aside).
- Test trap: `python` here is a launcher with a child process, so `kill $!` leaves the server running, and Windows lets a second one share the port. Start the real python.exe and check what the port serves before measuring.
- **All live 2026-12-28 (evening):** dateline fix, faster first paint, readable colors in every theme, Madison sources, clean weather links. Checked on thegnus.net: 18 of 18 addresses, 390px wide on News, Weather and Markets.
- Test trap: Weather holds its loading while its tab is hidden, so opening several tabs at once in headless Chrome makes it look stuck.

## 2026-12-28 — Four feeds dropped, the "source integrity" false alarm fixed (#zxb44, #nydcw)

- Full sweep: 484 of 487 feeds fine. Dropped Politico Europe and The Times of Israel (403 through the proxy and from a home IP), Patch Harrisburg (empty), Wisconsin State Journal (our feed address was the stale part, not the paper: `/search/?f=rss&t=article&l=25&s=start_time&sd=desc` is fresh, but it is subscriber-only and mostly national wire, so it stays out).
- Catalog only: readers who already saved one of the four keep it (the two 403s may be temporary), and see the "isn't picking up" notice.
- The dashboard showed the check overdue because the daily sweep never wrote `last:`. `scripts/check-sweep-alive.mjs` is now its `run:`; it fails when the sweep stops or doesn't get through the list in 21 days. Broken feeds stay the digest email's job.
- Nature removal shipped to production in the same deploy; wrangler 4.177.0.

## 2026-12-22 — Sports stays on hold (#1g2ft, #7h9cw)

- Mike answered both steps on the dashboard: (a) keep the Sports page and follow-your-teams on hold. Nothing built; the mock-up stays in `docs/sports-page-mockup/` for when he picks it up. He unticks "Do first" for both on the dashboard so the unattended worker stops picking them up.

## 2026-12-13 — Admin rounds 1-5, the move to thegnus.net finished, widget 1.12/1.13

- Admin: all five rounds live (page pictures schedule, notice bar, Feeds, Upkeep, reports handled/drop + What's new), side menu on every width, dark dropdowns fixed.
- Logo: the top bar shows the reader's set on phones; the gnu card pops from the logo picture only, smaller, with an off switch; page pictures grow on hover.
- Move off happening-now.net done for this project: email from digest@thegnus.net (Mike confirmed the test), admin Cloudflare view on the thegnus.net zone, feed reader named thegnus.net (11 touchy feeds re-checked fine), local previews read thegnus.net. Only the analytics collector (site-analytics project, requested) is left before Apr 9, 2027.
- Health watch: every outside monitor is a "Health watch" dep in MAINTENANCE.md and listed on the Upkeep tile. Cloudflare Web Analytics switched on for thegnus.net (it was off since the move; the beacon only shows to browser-like requests). GA4 stream moved by Mike.
- Sharing kit rebuilt for THE GNUS! (gnu main, credit line, all QR codes scan to thegnus.net); posts doc renamed The-Gnus-posts-and-listings.
- About: credo opens with Gary Gnu's "No gnews is good gnews!", plus a no-connection note in the fine print.
- Widget 1.12: thegnus.net, settings scroll clear of the nav bar (edge-to-edge insets), version shown. 1.13: gear on every size and the reader, every panel on the full-page widget folds (all start open; a second layout because RemoteViews can't change weights; plain <View> is not allowed in a widget), gnu icon and name. Mike installed it.
- Phone-only: Today start page hidden and ignored on computers (hover + fine pointer); the widget section in Settings shows on Android only. The Today view got News / Weather / Markets / Settings links after Mike got stuck in it as a start page.
- Next: flyer approvals (Mike, later); Sports still on hold.

## 2026-12-12 — How the top bar's middle works (#bklwy, question only)

- The middle is `#hnTimeSection`, filled by `assets/infobar.js` with the time (seconds, 12h unless the 24-hour setting) and a short date, in `cfg.timezone` (set from the ZIP by `syncTimezoneFromZip`). No other text goes there, and it is the same on every page; measured on 7 pages at 390/860/1050/1280/1440/1920px: identical except `/admin`, which doesn't load `infobar.js` so its middle is empty.
- What does change is width (`topbar.css`): phone line under the name; 761-980 centered above the weather; 981-1119 hidden; 1120-1439 after the links, ~145px right of center; 1440+ centered on the bar.
- The page dateline (`dateline.js`, long date + "edition") sits right below on desktop and uses the browser's own date and the saved place, while the top bar uses the ZIP's time zone and the weather may show the NYC default. Likely what reads as "inconsistent". Options for Mike are in YOUR-TURN.

## 2026-12-10 — Alert icons, no shake between pages, widget app 1.11 built

- Alert page icons live (breaking news, severe weather, S&P 500 ±3%; admin breaking switch). Phone page-title icons live.
- #ltwba fixed and live: look.js sets the look before first paint, top bar holds its size, 150ms cross-fade. Visual Effects "Reduced" now really reduces.
- Widget app 1.11 (settings redesign from the approved mock-up, #zvdbt; bluebird icon, #biasr): Town / News / Watchlist screens, use my location, watchlist search, and "Keep in step with the site" reading the encrypted sync copy with the sync code (read-only; Worker allows the app's UA for `get` only). Tested on the emulator against a local Worker. Privacy policy, /android, About updated in the same commit (c257229).
- Then #1ip3s, live: sharing kit rebuilt for the seven logo sets (vixen, wolf, gnu added; scoop, hummingbird retired), QR codes scan, previews remade; still behind the admin login. Next: #vhi6p (mock-up first).
- Then #xshhy, live: hover hints on every working control of News, Weather, Markets and Today (assets/hints.js, one table; audit found 29 missing, now 0). Next: #1ip3s sharing kit rebuild.
- Later the same day, all live: page pictures 2/3 size with a Show/Hide switch (#smh0w; all sets on the admin Examples tile), and the dateline (Mike picked option D of the "Page heading fillers" mock-up, asked for it bigger on wide screens: sized by its room, 14-22px; short row on phones; Today view header). Android widget dateline is a to-do for the next app release. Next: #xshhy hints.
- Released and live the same day on Mike's OK (tools re-checked first; same signing key; smoke test: version.json 1.11, app get 404 / put 403 / other scripts 403). Install on the Pixel and tablet when plugged in. Next to-do: #smh0w.

## 2026-12-10 — Product Hunt art, NYC weather default, one logo lockup

- Product Hunt art in docs/sharing/product-hunt/ (240px thumbnail, five 1270x760 gallery images from the live site), made by docs/sharing/tools/product-hunt.js; on the admin Sharing kit under Posts. Re-take before launch.
- New visitors with no location see New York City (10001, App.WEATHER_DEFAULT_ZIP) in the top bar, Weather page (labelled) and Today view. Mike first picked Springfield (Homer's town), then chose NYC. Weather only: never saved, local news still asks.
- One logo lockup: letterheads "free news, weather and markets · happening-now.net", QR cards with "news, weather and markets", About page without the address. All six kit sets rebuilt.
- Fixed: six info pages (About, Terms, Privacy, Feedback, Android, 404) never loaded common-weather.js, so their top-bar weather showed a warning sign.
- Welcome box no longer claims a night-sky feature; four British spellings made US.
- #ohrhn split: Mike's remaining steps moved to YOUR-TURN (look over beta, names in the documents).
- Deployed to production the same day on Mike's OK (checked live: About lockup, NYC default, /v1/health 200).

## 2026-12-10 — DDoS alert

Mike set up the Cloudflare HTTP DDoS Attack Alert (email only; Destinations are for webhooks/PagerDuty and stay empty). Ticked in YOUR-TURN (#5fjmn) on his word. Mike also answered a dashboard question; nothing had reached this project yet at sync time. Next: the Workers Paid decision (#og4qp) and the board approvals (#yfqfo).

## 2026-12-10 — widget 1.9 for the tablet

The large widget looked empty on Mike's tablet (1186x663dp, wide): forecast and watchlist folded, small logo, and days stale because Samsung put the app in the "rare" standby bucket. 1.9: when wide, the name shows beside a 52dp logo and the forecast and watchlist stay open (their fold buttons hide). Installed on the tablet over adb; the stale part needs Battery > Unrestricted (YOUR-TURN). Deployed to beta and production (version.json says 1.9 live), and installed on the phone over adb. Mike set Unrestricted on the tablet.

## 2026-12-10 — usage alert live, wrangler 4.173.0

- wrangler updated 4.172.1 -> 4.173.0 (global), all 7 test suites passed,
  beta deployed, then the production Worker with usage.mjs. /v1/health 200.
- First real run: the 13:00 UTC cron today; its log line starts `[usage]`.

## 2026-12-09 (night) — sharing kit, bigger logos, widget 1.8, usage alert

- Sharing kit: QR codes on every flyer tear-off (scan-tested), a "Build your
  own" point (your town's news and weather, sources, markets); both letters
  offer a custom news package Mike looks after (hospital view in the posting
  request, school view in the campus letter). Plain no-logo kit retired.
  docs/news-packages-plan.md: admin-only plan, build only when asked.
- Bigger logos everywhere (option A of the mock-up Mike picked):
  assets/logo.css (hn-logo); top bar 44/40px, desktop page headings,
  Settings, Today view header with address and big clock, admin. Live.
- Widget app 1.8: bluebird in the top row (logo only on the 4x5). Live.
- YOUR-TURN rewritten with checked Cloudflare steps; Bot Fight Mode now
  "recommend skipping" (it would challenge the widget app, no exceptions
  possible on free); the "usage alert" step didn't exist on the free plan.
- usage.mjs: emails when yesterday used >=70% or today >=50% by 13:00 UTC,
  on the daily cron. Tested (npm run test:usage). **Not deployed yet**:
  run `pwsh -File scripts/deploy-worker.ps1`, then check the [usage] log
  line after the next 13:00 UTC cron.
- New ideas parked in TODO: favorite teams, a Sports page, every news
  category built out the same way (no betting odds).

## 2026-12-09 (late) — beaks, widget icon, admin Status and Examples

- Bluebird and hummingbird beaks got a cream outline (invisible on the dark
  tile); every icon, og-image and the docs/sharing logo sets rebuilt.
- Widget app 1.7: bluebird adaptive launcher icon. APK in assets/widget-app.
- /admin: "The site" group up top (Status, Examples, beta-only Sharing kit),
  analytics tiles underneath. Status reads today's Worker requests via the
  new /v1/admin/today (not testable locally: check it live). Security pass:
  all output escaped, route behind the JWT check, 404 preview sandboxed.
- Marketing plan moved from the canvas onto /admin (template in admin.html,
  so it stays behind Access). Settings logo picker: "Show it big" viewer.
- Canvases deleted (Mike's OK); everything is on /admin now.
- #andgc Sharing kit on /admin, beta and live: /admin/kit/ (behind Access on
  both, verified), files.json from staging, first-page pictures via
  LibreOffice (make-previews.sh). Header button jumps beta <-> live admin.
- YOUR-TURN: Bot Fight Mode, Under Attack switch, DDoS alert email, 2FA.
- Next: Mike checks the Status tile, installs widget 1.7; Product Hunt art.

## 2026-12-09 (night) — trouble notices, market ticker, limits, logos and the sharing kit

**Done (live on production unless noted):**
- News ticker can show Market prices or Market news for the watchlist, trending, most active, gainers or losers; stands still and centred when it fits.
- Trouble notices: a real 404 page ("Stop the presses!"), a notice bar for offline / daily limit (Cloudflare 1027, back at 00:00 UTC) / our service down / a posted notice in status.json, and per-card "<source> isn't picking up".
- Limits: news was already capped (8 sources a section, 20 headlines). Watchlist now holds 18 (App.WATCHLIST_MAX). Its charts are one batched Yahoo spark call: a cold Markets load with 18 stocks went from 60 API calls to 33. Board tiles cost nothing extra (shared snapshot).
- Logos: six ideas (sunrise, on-air, scoop, cardinal, bluebird, hummingbird) on the canvas claude.ai/artifact/5QaDRicZph6WS7JPYs3k29, which also holds the marketing plan. Settings > General has a logo picker (classic + the six); the top bar shows the choice on phone and desktop.
- Sharing material in docs/sharing: plain flyer, QR cards, posting request, letter, posts-and-listings; and a full set per logo (flyer with QR-with-logo and tear-offs, ten business-card QR cards, letterhead letters). Every QR code was test-scanned from the printed PDF. Beta serves it all at /admin-kit/ from the admin page; production never gets it.

**Decisions:** stay on the free Workers plan for now and watch real traffic (the exposure: one patient script could drain the 100k daily cap; Workers Paid closes it). Watchlist cap 18 (Mike's number). All six logos go in the picker, more may come; Mike still picks one main logo for the app icon. QR pieces are rectangles (business-card size).

**Main logo: the Eastern bluebird** (Mike, end of session): favicon, app icons (maskable art shrunk to fit Android's circle), social card and the default top-bar logo. The old mark is the "classic" choice.

**Next:** make Product Hunt art from the bluebird; give the Android widget app the new icon at its next release; fill names in the documents; ask for board approvals. If the admin kit should do more than view and download (change the site's logo without a deploy), that needs a small server-side settings store: design it with Mike first.

## 2026-12-09 — Markets and Settings polish, sync clarity, clean-up

**Done (all live on production):**
- Markets page, desktop: watchlist + calendar, then the three movers in one row, news full width with headlines in three columns. Phone order unchanged.
- Markets board: a group chip row beside "Indices" (My strip + every group, sliding on phones). A group with nothing on your strip shows all its markets from the snapshot (#7xbf5).
- Settings > Market strip: one toggle list in catalog order (no reorder; the strip follows catalog order), 7 a row, All / None per group. World Currencies is a full-width grid with code and name. All / None on Categories too.
- Watchlist: pins moved into cfg.stocks[i].pinned (old jas_stock_pins_v1 folded in once and removed), so they sync and back up. Default sort is now "My order": pinned first, then the Settings ↑/↓ order. Today view and phone widget list pinned first. Settings rows have a pin button.
- Sync: every sync panel says what it syncs with and when (file name/last written; last sent, received, checked; last backup file, link, load). The Settings menu shows each sync section's state (dot on desktop, word on phone). File sync in Firefox/Safari is fully switched off and looks it. Text now steers two-computer users to Sync across devices.
- Clean-up (#cq88t): App.everyWhileVisible pauses page refresh timers in hidden tabs; removed invented fallback index values; deleted rebuildable caches; monthly clean-up check in MAINTENANCE.md.

**Broke and fixed the same night:** the Weather page's 24-hour and daily forecasts showed "unavailable" on beta and live. Cause: weather.js called the new App.everyWhileVisible inside the refresh's try block, and a browser holding an hour-cached common.js from before the deploy didn't have it, so the catch blanked the tables. Fixed by a plain-timer fallback in all five callers and by scheduling outside that try. Root cause (assets cached by name, so old and new scripts mix) is a TODO.

**Decisions:** Mike wants one production deploy at the end of a round of UI work (beta along the way). The strip has no custom order any more, by his choice.

**Later the same night (all live):**
- News page: a little room around the category bar on desktop.
- Top bar: the current page is highlighted again (it compared /weather to "weather" since clean URLs); desktop shows a small gear + SETTINGS; the clock no longer overlaps the links at 1024–1366px. Phone top bar is an app bar (menu | name with time and date beneath | weather); the phone menu opens below the bar.
- Feed sweep: 477 feeds, no place left empty. Dropped Patch Jacksonville (empty feed), Richmond and Norfolk (stale), Mike's choice.
- To-do list cleared: phone page head no longer overlaps at text size Larger; deploys stamp page assets with the build id (assets/x.js?v=<build>) so old and new files can't mix; styles.css split (top bar → topbar.css, css-compare clean on 12 pages × 9 states) and common.js split (common-location.js, common-sources.js).
- New monthly check `node scripts/check-file-sizes.mjs`: fails past 1,500 lines, and holds styles.css, weather.js and settings.css at today's size.

**Next:** trim styles.css / weather.js / settings.css when next touched (lower their ceilings in check-file-sizes.mjs as they shrink). Watch the first deploys with stamped asset links.

## 2026-07-26 — Reconnected the repo to the Projects Dashboard

Picked the project back up after a gap. No code changes; this session was about
getting the folder and the dashboard telling the same story.

### What we found

- The project was already tracked as `news-pages`, but the dashboard's
  registered path was the old `C:\TEMP\Sites\news-pages` clone. Two full clones
  of the repo existed on this machine, both on `ed96a1d` and both fully pushed.
  Because sync read the *other* folder, this one never had a `TODO.md`.
- Two of the three tracked to-dos were already done — Google Search Console and
  Bing verification/sitemap were both closed out in `docs/launch-signoff.md`
  (commit `ed96a1d`, 2026-06-17). `docs/web-presence-baseline.md` still claims
  they're outstanding, but it hasn't been touched since 2026-05-30, so the
  signoff is the newer statement.
- The repo had no `README.md`, `CLAUDE.md` or `NOTES.md`, so every session
  started cold and the dashboard's CLAUDE.md snapshot was empty.

### What we did

- Made `C:\TEMP\Projects\happening-now` the canonical clone and repointed the
  dashboard registration to it.
- Marked the Search Console and Bing to-dos done; GA4 is the only one left, and
  it's explicitly optional per `web-presence-baseline.md` §4.
- Added `README.md`, `CLAUDE.md` and this file.

**Gotcha worth remembering:** repointing a project's path in `data.json` is not
enough on its own. `sync/.state.json` keeps the last-synced to-dos per project
id; if the new folder has no `TODO.md` yet, the next sync reads that as "all
items deleted locally" and wipes them from the dashboard. Clear the project's
key out of `.state.json` at the same time as the path change so the new folder
adopts the remote list instead.

## 2026-07-26 (later) — Consolidated the duplicate clones, added GA4

**Clone consolidation.** `C:\TEMP\Sites\` held second copies of AstroLAB,
MyBudget and UM_Time_Converter as well. Opposite of this project's case: there
the *Sites* copies were the newer ones (Projects was 4 and 11 commits behind),
so the Projects clones were pulled current first. Nothing was unpushed anywhere.

The real risk was gitignored files, which only existed in the Sites copies —
MyBudget's `.dev.vars` and `private/*.sql`, UM_Time's `sync-token.txt`, plus
`.claude/`/`.vscode/` settings. Those were copied into the Projects clones and
archived under `C:\TEMP\RESOURCES\Project Local Files\<Project>\`, verified
byte-identical in all three locations, then the Sites copies were deleted
(260 MB). All four projects now live under `C:\TEMP\Projects\` and the dashboard
points at them.

Still outstanding: `C:\TEMP\Sites\FlightTrack` is also a stale duplicate (the
`C:\TEMP\Projects\flighttrack` copy is 12 days newer), but FlightTrack is
registered to the *MEOOEM* laptop, so neither Windows copy is dashboard-tracked.
Left alone deliberately.

**GA4.** Installed with **Consent Mode denied by default and never granted**, so
GA4 sends cookieless pings only: no cookies, no device identifier, no banner
needed in any region, keeping the same posture as the EU-excluded Cloudflare Web
Analytics. Trade-off: returning visitors count as new each session, so
"users"/retention numbers are not meaningful — page views, referrers and
geography are.

Wired into all 7 pages, `https://www.googletagmanager.com` added to `script-src`
in `_headers` (the only restrictive CSP directive; `connect-src`/`img-src`
already allow `https:`), and `privacy.html` updated to disclose it honestly.

**Got this wrong the first time.** It was initially built as a tidy
`assets/analytics.js` that injected the tag at runtime. Hits fired correctly
(confirmed via Chrome net-log: `/g/collect` requests were going out), but GA4
reported **"tag not installed"** — Google's detection scans the *served HTML
source*, and there was nothing in the markup to find. Fixed by moving Google's
standard snippet inline into `<head>` on each page, consent lines still ahead of
`config`. Bonus: it now fires earlier than a deferred end-of-body script.

**Local news coverage: now all 50 states + DC.** Went from 15 states / 53 cities
/ 172 feeds to **51 blocks / 90 cities / 250 feeds**. Every added feed was
verified through the Worker proxy first, per `_meta.howToAdd` — several
plausible candidates failed and were dropped rather than shipped.

Useful pattern knowledge from the sweep, now recorded in `CLAUDE.md`: Nexstar
(`/feed/`), Scripps (`/news.rss`), TownNews (`/search/?f=rss…`), Arc
(`/arc/outboundfeeds/rss/`) and the States Newsroom nonprofits (`/feed/`) all
work through the proxy. **Gannett (`/rss/`) and Gray (`/arcio/rss/`) reliably
do not** — every candidate from those two families returned zero items.
Statewide coverage leans on the States Newsroom nonprofits, which are the same
shape as the Bridge Michigan entry that was already there.

Verified in a real browser that `getStationsForGeo` resolves the new cities
(including `St. Louis, Missouri` → `MO`/`st. louis`), that Detroit still returns
its original 6 feeds, and that the haversine nearest-city fallback now spans the
new data (Omaha → Des Moines, Sioux Falls).

**Coverage list on sources.html.** New "Local News Coverage" section, generated
from the JSON by `scripts/update-coverage.mjs` (`npm run coverage`) into a
marker-delimited block, so the public list can't drift from the data. It writes
into the committed HTML rather than rendering client-side, so crawlers see the
city names — this page is the natural organic hook for "&lt;city&gt; local news".
Checked at 390px and desktop.

## 2026-07-26 (later still) — Source search: address lookup + Reddit keyword

Removed the duplicate `Crosscut` entry from WA statewide (same outlet as Cascade
PBS since the rename; both URLs served identical content, and the URL-based
dedupe couldn't catch it). 249 feeds now.

**The find of the day:** Reddit's JSON API is still 403 for anonymous and
Worker-origin requests — the thing that killed live discovery in `fdbf508`. But
the **`.rss` variants of the same searches are not blocked**.
`subreddits/search.rss?q=detroit` returns a clean Atom feed of 25 matching
subreddits through our proxy. So keyword discovery is back, without an API key.

Built `assets/source-search.js` (new module rather than growing common.js, which
is already ~3,700 lines). The custom row on both the Local and Across Your State
cards now takes three kinds of input behind one box:

- a **pasted RSS URL** — added directly, as before
- a **place**: city, ZIP, or full street address. Open-Meteo's geocoder handles
  city-level; it returns nothing for street addresses, so there's a Nominatim
  fallback (already a dependency for reverse geocoding, so nothing new).
- a **keyword** — searches Reddit and lists matching communities

The button relabels itself Add/Search based on what's typed. Providers are
declared in a `PROVIDERS` array and run in parallel, each catching its own
errors — verified that with Reddit down (404 locally) the place results still
come back. Adding a third backend later is one array entry, which is the
"more robust search later" hook.

**Bug caught while testing:** the first cut used
`getStationsForGeo(...).length > 0` to decide whether a place was covered. That
always returns true inside a covered state, because statewide entries are folded
into every city's list — so "Ann Arbor, MI" came back with four *Michigan
statewide* feeds labelled as though they were Ann Arbor's, and the nearest-city
fallback was unreachable dead code. `hasCitySources()` exists for exactly this
distinction and its comment says so. Now Ann Arbor correctly offers Jackson
(33 mi) and Detroit (36 mi), with statewide feeds listed separately and
labelled honestly.

**Hardened the Reddit result filter** (same day, after review). The first cut was
a thin denylist over name + title only, and it leaked: `r/DetroitButts`,
`r/PhoenixNsa` ("no strings attached") and `r/Repsneakers` all reached results.

Checked whether Reddit could do the work for us — it can't. The Atom search
output carries no `over_18` marker, and `include_over_18=off` is silently
ignored on the `.rss` endpoint (identical result sets with and without it). So
the filter is entirely client-side.

The interesting bit is the camelCase problem. Sub names are glued together
(`DetroitButts`), which forces substring matching — but naive substrings destroy
real place names: an unanchored `butts?` was blocking **Butte, MT**, and
`cum`/`anal`/`dick` would have taken out Cumberland, Analy and Dickinson ND.
Fix is to split camelCase into words *first*, then anchor every pattern on `\b`.
That gets both: `DetroitButts` blocked, `Butte` kept. Nice side effect —
`PhoenixNsa` splits to "phoenix nsa" and is blocked, while `NSAoversight` doesn't
split and survives, so a legitimate security-agency feed isn't collateral.

Also added a positive relevance requirement (names the query, or reads like a
news/civic outlet), which drops r/Pizza and r/nba from a "detroit" search on its
own. Off-topic-but-harmless matches are ranked below news ones rather than
dropped.

Tested against live results for detroit / chicago / phoenix / ann arbor plus a
false-positive suite of real place names: 19/19 junk blocked, no real place lost.

## 2026-07-26 (evening) — Feed audit, backfill, and a health checker

Asked whether the curated list had ever been held to the same criteria as the
new Reddit filter. It hadn't — the filter only ever applied to search results.
Audited it properly.

**Editorial fit: fine.** All 69 curated subreddits are general city/state
community subs; no food, hobby, sports-only or personals. Earlier curation
holds up. Gap found: only the original 15 states have subreddits at all, so the
36 states added today offer no Reddit communities. On the to-do list.

**Feed health: not fine.** 33 of 249 (13%) were dead — verified when added, and
rotted since. Failures were family-wide, not random:

| Family | URL shape | Dead |
| --- | --- | --- |
| Tegna | `/feeds/syndication/rss/news/local` | 20/20 |
| Hearst | `/topstories-rss` | 8/8 |

Both now join Gannett (`/rss/`) and Gray (`/arcio/rss/`). **Four cities had no
working feed at all** — Atlanta, Greensboro, Spokane, Victorville — and nothing
surfaced that; the page just showed less.

**Backfill: 230 → 267 feeds**, single-source cities 45 → 32. The deeper problem
was that the list was almost entirely TV + daily papers, so a platform outage
took out whole cities at once. Added source types with different owners:

- **Patch** (31 cities) — hyperlocal, and the URL is derivable from the
  `(state, city)` pair already stored, so it scales without hand-picking. New
  `community` entry type.
- Public radio (WPLN, Colorado Public Radio), nonprofit newsrooms (Denverite,
  Austin Monitor), alt-weeklies (Chicago Reader, Cleveland Scene).

Caution learned: public radio can't be assumed. NPR members on the Grove
platform (KJZZ, WUWM, OPB, Boise State) return nothing through the proxy while
the WordPress ones (WPLN, CPR) are fine — check station by station.

**`scripts/check-feeds.mjs`** (`npm run check-feeds`) makes this repeatable.
Exits non-zero on any dead feed and shouts if a place is left with none. Reports
rather than edits, on purpose. Currently 267/267 alive.

**Curation automator.** Two pieces, both report-only:

- `npm run curate` (`scripts/curate-report.mjs`) — local, no subrequest limits.
  Health-checks everything, then for each *dead* feed re-reads that outlet's
  homepage `<link rel=alternate>` tags looking for one that still works. That's
  the direct answer to the Tegna/Hearst rot: when a publisher moves its feed,
  the old URL dies but the new one is advertised in the `<head>`. Also probes
  Patch coverage for the 59 cities that don't have it.
- Worker cron — same sweep in the cloud, emailing the digest to
  `hn-station@protonmail.com`. Workers cap subrequests per invocation (50 free)
  against ~270 feeds, so it checks 40 per daily firing and parks the cursor in
  the existing KV namespace. The sweep wraps about weekly, which paces the
  email for free.

Neither edits the JSON. Adding a source to a public news site is an editorial
act; an automated check can't judge whether an outlet is reputable.

**Zone-safety note.** `happening-now.net` is shared: `flights.happening-now.net`
is FlightTrack (its own `server.js` on another machine, never calls `/v1/*`),
and AstroLAB is entirely separate. Worker routes match the apex only, so
subdomains are unaffected. The one real hazard was mine: `cloudflare:email` was
initially a top-level import, and a module that throws at *import* time takes
the whole Worker down — including `/v1/rss`, `/v1/stocks` and `/v1/artemis`.
Moved it to a lazy import inside the send path. A weekly nice-to-have must not
be able to break the endpoints the site runs on.

Not deployed yet — needs Email Routing enabled on the zone and the destination
address verified. `wrangler deploy --dry-run` builds clean and resolves the
binding.

## 2026-07-26 (late) — Subreddits everywhere, docs refreshed, and a tooling bug

**Reddit communities for all 51 states.** They'd only ever existed for the
original 15, so the 36 states added earlier today offered none. Added 70
verified subs — statewide for every state plus DC, and a city sub for 34 of the
new cities. 139 total, all resolving, none tripping the source-search filter.

The ambiguous names needed real checking rather than guessing: `r/Charleston`
turns out to be **Charleston, SC** (so WV gets `Charleston_WV`), `r/burlington`
is **Burlington, Vermont**, and `PortlandME`/`JacksonMS` keep Oregon's
`r/Portland` and Michigan's `r/JacksonMI` distinct. Each confirmed by reading
the feed's own title.

**Tooling bug worth remembering.** The scratch probe used for the big sweeps
counted only RSS `<item>` and ignored Atom `<entry>` — and used `grep -c`,
which counts *lines*, against feeds that arrive on a single line. It surfaced
when all 36 statewide subreddits came back "dead" at once; Reddit serves Atom,
so every one was a false negative.

Re-checked all 33 feeds the earlier audit removed with a corrected counter:
**32 were genuinely dead, but Chicago Sun-Times was a false negative** (returns
55 items — likely a timeout during the sweep). Restored. `check-feeds.mjs`, the
tool that actually ships, counted both element types correctly the whole time
and still reports 268/268 alive.

Lesson: when a whole category fails at once, suspect the instrument.

**Docs.** `ops-monitoring-checklist.md`, `rollback-runbook.md` and
`web-presence-baseline.md` all listed `.html` URLs that have 301'd to
extensionless since `22613e4` — a 301 reads as a fault in a health check.
Baseline §4 now documents the GA4 install as built (Consent Mode denied, why
the tag must stay inline, what the data can and can't tell you) rather than as
a hypothetical. The weekly curation digest is now part of the ops routine.

## 2026-07-26 (night) — News categories: user-selectable topic tabs

Turn on subjects in Settings; each becomes a tab on the news page beside the
four geographic ones, backed by curated verified feeds in
`data/topic-sources.json`. Seven topics, 49 feeds: Science & Space (11), Music
(8), Building & Vibe Coding (7), Human Interest (6), Technology (6), Comics (6),
Health (5).

Additive by design — `cfg.topics` defaults to empty, so nothing changes for
anyone who doesn't opt in, and the geographic tabs keep their positions. Topics
append in *file* order rather than toggle order, so the tab bar doesn't
reshuffle underneath you. Unknown ids in saved config are dropped on read, so a
config outliving a renamed topic still works.

Scope clicks are now **delegated** from the bar rather than bound per button —
the topic tabs are injected asynchronously (they depend on saved config), and
delegation means they need no re-wiring. Settings fires `hn:topicschange` so an
open news page rebuilds its tabs live.

**Comics: the syndicated strips aren't possible.** GoComics (Peanuts, Garfield,
Calvin & Hobbes) and Comics Kingdom (Blondie, Beetle Bailey) have both withdrawn
public RSS — two URL patterns each, both dead. Local newspaper comics come from
those same syndicates, so "local comics" is out too. Independent webcomics do
publish feeds.

**Copyright is encoded as data, not a code special-case.** Headline + link is
ordinary RSS use everywhere. Rendering a comic's *image* is republishing, so an
entry displays as an image only with `"embed": true`, which requires a licence
recorded in `"license"`. Only **xkcd** qualifies — CC BY-NC 2.5, verified on
xkcd.com/license.html rather than from memory; this site is non-commercial and
attributes its sources, which is what that licence asks. Everything else is
flagged all-rights-reserved. Its feed carries the image *and* the alt-text.

`check-feeds` now sweeps this file alongside `local-stations.json` — a quiet
Science tab should report itself like a quiet city does. 352/352 alive.

**Third tooling bug of the day**, same family as the other two: the ad-hoc probe
used `xargs`, and "Simon Willison's Weblog" contains an apostrophe —
`xargs: unmatched single quote` silently dropped 18 entries, which looked like
18 dead feeds. They'd never been tested. Re-ran serially with a plain
`while read` loop: 0 dead. Nature was the one genuine casualty (answered once,
then failed three consecutive serial retries) — replaced with Science News and
Scientific American.

**xkcd renders inline.** Sources flagged `embed:true` show their image; the
`<img title>` becomes a visible caption rather than a hover attribute, because
on most webcomics that text is the punchline and hover doesn't exist on a phone.
Attribution renders inside the figure since the licence requires it. Also
`referrerPolicy=no-referrer` so a reader's page isn't leaked to the image host,
and `max-width:100%` because strips are wider than a phone.

Verified against the real feed: 34 items across the Comics tab, **4 with images
— all xkcd**. The other 30, from the five all-rights-reserved comics, stay
text-only. That count is the licence gate working.

Caught a truncation bug while testing: pulling the title attribute with
`[^"']` stops at the first apostrophe inside a double-quoted value, so
"...smoke detector incident wasn't enough" arrived as "...incident wasn". Now
captures the opening quote and matches to its pair.

Worth keeping: `scratchpad/devserve.py` serves the repo but forwards `/v1/*` to
the production Worker. Without it a local page renders every feed empty, because
the RSS proxy is a Worker route that a static server knows nothing about — which
is why the first Comics screenshot showed "No articles available" everywhere.

### The sync file bug that real use found (and it cost a backup)

Shipped, then tested by hand, and the first session with it destroyed a backup.
Worth writing down because the mistake looks reasonable in code review.

`choose()` used **`showSaveFilePicker`** and wrote the current config the moment
a file was picked. That's fine for "name me a new file". It is catastrophic for
"reconnect me to my existing backup", which is the same gesture through the same
dialog. Chain of events: Stop syncing (which forgets the handle by design, but
the panel then read "Not set up", which looks broken) -> Reset to defaults ->
re-pick the backup file to reconnect -> defaults written straight over it. The
only route back from Stop was the destructive one.

Recovered from an unrelated Export JSON sitting in Downloads from the night
before. That was luck, not design.

Three fixes:

- **Choosing a file no longer writes by itself.** It connects, peeks at the
  file, and asks before overwriting anything that already parses as settings.
  Decline and it stays connected but **paused**, so a background auto-write
  can't quietly finish the job a second later.
- **"Use existing file…"** is a separate button on `showOpenFilePicker`, which
  reads and cannot write. It connects paused and offers to load the file. That
  is what reconnecting to a backup actually means, and it's now also the
  recovery tool.
- **Stop syncing** confirms, and says the file is kept. The disconnected status
  explains both buttons instead of claiming nothing is set up.

The general lesson: a Save-as picker is a *write* gesture. If the same button
is also the only way back to an existing file, the destructive path is the
default path.

### Next up

- **Not deployed yet.** GA4 collects nothing until `scripts/deploy-prod.ps1`
  runs. That needs `npm install` in this clone first, or the deploy silently
  ships unminified assets (the stage script only warns).
- `docs/web-presence-baseline.md` line 14 is stale (says GSC/Bing still need
  setup) and §4 still describes GA4 as hypothetical; worth a refresh.
- `docs/ops-monitoring-checklist.md` checks `/weather.html`-style URLs that now
  301 to extensionless ones.

## 2026-07-26 (very late) — Collapsible news settings, picker dedupe, sync-to-file

Three things, all in Settings.

### News tab sections collapse, and start collapsed

The `.collapsibleSection` markup was already there on every settings section,
but the feature was inert: the JS only toggled when the click landed on
`.collapsibleArrowHit`, and CSS set that to `display:none` — plus nothing ever
hid a body that lost the `expanded` class. So the classes were decorative.

Now the **News tab only** really collapses: the whole header is the hit target,
the arrow shows and rotates, and `:not(.expanded)` bodies are hidden. The other
tabs are untouched — their headers stay plain labels, which is why the CSS is
scoped with `.settingsTabContent[data-tab="news"]`. Default state is collapsed,
expressed by *removing* `expanded` from the markup rather than in JS, so there
is one source of truth. Nothing is remembered between visits: every open starts
collapsed, which is what was asked for.

The "i" tips toggle inside the National header lives *inside* the section body,
so opening it now also opens the section — otherwise it reads as a dead button.

### Pickers no longer offer sources you already have

- **Local / State search results** show a greyed "Added" tag instead of an Add
  button that would only report "already saved".
- **The local/regional picker overlay** tags matching rows `ADDED` and starts
  them checked. Feeds are compared on a trailing-slash- and case-insensitive
  key, because the same feed arrives as `.../detroit` and `.../detroit/` from
  different catalogues.
- The National/International discovery modal already did this ("Already Added").

**The bug found while doing it:** that picker's Save *replaces* the whole scope
list, and it never showed what was already saved. Re-opening it and saving
silently dropped any custom RSS URL you'd pasted, and any outlet from a city you
no longer resolve to. Saved sources the picker can't re-offer are now carried
into the custom list, so they survive Save by default and can still be removed
with the × there.

### Sync to a file (Settings → System)

New `assets/settings-sync.js`. Pick a file once; it's written immediately, then
rewritten (debounced ~1.2s) on every config change. Two toggles: **auto-sync on
change** and **auto-restore after a clear**. Manual **Sync now** / **Restore from
file** / **Stop syncing** alongside.

Design notes worth keeping:

- Uses the **File System Access API**. Chromium only — Firefox and every browser
  on iOS have no `showSaveFilePicker`, so the panel says so and points at the
  existing Export/Import JSON box rather than pretending.
- The handle lives in **IndexedDB** (localStorage holds strings only). Clearing
  all site data takes the handle with it; the file survives but must be re-picked
  by hand. That's the permission model, not a bug.
- **Permission needs a click.** A background save can only write if permission is
  already granted, so `autoWrite` never calls `requestPermission` — it renders a
  "Reconnect needed" state instead.
- Prefs live in their **own** localStorage key (`hn_sync_prefs_v1`), not in the
  config. They're specific to this browser, and keeping them out of the config
  means Settings' own Save can't clobber them and they never travel in an export.
- `saveConfig` now fires **`hn:config-saved`** on every write, including from
  inside common.js (the pickers call the module-local function, so wrapping
  `window.App.saveConfig` would have missed them). Reset fires
  **`hn:config-reset`**.
- **A reset pauses syncing** rather than writing defaults over your backup. The
  reset event only *stages* the change (settings.js writes nothing until Save),
  so the flag is consumed by the next save — reset-then-navigate-away doesn't
  pause anything falsely.

Loaded on all four pages so a change made in the news-page picker syncs too.

### Categories moved to the top, laid out horizontally

News Categories now leads the News tab — it's the cheapest way to change what
the news page shows (one click per tab, no picker step), so it goes first. The
chips changed from a 1/2-column grid of full-width rows to a wrapping flex row
that sizes each chip to its label: 7 categories now take 2 rows on a desktop
instead of 4. On a phone the long titles ("Human Interest & Culture") still mean
mostly one per row — the width is the title, not the padding.

### Testing note

Headless Chrome on Windows **can't be made narrower than ~500 CSS px** with
`--window-size` — it clamps, and the screenshot is then a 390px crop of a 504px
layout, which reads as "the page overflows on a phone" when it doesn't. Drive
`Emulation.setDeviceMetricsOverride` over CDP instead for a true 390px viewport.
And a plain `Page.navigate` reuses memory-cached scripts, so edits to
`assets/*.js` silently aren't under test — `Page.reload {ignoreCache:true}` plus
`Network.setBypassServiceWorker` is what actually loads what you just wrote.

### Next up

- **Not deployed.** All of the above is local only.
- The file-picker/write path is the one thing not verified end-to-end — an OS
  dialog can't be driven headlessly. Worth one manual click-through in Chrome:
  choose a file, change a setting, confirm the file's mtime moves.
- Firefox/iOS get no sync. If that matters, the fallback would be a periodic
  download of the JSON, which is a different (and worse) thing.

## 2026-08-24 — "Missing" history explained, and a stray file pulled off the site

Session started with the project refusing to open from the recents list, and a
worry that a lot of past conversation had been lost. Nothing was lost.

### The history was always fine

All six transcripts sit under `~/.claude/projects/c--TEMP-Projects-happening-now/`
(~33 MB): five past conversations plus this one, every line valid JSON, clean
terminating records, normal file attributes. Two things looked like smoking guns
and weren't — no session has a `summary` record, and the trust flag is `false`
everywhere, but that's true of *every* project on this machine. Worth checking a
second project before calling either one a fault.

### The real cause: two VS Code workspace identities

The same folder was open under two different identities, each with its own
storage:

- `2553b4c7…` → `folder: c:/TEMP/Projects/happening-now`
- `bfe69d71…` → `workspace: …/assets/news-pages.code-workspace`

All the earlier work ran under the `.code-workspace` one; opening the plain
folder gets the other, so the editor-side recents look empty. Claude Code keys
its own history by *folder path*, so `/resume` lists everything either way —
that's the reliable way back in.

### The stray file

Chasing that turned up `assets/news-pages.code-workspace`, and `assets/` is
copied wholesale into the deploy bundle — so an editor config file was being
served at `happening-now.net/assets/news-pages.code-workspace` (HTTP 200).
Harmless content, but public, and it leaked the old project name.

Moved it to the repo root as `happening-now.code-workspace`. Root-level files
ship only if named in the stage script's allow-list and this one isn't, so the
move *is* the fix — confirmed by running a real stage and finding zero
`.code-workspace` files in the bundle.

Two commits, because the first was wrong: `git mv` staged the rename with the
file's original contents, and the later content edit was never re-added. So
`4d5da86` shipped the file at the root still saying `"path": ".."` — which from
`assets/` meant the project root, but from the root means `C:\TEMP\Projects`.
Opening it would have loaded the whole projects folder. Fixed in `232b139`.

### Next up

- **Not deployed.** The deploy was blocked by the permission classifier, so
  production still serves the old path. `pwsh -File scripts/deploy-prod.ps1`
  finishes it; `.deploy-public/` is wiped each stage, so the file just drops
  out of the new manifest.
- The old recents entry now points at a file that doesn't exist — remove it and
  open the root `happening-now.code-workspace` once to make a fresh one.

## 2026-09-18 — The feed digest was crying wolf; ops reminders added

A digest email arrived listing 21 unusable feeds. **All 21 were fine.** The
whole session came out of running that down.

### What the 21 rows actually were

- **18 false alarms.** Every one healthy, verified four ways: through
  `/v1/rss/raw` with `nostale=1`, with a unique `_hn` on the target to defeat
  the 120s edge cache and force a cold publisher hit, direct from a real
  Cloudflare Worker IP, and with the *old* `happening-now-curator/1.0` UA.
  NBC Chicago 52 items, InForum 77, every TownNews paper 10.
- **3 ghosts.** Sky & Telescope, Atlanta Civic Circle and TribLive's old
  `/rss/` URL were all fixed on 2026-09-12 in `a209b0a`. The digest kept
  reporting them for days after.

A dead end worth recording: the obvious theory was per-origin rate limiting,
since the catalog holds exactly 9 NBC `?rss=y` O&Os and 8 TownNews search
feeds and the digest flagged **all 9 and all 8**. It's wrong. Replaying the
verify phase back-to-back from a real Worker IP (`wrangler dev --remote` as a
throwaway scratch worker) returned 200 for all 21 at `gap=0`. The old curator
UA also returns 200 today. The failures are intermittent and were not
reproducible by any client shape — so the fixes below target the certain bugs
rather than the unproven mechanism.

### What we changed

- **`verify` now asks a different question from `scan`.** It was re-probing
  the publisher the same way a day later, which *confirms* a WAF rule instead
  of clearing it. It now goes through `/v1/rss/raw?...&nostale=1` — the site's
  own path, the same arbiter `check-feeds.mjs` uses. A row must fail a direct
  probe **and** fail through the site, on two different days.
- **Findings are pruned to the live catalog** each scan firing. A sweep spans
  ~10 daily firings, so feeds fixed mid-sweep were still being emailed.
- Replayed against the 21 rows: 3 dropped as unlisted, 18 cleared, **digest
  reports zero**.
- **`nostale=1` is not a cold fetch** and the comment in `check-feeds.mjs`
  implied it was. `cf: { cacheEverything: true, cacheTtl: 120 }` sits under it.
  Too short to hide a dead feed, but documented now, along with the `_hn` trick.

### Feeds

Running the arbiter caught the *opposite* failure — real breakage the digest
never reported. `jazztimes.com/feed/` 502s while `www.jazztimes.com/feed/`
works; fixed the host, source kept. Catalog is **408/409**, no place serving
nothing. Patch Jacksonville is the one dead entry, left deliberately — dropping
a source is editorial and Jacksonville has two working feeds without it.

### AstroLAB residue removed

`/v1/artemis/updates` was live in the Worker and **called by nothing** —
removed with its six helpers and four constants (116 lines). Dropped the stale
"astronomy" copy from `index.html`, `manifest.json` and `sources.html`. Both
orphaned KV keys deleted: `public:artemis-updates:v1` and
`public:markets-snapshot:v1` (only `v2` is referenced in code).

### Ops reminders (closed the last open to-do)

`reminders.mjs` covers the two things here that fail *silently*: the
weekly/monthly/quarterly check-ins backed only by a `.ics` nobody may have
imported, and `security.txt`'s RFC 9116 expiry. It **rides on the existing
daily curation cron** rather than adding a second scheduled task that could
quietly stop firing — separate `waitUntil`, own `catch`, so neither job can
take the other down. `mailer.mjs` is a small extraction so the digest and the
reminders share one sender and one lazy `cloudflare:email` import.

`npm run test:reminders` forces every branch to fire — 27 checks. That's the
point of it: a reminder that only ever says "nothing due" is indistinguishable
from a broken one, which is precisely the failure this session spent its time
on, just from the other direction.

### Next up

- **Not deployed.** The Worker changes are inert until
  `pwsh -File scripts/deploy-prod.ps1` runs. Until then the cron keeps using
  the old logic.
- `wrangler kv key list` trips the permission classifier as a false positive
  (it's read-only). Verify keys with `kv key get` instead, or add a rule.
- A digest row is still a **lead, not a verdict**. Re-probe by hand before
  editing the catalog.


## 2026-10-09 — Search Console "Page with redirect" + tile units

- GSC flagged 4 URLs (`http://` root, `/index.html` on http and https,
  `/terms.html`). All are correct 301s to the canonical paths; sitemap,
  canonicals and page links were already clean, so it's old URLs Google keeps
  re-crawling. No action needed beyond waiting. `http://…/index.html` takes two
  hops (http→https is a Cloudflare setting, not in this repo).
- Fixed the last internal `index.html` links (logo click in `topbar.js`,
  desktop shortcut in `settings.js`). `sw.js` still precaches `/index.html`,
  `/weather.html` etc. — left alone, needs a careful SW test.
- Markets board tiles now show their unit (`TILE_UNITS` + `tileUnit()` in
  `stocks.js`, `.indexUnit` in `styles.css`). Grains/softs/livestock are US
  cents (Yahoo currency `USX`), shown as `¢ / bushel` etc. A new catalog key
  falls back to "index pts" — add a `TILE_UNITS` line for new commodities.
- Everything deployed. Next: units on other non-market prices if wanted
  (watchlist already uses `$`).

## 2026-10-18/19 — Analytics, smoother pages, and a shared analytics project

All deployed to production and pushed.

- **Anonymous usage counts** (`assets/usage.js` → `/v1/usage`, `usage.mjs`):
  page/tab moves, button taps, source hostname of clicked headlines, time on
  screen as ranges, countries. Counts only, no ID.
- **Daily visitor hash** (`visitors.mjs`, owner's decision): unique visitors,
  journeys and visit length, linked for one UTC day only via a random salt in
  D1 that is deleted daily. Privacy policy rewritten to say so.
- **/admin**: Usage view (Visitors / Movement / Sources / Buttons / Time on
  page / Countries) and a Cloudflare view (Web Analytics + zone traffic via
  GraphQL in one request, `CF_ANALYTICS_TOKEN` secret). Views live in
  `assets/admin-analytics.js`; desktop layout is a two-column panel grid.
- **No more jumping**: Stocks and News hold space until first render, then
  release (CLS 0.15–0.24 → ~0). News/Weather ticker and category bar pinned
  under the top bar; categories centred, one swipeable row on phones.
- Housekeeping: stale TODOs closed; the old feedburner Reuters URL now serves
  flipso.com spam (already swapped out).
- **New project `site-analytics`** (private GitHub repo) generalises this for
  all ~10 sites; it holds a frozen copy of the analytics code and a handoff in
  its NOTES.md. happening-now keeps its own copy until that is proven.

**Pick up next:** watch /admin → Usage → Visitors fill in over a few days, and
check that Cloudflare's "layout jumping" score drops from 0.13. Then work in
the site-analytics workspace (site list + collector address first).

## 2026-10-21 — Cleared the last two to-dos

No code changes.

- **Analytics to-do closed**: it was already built (usage counts, daily visitor
  hash, /admin panels, privacy policy). Per-visitor *setup* (which sources and
  settings someone picked) is deliberately not sent, because a whole setup is
  close to a fingerprint. Open a new to-do if "which sources are popular" is
  ever wanted.
- **"Free articles each month" group declined**: metered outlets (BBC, CS
  Monitor) stay out. Readers would hit the meter within days and flood the ⚑
  "paywalled" reports. Recorded in CLAUDE.md so it isn't re-proposed.

**Pick up next:** same as before — check /admin → Usage → Visitors and the
Cloudflare layout-shift score after a few days of real traffic.

## 2026-11-14/15 — Today view, Android widget app, smoother swipes

All live and pushed (last commit of the session is on main).

- **Today view** at `/widget?w=all` (manifest shortcut "Today"): compact
  weather, headlines with the news page's category chips (tap or swipe),
  markets board + watchlist. The chosen category is `cfg.newsScope`, shared
  with the news page. Headlines are newest-first, not interleaved.
- **`assets/top-feeds.js`**: the ticker's per-category feed picker and the
  list of news tabs, shared by news.js, the Today view and widget-link.js.
- **Android widget app** (`android-widget/`, its own README): Kotlin, no
  libraries (RemoteViews + TextClock + JobScheduler; Glance and WorkManager
  were proposed, then dropped as unnecessary). Three sizes. Full-page layout:
  clock left / date right, weather panel (icon beside the temperature), news
  panel with a category strip (neighbours fade at the edges; widgets cannot
  detect swipes, so taps), headlines spread evenly and counted by height,
  watchlist panel, settings gear + refresh in the footer. Design source:
  `docs/android-widget-mockup/`, canvas at
  https://claude.ai/artifact/GKNDbwSbkvaPGWcswsFiey
- **Pre-cache:** each refresh fetches the two neighbouring categories, and
  every category on unmetered networks.
- **Settings handoff:** the app cannot read site storage. It opens
  `/widget?w=all&send=<scheme>&k=<code>`; `assets/widget-link.js` pairs
  (`hn_widget_link_v1`) and from then on shows an "Update phone widget" bar
  whenever settings differ from what was last sent. A link carrying the
  pairing code is applied without asking; any other link asks first.
- **Gotcha that bit:** Mike's phone defaults to **Firefox**, so the first
  settings send came from a browser with no settings (site defaults, no
  location). `Site.kt` now opens site pages in the installed WebAPK. His home
  screen is **Smart Launcher**; the margin around widgets is the launcher's.
- **Smoother swipes (to-do closed):** cards follow the finger with an edge
  label naming the next category; switches read the 5-minute feed cache;
  neighbours pre-load. Root causes found: `render(true)` both forced the
  redraw and skipped the cache, and forced-fresh downloads were never cached
  at all (`fetchRssItems` only stored when `useCache` was true).
- **Environment:** the Bash tool fails on long inline scripts containing
  apostrophes ("unexpected EOF"); write the script to a file and run it. Port
  8080 was held by a stray `python -m http.server`; testing used 8091 with a
  web-security-off headless Chrome.

**Not done:** the medium and small widgets have not been seen on screen with
real data; tapping the widget's category name opens the news page on its own
last tab, not the widget's; the phone runs the debug ("beta") build and there
is no release signing key yet; pairing on the phone was confirmed by Mike but
not read back over USB.

**Pick up next:** decide the store question (open to-do); if the widget is
only for Mike, make a signed release build and back up the key.

## 2026-11-15 — Android widget launched at /android

Version 1.0 (build 3) is public: happening-now.net/android, a signed 138 KB
APK downloaded from the site, no store.

- **Decision:** no Play Store. A direct download suits it, because anyone who
  finds it is already a site user. Notifications were left out on purpose:
  they need an always-on server and would end "collects nothing".
- **Built before launch** (after a look at Chronus, the weather-widget apps
  and Google's widget quality tiers): line weather icons, the site's light and
  dark themes following the phone, picker previews, staleness shown honestly,
  scrolling headlines from every source in a category (Android 12+; older
  phones keep the fixed list), setup inside the app (`Catalog.kt`, from the
  site's public `data/*.json`), site name in the top row, a deliberate tap
  map, collapsible watchlist and forecast, a weather-alert banner, four
  options, a contrast pass.
- **Site side:** `/android` page, a section in Settings > System, a one-time
  announcement card (Android, unpaired), an "Update phone widget" bar after
  pairing. `$unreleased` in `stage-public-assets.ps1` is how it was held back
  from production until launch; it is empty now and there for next time.
- **Releasing:** bump `versionCode`, `pwsh -File scripts/release-widget.ps1`,
  check on a phone, commit, deploy. Installed copies read `version.json` daily.
- **Testing trick worth keeping:** `emulator -avd spike -no-window`, then
  `adb -s emulator-5554` plus `uiautomator dump` to find and tap controls.
  That is how in-app setup, the light theme and the two smaller sizes were
  checked without taking over Mike's phone.
- **Mistake to remember:** a deploy-prod that would have published the
  held-back page was (rightly) blocked. The fix was the `$unreleased` gate,
  not a retry.

**Not verified:** the real download-and-install flow from Chrome on a phone
(the app reached Mike's phone over USB); the alert banner drawn with a live
alert; TalkBack and large-text; any phone other than a Pixel 8 Pro and the
Android 16 emulator; sideloading in the four countries where Google's
developer verification is already enforced.

**Pick up next:** Mike backs up the signing key (YOUR-TURN). Then watch for
the first real-world reports, and register as a verified Android developer
before the 2027 worldwide rollout.

## 2026-11-15/16 — Backup and transfer live; sync code built; About page

**Live in production**

- **Backup & Transfer** (`assets/settings-backup.js`, Settings > System):
  Save backup file, Load backup file, and a transfer link
  (`/settings#import=...`, deflate + base64url, about 2,200 characters).
  Works in every browser. The JSON paste box and its two buttons were removed.
  Why: Firefox has no API for writing back to a picked file and Mozilla has
  said it will not add one, so "Sync to a File" can never work there.
- The first `<script>` in `settings.html` lifts `#import=` (and `#sync=`) out
  of the address before the analytics tags run. Keep it first.

**Built, tested, on beta, NOT in production ("ready to push")**

- **Sync by sync code** (`assets/cloud-sync.js`, `cloudflare-sync-worker/src/sync.mjs`,
  D1 table `sync`). End-to-end encrypted: the browser derives id, auth and an
  AES-256-GCM key from a random 160-bit code; the Worker stores ciphertext
  only. Everything is in `docs/cloud-sync.md`, including the privacy-policy
  wording and the five launch steps. Beta has the table; production does not.
- **About page** (`/about`) with "What's new" and a how-to for every feature,
  linked from every footer.
- **What's-new card** (`assets/whats-new.js`): replaces the widget-only
  announcement. At most one card a day, newest first, none for a brand-new
  visitor.
- Reading width capped at 860px on the About and Android pages.

**What a production deploy would do right now:** ship the About page, the
footer links, the what's-new card (it would announce backup/transfer, and the
widget on Android) and the `/v1/sync` route, which answers 503 because the
production table does not exist. It would NOT ship the sync script, the
Settings sync section or any sync wording: `assets/cloud-sync.js` is in
`$unreleased`, and the staging step now also cuts HTML between
`<!-- unreleased: path -->` markers.

**How sync was tested** (nothing touched production): `npm run test:sync`
(41 checks against a stand-in D1), the real SQL against a local D1, and two
persistent Chrome profiles driven through a local `wrangler dev` Worker:
start, join by link, join by typed code, change either side, tab switch (not
sent), reset then restore, reset then keep, stop, delete, deleted elsewhere,
server unreachable then recovered, unknown code, malformed code. The test rig
is in the session scratchpad, not the repo.

**Lessons**

- A test rig that kills the browser loses storage not yet flushed, so a
  "device" forgets it was syncing. Close with CDP `Browser.close`.
- Persistent test profiles serve stale assets: `Network.setCacheDisabled`.
- A page that calls `confirm()` hangs a CDP session that has `Page.enable`
  but no dialog handler. That hang looked like an infinite reload loop.
- Hiding unreleased text is not the same as not shipping it; cut it at
  staging.
- A production deploy that would have removed a feature (the JSON box) was
  blocked until Mike said yes. Ask first for anything that takes something
  away from live users.

**Not verified:** sync, backup and transfer in real Firefox or Safari; sync
across two real devices; the beta deployment itself (behind Access, so it
could not be opened from here).

**Open to-dos Mike added, not started:** a scrolling news ticker question;
opening news items inside the widget; the weather map pop-up that cannot be
closed and the missing recentre pin; a full site analysis after the rest.

**Pick up next:** Mike reviews the privacy wording in `docs/cloud-sync.md`
and tries sync on beta in Firefox and on his phone; then launch C (five
steps) and deploy production. Then the weather-map bug, which is the only
open item that is a defect rather than an idea.

## 2026-11-18 — Sync launched, Economic Calendar, price charts, widget 1.4

Shipped to production today:

- **Settings sync** (privacy wording approved by Mike; he tried it, "worked nicely").
- **Economic Calendar** from BEA's iCalendar and the Fed's FOMC page. BLS is left
  out because it refuses honest clients and we don't disguise the User-Agent.
- **Data Sources page** reworded to say truthfully how feeds are fetched.
- **Price-and-charts pop-up** (`assets/quote-popup.js` + `.css`), built from a
  mock-up Mike approved. Tap a watchlist row or a board tile for the price,
  1D/1W/1M/1Y charts, previous close, day and 52-week range, and volume. It is a
  bottom sheet on a phone and a dialog on desktop, and the Today view shows all
  four charts at once. The snapshot now carries each tile's Yahoo `symbol`;
  a board tile's news link moved into a "Headlines" button.
- **Widget app 1.4**: each large-widget watchlist row opens
  `/widget?w=quote&s=SYM` (the compact card drawn inline) in the reader screen.
- **Cloudflare rate limit** on `/v1/rss/raw` (60 per 10s per IP, block 10s).
  The free plan's single slot held an unused "Leaked credential check" rule;
  Mike replaced it. Verified: a 200-request burst got 80 blocked with 429.

Decisions and lessons:
- Chart points are spaced evenly by bar, not by clock time; clock spacing drew
  nights and weekends as long flat lines.
- Port 8080 is held by another project's server on OEMMEO. Test pop-ups on 8092
  with the CDP rig answering `/v1` calls itself (scratchpad `qp-shot.mjs`).
- Production deploys need Mike's explicit OK each time; the classifier blocked one
  that he had not approved yet.

Next: Mike installs 1.4 on the phone. Android package registration (YOUR-TURN)
waits on his Play account approval; then he pastes the snippet into
`android-widget/app/src/main/assets/adi-registration.properties` and Claude
builds the proof APK.

**Later the same day — Android developer verification done.** Play account
approved; `net.happeningnow.widget` registered (Play Console > Android
developer verification, URL `.../android-developer-verification/packages/<pkg>`;
the Play Console menus never name it, the help-centre walkthrough video does).
Registering created a Draft Play app plus three Google-held keys (A1, 7A, BA),
already Verified; ignore the Draft's publishing checklist. Our release key
(SHA-256 B6:4A:BE…) went in with **Add key** and showed Verified at once, so no
`adi-registration.properties` or proof APK was needed.

## 2026-11-18/19 — Feed check, catalog fixes live

`check-feeds` over 482 feeds: no place left without news. Of 6 "dead" and 1
stale, a slow re-probe cleared 3 (both Jacksonville feeds 429'd during the
fast first pass, Egypt Independent was transient). Fixed and deployed to
production (live verified): The Debrief moved to `/rss/THEDEBRIEF/full`;
Dawn (blocks Worker IPs, no cached copy) replaced by The Express Tribune;
Little White Lies (403 to every client) and Patch Green Bay (silent since
2026-09-25) dropped. Readers who saved Dawn keep an empty slot; saved lists
are never rewritten.

Lesson: the full sweep now takes over 10 minutes, and its first pass trips
the 60-per-10s rate limit added to `/v1/rss/raw` the same day. A 429 in the
report is a lead, not a death; re-probe slowly before acting.

Pick up next: nothing open. Watch for real-world reports on the widget app,
price pop-up and sync; re-run `npm run check-feeds` in a few weeks.

## 2026-11-21 — MAINTENANCE.md

Added `MAINTENANCE.md` (the dashboard's to-do). Automated checks: source
integrity via the daily digest cron, security.txt expiry via reminders.mjs,
plus a live endpoint sweep and all six Worker test suites (all green today).
By-hand ops check-ins have no `last:` because none was ever recorded.
Expiries found: domain 2027-04-09 (Cloudflare Registrar, via public RDAP),
security.txt 2027-11-21, Android signing key 2054-04-02 (fingerprint matches
the registered one). Wrangler's OAuth login cannot read the registrar or API
tokens, so domain auto-renew and the CF_ANALYTICS_TOKEN expiry are checked
by Mike in the dashboard.

Pick up next: first by-hand weekly check-in; re-run check-feeds mid-December.

## 2026-11-30 — First weekly check-in, Claude's half (unattended, #6gqs8)

Record per docs/ops-monitoring-checklist.md. Checker: Claude.
- Pass: every public page, robots, sitemap, security.txt, /v1/health,
  snapshot, calendar and quotes answered 200; /stocks 301s to /markets as
  intended. Board snapshot count 148 of 148 expected. TLS valid to 2027-01-17
  (Cloudflare edge cert, renews itself).
- Anomaly: the checklist, rollback runbook and README still named
  `/v1/artemis/updates` as the health endpoint. It was removed long ago and
  answers 404. Now `/v1/health`. launch-signoff.md left as the historical record.
- The "Live pages answer 200" check now carries `probe: /v1/health`, so the
  dashboard runs it instead of waiting on Claude.
- Not done, needs Mike (already on YOUR-TURN #1x43n): curation digest email,
  Cloudflare analytics/error spikes, Search Console and Bing, and confirming
  site-analytics /admin shows page `today` and `widget-*` taps (behind Access;
  Mike ticked #pl24m, Claude cannot see it). So the weekly check's `last:` is
  left unset. No real-world reports on the widget app, price pop-up or sync
  have arrived (no repo-visible channel shows any).

Pick up next: re-run check-feeds mid-December.

## 2026-11-30 — Quarterly review (unattended, #lwbhl)

All of it passed; details are in `docs/launch-signoff.md` under "Quarterly
re-run". Pages, legal, robots/sitemap and `/v1/health` answer; live CSP equals
`_headers`; the live Worker bindings match `wrangler.jsonc`. Two small
findings: global wrangler is one patch behind (update before the next
deploy), and terms.html still mentions "space data" (to-do added). The
Egypt Independent fix from today's feed sweep is committed but not deployed.

## 2026-12-03 — Weekly check-in and real-world reports (unattended, #6gqs8)

Record per docs/ops-monitoring-checklist.md. Checker: Claude.
- Pass: `node scripts/check-live.mjs`, 18 of 18 answered 200. TLS valid to
  2027-01-17 (Google Trust Services, renews itself); domain expires 2027-04-09
  per RDAP.
- Real-world reports, read-only from production D1 `hn-reports`: zero ⚑
  reports on record, one survey answer in total (2026-11-04), and **zero
  sync copies** stored. Mike's 2026-11-18 sync test was presumably stopped
  (Stop syncing deletes the copy); nobody else is syncing yet. Nothing came
  in about the widget app or the price pop-up through any channel the repo
  can see.
- Mike's half (digest, Cloudflare analytics, Search Console/Bing, the
  site-analytics `today` / `widget-*` check) is ticked on YOUR-TURN
  (#1x43n, #pl24m); Claude cannot see behind Access. With both halves done
  this week, the weekly check's `last:` is set to today.
- Found: widget app 1.5 is built locally (APK + version.json uncommitted)
  but production still serves 1.4, although YOUR-TURN #m15ob is ticked.
  Left untouched: releasing is Mike's step.

Pick up next: re-run check-feeds mid-December.

## 2026-12-06 — Digest, monthly check-in, widget 1.5 out, bigger news tabs

- Feed digest: Arab News dropped (403 to Worker IPs under both user agents),
  recorded in `_meta.excluded`; Balkan Insight's timeouts didn't reproduce, kept.
- December monthly check-in: headers/CSP, robots, security.txt, weather/geo
  APIs, board 148/148, quotes, legal dates, deploy history all fine. Rollback
  drill not re-run.
- Widget app 1.5 released (beta then prod). wrangler 4.171.0 came out mid-day;
  the deploy check reads the **global** wrangler, so `npm install -g` it.
- Ticker on Mike's 4x2 widget never advances under Smart Launcher; it flips
  fine on the emulator's Pixel launcher. Mike chose to leave it (to-do dropped).
  Reinstalling (uninstall first) wiped the app's settings, which is expected.
- Mike sees an occasional Wait/Close (not responding) popup; app not yet
  identified. If it is ours, read the ANR record over USB.
- News category tabs: 10px to 12.5px at phone width; deployed.
- Desktop Electron widget (#pcqla) dropped: Mike no longer needs it.

Next: the Android full-app mock-up (#r548t).

## 2026-12-07 (evening): feeds, keystore, Gradle, decisions

- Re-probed the four 502ing local feeds: WFPL, WUNC and NHPR recovered (fresh
  items through the proxy). Buffalo Rising is behind a SiteGround captcha wall
  even from home, so it was dropped; Buffalo keeps Investigative Post, WIVB,
  WKBW. Coverage now 122 cities, 295 feeds.
- Newest-first feed sort deployed to beta, then production (verified live).
- Old `android-widget/keystore.properties` fallback removed from the build and
  release script, and the file deleted; signing reads only `~/.secrets/news-pages/`.
- Widget build moved to Gradle 9.7.1 (Android Studio's upgrade). Release build
  works and is signed with the same key. Warnings: Gradle 10 deprecations and
  R8 not knowing Kotlin 2.2 metadata; both go away with a newer AGP than 8.9.1.
- Decisions: the full Android app (#r548t) is declined; site plus widget is
  enough. The not-responding popup was Outlook and OneDrive, not the widget.

Next: re-run check-feeds mid-December.

## 2026-12-09 — Settings re-work, text size, Sources button (all live)

- Settings is now a side menu, one section at a time (a menu screen on
  phones), with a find-a-setting box (`assets/settings-nav.js`). Mike chose
  Layout A, watchlist A (compact table + search-as-you-type) and strip picker
  B (two panes) from mock-ups on the design canvas.
- General gained text size (CSS `zoom` on `<html>`), a 24-hour clock and
  Today as a start page. At larger sizes the phone top bar keeps its normal
  size, and the Weather grid's fixed 360px minimum was dropped when stacked.
- The pop-up What's new card is removed at Mike's request (not needed until
  there's an audience); the About page list stays.
- News page Sources button opens the Settings section for the tab being read,
  via `/settings#<data-section>` links. Categories picker: groups side by
  side, justified, three lines on desktop, the card is the toggle; tab order
  is a horizontal row of ◀ ▶ pills. Menu is 184px wide.
- Deploys: wrangler went 4.171.1 → 4.172.1 mid-session. The deploy check
  reads the **global** wrangler (`npm install -g`), not a project copy.

Next: re-run check-feeds mid-December. Text size syncs with settings like
theme; ask Mike if he'd rather it be per-device if it comes up.

## 2026-12-12: feed sweep (maintenance #ez0wv)

Full `check-feeds` sweep: 474 feeds, 3 "dead" and 1 "stale" on the first
pass. A slow re-probe through the proxy (unique `_hn`, `nostale=1`) cleared
all four: both Jacksonville feeds were our own 429s again, Premium Times was
a passing 502, and Good News Network has items from today. No catalog
changes. Both feed checks in MAINTENANCE.md set to today.

## 2026-12-12: changing icons mock-up (#vhi6p, from #sm3mw)

First-round mock-up in `docs/changing-icons-mockup/index.html` (open from the
dev server or disk): every season, holiday, time-of-day and market-hours
version drawn as one overlay layer over the real page icons, switchable by
logo set; the "what runs when" rules and priority order; the admin tile
(today, coming up, override a day); the Settings switch; six decisions for
Mike (YOUR-TURN). Nothing built in the site. Market pill is too small at
59px and sits on the bluebird's coin (decision 5). The Android widget
dateline waits for the next app release; no release was made.

## 2026-12-22: category build-out stays on hold (#rggqu)

Building every news category out the way Sports would be (local, state,
national, follow lists) used Sports as its pattern. Mike kept the Sports page
and follow-your-teams on hold today, so this stays on hold with them; the
plan is still in `docs/category-buildout-plan.md`. Nothing built.
