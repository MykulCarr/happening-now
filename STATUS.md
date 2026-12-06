# Status - news-pages (happening-now.net)

Read by the Projects Dashboard's sync and used to rank what to work on next.
Only the `key: value` lines below are parsed; prose around them is ignored, so
write freely.

updated: 2026-12-06
health: ok
next: deploy the Arab News removal (committed 2026-12-06; waits on the 1.5 release, since assets/widget-app/ now holds 1.5); Mike: try the Today view installed as a desktop window (#x6b5w option C, steps on About and in YOUR-TURN) and say if a Tauri tray widget is still wanted; react to the full Android app mock-up (docs/android-full-app-mockup/proposal.html, #r548t); release widget app 1.5 (tablet two-column Today layout #eeu2i + reader Home-button fix #qo3eo; versionCode 8, emulator-tested) and check it on the phone, then deploy (production still serves 1.4; the 1.5 APK sits uncommitted in assets/widget-app/); re-run check-feeds mid-December; after the next widget release, drop the old android-widget/keystore.properties fallback (signing now reads ~/.secrets/news-pages/)
blocked:
capabilities: public news/weather/stocks aggregation at happening-now.net, per-symbol price charts (1D/1W/1M/1Y) from Yahoo through the site proxy, Cloudflare Pages and Workers hosting, installable PWA, RSS proxy with last-good caching, curated 408-feed local and topic news catalog, privacy-first usage analytics with daily visitor hash (reference for site-analytics), admin dashboard for Cloudflare analytics, Today view at /widget?w=all, Android home-screen widget app distributed at /android (android-widget/), settings backup and transfer links for any browser, end-to-end encrypted settings sync

2026-11-18: production caught up with beta. Settings sync launched, plus the
About page, the what's-new card and the Economic Calendar (BEA + FOMC, real
data; CPI and jobs left out because BLS refuses honest clients). The Search Console "Page with redirect" report is
old URLs Google keeps re-crawling (all correct 301s) and needs no action.
