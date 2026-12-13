// happening-now.net after the move to thegnus.net (docs/rename-plan.md).
//
// Every address 301s to the same path on the new site, so search engines
// carry rankings across and Search Console's Change of Address accepts it.
// Pages get "#moved" on the end: the new site (assets/look.js) sees it and,
// if this browser has no settings there yet, sends the reader to /carry
// here, the one place that can still read what the old address stored.
// /carry packs those settings into the address after "#" (servers never see
// that part) and goes straight back. A reader with nothing saved just stays.
//
// /v1/* never reaches this Worker: the API Worker's route
// (happening-now.net/v1/*) is more specific, so installed widget apps keep
// working on the old address.

const NEW_SITE = {
  "happening-now.net": "https://thegnus.net",
  "www.happening-now.net": "https://thegnus.net",
  "beta.happening-now.net": "https://beta.thegnus.net",
};

// What moves, and nothing else: settings and the reader's own choices, never
// the feed and weather caches. assets/look.js accepts only these same keys.
const CARRY_KEYS = [
  "jas_cfg_v3", "jas_welcomed_v1", "hn_tour_v1", "hn_cloudsync_v1", "hn_backup_v1",
  "hn_layout_news_v1", "hn_layout_stocks_v1", "hn_layout_today_v1", "hn_topic_edit_v1",
  "jas_stock_news_mode_v1", "jas_geo_pref_v1", "jas_geo_pref", "hn_active_location_v1",
  "hn_map_consent_v1", "hn_widget_link_v1", "hn_reported_v1", "hn_pulse_v1",
];

const carryPage = (site) => `<!doctype html>
<meta charset="utf-8"><meta name="robots" content="noindex">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>The Gnus! has moved</title>
<body style="background:#0c3142;color:#f5e9d6;font:16px system-ui,sans-serif;padding:24px">
<p>Bringing your settings to <a style="color:#ee9020" href="${site}/">${site.replace("https://", "")}</a>...</p>
<script>
(function () {
  var to = new URLSearchParams(location.search).get("to") || "/";
  if (to.charAt(0) !== "/" || to.charAt(1) === "/" || to.charAt(1) === "\\\\") to = "/";
  var keys = ${JSON.stringify(CARRY_KEYS)}, out = {}, n = 0;
  keys.forEach(function (k) { var v = localStorage.getItem(k); if (v != null) { out[k] = v; n++; } });
  // /carry?check=1 only reports what this address holds, and moves nothing.
  if (new URLSearchParams(location.search).get("check")) {
    var cfg = {}; try { cfg = JSON.parse(out.jas_cfg_v3 || "{}"); } catch (e) { }
    document.body.textContent = n ? "This address holds " + n + " saved item(s): " + Object.keys(out).join(", ")
      + ". Logo set: " + (cfg.logo || "none") + ", place: " + (cfg.zipCode || "none") + "." : "Nothing is saved on this address in this browser.";
    return;
  }
  var bytes = new TextEncoder().encode(JSON.stringify(out)), bin = "";
  for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  var packed = btoa(bin).replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/, "");
  location.replace(${JSON.stringify(site)} + to + (n ? "#moved-carry=" + packed : "#moved-none"));
})();
</script>`;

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
    if (url.pathname === "/carry") {
      return new Response(carryPage(site), { headers: { ...security, "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store",
        "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'" } });
    }
    if (url.pathname === "/sw.js") {
      return new Response(RETIRED_SW, { headers: { ...security, "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-store" } });
    }
    // Pages (no file extension, or .html) carry the #moved mark; files don't.
    const page = !/\.[a-z0-9]+$/i.test(url.pathname) || url.pathname.endsWith(".html");
    return new Response(null, { status: 301, headers: { Location: site + url.pathname + url.search + (page ? "#moved" : "") } });
  },
};
