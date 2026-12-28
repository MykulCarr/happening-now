# Maintenance — happening-now.net

What keeps the live site working. The Projects Dashboard reads only the
`- check:` and `- dep:` lines; everything else here is for people.

A check with no `last:` has never been recorded as done. That is accurate: it
may have been done, but nothing wrote it down.

## Checks

### Automated

- check: Source integrity — every news feed still returns fresh, well-formed articles that the browser can parse (DEAD/STALE/unparseable), across both catalogs | every: 1d | run: node scripts/check-sweep-alive.mjs | auto: the dashboard runs the script daily, which fails if the sweep has stopped; the sweep itself is the daily 13:00 UTC cron in cloudflare-sync-worker (curate.js), which sweeps 40 feeds a day with feed-health.mjs, verifies failures through /v1/rss/raw on a second day, and emails the digest; a full pass takes ~10 days
- check: security.txt Expires is more than 60 days away (live: 2027-11-21) | every: 1y | last: 2026-11-21 | auto: reminders.mjs on the daily cron emails from 60 days out; every deploy re-stamps it a year ahead
- check: Live pages and /v1 endpoints answer 200 (core, legal, robots, sitemap, snapshot, calendar, quotes), and http://thegnus.net forwards to https | every: weekly | run: node scripts/check-live.mjs | auto: the dashboard runs the script, which GETs every public page plus robots, sitemap, security.txt and the /v1 health, snapshot, calendar and quotes routes and fails on anything but 200, or when http://thegnus.net/ does not redirect to https (Google indexes http copies otherwise)
- check: Data API answers today (a hit daily limit or an outage fails this first; readers see the notice bar from site-status.js) | every: 1d | probe: https://thegnus.net/v1/health | auto: the dashboard probes it daily and emails the day it fails
- check: Deploy tools are current (esbuild in package.json, wrangler installed globally) | every: 1m | run: pwsh -File scripts/check-deploy-tools.ps1 | auto: also run first by deploy-prod.ps1 (refuses) and deploy-beta.ps1 (warns)
- check: Worker test suites pass (npm run test:rss-cache, test:reminders, test:reports, test:sync, test:calendar, test:admin) | every: 1m | run: npm test | auto: npm test runs all six in turn and stops at the first failure; each is also run before touching its Worker file

### By hand

The daily cron also emails a reminder when the weekly, monthly and quarterly
check-ins come due (`reminders.mjs`). That only nags; the checks themselves are
done by hand, so they have no `auto:`.

