# Ops Monitoring Checklist (Happening Now)

Last updated: 2026-04-09

## Check-In Cadence (Required)

- Daily check-in: 5 minutes, every morning.
- Weekly check-in: 15-20 minutes, same day each week.
- Monthly maintenance check-in: 30 minutes, first week of month.
- Quarterly maintenance review: 45-60 minutes, first month of quarter.
- Owner: Site operator.
- Backup owner: Secondary operator.
- Calendar import file: docs/happening-now-ops-checkins.ics

## Daily (5 minutes)

- Confirm site loads:
  - <https://thegnus.net/>
  - <https://thegnus.net/weather>
  - <https://thegnus.net/markets>
  (the .html forms now 301 to these; a 301 in a check is expected, not a fault)

- Check worker health endpoint:
  - <https://thegnus.net/v1/health> (answers `{"ok": true, ...}`; the old `/v1/artemis/updates` was removed)
- Confirm no obvious stale data in weather/stocks news widgets.

## Weekly (15-20 minutes)

- Read the curation digest email (sent automatically to the address in
  security.txt; see `cloudflare-sync-worker/src/curate.js`). It lists feeds that
  stopped returning items, replacement feeds the outlet now advertises, and new
  Patch coverage. Nothing in it is applied automatically — it's for you to
  approve or ignore.

- Run endpoint status sweep (`node scripts/check-live.mjs`; the dashboard also runs it weekly) for:
  - core pages
  - legal pages
  - robots/sitemap
  - worker API endpoint
- Verify domain and TLS certificate status in Cloudflare.
- Review Cloudflare analytics for traffic anomalies and error spikes.
- Review Google Search Console and Bing Webmaster Tools for indexing, sitemap, and crawl anomalies
  (the **thegnus.net** properties; the old happening-now.net ones only show the move).
- Every outside service that watches the site is a `dep:` line in MAINTENANCE.md
  marked "Health watch", so the admin Upkeep tile lists them all in one place.
- Spot-check mobile layout on at least one phone viewport.

## Monthly (30 minutes)

- Review CSP and headers for any needed source updates.
- Validate sitemap freshness and robots accessibility.
- Test rollback steps from rollback-runbook.md.
- Re-check third-party API behavior and limits:
  - weather APIs
  - RSS feeds/proxy behavior
  - stock/market data fallbacks

## Maintenance Checks (Explicit)

- Verify backups/export paths for configuration and critical content still work.
- Review Cloudflare Pages and Worker deployment history for unexpected changes.
- Confirm custom domain DNS records remain correct and proxied as intended.
- Validate legal contact details and policy dates are still current.
- Confirm key API providers have no breaking changes, deprecations, or quota changes.

## Quarterly (45-60 minutes)

- Run full launch checklist from launch-signoff.md.
- Review legal pages for policy/contact updates.
- Review dependencies/tooling versions and Cloudflare config drift.

## Alert Triggers

Treat as immediate investigation:

- Worker endpoint non-200 for 2 consecutive checks.
- Any core page non-200.
- News sections empty for prolonged period across multiple tabs.
- Unexpected CORS/CSP errors affecting main user flows.

## Lightweight Evidence Log

Record after each weekly check:

- Date/time
- Checker name
- Pass/fail summary
- Any anomalies
- Follow-up owner and due date

Minimum evidence retention:

- Keep at least 90 days of check-in records.

Reference:

- docs/web-presence-baseline.md
