// Fails while a source Mike asked to drop on /admin (Reports, "Ask to drop
// this source") is still in a catalog. The catalogs are files in this repo,
// so dropping one is a session's job; this check is what makes the request
// visible. The Projects Dashboard runs it (MAINTENANCE.md) and emails the day
// it fails. Clears by itself once the feed is gone from data/*.json.
//
//   node scripts/check-admin-requests.mjs     exit 0 = nothing waiting
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let raw;
try {
  raw = execSync('npx wrangler kv key get "reports:handled" --binding HN_STATE_DATA --remote', {
    cwd: path.join(root, "cloudflare-sync-worker"), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
  });
} catch (e) {
  // A missing key is "nothing marked yet"; anything else is a failed check.
  if (/not found/i.test(`${e.stdout}${e.stderr}`)) { console.log("Nothing marked yet."); process.exit(0); }
  console.error("Couldn't read the marks from KV:", (e.stderr || e.message).trim().split("\n").pop());
  process.exit(2);
}
const marks = JSON.parse(raw || "{}");
const listed = fs.readFileSync(path.join(root, "data/local-stations.json"), "utf8")
  + fs.readFileSync(path.join(root, "data/topic-sources.json"), "utf8")
  + fs.readFileSync(path.join(root, "data/news-sources.json"), "utf8");
const waiting = Object.entries(marks).filter(([k, v]) => v.action === "drop" && listed.includes(JSON.stringify(k.split("\n")[0])));
if (!waiting.length) { console.log("No drop requests waiting."); process.exit(0); }
console.log(`Sources Mike asked to drop on /admin (Reports), still in the catalogs (${waiting.length}):`);
for (const [k, v] of waiting) { const [feed, reason] = k.split("\n"); console.log(`  ${feed}  (reported: ${reason}; asked ${v.day})`); }
process.exit(1);
