// Fails (exit 1) when any public page or /v1 endpoint doesn't answer 200.
// Read-only: plain GETs, the same sweep docs/ops-monitoring-checklist.md
// describes (core, legal, robots/sitemap, Worker API). The Projects Dashboard
// runs this from MAINTENANCE.md's `run:`.
const SITE = "https://thegnus.net";
const PATHS = [
  "/", "/weather", "/markets", "/settings", "/sources", "/about", "/android",
  "/feedback", "/widget?w=all", "/privacy", "/terms",
  "/robots.txt", "/sitemap.xml", "/.well-known/security.txt",
  "/v1/health", "/v1/markets/snapshot", "/v1/markets/calendar",
  "/v1/stocks/quotes?symbols=NVDA",
];

const results = await Promise.all(PATHS.map(async (path) => {
  try {
    // Clean paths should answer 200 directly, so a redirect counts as a fault.
    const res = await fetch(SITE + path, { redirect: "manual", signal: AbortSignal.timeout(20000) });
    return { path, status: res.status };
  } catch (err) {
    return { path, status: `error: ${err.message}` };
  }
}));

const bad = results.filter((r) => r.status !== 200);
for (const r of results) console.log(`${r.status === 200 ? "ok  " : "FAIL"} ${r.status} ${r.path}`);
console.log(`${results.length - bad.length} of ${results.length} answered 200`);

// http:// must forward to https://, or Google indexes a second copy of every
// page ("Alternate page with proper canonical tag", Search Console, 2026-12-20).
// The fix is Cloudflare's "Always Use HTTPS" on the thegnus.net zone.
let httpOk = false;
try {
  const res = await fetch("http://thegnus.net/", { redirect: "manual", signal: AbortSignal.timeout(20000) });
  httpOk = res.status >= 300 && res.status < 400 && (res.headers.get("location") || "").startsWith("https://");
  console.log(`${httpOk ? "ok  " : "FAIL"} ${res.status} http://thegnus.net/ -> ${res.headers.get("location") || "(no redirect)"}`);
} catch (err) {
  console.log(`FAIL http://thegnus.net/ error: ${err.message}`);
}
if (bad.length || !httpOk) process.exit(1);
