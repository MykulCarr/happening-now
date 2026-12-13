# Admin page plan (2026-12-13)

Mike: "this admin page will be for me to manage these kinds of things"; he
asked for everything below. Each round is built, tested and deployed on its
own. Admin stays behind Cloudflare Access; every write goes through
`/v1/admin/*` (Access JWT plus same-origin check in `admin.mjs`).

## 1. Page pictures schedule (built 2026-12-13)
- Each holiday: on/off, its dates (from/to, month-day), which hat. Add your
  own holidays with one of the existing hats.
- Dawn, dusk and night hours; seasons, time of day and the market pill
  each on/off.
- Overrides: any number of dated ones, not just one.
- Each version says when it starts, how long it lasts and which pages show it.
- Stored in KV (`page-extras-schedule`), read through `/v1/extras` (the
  pages fall back to the built-in calendar when it is empty).

## 2. Notice bar from admin (built 2026-12-13)
- Post, edit and clear the notice (title, message, until) with one click;
  stored in KV and read by `site-status.js` alongside `status.json`.
  `status.json` stays: it still loads on a day the free Worker limit is
  used up, when `/v1` cannot answer.

## 3. Feeds and health (built 2026-12-13)
- Feed tile: the sweep's findings, each feed's last check, dead and stale
  feeds, places with no working local feed, and "re-check now" for one feed
  (the same `fetchFeedUpstream` + `feed-health.mjs` verdict as the sweep).
- Market board: snapshot count against expected, the missing symbols.

## 4. Maintenance and renewals (built 2026-12-13)
- MAINTENANCE.md checks staged into `/admin/` at deploy (private): what is
  due, overdue, last done. "Run now" only for `probe:` checks (a URL the
  Worker can fetch); `run:` checks need Mike's PC and stay with the
  Projects Dashboard.
- Renewals: domain expiry from public RDAP (happening-now.net, thegnus.net),
  security.txt's Expires.
- Deploy tools: each deploy writes what `npm outdated` said into
  `/admin/build.json`; admin shows it and the deploy date.
- Leaving happening-now.net (expires 2027-04-09): FlightTrack, analytics,
  email, widget app, ticked off as each moves.

## 5. Content (built 2026-12-13)
- Reader reports: mark handled; "remove this source" becomes a to-do here
  (the catalogs are files in the repo, so admin cannot edit them directly).
- What's new on About: edited from admin, stored in KV and drawn on About;
  the entries already in the page stay in the HTML so crawlers still see them.
