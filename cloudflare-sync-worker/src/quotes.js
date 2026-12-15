// Watchlist quotes, cached one symbol at a time.
//
// The watchlist can't ride the markets snapshot: its symbols are whatever each
// visitor added, so there is no fixed bundle to build. What it can share is the
// snapshot's provider. Every watchlist symbol used to enter the browser's
// fallback chain at Finnhub, whose free tier is 60 calls a minute across all
// visitors — so a single page load with a handful of tickers drew 429s
// (NVDA, MSFT, AAPL and TSLA all hit it on 2026-08-24). Yahoo's v8 chart
// endpoint needs no key, and already fills all 47 board tiles from this Worker.
//
// Caching per symbol rather than per request is what makes a shared watchlist
// nearly free: two visitors holding NVDA cost one upstream call between them,
// and only the tickers nobody else watches are ever fetched fresh.
//
// Cache API, not KV (2026-12-14). Every refresh of a stale symbol was a KV
// write, and the free plan allows 1,000 a day for the whole account: one
// phone widget waking every 30 minutes with 18 symbols is ~860 by itself,
// and Cloudflare emailed that half the day's writes were gone. Cache API
// writes have no daily cap. Entries are per data centre, so a reader in a
// cold one pays one Yahoo call; for a 5-minute quote that is nothing.

import { fetchYahooChartQuote, mapWithConcurrency } from "./markets.js";

// Cache API keys are URLs that are never fetched; any constant host of ours.
const KEY_ORIGIN = "https://quote-cache.happening-now.net";
const FRESH_MS = 5 * 60 * 1000;
// Kept well past FRESH_MS on purpose, so a bad minute upstream still has a
// stale copy to fall back on rather than blanking the card.
const KEEP_S = 60 * 60;
const MAX_SYMBOLS = 25;
const FETCH_CONCURRENCY = 6;

// Yahoo's own symbols use dots, dashes, carets and equals signs (BRK-B, ^GSPC,
// GC=F). Anything outside that set is a caller mistake, not a ticker.
const SYMBOL_RE = /^[A-Z0-9.^=-]{1,12}$/;

export function parseSymbols(raw) {
  const seen = new Set();
  String(raw || "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    // The page stores some symbols exchange-qualified (NASDAQ:NVDA); Yahoo
    // wants the bare ticker, which is what the last segment always is.
    .map((s) => (s.includes(":") ? s.split(":").pop() : s))
    .filter((s) => SYMBOL_RE.test(s))
    .forEach((s) => seen.add(s));
  return Array.from(seen).slice(0, MAX_SYMBOLS);
}

const quoteKey = (symbol) => new Request(`${KEY_ORIGIN}/v1/${encodeURIComponent(symbol)}`);

async function readCached(cache, symbol) {
  try {
    const hit = await cache.match(quoteKey(symbol));
    return hit ? await hit.json() : null;
  } catch {
    return null;
  }
}

// `cache` is a parameter so the test can hand in a stand-in.
export async function getQuotes(env, symbols, cache = globalThis.caches?.default) {
  const cached = cache
    ? await mapWithConcurrency(symbols, FETCH_CONCURRENCY, (s) => readCached(cache, s))
    : symbols.map(() => null);

  const quotes = {};
  const stale = {};
  const misses = [];

  symbols.forEach((symbol, i) => {
    const entry = cached[i];
    const age = entry?.fetchedAt ? Date.now() - Date.parse(entry.fetchedAt) : Infinity;
    if (entry && age < FRESH_MS) {
      quotes[symbol] = entry;
    } else {
      if (entry) stale[symbol] = entry;
      misses.push(symbol);
    }
  });

  const fetched = await mapWithConcurrency(misses, FETCH_CONCURRENCY, async (symbol) => {
    const quote = await fetchYahooChartQuote(symbol);
    if (!quote) return null;

    const entry = { symbol, ...quote, fetchedAt: new Date().toISOString() };
    try {
      await cache?.put(quoteKey(symbol), new Response(JSON.stringify(entry), {
        headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${KEEP_S}` },
      }));
    } catch {
      // A cache write failing shouldn't cost the caller a quote it already has.
    }
    return entry;
  });

  fetched.forEach((entry, i) => {
    const symbol = misses[i];
    // Serve stale rather than nothing — the same rule the markets snapshot
    // follows. A symbol with no copy at all is simply left out, and the page
    // falls through to its own per-symbol providers for it.
    const value = entry || stale[symbol];
    if (value) quotes[symbol] = value;
  });

  return { fetchedAt: new Date().toISOString(), count: Object.keys(quotes).length, quotes };
}
