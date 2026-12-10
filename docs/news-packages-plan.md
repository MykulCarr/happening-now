# News packages: the plan (not built)

Written 2026-12-09. The sharing letters now offer a **custom news package**:
a set of sources picked for one hospital unit, department, school or
company, which Mike looks after. Today that is done by hand. This is how it
would work if real requests come in. **Build nothing here until one does.**

## What a package is

A named set of choices, nothing more:

- news sources per tab (national, international, topics, local, state);
- market board tiles and a watchlist, if wanted;
- a name and a short note ("Picked for the 4 West nurses' station").

It **never** holds a location, a ZIP or anything about a person. Each reader
keeps their own place and their own weather.

Every source in it meets the site's usual rules: free to read, a working
feed (`npm run check-feeds`), publisher-direct. A request for anything else
gets a polite no, and the reason.

## Today (phase 0): by hand

- **A screen** (lobby, break room, waiting room): Mike sets up the Today
  view (`/widget?w=all`) on that screen's browser himself and changes it on
  request. Nothing new is needed.
- **Staff phones:** not yet. The transfer link in Settings must not be used
  for this: it carries every setting, including the maker's saved location,
  and replaces the reader's own setup. Its warning ("only continue if the
  link is one you made yourself") is right for what it is.

## If it becomes worth building (phase 1)

Three small pieces. All of them are Mike's and live behind Access.

1. **Admin editor** (a tile on `/admin`): make, edit and retire packages,
   pick sources from the same catalogs the site uses. A package that
   contains a feed `check-feeds` reports dead or stale is flagged there.
2. **Storage:** a `packages` table in D1 (`slug`, `name`, `note`, `choices`
   as JSON, `updated`). Writes only through `/v1/admin/*`, after the Access
   check in `admin.mjs`.
3. **A public, read-only package:** `/v1/packages/<slug>` answers the
   package's choices and nothing else, edge-cached. A reader arrives at
   `happening-now.net/p/<slug>` (from a link or a QR code on a
   unit-specific flyer) and sees a plain card: "*Package for 4 West:
   12 news sources, 6 market tiles. Your location and other settings stay
   as they are.*" with **Add to my page** and **No thanks**.

Adding **merges**: it fills the news and market lists and leaves location,
theme, text size and everything else alone. The reader can change or
remove anything afterwards, as with any source.

## Phase 2: updates that flow (only if asked)

The point of "I'll manage it" is that a change Mike makes reaches everyone.
A reader who added a package can tick **Keep it up to date**: `cfg.package`
then holds the slug, and each visit reads `/v1/packages/<slug>` (one cached
request) and applies changes Mike made since. Unticking stops it. Their own
edits on top are kept; only what the package itself added or removed moves.

## Phase 3: an API for signage (only if asked)

Some institutions run screens through a signage system that wants JSON,
not a web page. `/v1/packages/<slug>/headlines` could return the package's
current headlines. It counts against the 100,000 free daily Worker
requests, so it would need a key per institution, a rate limit and a
look at the cost before anything is promised.

## For them (the institution)

- **What they get:** a page and screens with news chosen for their people,
  free, no ads, no sign-up, kept current by one named person.
- **What they do:** name a contact, suggest sources, approve the list. They
  can ask for changes or a take-down any time.
- **What they don't get:** any data about their staff or students. The site
  collects none (see `privacy.html`); a package changes nothing there.
- **Not an endorsement either way:** it stays a personal project; they are
  not sponsoring it and it does not speak for them.

## For us

- **Workload:** each package is a list to look after. Cap it at what Mike
  can actually keep current; say so when offering.
- **Privacy:** reading a package tells the Worker only that someone opened
  that slug, the same as reading any feed. `privacy.html` gets a short
  paragraph in the same commit that ships phase 1.
- **Cost:** a cached read per visit; nothing near the free limits for a few
  institutions. Phase 3 is the only part that could cost money.
- **Beta first,** like everything live: build and try it on
  `beta.happening-now.net` with its own D1 table.

## Where it would come from

Hospitals (one per unit or area), universities (departments, residence
halls, libraries, student unions), and the same pitch to other colleges and
companies. The letter templates in `docs/sharing/` carry the offer.
