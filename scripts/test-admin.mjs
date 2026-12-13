// Forces every branch of the admin token check in
// cloudflare-sync-worker/src/admin.mjs, using a throwaway RSA key standing in
// for the Cloudflare Access team's signing key. The point is the refusals:
// a lock that is only ever tested with the right key proves nothing.
//
//   npm run test:admin
import { handleAdmin } from "../cloudflare-sync-worker/src/admin.mjs";
import { readBreaking } from "../cloudflare-sync-worker/src/breaking.mjs";
import { readExtras } from "../cloudflare-sync-worker/src/extras.mjs";
import { readNotice } from "../cloudflare-sync-worker/src/notice.mjs";

const TEAM = "example.cloudflareaccess.com";
const AUD = "aud-123";
const enc = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");

const { publicKey, privateKey } = await crypto.subtle.generateKey(
  { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const jwk = { ...(await crypto.subtle.exportKey("jwk", publicKey)), kid: "k1", alg: "RS256" };
const other = await crypto.subtle.generateKey(
  { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign"]);

async function token(payload, { kid = "k1", alg = "RS256", key = privateKey } = {}) {
  const head = enc({ alg, kid, typ: "JWT" }), body = enc(payload);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${Buffer.from(sig).toString("base64url")}`;
}
const now = Math.floor(Date.now() / 1000);
const good = { aud: [AUD], email: "me@example.com", exp: now + 3600, iat: now, iss: `https://${TEAM}` };

let certFetches = 0;
const fetchImpl = async (url) => {
  certFetches++;
  if (url !== `https://${TEAM}/cdn-cgi/access/certs`) throw new Error("unexpected fetch " + url);
  return new Response(JSON.stringify({ keys: [jwk] }));
};
const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, HN_STATE_DATA: { get: async () => null } };
const respond = (body, status) => ({ body, status });
const req = (tok, { method = "GET", path = "/v1/admin/summary" } = {}) => ({
  method, url: `https://happening-now.net${path}`,
  headers: { get: (h) => (h === "Cf-Access-Jwt-Assertion" ? tok : null) },
});

let failures = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}`); if (!ok) failures++; };
const status = async (r, e = env) => (await handleAdmin(r, e, respond, fetchImpl)).status;

const ok = await handleAdmin(req(await token(good)), env, respond, fetchImpl);
check("a valid Access token gets the summary", ok.status === 200 && ok.body.signedInAs === "me@example.com");
check("unconfigured (empty vars) refuses even a valid token", await status(req(await token(good)), { ...env, ACCESS_AUD: "" }) === 401);
check("no token is refused", await status(req("")) === 401);
check("garbage token is refused", await status(req("not.a.jwt")) === 401);
check("token for a different Access app (aud) is refused", await status(req(await token({ ...good, aud: ["someone-else"] }))) === 401);
check("expired token is refused", await status(req(await token({ ...good, exp: now - 10 }))) === 401);
check("token from another team (iss) is refused", await status(req(await token({ ...good, iss: "https://evil.cloudflareaccess.com" }))) === 401);
check("token signed with a different key is refused", await status(req(await token(good, { key: other.privateKey }))) === 401);
check("unknown key id is refused", await status(req(await token(good, { kid: "nope" }))) === 401);
check("alg=none is refused", await status(req(`${enc({ alg: "none", kid: "k1" })}.${enc(good)}.`)) === 401);
const t = await token(good);
const [h, , s] = t.split(".");
check("an edited payload with the original signature is refused", await status(req(`${h}.${enc({ ...good, email: "attacker@x" })}.${s}`)) === 401);
check("POST is refused", await status(req(t, { method: "POST" })) === 405);
check("unknown admin path is 404 (after auth)", await status(req(t, { path: "/v1/admin/delete-everything" })) === 404);
check("team keys are cached, not fetched per request", certFetches === 1);

// The breaking-news switch: the one admin write. A stand-in KV in memory.
const store = new Map();
const kv = { get: async (k) => (store.has(k) ? JSON.parse(store.get(k)) : null),
  put: async (k, v) => { store.set(k, v); }, delete: async (k) => { store.delete(k); } };
const benv = { ...env, HN_STATE_DATA: kv };
const post = (tok, body, origin = "https://happening-now.net") => ({
  method: "POST", url: "https://happening-now.net/v1/admin/breaking",
  headers: { get: (h) => (h === "Cf-Access-Jwt-Assertion" ? tok : h === "Origin" ? origin : null) },
  json: async () => body,
});
check("breaking: POST without a token is refused", (await handleAdmin(post("", { hours: 1 }), benv, respond, fetchImpl)).status === 401 && !store.size);
check("breaking: POST from another site is refused", (await handleAdmin(post(t, { hours: 1 }, "https://evil.example"), benv, respond, fetchImpl)).status === 403 && !store.size);
const on = await handleAdmin(post(t, { hours: 3, note: "  Test  " }), benv, respond, fetchImpl);
const until = Date.parse(on.body.breaking?.until);
check("breaking: turned on for 3 hours with a trimmed note", on.status === 200 && Math.abs(until - Date.now() - 3 * 3600e3) < 5000 && on.body.breaking.note === "Test");
check("breaking: the public read sees it", (await readBreaking(benv))?.note === "Test");
const capped = await handleAdmin(post(t, { hours: 999 }), benv, respond, fetchImpl);
check("breaking: capped at 24 hours", Date.parse(capped.body.breaking.until) - Date.now() <= 24 * 3600e3 + 1000);
store.set("breaking", JSON.stringify({ until: new Date(Date.now() - 1000).toISOString(), note: "old" }));
check("breaking: an ended switch reads as off", (await readBreaking(benv)) === null);
const off = await handleAdmin(post(t, { hours: 0 }), benv, respond, fetchImpl);
check("breaking: turned off clears it", off.body.breaking === null && !store.size);
check("breaking: a broken KV reads as off, not an error", (await readBreaking({ HN_STATE_DATA: { get: async () => { throw new Error("x"); } } })) === null);
check("breaking: POST to another admin path is still refused", (await status({ ...post(t, {}), url: "https://happening-now.net/v1/admin/summary" })) === 405);

// The page pictures' schedule (admin round 1).
const xpost = (tok, body, origin = "https://happening-now.net") => ({ ...post(tok, body, origin), url: "https://happening-now.net/v1/admin/extras" });
const soon = new Date(Date.now() + 2 * 86400e3).toISOString().slice(0, 10);
const plan = (over = {}) => ({
  holidays: [{ id: "christmas", name: "Christmas", on: true, from: "12-24", to: "12-25", hat: "christmas" },
    { id: "thanksgiving", name: "Thanksgiving", on: false, hat: "thanksgiving", from: "nonsense" }],
  hours: { dawn: 5, day: 8, dusk: 18, night: 21 }, kinds: { holiday: true, market: false }, overrides: [{ date: soon, extra: "halloween" }], ...over,
});
const KEY = "page-extras-schedule";
check("extras: POST without a token is refused", (await handleAdmin(xpost("", { schedule: plan() }), benv, respond, fetchImpl)).status === 401 && !store.has(KEY));
check("extras: POST from another site is refused", (await handleAdmin(xpost(t, { schedule: plan() }, "https://evil.example"), benv, respond, fetchImpl)).status === 403 && !store.has(KEY));
const xon = await handleAdmin(xpost(t, { schedule: { ...plan(), extra: "<script>" } }), benv, respond, fetchImpl);
const got = await readExtras(benv);
check("extras: a schedule is saved, only known fields kept", xon.status === 200 && got?.overrides?.[0]?.extra === "halloween" && !("extra" in got)
  && !("from" in got.holidays[1]) && got.kinds.market === false && got.kinds.season === true);
const refused = async (name, over) => check(`extras: ${name} is refused`, (await handleAdmin(xpost(t, { schedule: plan(over) }), benv, respond, fetchImpl)).status === 400);
await refused("an unknown hat", { holidays: [{ id: "x", name: "X", on: true, from: "01-01", to: "01-01", hat: "<script>" }] });
await refused("Feb 30", { holidays: [{ id: "x", name: "X", on: true, from: "02-30", to: "03-01", hat: "july4" }] });
await refused("a nameless holiday", { holidays: [{ id: "x", name: " ", on: true, from: "01-01", to: "01-01", hat: "july4" }] });
await refused("hours out of order", { hours: { dawn: 9, day: 8, dusk: 18, night: 21 } });
await refused("an unknown override", { overrides: [{ date: soon, extra: "<b>" }] });
await refused("two overrides on one day", { overrides: [{ date: soon, extra: "none" }, { date: soon, extra: "fall" }] });
const past = await handleAdmin(xpost(t, { schedule: plan({ overrides: [{ date: "2020-01-01", extra: "none" }] }) }), benv, respond, fetchImpl);
check("extras: an override for a day long over is dropped", past.status === 200 && past.body.extras.overrides.length === 0);
store.set(KEY, JSON.stringify({ ...plan(), overrides: [{ date: "2020-01-01", extra: "none" }, { date: soon, extra: "fall" }] }));
check("extras: reading drops overrides whose day is over", (await readExtras(benv)).overrides.map((o) => o.extra).join() === "fall");
check("extras: reset removes it", (await handleAdmin(xpost(t, { reset: true }), benv, respond, fetchImpl)).body.extras === null && !store.has(KEY));

// The notice to readers (admin round 2).
const npost = (tok, body, origin = "https://happening-now.net") => ({ ...post(tok, body, origin), url: "https://happening-now.net/v1/admin/notice" });
const inHours = (h) => new Date(Date.now() + h * 3600e3).toISOString();
const note = { title: "Moving day", message: "News may pause for a few minutes.", until: inHours(2) };
check("notice: POST without a token is refused", (await handleAdmin(npost("", note), benv, respond, fetchImpl)).status === 401 && !store.has("notice"));
check("notice: POST from another site is refused", (await handleAdmin(npost(t, note, "https://evil.example"), benv, respond, fetchImpl)).status === 403 && !store.has("notice"));
const non = await handleAdmin(npost(t, { ...note, extra: "x", message: "  " + "m".repeat(400) }), benv, respond, fetchImpl);
const n1 = await readNotice(benv);
check("notice: posted, trimmed, only known fields", non.status === 200 && n1.message.length === 300 && n1.title === "Moving day" && !("extra" in n1));
check("notice: needs an end time", (await handleAdmin(npost(t, { message: "x" }), benv, respond, fetchImpl)).status === 400);
check("notice: an end time already past is refused", (await handleAdmin(npost(t, { message: "x", until: inHours(-1) }), benv, respond, fetchImpl)).status === 400);
check("notice: more than 14 days is refused", (await handleAdmin(npost(t, { message: "x", until: inHours(24 * 15) }), benv, respond, fetchImpl)).status === 400);
store.set("notice", JSON.stringify({ ...note, until: inHours(-1) }));
check("notice: an ended notice reads as none", (await readNotice(benv)) === null);
check("notice: an empty message takes it down", (await handleAdmin(npost(t, { message: "" }), benv, respond, fetchImpl)).body.notice === null && !store.has("notice"));
check("notice: a broken KV reads as none", (await readNotice({ HN_STATE_DATA: { get: async () => { throw new Error("x"); } } })) === null);

// Feeds and the market board (admin round 3). The catalogs, the publishers
// and the site's proxy are stand-ins answering from memory.
const FEED_OK = `<rss><channel><item><title>a</title><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`;
const FEED_OLD = `<rss><channel><item><title>a</title><pubDate>Mon, 01 Jan 2024 00:00:00 GMT</pubDate></item></channel></rss>`;
const catalog = {
  "local-stations.json": { states: { MI: { Jackson: { entries: [{ name: "Good", rss: "https://good.example/feed" }, { name: "Dead", rss: "https://dead.example/feed" }] } } } },
  "topic-sources.json": { topics: { science: { entries: [{ name: "Old", rss: "https://old.example/feed" }] } } },
  "news-sources.json": { sources: [] },
};
const realFetch = globalThis.fetch;
globalThis.fetch = async (u) => {
  u = String(u);
  const file = Object.keys(catalog).find((k) => u.endsWith(`/data/${k}`));
  if (file) return new Response(JSON.stringify(catalog[file]));
  const target = u.includes("/v1/rss/raw?url=") ? decodeURIComponent(u.split("url=")[1].split("&nostale")[0]) : u;
  if (target.startsWith("https://dead.example")) return new Response("gone", { status: 404 });
  return new Response(target.startsWith("https://old.example") ? FEED_OLD : FEED_OK);
};
const fget = (path) => ({ method: "GET", url: `https://happening-now.net${path}`, headers: { get: (h) => (h === "Cf-Access-Jwt-Assertion" ? t : null) } });
const fpost = (body, origin = "https://happening-now.net") => ({ ...post(t, body, origin), url: "https://happening-now.net/v1/admin/feeds/check" });
store.set("public:markets-snapshot:v2", JSON.stringify({ fetchedAt: "2026-12-13T12:00:00Z", count: 1, items: [{ symbol: "^DJI" }] }));
const fl = await handleAdmin(fget("/v1/admin/feeds"), benv, respond, fetchImpl);
check("feeds: lists every catalog feed, unchecked at first", fl.status === 200 && fl.body.feeds.length === 3 && fl.body.feeds.every((f) => f.check === null));
check("feeds: the board names what's missing", fl.body.board.count === 1 && fl.body.board.missing.length === fl.body.board.expected - 1 && !fl.body.board.missing.some((m) => m.symbol === "^DJI"));
check("feeds: re-check refuses another site", (await handleAdmin(fpost({ rss: "https://good.example/feed" }, "https://evil.example"), benv, respond, fetchImpl)).status === 403);
check("feeds: re-check refuses a feed not in the catalog", (await handleAdmin(fpost({ rss: "https://anything.example/" }), benv, respond, fetchImpl)).status === 400);
const rc = await handleAdmin(fpost({ rss: "https://dead.example/feed" }), benv, respond, fetchImpl);
check("feeds: re-check reports a dead feed and remembers it", rc.body.check[1] && rc.body.check[2] === "site"
  && (await handleAdmin(fget("/v1/admin/feeds"), benv, respond, fetchImpl)).body.feeds.find((f) => f.name === "Dead").check[1] === rc.body.check[1]);
const { runCurationSweep } = await import("../cloudflare-sync-worker/src/curate.js");
store.delete("curate:state");
await runCurationSweep({ ...benv, ADMIN_EMAIL: "x@example.com" });
const checks = JSON.parse(store.get("curate:checks"));
check("sweep: records a verdict for every feed it checks", Object.keys(checks).length === 3 && checks["https://good.example/feed"][1] === "" && checks["https://dead.example/feed"][1] === "HTTP 404");
check("sweep: records the newest story, so stale shows", checks["https://old.example/feed"][3] < Date.now() - 14 * 86400e3);
globalThis.fetch = realFetch;

// Upkeep (admin round 4): renewals from RDAP and security.txt, and "Run now".
const upFetch = async (u, o) => {
  u = String(u);
  if (u.includes("/cdn-cgi/access/certs")) return fetchImpl(u, o);
  if (u.startsWith("https://rdap.verisign.com/net/v1/domain/thegnus.net")) return new Response(JSON.stringify({ events: [{ eventAction: "expiration", eventDate: "2027-12-13T19:16:40Z" }] }));
  if (u.startsWith("https://rdap.verisign.com/")) return new Response("{}", { status: 404 });
  if (u.endsWith("/.well-known/security.txt")) return new Response("Contact: x\nExpires: 2027-12-01T00:00:00Z\n");
  if (u === "https://thegnus.net/v1/health") return new Response("{}", { status: 200 });
  if (u === "https://thegnus.net/broken") return new Response("", { status: 500 });
  throw new Error("unexpected fetch " + u);
};
const ren = await handleAdmin(fget("/v1/admin/renewals"), benv, respond, upFetch);
check("upkeep: domain expiry from RDAP, and a failure is said, not hidden", ren.body.renewals.domains[0].expires === "2027-12-13T19:16:40Z" && /RDAP 404/.test(ren.body.renewals.domains[1].error));
check("upkeep: security.txt Expires", ren.body.renewals.security.expires === "2027-12-01T00:00:00Z");
const ppost = (body, origin = "https://happening-now.net") => ({ ...post(t, body, origin), url: "https://happening-now.net/v1/admin/probe" });
check("upkeep: run now passes a 2xx", (await handleAdmin(ppost({ url: "https://thegnus.net/v1/health" }), benv, respond, upFetch)).body.probe.ok === true);
check("upkeep: run now fails a 5xx", (await handleAdmin(ppost({ url: "https://thegnus.net/broken" }), benv, respond, upFetch)).body.probe.ok === false);
check("upkeep: run now only fetches our own addresses", (await handleAdmin(ppost({ url: "https://evil.example/" }), benv, respond, upFetch)).status === 400
  && (await handleAdmin(ppost({ url: "https://thegnus.net.evil.example/" }), benv, respond, upFetch)).status === 400
  && (await handleAdmin(ppost({ url: "http://thegnus.net/" }), benv, respond, upFetch)).status === 400);
check("upkeep: run now refuses another site", (await handleAdmin(ppost({ url: "https://thegnus.net/v1/health" }, "https://evil.example"), benv, respond, upFetch)).status === 403);

// Content (admin round 5): reports marked, What's new.
const cpost = (path, body, origin = "https://happening-now.net") => ({ ...post(t, body, origin), url: `https://happening-now.net${path}` });
const FEED = "https://good.example/feed";
check("reports: marking refuses another site", (await handleAdmin(cpost("/v1/admin/reports/mark", { feed: FEED, reason: "paywall", action: "drop" }, "https://evil.example"), benv, respond, fetchImpl)).status === 403);
const mk = await handleAdmin(cpost("/v1/admin/reports/mark", { feed: FEED, reason: "paywall", action: "drop" }), benv, respond, fetchImpl);
check("reports: a group is marked to drop, with the day", mk.status === 200 && mk.body.handled[`${FEED}\npaywall`].action === "drop");
check("reports: an unknown action is refused", (await handleAdmin(cpost("/v1/admin/reports/mark", { feed: FEED, reason: "paywall", action: "delete-all" }), benv, respond, fetchImpl)).status === 400);
check("reports: a non-address feed is refused", (await handleAdmin(cpost("/v1/admin/reports/mark", { feed: "<script>", reason: "paywall", action: "handled" }), benv, respond, fetchImpl)).status === 400);
check("reports: undo clears it", Object.keys((await handleAdmin(cpost("/v1/admin/reports/mark", { feed: FEED, reason: "paywall", action: "" }), benv, respond, fetchImpl)).body.handled).length === 0);
const wn = await handleAdmin(cpost("/v1/admin/whatsnew", { list: [{ date: "2026-12-01", title: " Older ", body: "x", extra: 1 }, { date: "2026-12-13", title: "Newer", body: "y" }] }), benv, respond, fetchImpl);
check("whatsnew: saved newest first, trimmed, known fields only", wn.status === 200 && wn.body.whatsnew[0].title === "Newer" && wn.body.whatsnew[1].title === "Older" && !("extra" in wn.body.whatsnew[1]));
check("whatsnew: an entry without words is refused", (await handleAdmin(cpost("/v1/admin/whatsnew", { list: [{ date: "2026-12-13", title: "T", body: " " }] }), benv, respond, fetchImpl)).status === 400);
check("whatsnew: a bad date is refused", (await handleAdmin(cpost("/v1/admin/whatsnew", { list: [{ date: "soon", title: "T", body: "b" }] }), benv, respond, fetchImpl)).status === 400);
check("whatsnew: refuses another site", (await handleAdmin(cpost("/v1/admin/whatsnew", { list: [] }, "https://evil.example"), benv, respond, fetchImpl)).status === 403);
check("whatsnew: GET reads it back", (await handleAdmin(fget("/v1/admin/whatsnew"), benv, respond, fetchImpl)).body.whatsnew.length === 2);

// Test email: refused from another site; beta (no binding) says so.
check("test mail: refuses another site", (await handleAdmin(cpost("/v1/admin/test-mail", {}, "https://evil.example"), benv, respond, fetchImpl)).status === 403);
const tm = await handleAdmin(cpost("/v1/admin/test-mail", {}), benv, respond, fetchImpl);
check("test mail: without a mail binding it says so, sends nothing", tm.status === 400 && /beta/.test(tm.body.error));

console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
process.exit(failures ? 1 : 0);
