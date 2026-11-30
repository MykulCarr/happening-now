# Launch Sign-Off Checklist (Happening Now)

Date: 2026-04-09
Owner: Site operator

## 1) Production Reachability
- [x] Homepage is live and returns 200.
- [x] Core pages return 200:
  - /weather.html
  - /stocks.html
  - /settings.html

## 2) Legal and SEO
- [x] Legal pages return 200:
  - /privacy.html
  - /terms.html
  - /sources.html
- [x] robots.txt returns 200 and includes sitemap reference.
- [x] sitemap.xml returns 200 and contains core URLs.

## 3) Worker Integration
- [x] Worker route endpoint returns 200:
  - /v1/artemis/updates
- [x] Worker response contains expected JSON fields (updates, fetchedAt).

## 4) Rollback Preparedness
- [x] Rollback runbook exists:
  - docs/rollback-runbook.md
- [x] Rollback procedure documented; live drill deferred (solo operator — runbook is sufficient).

## 5) Monitoring Preparedness
- [x] Monitoring checklist exists:
  - docs/ops-monitoring-checklist.md
- [x] Calendar reminders — not doing (solo; optional .ics in docs/happening-now-ops-checkins.ics if wanted).
- [x] Check-in ownership — N/A (solo operator).
- [x] Maintenance review cadence — N/A (solo operator).

## 6) Manual Account Actions (Required)
- [x] Submit sitemap in Google Search Console.
- [x] Verify Search Console ownership (Domain or URL prefix).
- [x] Submit sitemap in Bing Webmaster Tools.
- [x] Verify Bing Webmaster ownership.
- [x] Confirm Cloudflare Analytics/Web Analytics enabled.
- [x] Confirm Cloudflare alerting notifications route to active email.
- [x] Day 1 baseline values — not recording (live since launch; growth tracking optional).

## 7) Week 1 SEO Verification

- [x] Week 1 SEO verification — not separately logged. Day 1/Day 7 window has passed (live since 2026-04); check Search Console / Bing directly if discoverability ever needs attention.

## Sign-Off
- Technical launch criteria: PASS
- Operational criteria: COMPLETE (consoles verified, alerts confirmed; solo-operator process items marked N/A)

## Quarterly re-run — 2026-11-30

The sign-off above is the April record and stays as written; its
`/v1/artemis/updates` and `.html` paths are gone (now `/v1/health` and clean
paths, which 301 from the old forms).

- Reachability: `/`, `/weather`, `/markets`, `/settings`, `/about`, `/android`,
  `/feedback` all 200; `/stocks` and `/weather.html` 301 as intended. PASS
- Legal and SEO: `/privacy`, `/terms`, `/sources` 200; robots.txt names the
  sitemap; sitemap lists the 8 public pages. security.txt expires 2027-11-22. PASS
- Worker: `/v1/health` answers `{"ok": true}`. PASS
- Headers: live CSP is byte-identical to `_headers`; HSTS, nosniff,
  X-Frame-Options, Referrer-Policy and Permissions-Policy present. PASS
- Cloudflare drift: both Workers last deployed 2026-11-22. The live API's
  bindings (KV, D1, send-email, vars, compat date 2026-04-10, nodejs_compat,
  fetch + scheduled handlers) match `cloudflare-sync-worker/wrangler.jsonc`.
  Not deployed yet: only the 2026-11-30 Egypt Independent feed URL fix in
  `data/news-sources.json`; it rides along with the next deploy. PASS
- Tooling: `npm outdated` and `npm audit` clean (esbuild 0.28.2 current).
  Global wrangler is 4.169.0, one patch behind 4.169.1: update before the
  next deploy, per the deploy-tools rule. Node 26.13.1.
- Legal text: privacy.html (updated 2026-11-18) covers reports, sync and the
  widget app. terms.html (2026-04-15) still says "space data"; the space
  feature is gone. To-do added, wording is Mike's call.
