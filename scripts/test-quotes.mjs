// Exercises the watchlist quote cache against a stubbed Cache API and Yahoo.
//
// The point it guards: quotes must never touch KV again (the free plan's
// 1,000 writes a day ran half out on 2026-12-14), and the cache must still
// do its two jobs, saving upstream calls and serving stale over nothing.
//
//   node scripts/test-quotes.mjs
import { getQuotes } from "../cloudflare-sync-worker/src/quotes.js";

class FakeCache {
  constructor() { this.store = new Map(); this.puts = 0; }
  async match(req) { const hit = this.store.get(req.url); return hit ? hit.clone() : undefined; }
  async put(req, res) { this.puts += 1; this.store.set(req.url, res.clone()); }
}
class BrokenCache {
  async match() { throw new Error("cache down"); }
  async put() { throw new Error("cache down"); }
}
// Any KV use at all is a failure.
const env = { HN_STATE_DATA: new Proxy({}, { get() { throw new Error("KV was used"); } }) };

let failures = 0;
const ok = (label, cond) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}`);
  if (!cond) failures += 1;
};

let upstreamCalls = 0;
let upstreamUp = true;
globalThis.fetch = async () => {
  upstreamCalls += 1;
  if (!upstreamUp) return new Response("nope", { status: 503 });
  return new Response(JSON.stringify({ chart: { result: [{ meta: { regularMarketPrice: 100, previousClose: 98, currency: "USD" } }] } }));
};

const cache = new FakeCache();

let r = await getQuotes(env, ["NVDA", "MSFT"], cache);
ok("cold: both quotes returned", r.count === 2 && r.quotes.NVDA.price === 100);
ok("cold: two upstream calls", upstreamCalls === 2);
ok("cold: both stored in the cache", cache.puts === 2);

r = await getQuotes(env, ["NVDA", "MSFT"], cache);
ok("warm: served from the cache, no upstream call", upstreamCalls === 2 && r.count === 2);

// Age the stored copies past the 5-minute window.
for (const [url, res] of cache.store) {
  const entry = await res.clone().json();
  entry.fetchedAt = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  cache.store.set(url, new Response(JSON.stringify(entry)));
}
upstreamUp = false;
r = await getQuotes(env, ["NVDA"], cache);
ok("stale + upstream down: stale copy served", r.quotes.NVDA?.price === 100);

upstreamUp = true;
const before = upstreamCalls;
r = await getQuotes(env, ["NVDA"], cache);
ok("stale + upstream up: refetched", upstreamCalls === before + 1 && r.count === 1);

r = await getQuotes(env, ["AAPL"], new BrokenCache());
ok("a throwing cache can't fail the request", r.quotes.AAPL?.price === 100);

r = await getQuotes(env, ["TSLA"], undefined);
ok("no cache at all still answers", r.quotes.TSLA?.price === 100);

console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
