# Status - news-pages (happening-now.net)

Read by the Projects Dashboard's sync and used to rank what to work on next.
Only the `key: value` lines below are parsed; prose around them is ignored, so
write freely.

updated: 2026-12-01
health: ok
next: Mike: OK the tablet layout mock-up for the widget (docs/android-widget-mockup/tablet-proposal.png, #eeu2i), then build it into widget 1.5 alongside releasing widget app with the reader Home-button fix (#qo3eo, committed, unreleased); Mike: pick A/B/C in docs/markets-official-api-plan.md (no free official API allows showing stock prices publicly), then build it on beta; deploy tools are current again (global wrangler 4.169.1, esbuild 0.28.2, tests pass), so deploy beta then prod to ship the Egypt Independent fix, the Terms "space" wording fix, the IECN removal (San Bernardino now KTLA only) and the weather-map distance rings removal (#i5mzs); by-hand half of the weekly check-in; re-run check-feeds mid-December
blocked:
capabilities: public news/weather/stocks aggregation at happening-now.net, per-symbol price charts (1D/1W/1M/1Y) from Yahoo through the site proxy, Cloudflare Pages and Workers hosting, installable PWA, RSS proxy with last-good caching, curated 408-feed local and topic news catalog, privacy-first usage analytics with daily visitor hash (reference for site-analytics), admin dashboard for Cloudflare analytics, Today view at /widget?w=all, Android home-screen widget app distributed at /android (android-widget/), settings backup and transfer links for any browser, end-to-end encrypted settings sync

2026-11-18: production caught up with beta. Settings sync launched, plus the
About page, the what's-new card and the Economic Calendar (BEA + FOMC, real
data; CPI and jobs left out because BLS refuses honest clients). The Search Console "Page with redirect" report is
old URLs Google keeps re-crawling (all correct 301s) and needs no action.
