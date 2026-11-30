# Rollback Runbook (Happening Now)

Last updated: 2026-11-30 (was written for Cloudflare Pages; the site has been
Workers static assets since, so Pages steps are gone)

## Scope
Use this when a production issue is visible on https://happening-now.net after deploy.

## Severity Decision
- P1: Site down, blank pages, critical data failures on core pages.
- P2: Major widget/data degradation with no immediate workaround.
- P3: Minor regression with available workaround.

If P1 or high P2, roll back immediately.

## Fast Rollback Targets
Two Workers, rolled back independently:
- `news-pages` (repo root `wrangler.jsonc`): the pages and assets.
- `happening-now-sync` (`cloudflare-sync-worker/wrangler.jsonc`): every `/v1/*` route.

Cloudflare keeps every uploaded version, so a rollback is one command and no
rebuild. Checked 2026-11-30: both Workers list earlier versions.

## Preconditions
- Confirm issue is reproducible on production URL.
- Note timestamp and impacted pages/endpoints.
- Capture one screenshot and one console/network symptom if possible.

## Procedure A: Roll back the pages (`news-pages`)
1. From the repo root: `npx wrangler deployments list --name news-pages`
2. Pick the last version created before the incident.
3. `npx wrangler rollback <version-id> --name news-pages`
   (or Dashboard -> Workers & Pages -> news-pages -> Deployments -> Rollback).
4. Verify:
   - https://happening-now.net/
   - https://happening-now.net/weather
   - https://happening-now.net/markets

## Procedure B: Roll back the API (`happening-now-sync`)
1. From `cloudflare-sync-worker/`: `npx wrangler deployments list`
2. `npx wrangler rollback <version-id>`
3. Verify https://happening-now.net/v1/health returns HTTP 200 and `"ok": true`.

A rollback does not touch KV, D1 or secrets. If the bad deploy changed a D1
schema or KV shape, check the older code still reads it.

Afterwards, fix forward in git: the next `scripts/deploy-prod.ps1` deploys the
working tree and overrides the rollback.

## Post-Rollback Verification Checklist
- Homepage and key tabs load without fatal errors.
- Legal and SEO files are reachable:
  - /privacy
  - /terms
  - /sources
  - /robots.txt
  - /sitemap.xml
- `/v1/health`, `/v1/markets/snapshot` and `/v1/stocks/quotes?symbols=NVDA`
  answer 200 with `"ok": true`.

## Communications Template
Issue: <short summary>
Impact: <who/what is affected>
Action: Rolled back Pages/Worker to known-good deployment.
Status: Monitoring for 30 minutes.
Next update: <time>

## Recovery Exit Criteria
- No new errors for 30 minutes.
- Endpoint checks all pass.
- Incident notes logged in release notes.
