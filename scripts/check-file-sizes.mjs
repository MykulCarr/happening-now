// Are any source files growing too big? Run monthly by the Projects
// Dashboard (MAINTENANCE.md); exits 1, which emails Mike, when a file passes
// its limit, so trimming happens as files grow rather than in one big split.
//
//   node scripts/check-file-sizes.mjs
//
// The target is TARGET lines per file. A few files were already over it when
// this check was added (2026-12-09); each is held at its size then, so it
// fails only if it grows. When you trim one, lower its ceiling here to its
// new size (the output says when); once it is under TARGET, delete its line.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const TARGET = 1500;
const CEILINGS = {
  "assets/styles.css": 4572,
  "assets/weather.js": 1645,
  "assets/settings.css": 1562,
};
const DIRS = ["assets", "cloudflare-sync-worker/src", "scripts"];
const root = join(new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"), "..");

let failed = false;
for (const dir of DIRS) {
  for (const name of readdirSync(join(root, dir))) {
    if (!/\.(m?js|css)$/.test(name)) continue;
    const rel = `${dir}/${name}`;
    const text = readFileSync(join(root, rel), "utf8");
    const lines = text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
    const limit = CEILINGS[rel] ?? TARGET;
    if (lines > limit) {
      failed = true;
      console.log(`TOO BIG  ${rel}: ${lines} lines (limit ${limit}). Split it by feature or trim it.`);
    } else if (CEILINGS[rel] && lines < CEILINGS[rel]) {
      console.log(`trimmed  ${rel}: ${lines} lines; lower its ceiling from ${CEILINGS[rel]} to ${lines}${lines <= TARGET ? " (or remove it: under target)" : ""}`);
    } else if (CEILINGS[rel]) {
      console.log(`over target  ${rel}: ${lines} lines (target ${TARGET}); trim when next touched`);
    }
  }
}
for (const rel of Object.keys(CEILINGS)) {
  try { readFileSync(join(root, rel)); } catch { console.log(`gone  ${rel}: remove its ceiling`); }
}
process.exit(failed ? 1 : 0);
