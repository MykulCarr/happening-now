// happening-now.net after the move to thegnus.net (docs/rename-plan.md).
//
// Every address 301s to the same path on the new site, so search engines
// carry rankings across and Search Console's Change of Address accepts it.
// It used to hand a reader's saved settings across too (/carry, received by
// assets/look.js); that was removed 2026-12-20, before the domain lapses on
// 2027-04-09, so thegnus.net never takes anything from an address a stranger
// could buy.
//
// /v1/* never reaches this Worker: the API Worker's route
// (happening-now.net/v1/*) is more specific, so installed widget apps keep
// working on the old address until it lapses.

const NEW_SITE = {
  "happening-now.net": "https://thegnus.net",
  "www.happening-now.net": "https://thegnus.net",
  "beta.happening-now.net": "https://beta.thegnus.net",
};

// Replaces the old site's service worker: it empties its caches, steps
// aside and reloads any open page, which then gets the 301 above.
const RETIRED_SW = `self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: "window" })) c.navigate(c.url);
})()));`;

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const site = NEW_SITE[url.hostname] || "https://thegnus.net";
    const security = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" };
    if (url.pathname === "/sw.js") {
      return new Response(RETIRED_SW, { headers: { ...security, "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-store" } });
    }
    return new Response(null, { status: 301, headers: { Location: site + url.pathname + url.search } });
  },
};
