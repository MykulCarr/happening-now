# Plan: Markets off Yahoo's unofficial endpoints (#splk3 / #9e9vu)

Written 2026-11-30. **Decided 2026-12-01: C, keep Yahoo.** Mike chose to
leave Markets as it is. Nothing below was built. Don't re-propose A or B
unless Yahoo starts blocking the Worker or the site starts making money (paid
display rights would then matter). The risk is known and accepted: Yahoo's terms
don't allow this use, and the endpoints can stop working any day.

## What uses Yahoo today

| Feature | File | Yahoo endpoint |
| --- | --- | --- |
| Board, ~144 tiles in 7 groups | `cloudflare-sync-worker/src/markets.js` | v7 spark (batched 20) |
| Watchlist quotes | `cloudflare-sync-worker/src/quotes.js` | v8 chart |
| Pop-up charts 1D/1W/1M/1Y | `assets/quote-popup.js`, `assets/common-stocks.js` | v8 chart via `/v1/rss/raw` |
| Movers cards + their month charts | `assets/common-stocks.js`, `assets/markets-movers.js` | v1 screener, v7 spark |
| Settings symbol search / lookup | `assets/settings-stock-lookup.js` | v1 search, v7 quote |
| Per-stock news | `assets/markets-news.js` | Yahoo RSS feed (a real public feed; not in scope) |

Board groups: US indices 17, world indices 33, commodities 24 (futures),
rates/FX pairs/yields 12, crypto 15, currencies ~43.

## The finding that changes the plan

The plan was "an official API with a free key". Checked 2026-11-30:
**no free tier I found lets a public website show stock or index prices.**

- **Finnhub free**: "personal use" licence; candles (charts) not on free.
- **Twelve Data Basic (free, 800 calls/day)**: "internal non-display use
  only". Showing prices to the public starts at the **Venture plan, listed
  $149/month** (US/EU real-time); non-US price data needs their approval.
- Alpha Vantage, FMP, Tiingo, Polygon/Massive free tiers: same idea (personal
  use, or far too few calls). Not re-read one by one.
- Index and futures prices are licensed by the exchanges and index owners
  (S&P, Dow Jones, CME...). That is why free official tiers don't include them.

What **can** be shown free and legitimately:

- **Crypto**: CoinGecko Demo key, free, **attribution required**
  ("Data by CoinGecko"), 10,000 calls a month, ~30 a minute.
- **Currencies**: the ECB's daily euro reference rates (keyless, official).
  Daily, so the tiles go back to "daily rate" with a day-on-day change.
- **US Treasury yields**: Treasury's daily par yield curve (keyless, official).

So "move to an official API" really means one of these:

## The three options

**A. Pay for display rights (keeps nearly everything).** Twelve Data Venture
(~$149/month). One keyed API for board, watchlist, charts, movers and symbol
search. Survives: US stocks/ETFs, US indices, FX pairs, currencies, crypto,
probably the big world indices (needs their OK for non-US). Likely lost:
commodity futures (24 tiles), the smaller world indices; check their symbol
list after sign-up. Credits: the board refreshing every 15 min costs about
14,000 credits a day, so the plan's limit has to be checked, or the board
refreshes less often.

**B. Free and licensed (board shrinks a lot).** Keep only what is free to
show: crypto (CoinGecko, with its credit line), currencies (ECB, daily),
Treasury yields (daily). **Lost:** all US and world indices, commodities,
the watchlist of stocks, pop-up charts for stocks, movers, symbol search. The
Markets page becomes crypto + FX + rates + the calendar and news. The Today
view and Android widget lose their markets and watchlist rows.

**C. Keep Yahoo (as now).** Works, unlicensed, can be blocked any day.
Already the documented choice in `docs/copyright-terms-check.md`; Finnhub is
the fallback for single watchlist quotes.

**My recommendation: B for crypto/currencies/yields now (free, honest data,
small change), and decide A vs C for stocks and indices on cost.** If $149/month
is not worth it for a hobby site, C stays the stocks/indices source with its
risk written down, which is what it is today.

## How it would be built (whichever option)

- All provider calls in the Worker, never in the browser: one small module per
  provider (`coingecko.mjs`, `ecb.mjs`, `treasury.mjs`, or `twelvedata.mjs`)
  feeding the same snapshot shape `markets.js` builds now, so the page code
  barely changes. The board's single KV bundle and the watchlist's per-symbol
  5-minute cache stay; they are what keep calls low.
- Charts and symbol search go through new first-party routes
  (`/v1/stocks/chart`, `/v1/stocks/search`) instead of `/v1/rss/raw`, and
  `query1/query2.finance.yahoo.com` come out of `JSON_PASSTHROUGH_HOSTS`.
- `MARKET_INDEX_DEFS` (common.js) and `INSTRUMENTS` (markets.js) lose the same
  keys together; a saved config holding a removed key just drops it.
- Attribution ("Prices: CoinGecko" etc.) in the board footer, on `sources.html`
  and in `privacy.html`'s third-party list (no reader data reaches them; the
  Worker calls them).
- Tested on beta first; `npm run test:*` stubs for each new module.

## Keeping the key out of git

- Production: `wrangler secret put COINGECKO_KEY` (and/or `TWELVEDATA_KEY`)
  in `cloudflare-sync-worker/`. Beta: the same against `happening-now-sync-beta`.
  Secrets live in Cloudflare, not in `wrangler.jsonc`.
- Local `wrangler dev`: a `.dev.vars` file, already git-ignored (`.gitignore`
  has `.dev.vars*`). A `.dev.vars.example` with an empty value can be committed.
- Code reads `env.COINGECKO_KEY` and serves nothing for that group when it is
  missing, like `FINNHUB_KEY` today. Never in `assets/` (see the 2026-08 leak).
- Mike types the key into the `wrangler secret put` prompt himself, so it
  never lands in a chat transcript.

## Sources checked

- https://finnhub.io/pricing
- https://twelvedata.com/pricing and
  https://support.twelvedata.com/en/articles/5332349-commercial-and-personal-usage
- https://www.coingecko.com/en/api/pricing
