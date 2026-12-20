# Commands

Commands for working on happening-now. The Projects Dashboard reads only the
`- cmd:` lines. All run from the repo root (`C:\TEMP\Projects\happening-now`)
unless the command itself changes folder.

## Sites
- site: The Gnus, the live public site | external: https://thegnus.net
- site: Admin page (Cloudflare Access login) | external: https://thegnus.net/admin
- site: Beta site for trying changes (Cloudflare Access login) | external: https://beta.thegnus.net
- site: Beta admin page (Cloudflare Access login) | external: https://beta.thegnus.net/admin
- site: API health check, live (the /v1 Worker behind thegnus.net) | external: https://thegnus.net/v1/health
- site: API on the old address, still used by older phone widget apps | external: https://happening-now.net/v1/health
- site: Old address, 301s to thegnus.net until the domain expires Apr 9, 2027 | external: https://happening-now.net
- site: Old beta address, redirects to the beta (Cloudflare Access login) | external: https://beta.happening-now.net

No Tailscale or LAN address: the site and API run only on Cloudflare; the
local dev server (port 8080) is started by hand for testing, not a service.

## Run locally
- cmd: Serve the site with clean URLs (port 8080 is the only one the Worker's CORS allows) | where: OEMMEO, PowerShell | run: python scripts/dev-server.py 8080
- cmd: Build the deploy bundle into .deploy-public without deploying, to inspect what would ship | where: OEMMEO, PowerShell | run: pwsh -File scripts/stage-public-assets.ps1

## Test
- cmd: Run all six Worker test suites (rss-cache, reminders, reports, sync, calendar, admin) | where: OEMMEO, PowerShell | run: npm test
- cmd: Refuse-to-ship check for placeholder or made-up data | where: OEMMEO, PowerShell | run: npm run check-real-data
- cmd: Compare every element's computed style against the last commit after moving CSS (dev server on 8091 first) | where: OEMMEO, PowerShell | run: node scripts/css-compare.mjs

## Deploy
- cmd: Check deploy tools (esbuild, wrangler) are current | where: OEMMEO, PowerShell | run: pwsh -File scripts/check-deploy-tools.ps1
- cmd: Deploy the working tree to beta.thegnus.net (pages + beta API) | where: OEMMEO, PowerShell | run: pwsh -File scripts/deploy-beta.ps1
- cmd: Deploy pages and API to live thegnus.net (beta first) | where: OEMMEO, PowerShell | run: pwsh -File scripts/deploy-prod.ps1
- cmd: Deploy only the /v1 API Worker (happening-now-sync) to live | where: OEMMEO, PowerShell | run: pwsh -File scripts/deploy-worker.ps1
- cmd: Build and sign the Android widget APK into assets/widget-app (bump versionCode first; signing settings come from ~/.secrets/news-pages/) | where: OEMMEO, PowerShell | run: pwsh -File scripts/release-widget.ps1

## Health and logs
- cmd: Check every live page and /v1 endpoint answers 200 | where: OEMMEO, PowerShell | run: node scripts/check-live.mjs
- cmd: Check the live market board has every tile priced | where: OEMMEO, PowerShell | run: node scripts/check-board-count.mjs
- cmd: Quick look at the API Worker's health route | where: OEMMEO, PowerShell | run: curl -s https://thegnus.net/v1/health
- cmd: Stream live logs from the API Worker | where: OEMMEO, PowerShell | run: cd cloudflare-sync-worker; npx wrangler tail happening-now-sync
- cmd: Stream live logs from the pages Worker | where: OEMMEO, PowerShell | run: npx wrangler tail news-pages

## Rollback (docs/rollback-runbook.md)
- cmd: List recent pages deployments, to find a version to roll back to | where: OEMMEO, PowerShell | run: npx wrangler deployments list --name news-pages
- cmd: Roll the pages Worker back to a version id from the list | where: OEMMEO, PowerShell | run: npx wrangler rollback <version-id> --name news-pages
- cmd: List recent API Worker deployments | where: OEMMEO, PowerShell | run: cd cloudflare-sync-worker; npx wrangler deployments list
- cmd: Roll the API Worker back to a version id from the list | where: OEMMEO, PowerShell | run: cd cloudflare-sync-worker; npx wrangler rollback <version-id>

## Maintenance by hand
- cmd: Full feed sweep of both catalogs (10+ min; re-probe 429s slowly before dropping a feed) | where: OEMMEO, PowerShell | run: npm run check-feeds
- cmd: Curation report: broken feeds plus working replacements to consider | where: OEMMEO, PowerShell | run: npm run curate
- cmd: Regenerate the coverage list on sources.html after editing data/local-stations.json | where: OEMMEO, PowerShell | run: npm run coverage
- cmd: Count rows in the live reports database (read-only) | where: OEMMEO, PowerShell | run: cd cloudflare-sync-worker; npx wrangler d1 execute hn-reports --remote --command "SELECT COUNT(*) FROM reports"
- cmd: Rebuild the logo sets in docs/sharing (logos, QR codes with a scan test, flyers, cards, letters) | where: OEMMEO, Git Bash | run: cd docs/sharing/tools && npm install && node render-logos.js && node kit.js && sh to-odt-pdf.sh kit/*/*.docx
- cmd: See the sharing kit (Sharing kit tile, behind Access) | where: any browser | run: https://thegnus.net/admin#kit
- cmd: Rebuild the kit's first-page pictures | where: OEMMEO, Git Bash, repo root | run: sh docs/sharing/tools/make-previews.sh
- cmd: Check no source file has grown past its line limit | where: OEMMEO, PowerShell | run: node scripts/check-file-sizes.mjs
