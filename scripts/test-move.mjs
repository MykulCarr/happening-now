// The move from happening-now.net to thegnus.net (docs/rename-plan.md):
// the old address's Worker (scripts/old-domain-worker.js), run against
// stand-in requests. npm run test:move
import fs from "node:fs";
import worker from "./old-domain-worker.js";

let failures = 0;
const ok = (name, cond) => { console.log(`${cond ? "PASS" : "FAIL"}  ${name}`); if (!cond) failures++; };
const get = (url) => worker.fetch(new Request(url));

let r = await get("https://happening-now.net/weather?zip=10001");
ok("a page 301s to the same path on thegnus.net", r.status === 301 && r.headers.get("Location") === "https://thegnus.net/weather?zip=10001");
r = await get("https://happening-now.net/");
ok("the home page 301s to the new home page", r.status === 301 && r.headers.get("Location") === "https://thegnus.net/");
r = await get("https://happening-now.net/assets/widget-app/version.json");
ok("files 301 too (old widget apps find the update)", r.status === 301 && r.headers.get("Location") === "https://thegnus.net/assets/widget-app/version.json");
r = await get("https://beta.happening-now.net/markets");
ok("old beta goes to new beta", r.headers.get("Location") === "https://beta.thegnus.net/markets");
r = await get("https://happening-now.net/sw.js");
ok("the old service worker is replaced by one that retires itself", r.status === 200 && (await r.text()).includes("unregister()"));
r = await get("https://happening-now.net/carry?to=/weather");
ok("/carry hands nothing over any more: it just redirects", r.status === 301);

// happening-now.net lapses 2027-04-09 and anyone may buy it then. Nothing on
// thegnus.net may take settings from it or let its pages call our API.
const look = fs.readFileSync(new URL("../assets/look.js", import.meta.url), "utf8");
ok("look.js takes nothing from the old domain", !/happening-now|moved-carry|#moved/.test(look));
const api = fs.readFileSync(new URL("../cloudflare-sync-worker/wrangler.jsonc", import.meta.url), "utf8");
ok("the API trusts no happening-now.net origin", !/ALLOWED_ORIGINS"\s*:\s*"[^"]*happening-now\.net/.test(api));
const headers = fs.readFileSync(new URL("../_headers", import.meta.url), "utf8");
ok("the CSP lets pages connect to no happening-now.net address", !/connect-src[^;\n]*happening-now\.net/.test(headers));

console.log(failures ? `\n${failures} check(s) failed` : "\nall passed");
process.exit(failures ? 1 : 0);
