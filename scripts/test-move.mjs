// The move from happening-now.net to thegnus.net (docs/rename-plan.md):
// the old address's Worker (scripts/old-domain-worker.js) and the new
// site's receiver (the first block of assets/look.js), run against stand-in
// browsers. npm run test:move
import fs from "node:fs";
import vm from "node:vm";
import worker from "./old-domain-worker.js";

let failures = 0;
const ok = (name, cond) => { console.log(`${cond ? "PASS" : "FAIL"}  ${name}`); if (!cond) failures++; };
const get = (url) => worker.fetch(new Request(url));

// 1. Redirects
let r = await get("https://happening-now.net/weather?zip=10001");
ok("a page 301s to the same path on thegnus.net, marked #moved", r.status === 301 && r.headers.get("Location") === "https://thegnus.net/weather?zip=10001#moved");
r = await get("https://happening-now.net/");
ok("the home page 301s to the new home page", r.status === 301 && r.headers.get("Location") === "https://thegnus.net/#moved");
r = await get("https://happening-now.net/about.html");
ok(".html pages are marked too", r.headers.get("Location") === "https://thegnus.net/about.html#moved");
r = await get("https://happening-now.net/assets/widget-app/version.json");
ok("files 301 without the mark", r.status === 301 && r.headers.get("Location") === "https://thegnus.net/assets/widget-app/version.json");
r = await get("https://beta.happening-now.net/markets");
ok("old beta goes to new beta", r.headers.get("Location") === "https://beta.thegnus.net/markets#moved");
r = await get("https://happening-now.net/sw.js");
ok("the old service worker is replaced by one that retires itself", r.status === 200 && (await r.text()).includes("unregister()"));
r = await get("https://happening-now.net/carry?to=/weather");
const carryHtml = await r.text();
ok("/carry is a page, not a redirect, and is never cached", r.status === 200 && r.headers.get("Cache-Control") === "no-store" && carryHtml.includes("noindex"));

// 2. The carry page, in a stand-in browser on the old address
function runCarry(store, search) {
  let went = null; const body = { textContent: "" };
  const script = carryHtml.match(/<script>([\s\S]*)<\/script>/)[1];
  vm.runInNewContext(script, {
    location: { search, replace: (u) => { went = u; } }, document: { body },
    localStorage: { getItem: (k) => (k in store ? store[k] : null) },
    URLSearchParams, TextEncoder, btoa, JSON, String,
  });
  return went || body.textContent;
}
const saved = { jas_cfg_v3: JSON.stringify({ logo: "wolf", zip: "53703", note: "Café ✓" }), hn_cloudsync_v1: "code-123", jas_cache_news_v1: "x".repeat(5000) };
const back = runCarry(saved, "?to=%2Fweather%3Fzip%3D1");
ok("carry goes back to the page asked for, with the settings", back.startsWith("https://thegnus.net/weather?zip=1#moved-carry="));
ok("caches stay behind", !Buffer.from(back.split("=").slice(1).join("="), "base64url").toString().includes("jas_cache_news_v1"));
ok("?check=1 reports and moves nothing", runCarry(saved, "?check=1").startsWith("This address holds 2 saved item(s)") && runCarry({}, "?check=1").startsWith("Nothing is saved"));
ok("nothing saved: goes back marked none", runCarry({}, "?to=/") === "https://thegnus.net/#moved-none");
ok("carry never sends a reader to another site", runCarry({}, "?to=//evil.example/x").startsWith("https://thegnus.net/#") && runCarry({}, "?to=https://evil.example").startsWith("https://thegnus.net/#"));

// 3. The receiver in look.js, in a stand-in browser on the new address
const look = fs.readFileSync(new URL("../assets/look.js", import.meta.url), "utf8");
function arrive(hash, { referrer = "https://happening-now.net/", store = {}, session = {}, host = "thegnus.net" } = {}) {
  let went = null, replaced = null;
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  const ss = { getItem: (k) => (k in session ? session[k] : null), setItem: (k, v) => { session[k] = String(v); } };
  vm.runInNewContext(look, {
    location: { hash, hostname: host, pathname: "/weather", search: "", replace: (u) => { went = u; } },
    history: { replaceState: (a, b, u) => { replaced = u; } },
    document: { referrer, documentElement: { setAttribute() {} } },
    localStorage: ls, sessionStorage: ss, atob, TextDecoder, Uint8Array, JSON,
  });
  return { went, replaced, store, session };
}
let a = arrive("#moved");
ok("#moved with no settings hops once to the old /carry", a.went === "https://happening-now.net/carry?to=%2Fweather" && a.replaced === "/weather");
ok("...and only once per visit", arrive("#moved", { session: { hn_moved_v1: "1" } }).went === null);
ok("#moved with settings already here stays put", arrive("#moved", { store: { jas_cfg_v3: "{}" } }).went === null);
const payload = back.slice(back.indexOf("#"));
const hopped = () => ({ hn_moved_v1: "1" });
a = arrive(payload, { session: hopped() });
ok("the carried settings are saved, accents and all", JSON.parse(a.store.jas_cfg_v3 || "{}").note === "Café ✓" && a.store.hn_cloudsync_v1 === "code-123");
ok("the address is cleaned before anything else reads it", a.replaced === "/weather");
ok("settings from anywhere but the old site are refused", Object.keys(arrive(payload, { referrer: "https://evil.example/", session: hopped() }).store).length === 0);
ok("a crafted link in a tab that never hopped is refused", JSON.parse(arrive(payload, { store: { jas_cfg_v3: '{"logo":"gnu"}' } }).store.jas_cfg_v3).logo === "gnu"
  && Object.keys(arrive(payload).store).length === 0);
ok("defaults saved in the blink before the hop are replaced", JSON.parse(arrive(payload, { store: { jas_cfg_v3: '{"logo":"gnu"}' }, session: hopped() }).store.jas_cfg_v3).logo === "wolf");
ok("a carry is taken once, not replayed", (() => { const ss = hopped(); arrive(payload, { session: ss }); return Object.keys(arrive(payload, { session: ss }).store).length === 0; })());
ok("only listed keys are taken", (() => {
  const evil = "#moved-carry=" + Buffer.from(JSON.stringify({ jas_cfg_v3: "{}", not_ours: "x" })).toString("base64url");
  const s = arrive(evil, { session: hopped() }).store; return s.jas_cfg_v3 === "{}" && !("not_ours" in s);
})());
ok("beta takes them only from old beta", Object.keys(arrive(payload, { host: "beta.thegnus.net", session: hopped() }).store).length === 0
  && arrive(payload, { host: "beta.thegnus.net", referrer: "https://beta.happening-now.net/", session: hopped() }).store.hn_cloudsync_v1 === "code-123");
ok("a broken payload starts fresh instead of throwing", Object.keys(arrive("#moved-carry=%%%", { session: hopped() }).store).length === 0);
ok("the two key lists match", (() => {
  const w = fs.readFileSync(new URL("./old-domain-worker.js", import.meta.url), "utf8").match(/CARRY_KEYS = (\[[\s\S]*?\]);/)[1];
  const l = look.match(/var KEYS = (\[[\s\S]*?\]);/)[1];
  return JSON.stringify(eval(w)) === JSON.stringify(eval(l));
})());

console.log(failures ? `\n${failures} check(s) failed` : "\nall passed");
process.exit(failures ? 1 : 0);
