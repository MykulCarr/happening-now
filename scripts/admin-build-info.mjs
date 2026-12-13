// Writes <staged site>/admin/build.json for the admin's Upkeep tile (admin
// round 4, 2026-12-13). Run by stage-public-assets.ps1, so every beta and
// production deploy refreshes it. It sits under /admin/, behind Cloudflare
// Access, so it can say private things. It holds:
//   - when this build was made, and from which commit;
//   - the checks and dependencies in MAINTENANCE.md, parsed the way the
//     Projects Dashboard reads them;
//   - whether the deploy tools were current at build time (npm outdated);
//   - what still points at happening-now.net, found by searching the repo,
//     so the "leaving the old address" list ticks itself off.
//
//   node scripts/admin-build-info.mjs <staged site folder>
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2];
if (!out) { console.error("usage: node scripts/admin-build-info.mjs <staged site folder>"); process.exit(2); }

const sh = (cmd) => { try { return execSync(cmd, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch (e) { return (e.stdout || "").trim(); } };

// "- check: What | every: 30d | last: ... | probe: ..." -> { what, every, last, ... }
function parseMaintenance(text) {
  const checks = [], deps = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^- (check|dep): (.*)$/.exec(line);
    if (!m) continue;
    const [what, ...rest] = m[2].split(" | ");
    const row = { what: what.trim() };
    for (const part of rest) {
      const i = part.indexOf(":");
      if (i > 0) row[part.slice(0, i).trim()] = part.slice(i + 1).trim();
    }
    (m[1] === "check" ? checks : deps).push(row);
  }
  return { checks, deps };
}

// npm outdated --json: {} when current; { name: { current, latest } } when behind.
function outdated(args) {
  try { return JSON.parse(sh(`npm outdated --json ${args}`) || "{}"); } catch { return { error: "npm outdated failed" }; }
}

// Each piece of the move off happening-now.net, and where it would still show.
const LEAVING = [
  { what: "Usage counts collector (analytics.happening-now.net, the site-analytics project)", files: /\.(html|js)$/, dirs: [".", "assets"], find: "analytics.happening-now.net" },
  { what: "Digest and reminder email sender (needs Email Routing on thegnus.net first)", files: /^mailer\.mjs$/, dirs: ["cloudflare-sync-worker/src"], find: "@happening-now.net" },
  { what: "Android widget app's site address (a new app release)", files: /\.kt$/, dirs: ["android-widget/app/src/main/java/net/happeningnow/widget"], find: "happening-now.net" },
  { what: "Admin's Cloudflare view (zone and host)", files: /^cf-analytics\.mjs$/, dirs: ["cloudflare-sync-worker/src"], find: "happening-now.net" },
  { what: "Name we give publishers when fetching feeds", files: /^upstream-headers\.mjs$/, dirs: ["cloudflare-sync-worker/src"], find: "happening-now.net" },
  { what: "Local previews' data address (common.js)", files: /^common\.js$/, dirs: ["assets"], find: "https://happening-now.net" },
];
function leaving() {
  return LEAVING.map(({ what, files, dirs, find }) => {
    const where = [];
    for (const dir of dirs) {
      const abs = path.join(root, dir);
      if (!fs.existsSync(abs)) continue;
      for (const name of fs.readdirSync(abs)) {
        if (!files.test(name)) continue;
        const file = path.join(abs, name);
        if (fs.statSync(file).isFile() && fs.readFileSync(file, "utf8").includes(find)) where.push(path.relative(root, file).replaceAll("\\", "/"));
      }
    }
    return { what, done: where.length === 0, where };
  });
}

const info = {
  builtAt: new Date().toISOString(),
  commit: sh("git rev-parse --short HEAD"),
  dirty: sh("git status --porcelain").length > 0,
  ...parseMaintenance(fs.readFileSync(path.join(root, "MAINTENANCE.md"), "utf8")),
  tools: { local: outdated("esbuild"), global: outdated("-g wrangler") },
  leaving: leaving(),
};
fs.mkdirSync(path.join(out, "admin"), { recursive: true });
fs.writeFileSync(path.join(out, "admin", "build.json"), JSON.stringify(info));
console.log(`admin/build.json: ${info.checks.length} checks, ${info.leaving.filter((l) => !l.done).length} old-address items left`);
