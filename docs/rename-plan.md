# Rename plan (#u92yh)

Written 2026-12-13. Nothing here is built yet. Decisions marked **(Mike)** come first.

## Why

`happeningnow.net` (no hyphen) belongs to another site, registered 2025-04-21,
almost a year before `happening-now.net` (2026-04-09, both from public RDAP).
Readers who type the name without the hyphen land there.

## 1. Pick the name and address (Mike)

**Picked 2026-12-13: The Gnus** (Mike: "still a personal site and if anyone
cool enough to find it I hope enjoys it"; marketing reach is not a goal).
Address checked by RDAP that day: `thegnus.net` and `thegnus.news` are free;
`thegnus.com` is a parked page registered 2026-04-27. Worth knowing, not a
blocker: Gnus is also the name of the long-running Emacs newsreader.


Check before choosing:

- **The .com and .net are free**, and nothing close is already a news site.
  Search the name itself, not just the domain.
- **No clash with an existing brand in the same field.** Two of the ideas
  have one:
  - "gNews": **GNews (gnews.io) is a news API company**, the same field. This
    site even had code for it until 2026-11-17.
  - "GNU" is the Free Software Foundation's project name. A gnu *animal* logo
    is fine; "Gnu's" in the name invites confusion.
  - "News" alone can't be protected and can't be found in search.
- **A quick USPTO trademark search** (`https://tmsearch.uspto.gov`) on the
  final pick. This is a sanity check, not legal advice.

Making the gnu logo set the default is separate and easy: it already exists
(`assets/logos/gnu.svg` plus its page icons). It can ship with the rename or
before it.

## Progress

- **Phase 1, 2026-12-13 (Mike's picks: wordmark `THE GNUS!`, the gnu as default
  for new visitors only, two phases): done.** The name on every page, in the
  manifest and emails; the gnu as the default logo, app icons and social card;
  a What's-new line on About. Still on happening-now.net. Not yet: the sharing
  kit (prints the address, so it waits for phase 2) and the Android app.
- **Phase 1 live 2026-12-13**, plus the credit line ("brought to you by an
  implausibility of gnus"), Odd News as The Implausibility Factor, and the
  top bar always showing the gnu (the reader's set draws the page pictures).
- **Phase 2, live 2026-12-13.** (The beta phone test was skipped at Mike's call:
  he is the only reader and a rollback is one redeploy.) How it works:
  - `wrangler.jsonc`: the site Worker is on **thegnus.net** (custom domain)
    through `scripts/site-router.js`, which hands `/v1/*` to the API over a
    service binding, as beta always did. Beta: `beta.thegnus.net`.
  - `wrangler.old-domain.jsonc` + `scripts/old-domain-worker.js`: takes over
    `happening-now.net/*` and `beta.happening-now.net`. Every page **301s**
    to the same path on the new site with `#moved` (search engines get real
    301s, which Change of Address needs). It serves `/carry`, and a `sw.js`
    that retires the old service worker. `/v1/*` on the old address stays
    with the API Worker's own route, so installed widget apps keep working.
  - `assets/look.js` (now loaded before the analytics tags on every page):
    with `#moved` and no settings yet, it hops once to the old `/carry`,
    which sends the reader's settings back after `#moved-carry=`. They are
    accepted only from the old site (referrer), only into a browser with none,
    and only the listed keys. `npm run test:move` covers all of it.
  - The address is swapped everywhere it should be (pages, sitemap, robots,
    security.txt, CSP, IndexNow, the digest's data URLs, the check scripts).
    Kept on purpose: `digest@happening-now.net` (email routing), the feed reader's User-Agent
    (publishers accept it; change it with a check-feeds run), the dev
    server's data address, the API's cache key name.
  - At the switch, `wrangler deploy` kept `happening-now.net/*` on
    news-pages (it doesn't drop zone routes), so the redirect Worker's
    deploy failed; the route was re-pointed to happening-now-redirect with
    the Cloudflare API (PUT zones/<zone>/workers/routes/<id>).
- **Switch order:** (1) Mike adds the new hosts to Access. (2) deploy-beta
  (new beta at beta.thegnus.net, old beta redirects), check the carry on a
  phone with real saved settings. (3) deploy-prod. (4) Mike: Search Console
  (add thegnus.net, then Change of Address), Bing Webmaster Tools.

## happening-now.net expires Apr 9, 2027 (auto-renew off, Mike, 2026-12-13)

Mike is the only reader, so the redirect only has to last until then.
Before that date, everything still on the old domain must move:

Where it stands (checked 2026-12-19): **nothing is left for this project.**

- **site-analytics**: done 2026-12-19. It moved to `analytics.thegnus.net`
  and the old name stopped resolving, so counts were lost until every page,
  the Today view and the CSP were switched that day. The deploy of
  2026-12-20 removed the old custom domain; only its row in the Access app
  is left (Mike).
- **FlightTrack**: on `flights.thegnus.net`; the old tunnel rules were
  removed 2026-12-20, so `flights.happening-now.net` answers 404.
- **What still answers on the old domain:** the redirect Worker (301 to
  thegnus.net) and the API route `happening-now.net/v1/*`, which widget
  apps older than 1.12 call. **The risk if the domain lapses:** someone
  else can register it, and any app still on 1.11 or older would then send
  that stranger its watchlist symbols, feed list and sync id (not the sync
  key, so the stored settings stay sealed) and open that stranger's pages
  when tapped. An update from a stranger can't install (different signing
  key). Mike is the only reader, so checking his own devices settles it.
- Done: **digest and reminder email** (`MAIL_FROM` is `digest@thegnus.net`),
  **the Android widget app** (`SITE` in `Fetch.kt` is thegnus.net since
  1.12), **Cloudflare analytics on /admin** (`SITE_HOST` in
  `cf-analytics.mjs` is thegnus.net; the zone was switched 2026-12-13).
- **The API route** `happening-now.net/v1/*` and the redirect Worker can go
  once all of the above is done.

## 2. What moves

The current address appears in 62 files outside `docs/`. The name appears in
39 page/script files.

| Piece | Change |
| --- | --- |
| Pages, titles, manifest, `og-image`, About, privacy, terms | the new name; `sitemap`, canonical links, `robots.txt` to the new address |
| `wrangler.jsonc` (both Workers) | routes for the new zone; `ALLOWED_ORIGINS` gets the new origin **and keeps the old one** |
| Beta | `beta.<new>` with its own Access app, as now |
| Access app "HN Admin" | add the new `/admin` and beta hosts |
| `.well-known/security.txt`, IndexNow key, Wayback list | the new address |
| site-analytics | moved to `analytics.thegnus.net`; pages and CSP switched 2026-12-19 |
| GA4, Search Console, Bing | add the new property; Search Console's **Change of Address** tool (Mike) |
| Email (digest sender), `mailto:` links | the new domain, once Email Routing is set up there |
| `docs/sharing` kit, flyers, QR codes | rebuilt; **the flyer step (#yfqfo) waits for this** |
| Android app | `SITE` in `Fetch.kt`, texts, version bump, release. The app id `net.happeningnow.widget` **stays**: changing it would make it a different app that can't update the old one |
| FlightTrack | **another project.** Moved to `flights.thegnus.net`; old rules removed 2026-12-20 |

**Never changes:** the settings-sync salt (`"happening-now settings sync v1"`
in `cloud-sync.js`). It is part of every reader's encryption key. Renaming it
would orphan every sync copy.

## 3. Moving readers without losing their settings

This is the one hard part. Settings live in each browser's storage, **per
address**. A plain 301 redirect lands a reader on the new site with
everything at defaults: their location, sources and watchlist are all gone.

The tool for this already exists: the **transfer link**
(`/settings#import=...`, `settings-backup.js`) carries settings in the part
of the address that servers never see.

- **Pages on the old address** serve one tiny hand-off page, not a bare 301.
  If the browser has saved settings, it packs them into a transfer link and
  goes to the same page on the new site, which imports them silently (no
  prompt; it is the same reader). With nothing saved, it goes straight there.
  A visitor never sees it.
- **Crawlers and anything without JavaScript** get a real 301. Search engines
  need the 301 to carry rankings across.
- **`/v1/*` on the old address keeps answering** (the Worker serves both).
  Installed Android apps call it, and it costs nothing.
- **Installed phone apps (PWAs)** belong to the old address and can't be
  moved. The hand-off page shows them a short "We've moved: install the new
  app" card once, after their settings have been carried over.
- **The widget-app pairing and map consent** (kept outside `cfg`) don't
  travel. The widget app re-pairs on its next "Send to phone widget"; the map
  asks again. That's acceptable.

## 4. Order of work

1. Mike picks the name and registers the domain, and adds it to Cloudflare.
2. Build on beta: the new name everywhere, the new routes, and the hand-off
   page tested against the old beta address with real saved settings (phone
   and desktop, Chrome and Firefox).
3. Live: deploy, check the hand-off and the 301s, then file Search Console's
   Change of Address.
4. Android app release with the new address.
5. Rebuild the sharing kit, then the flyers.
6. **Keep happening-now.net renewed for at least two years, on auto-renew.**
   If it lapses, the redirects die, and someone else can buy the domain and
   catch every old bookmark, link and installed app.

## 5. Cost

One new domain, about $10-15 a year at Cloudflare Registrar, plus keeping the
old one (about $10 a year). Everything else stays on the free plan.
