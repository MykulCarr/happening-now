# Status - news-pages (happening-now.net)

Read by the Projects Dashboard's sync and used to rank what to work on next.
Only the `key: value` lines below are parsed; prose around them is ignored, so
write freely.

updated: 2027-01-02
health: ok
next: deploy the 2027-01-02 clean-up (now with the old top bar rules gone from styles.css, and the Weather page moon phase fixed) to production (Mike OKd it 2027-01-02: "deploy live"); in that same deploy, release widget app 1.14 (signed, committed and on beta; its links carry ?from=widget so visits from the widget can be counted, and the privacy wording for it ships together), tried by Mike on his phone; re-check the missing cotton tile on or after 2027-01-05; happening-now.net lapses 2027-04-09 (nothing on thegnus.net trusts it since 2026-12-20; the redirect and old /v1 route go with it); on hold (Mike): flyer approvals (2026-12-28), Sports page, follow-your-teams and the other-categories build-out (2026-12-22)
blocked: the production deploy itself: Mike runs it or asks a session to (his open step on the Your turn page); the unattended worker may not deploy to production
capabilities: public news/weather/stocks aggregation at thegnus.net, per-symbol price charts (1D/1W/1M/1Y) from Yahoo through the site proxy, Cloudflare Pages and Workers hosting, installable PWA, RSS proxy with last-good caching, curated 485-feed local and topic news catalog, privacy-first usage analytics with daily visitor hash (reference for site-analytics), admin dashboard for Cloudflare analytics, Today view at /widget?w=all, Android home-screen widget app distributed at /android (android-widget/), settings backup and transfer links for any browser, end-to-end encrypted settings sync

