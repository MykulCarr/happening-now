# Copyright and terms check — 2026-11-30

What the site shows from other people's content, what their terms say, and
what still needs a decision. Re-check when a new kind of content is added.

## What the pages show (checked in code)

- **News cards** (`assets/news.js` `createRssItem`): date, title, and the
  feed's own description cut to **240 characters** with tags stripped
  (`assets/common-feeds.js`). The whole card is a link to the publisher.
  No full article text is ever fetched or shown; the proxy even drops
  `<content:encoded>` for readers (`rss-cache.mjs` `trimForReaders`).
- **Images:** feed images are parsed but rendered **only** for sources with
  `"embed": true`, which `data/topic-sources.json` `_meta.copyright` limits to
  licences that allow it. Today that is xkcd alone (CC BY-NC 2.5), shown with
  its credit line and loaded from xkcd's own server. Headline cards load no
  publisher images.
- **Markets headlines, Today view, Android widget:** titles and links only.
- **Source logos:** small favicons via `/v1/favicon` (Google's favicon
  service, proxied). Logos as source identification next to a link is normal
  practice; no logo is stored or redistributed.
- `sources.html` already says publicly: headlines, short summaries and links,
  no copied articles, no paywall workarounds, and offers removal on request.

Verdict: matches "headlines, short snippets, links back". Nothing to change.

## Feed terms — which allow display

Headline + link + the publisher's own RSS summary is the use RSS exists for,
and most publishers say nothing more. Per-publisher terms were checked for the
12 default sources plus UPI (wire). Most terms pages refused automated fetches
(403 / timeout), so this is **incomplete**:

| Source | Terms say | Status |
| --- | --- | --- |
| Fox News | footer: material "may not be published, broadcast, rewritten, or redistributed"; RSS not addressed | restricts in general wording |
| Al Jazeera | "only for your own personal, non-commercial use"; links must not be framed | personal / non-commercial |
| France 24 | feed itself carries only a © credit; terms not read | silent |
| NPR, CBS, Axios, The Hill, NBC, Guardian, DW, CNA, Africanews, UPI | page refused or not found | not checked |

Notes:
- We never frame or rewrite articles; every item links out, so Al Jazeera's
  framing clause is met. Their "non-commercial" wording fits a site with no
  ads, no paywall and no revenue — that would need revisiting if the site
  ever made money.
- Fox's footer is standard boilerplate aimed at republishing articles; the
  site shows their own feed summary and links back, which is what the feed is
  offered for. Lowest-risk option if it ever matters: show Fox (and any
  restricting feed) as title + link only, no summary.
- Practical safeguard already in place: the removal offer on `/sources`.
- Not done: the ~400 local and topic feeds. Checking each publisher's terms
  by hand is not proportionate; the removal offer is the backstop.

## Yahoo Finance — flagged

Yahoo's `query1/query2.finance.yahoo.com` endpoints (v7 spark, v8 chart,
v1 search and screener, v7 quote) are **unofficial**. Yahoo publishes no API
for them, and its terms forbid automated access and redistribution of its
data. They feed the board snapshot (`cloudflare-sync-worker/src/markets.js`),
watchlist quotes (`quotes.js`), the quote pop-up charts, movers charts and
symbol search, all through `/v1/rss/raw`.

Risk: Yahoo can block Worker IPs or change the endpoints without notice
(the v7 *quote* endpoint already needs a crumb), and the use is not licensed.

Fallback plan, in order:
1. **Already there:** Finnhub (`/v1/stocks/quote`, official API, free tier)
   covers single watchlist quotes when Yahoo misses. Its free tier is limited
   to 60 calls a minute (its exact licence terms were not re-read here).
2. **If Yahoo blocks or Mike wants a licensed source:** move the board and
   watchlist to an official keyed API with a free tier (candidates: Finnhub
   for US stocks, Twelve Data or Alpha Vantage for indices/FX/commodities),
   keeping the existing per-symbol KV cache so many readers cost one call.
   Some board tiles (non-US indices, some commodities) may have no free
   licensed source; per "real data or nothing" those tiles would be hidden
   rather than faked.
3. Charts and symbol search would need the same API's history and search
   endpoints, or be dropped.

That is a product decision (new API keys, possibly fewer tiles), so it is on
YOUR-TURN.md rather than done here.

## Privacy policy coverage

- **GA4:** covered (`privacy.html`, cookieless Consent Mode, what it receives,
  link to Google's policy).
- **Favicons:** the policy said "the icon service" without naming it. Now
  names Google's public favicon service (2026-11-30), still noting it sees
  the proxy, not the reader. Ships with the next deploy.

## LICENSE

None added. The repo is public; with no LICENSE the code and the curated
catalogs stay all-rights-reserved by default, which is the cautious choice
for a live site. Adding an open licence is Mike's call, not needed for this
check.
