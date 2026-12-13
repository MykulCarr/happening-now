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
- **Phase 2:** the address. It starts once Mike adds `thegnus.net` and
  `beta.thegnus.net` to the Cloudflare Access app.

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
| site-analytics (`analytics.happening-now.net`) | **another project.** Either it stays on the old address (it works) or it moves in its own session: a `todo site-analytics` request |
| GA4, Search Console, Bing | add the new property; Search Console's **Change of Address** tool (Mike) |
| Email (digest sender), `mailto:` links | the new domain, once Email Routing is set up there |
| `docs/sharing` kit, flyers, QR codes | rebuilt; **the flyer step (#yfqfo) waits for this** |
| Android app | `SITE` in `Fetch.kt`, texts, version bump, release. The app id `net.happeningnow.widget` **stays**: changing it would make it a different app that can't update the old one |
| FlightTrack (`flights.happening-now.net`) | **another project.** It can stay where it is as long as the old domain is renewed |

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
