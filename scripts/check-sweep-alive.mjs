// Fails when the daily feed sweep (cloudflare-sync-worker/src/curate.js) has
// stopped. The sweep emails what it finds, but a sweep that never runs looks
// just like one with nothing to report. The Projects Dashboard runs this
// (MAINTENANCE.md), so a pass counts as the "source integrity" check being done.
//
// It asks whether the sweep is running, not whether every feed is healthy:
// broken feeds are the digest email's job, and are only listed here.
//
//   node scripts/check-sweep-alive.mjs     exit 0 = the sweep is running
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const QUIET_DAYS = 2;   // it runs daily; one missed day is not an alarm
const PASS_DAYS = 21;   // a full pass plus its re-checks takes about 16 days

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks;
try {
  checks = JSON.parse(execSync('npx wrangler kv key get "curate:checks" --binding HN_STATE_DATA --remote', {
    cwd: path.join(root, "cloudflare-sync-worker"), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
  }));
} catch (e) {
  console.error("Couldn't read the sweep's results from KV:", String(e.stderr || e.message).trim().split("\n").pop());
  process.exit(2);
}

const catalogs = ["local-stations", "topic-sources", "news-sources"]
  .map(n => fs.readFileSync(path.join(root, `data/${n}.json`), "utf8")).join("");
// Each row is [day, problem, "direct" | "site", newest story]. A feed just
// dropped from the catalogs keeps its row until the next pass, so skip those.
const rows = Object.entries(checks).filter(([rss]) => catalogs.includes(JSON.stringify(rss)));
if (!rows.length) { console.error("The sweep has no results for any listed feed."); process.exit(1); }

const age = day => Math.floor((Date.now() - Date.parse(day)) / 86400e3);
const newest = rows.map(([, r]) => r[0]).sort().pop();
const overdue = rows.filter(([, r]) => age(r[0]) > PASS_DAYS);
const broken = rows.filter(([, r]) => r[1] && r[2] === "site");

console.log(`Sweep last ran ${newest}; ${rows.length} feeds on record, ${overdue.length} not looked at in ${PASS_DAYS}+ days.`);
for (const [rss, r] of broken) console.log(`  confirmed broken ${r[0]}: ${rss}  (${r[1]})`);
if (age(newest) > QUIET_DAYS) { console.error("The daily sweep has stopped."); process.exit(1); }
if (overdue.length) { console.error("The sweep runs but isn't getting through the list."); process.exit(1); }