2026-12-13 (#vhi6p page pictures that change on their own): holiday hats fitted per set, seasons, dawn/dusk/night, a US market pill on Markets (NYSE calendar computed, npm run test:page-extras), the admin Page pictures tile with an override for a day (/v1/extras), a Settings switch. Checked at 390px and 1100px.

2026-12-13 (rename phase 2, LIVE): thegnus.net serves the site; happening-now.net 301s every page with #moved and keeps /v1 for the widget app. Checked: redirects, the new site, board (148/148) and feeds through thegnus.net/v1, admin behind Access.

2026-12-13 (rename phase 2, built): site Worker on thegnus.net through site-router.js; happening-now.net becomes a redirect Worker (301 + #moved, /carry, retired sw.js); look.js carries settings across from the old address only (npm run test:move, 22 checks). happening-now.net auto-renew is off (expires 2027-04-09); FlightTrack and site-analytics asked to move via REQUESTS.md. Sports ideas on hold (Mike).

2026-12-13 (rename phase 1, live): the site is THE GNUS! everywhere it shows its name (pages, manifest, emails), the gnu is the default logo for new visitors (anyone who picked one keeps it), app icons and social card are the gnu, About's What's new says so. Checked at 390px and 1440px. Same address until phase 2.

2026-12-13 (live): production caught up with beta: #4xego, #bklwy, #q07d6, #hgcjt, #meaas (Worker extras confirmed on a fresh quote), #yygsk, #ratxs, plus the About page's Credo. Name picked: The Gnus.

2026-12-13 (beta + rename plan): everything built 2026-12-12/13 is on beta, Worker included (tests pass, tools current). docs/rename-plan.md: happeningnow.net predates us (registered 2025-04-21); the plan carries each reader's settings across with the existing transfer link, keeps /v1 answering on the old domain for installed apps, and keeps the sync salt unchanged.

2026-12-13 (setup tour, #yygsk, not deployed): a first visit to any page except Settings shows a welcome card (Show me around / No thanks / Just set my location, plus "Don't show this again", hn_tour_v1 outside cfg). The tour is one card, five steps (logo with page pictures, place, news near you, watchlist, theme and text size) and a summary; every choice saves at once, Skip undoes that step, Leave tour at every step. About has "Take the setup tour". assets/setup-tour.js + .css, loaded only when needed. Checked at 390px and 1440px.

2026-12-12 (Markets show first, #4xego, not deployed): Settings > Markets > Page sections has "Show first: Board / Watchlist" (cfg.marketsFirst). Watchlist moves the board below the watchlist's row on the Markets page (inline script in markets.html, before first paint) and puts the watchlist above Indices in the Today view's Markets card. Checked at 390px and 1440px.

2026-12-12 (top-bar clock, #bklwy, not deployed): from 981px the clock always sits in the row, centered between the page links and the weather, never hidden; seconds hide below 1200px, Settings/Location go icon-only below 1080px. The dateline uses the clock's time zone and names the top bar's weather town instead of "National edition" (it also always said National edition on first draw before, because it ran before common-weather.js).

2026-12-12 (watchlist tiles, #meaas, not deployed): Markets watchlist is now board-sized glance tiles (price, move, a strip whose strength follows the move; three across on a phone), Mike's pick C. Tapping one opens it across the row: 5-day chart, day and 52-week range bars, previous close, volume, open/closed, Charts & news (the pop-up) and Pin. assets/markets-watchlist.js; the Worker's fetchYahooChartQuote now keeps 52-week high/low, volume, instrumentType and today's session from the same Yahoo answer (watchExtras). Checked at 390px and 1440px against real Yahoo data.

2026-12-12 (phone top bar, #ratxs, not deployed): the logo stands in front of the name and clock, spanning both lines, and the name and clock are centered between it and the weather (topbar.css, end). Classic logo keeps the old layout. On a 320px phone the name now shortens to "HAPPENING ...".

2026-12-10 (page icons, on beta): desktop News / Weather / Markets headings show a picture for the page from the reader's logo set (assets/logos/pages/), so the logo no longer shows twice. New logos Vixen, Wolf pup, Gnu; Scoop and Hummingbird retired. Sunrise set follows the reader's sky (data-sky from the top bar weather). New main bluebird on a hill at sunrise: app icons and social card rebuilt.

2026-12-10 (widget 1.10, on beta): tablet weather tile draws feels-like / wind / rain / sunset, a 6-hour temperature line and 5-day high-low bars (Charts.kt); markets is a striped grid with column labels and five list buttons (watchlist, trending, most active, gainers, losers; Markets.kt, MarketPanel.kt); phone taps the list name to step lists; the 4x2 ticker shows headlines, market prices or market news (app settings). Top bar has more room at its ends and between time and AM/PM.

2026-12-10 (logo lockup): one lockup everywhere (bluebird tile, HAPPENING NOW!, tagline under it): letterheads read "free news, weather and markets · happening-now.net", QR cards carry it with "news, weather and markets", About page shows it without the address (.brandLockup). All six kit sets rebuilt. About, Terms, Privacy, Feedback, Android and 404 now load common-weather.js, so their top-bar weather works (it showed a warning sign).

2026-12-10 (weather default): a visitor with no location sees New York City (ZIP 10001; App.WEATHER_DEFAULT_ZIP) in the top bar, Weather page (labelled "set your location to see yours") and Today view. Weather only: never saved, local news still asks.

2026-12-10 (Product Hunt art): docs/sharing/product-hunt/ has a 240px bluebird thumbnail and five 1270x760 gallery images (cover, then live News, Weather, Markets, Today), made by docs/sharing/tools/product-hunt.js and listed under Posts on the admin Sharing kit. The welcome box no longer claims a night-sky feature; four British spellings made US.

2026-12-10 (widget 1.9): the wide (tablet) large widget shows the name beside a 52dp logo and keeps the forecast and watchlist open, so its left column is no longer empty. Installed on the tablet over USB.

2026-12-09 (logos): bigger logos everywhere (option A): 44px in the desktop top bar, 40px on phones, 88px beside the page name on desktop News/Weather/Markets, 120px in Settings > General, a Today view header with logo, address and big clock, the admin header; assets/logo.css. Widget app 1.8: the bluebird in its top row (logo only on the 4x5).

2026-12-09 (share kit): flyer tear-offs each carry a plain QR code (scan-tested), a "Build your own" point (your town's news and weather, your sources, your markets); both letters offer a custom news package Mike looks after (hospital view in the posting request, school view in the campus letter). Plain no-logo kit retired. News packages plan (admin-only, not built) in docs/news-packages-plan.md.

2026-12-09 (errors): trouble notices on beta: a real 404 page, a notice bar on News/Weather/Markets for offline / daily limit (Cloudflare 1027, back at 00:00 UTC) / service down / a notice posted in status.json, per-card "isn't picking up", "ticker tape ran out" for prices, daily /v1/health probe. Price ticker now refreshes every 5 minutes.

2026-12-09 (wrap): the news page ticker has three modes (Settings > News > Ticker): News (Local..International), Market prices and Market news, the market two for Watchlist / Trending / Most active / Gainers / Losers (assets/ticker-markets.js; prices from /v1/stocks/quotes, lists and headlines from Yahoo via /v1/rss/raw). Prices update in place every minute; when everything fits the bar it stands still, centred (a still ticker is redrawn every 5 minutes). File-size check run: passes. Live on production.

2026-12-09 (end): to-do list cleared. Dropped Patch Jacksonville (empty), Richmond and Norfolk (stale). Phone page head no longer overlaps at text size Larger. Deploys now stamp page assets with the build id so old and new files cannot mix. styles.css split (top bar rules to topbar.css, 5,683 -> 4,573 lines; css-compare: no differences on 12 pages x 9 states) and common.js split (location to common-location.js, news-source catalog to common-sources.js; 2,176 -> 1,495 lines).

2026-12-09 (latest): top bar shows which page you're on again (the highlight had stopped matching since links became clean paths like /weather). Desktop Settings link is now a small gear plus the word SETTINGS; the clock no longer overlaps the links at laptop widths (1024-1366px). Phone top bar is an app bar: menu, the name with time and date beneath it, weather on the right; the phone menu opens below the bar and lists Settings and Location as words.

2026-12-09 (late): Markets board has a group selector beside the heading (every group always listed, sliding on phones; a group with nothing on your strip shows all its markets). Clean-up pass: page refresh timers now rest while the tab is hidden (App.everyWhileVisible), the invented fallback index values in stocks.js are gone, ~48 MB of rebuildable caches deleted, monthly clean-up check added. Live on production.

2026-12-09 (night): watchlist pins moved into the settings (cfg.stocks[i].pinned; the old jas_stock_pins_v1 key is folded in once and removed), so they sync and back up. The default sort is now My order: pinned first, then the Settings ↑/↓ order (was A–Z, which made the arrows do nothing). Today view and phone widget list pinned first too. Sync status: each sync panel says what it syncs with and when (file name and last written; last sent, received and checked; last backup file, link and load), and the Settings menu shows each sync section's state (dot on desktop, word on phone). Live on production.

2026-12-09 (evening): Markets page on desktop is rows (watchlist + calendar, three movers side by side, news full width). Market strip picker is one toggle list in catalog order (no reorder; the strip always follows catalog order). Settings watchlist rows can pin. Then: strip picker condensed (7 a row on desktop), All / None on each strip group, World Currencies and News Categories, and World Currencies is a full-width grid with code and full name. Sync to a File and the About page now point two-computer users to Sync across devices; Settings footer no longer claims no server storage. Live on production.

2026-12-09 (later): the news page's Sources button opens the Settings section for the tab being read (Local, Your state, National, International, or Categories). Categories picker is three lines on desktop: groups side by side, justified, cards are the toggles. Settings menu narrower (184px). Tab order is now a horizontal row of ◀ ▶ pills. Live.

2026-12-09: Settings re-work deployed to production (wrangler 4.172.1). The pop-up What's new card was removed at Mike's request (About page list stays). Settings is now a side menu showing one section at a time (a menu screen on phones) with a find-a-setting box; the watchlist is a compact table with search-as-you-type adding; the market strip picker is two panes (your strip, and everything you can add, grouped with faint separators); General has theme, text size (Smaller to Larger), spacing, effects, start page (now including Today) and a 24-hour clock. Text size uses CSS zoom, checked at 390px and 1440px on every page; the phone top bar keeps its normal size and the Weather page no longer overflows at larger sizes. Also fixed: the strip picker's overlapping region cards and the always-visible empty location confirm box.

2026-12-07 (later): WFPL, WUNC and NHPR recovered; Buffalo Rising dropped (SiteGround captcha wall). Old keystore fallback removed. Beta and production redeployed. Widget build moved to Gradle 9.7.1 (release build verified, same signing key). The full Android app idea (#r548t) is declined: the site plus the widget is enough. The phone's not-responding popup was Outlook and OneDrive, not the widget app.

2026-12-07: widget app 1.6 and the site deployed with newest-first feed sorting. News cards now sort each feed newest-first before taking the top N (Guardian World, ABC, CBC, ScienceDaily listed days-old stories near the top). Freshness sweep: ESA, Black Vault, Sci.News, Roads & Kingdoms, Paris Review post slowly but are not broken.

2026-12-06: widget app 1.5 released (tablet two-column Today layout, reader Home-button fix) and Arab News removal deployed; wrangler 4.171.0.

2026-11-18: production caught up with beta. Settings sync launched, plus the
About page, the what's-new card and the Economic Calendar (BEA + FOMC, real
data; CPI and jobs left out because BLS refuses honest clients). The Search Console "Page with redirect" report is
old URLs Google keeps re-crawling (all correct 301s) and needs no action.
