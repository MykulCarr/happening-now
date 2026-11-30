// Fails (exit 1) when any public page or /v1 endpoint doesn't answer 200.
// Read-only: plain GETs, the same sweep docs/ops-monitoring-checklist.md
// describes (core, legal, robots/sitemap, Worker API). The Projects Dashboard
// runs this from MAINTENANCE.md's `run:`.
const SITE = "https://happening-now.net";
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
if (bad.length) process.exit(1);
