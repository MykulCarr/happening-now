# Status - news-pages (happening-now.net)

Read by the Projects Dashboard's sync and used to rank what to work on next.
Only the `key: value` lines below are parsed; prose around them is ignored, so
write freely.

updated: 2026-12-07
health: ok
next: react to the full Android app mock-up (docs/android-full-app-mockup/proposal.html, #r548t); re-run check-feeds mid-December; decide whether to keep the Gradle 9.7.1 wrapper upgrade (uncommitted, untested); if the Wait/Close (not responding) popup names the widget app, read the ANR record over USB
blocked:
capabilities: public news/weather/stocks aggregation at happening-now.net, per-symbol price charts (1D/1W/1M/1Y) from Yahoo through the site proxy, Cloudflare Pages and Workers hosting, installable PWA, RSS proxy with last-good caching, curated 408-feed local and topic news catalog, privacy-first usage analytics with daily visitor hash (reference for site-analytics), admin dashboard for Cloudflare analytics, Today view at /widget?w=all, Android home-screen widget app distributed at /android (android-widget/), settings backup and transfer links for any browser, end-to-end encrypted settings sync

2026-12-07 (later): WFPL, WUNC and NHPR recovered; Buffalo Rising dropped (SiteGround captcha wall). Old keystore fallback removed. Beta and production redeployed.

2026-12-07: widget app 1.6 and the site deployed with newest-first feed sorting. News cards now sort each feed newest-first before taking the top N (Guardian World, ABC, CBC, ScienceDaily listed days-old stories near the top). Freshness sweep: ESA, Black Vault, Sci.News, Roads & Kingdoms, Paris Review post slowly but are not broken.

2026-12-06: widget app 1.5 released (tablet two-column Today layout, reader Home-button fix) and Arab News removal deployed; wrangler 4.171.0.

2026-11-18: production caught up with beta. Settings sync launched, plus the
About page, the what's-new card and the Economic Calendar (BEA + FOMC, real
data; CPI and jobs left out because BLS refuses honest clients). The Search Console "Page with redirect" report is
old URLs Google keeps re-crawling (all correct 301s) and needs no action.