- check: Full feed sweep with npm run check-feeds; re-probe any 429 slowly before dropping a feed (the sweep trips our own rate limit) | every: 1m | last: 2026-12-28
- check: Weekly ops check-in — read the curation digest, Cloudflare analytics and error spikes, Search Console and Bing indexing, phone-width spot check (docs/ops-monitoring-checklist.md, Weekly) | every: weekly | last: 2026-12-28
- check: Monthly check-in — CSP and headers still match what the pages call, rollback steps from docs/rollback-runbook.md, weather/RSS/market API behaviour and limits (docs/ops-monitoring-checklist.md, Monthly) | every: monthly | last: 2026-12-06
- check: Quarterly review — launch checklist, legal pages and dates, tooling versions, Cloudflare config drift (docs/ops-monitoring-checklist.md, Quarterly) | every: 3m | last: 2026-11-30
- check: No source waiting to be dropped (Mike asks on /admin, Reports; the catalogs are files here, so a session drops it) | every: 1d | run: node scripts/check-admin-requests.mjs | auto: the dashboard runs it daily; it fails while an asked-for source is still in data/*.json and clears itself once it is gone
- check: Stock board count matches expected in /v1/markets/snapshot (a shortfall means a dead symbol, like the Bulgarian lev in 2026) | every: 3m | last: 2026-11-30 | run: node scripts/check-board-count.mjs
- check: Android widget app still installs and updates from /android on a real phone | every: 3m | last: 2026-12-06
- check: Clean-up pass — delete scratch and rebuildable caches (.wrangler, .deploy-public, Android build output), split files that have grown too big, and make sure no timer, poll or job runs more often than needed or while nobody is looking | every: 1m | last: 2026-12-09
- check: Files stay lean — no source file past 1,500 lines; styles.css, weather.js and settings.css are held at their 2026-12-09 size until trimmed (when one shrinks, lower its ceiling in the script) | every: 1m | run: node scripts/check-file-sizes.mjs

## Dependencies

- dep: thegnus.net domain (Cloudflare Registrar, registered 2026-12-13) | why: the whole site and its Worker routes; renews yearly (check auto-renew is on) | expires: 2027-12-13
- dep: happening-now.net domain (Cloudflare Registrar, auto-renew off) | why: redirects old links to thegnus.net and serves /v1 to widget apps older than 1.12; letting it lapse (Mike, 2026-12-20: phone and tablet are on 1.12+) | expires: 2027-04-09
- dep: .well-known/security.txt Expires | why: an expired file is invalid under RFC 9116; any deploy renews it | expires: 2027-11-21
- dep: Cloudflare account — Workers, assets, KV, D1 (hn-reports, sync), Cache API, Email Routing, Access | why: hosting, the RSS proxy and its last-good cache, reports, settings sync, the digest email and /admin all run on it
- dep: Cloudflare free-plan limits (50 subrequests per Worker request, 1,000 KV writes a day) | why: the board's batching and the Cache-API-not-KV choice exist to stay under them
- dep: FINNHUB_KEY Worker secret | why: per-symbol fallback for watchlist quotes the Yahoo batch misses
- dep: CF_ANALYTICS_TOKEN Worker secret | why: the Cloudflare view on /admin; it is the user API token "happening-now admin analytics" (no expiration, seen 2026-12-28); its Zone policy must include thegnus.net, or the tile says "does not have permission"
- dep: Yahoo Finance spark (v7, 20 symbols max) and chart (v8) endpoints, unofficial | why: the board, watchlist, movers charts and price pop-up; Yahoo can change them without notice
- dep: Publisher RSS feeds in data/news-sources.json and data/local-stations.json | why: every headline on the site; they rot (13% in four months in 2026)
- dep: Open-Meteo, api.weather.gov, zippopotam.us, BigDataCloud, Nominatim | why: forecasts, alerts, ZIP lookup and reverse geocoding on the Weather page
- dep: embed.windy.com | why: the click-to-load radar map
- dep: Google favicon service through /v1/favicon | why: source icons
- dep: BEA iCalendar and the Fed's FOMC page | why: the Economic Calendar on Markets
- check: Analytics collector answers (analytics.thegnus.net) | every: 7d | last: 2026-12-19 | probe: https://analytics.thegnus.net/analytics.js
- dep: Health watch: site-analytics project (analytics.thegnus.net) | why: anonymous usage counts; owned by another project
- dep: Health watch: GA4 property G-XL3C28KRQX (tag inline on every page) | why: Google-side analytics; its web stream URL should read thegnus.net
- dep: Health watch: Google Search Console, thegnus.net domain property (Change of Address filed from happening-now.net) | why: indexing, sitemap and crawl errors; Google's only way to tell us a page dropped out
- dep: Health watch: Bing Webmaster Tools, thegnus.net (BingSiteAuth.xml at the root) | why: Bing and DuckDuckGo indexing; deleting that file un-verifies the site
- dep: Health watch: Cloudflare Web Analytics (RUM beacon) for thegnus.net | why: real visitors' page speed and traffic; on for thegnus.net since 2026-12-13
- dep: Health watch: Cloudflare analytics behind /admin (CF_ANALYTICS_TOKEN, zone thegnus.net) | why: Worker requests against the 100,000 daily free limit, errors, traffic
- dep: Health watch: the daily digest and ops reminder emails (digest@thegnus.net through Email Routing) | why: feed rot and overdue check-ins; the admin Upkeep tile can send a test
- dep: Health watch: Projects Dashboard probes and run: checks in this file | why: check-live, /v1/health, npm test and the rest run on their own and email when they fail
- dep: Health watch: Verisign RDAP (read live on the admin Upkeep tile) | why: domain expiry dates for thegnus.net and happening-now.net
- dep: Android release signing key, C:/Users/mwcdo/.secrets/news-pages/happening-now-widget.jks (moved 2026-12-03; the old copy in ~/.android-keys stays as a fallback), alias hnwidget, SHA-256 B6:4A:BE… (not in the repo; location and password in ~/.secrets/news-pages/keystore.properties, backed up in LastPass) | why: without it no update to the widget app can install over the old one | expires: 2054-04-02
- dep: Node, esbuild and wrangler on OEMMEO | why: deploy-prod.ps1 and deploy-beta.ps1
