// GET /v1/admin/summary — data for the /admin page.
//
// Two locks. Cloudflare Access sits in front of /admin and /v1/admin/* and
// makes the visitor log in (one-time code by email) before the request ever
// reaches us. This file is the second lock: it verifies the signed token
// Access attaches (Cf-Access-Jwt-Assertion) against the team's public keys,
// so if the Access app were deleted or its path mistyped, the data still
// isn't public. It FAILS CLOSED: until ACCESS_TEAM_DOMAIN and ACCESS_AUD are
// set in wrangler.jsonc, every request is refused.
//
// Neither value is a secret — the AUD tag only says which Access app a token
// was minted for; it can't be used to make one.
import { readBreaking, writeBreaking } from "./breaking.mjs";
import { readExtras, writeExtras } from "./extras.mjs";
import { readNotice, writeNotice } from "./notice.mjs";
import { loadCatalog, readChecks, recordChecks, probeViaSite } from "./curate.js";
import { boardHealth } from "./markets.js";
import { renewals, probeAllowed, runProbe } from "./upkeep.mjs";
import { readHandled, markReport, readWhatsNew, writeWhatsNew } from "./content.mjs";
import { STALE_DAYS } from "./feed-health.mjs";
import { summarizeReports, summarizePulse, daysFromNow } from "./reports.mjs";
import { cloudflareAnalytics, workersToday } from "./cf-analytics.mjs";

const CERTS_TTL_MS = 60 * 60 * 1000;
let certCache = { at: 0, team: "", keys: [] };

const b64urlToBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const b64urlJson = (s) => JSON.parse(new TextDecoder().decode(b64urlToBytes(s)));

async function teamKeys(team, fetchImpl) {
  if (certCache.team === team && Date.now() - certCache.at < CERTS_TTL_MS) return certCache.keys;
  const res = await fetchImpl(`https://${team}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error(`certs ${res.status}`);
  const { keys } = await res.json();
  certCache = { at: Date.now(), team, keys: keys || [] };
  return certCache.keys;
}

// Returns the verified token payload, or null. `fetchImpl` is injectable so
// scripts/test-admin.mjs can serve its own keys.
export async function verifyAccessJwt(request, env, fetchImpl = fetch) {
  const team = String(env.ACCESS_TEAM_DOMAIN || "").trim();
  const aud = String(env.ACCESS_AUD || "").trim();
  if (!team || !aud) return null;                       // not configured: fail closed
  const token = request.headers.get("Cf-Access-Jwt-Assertion") || "";
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const header = b64urlJson(parts[0]);
    const payload = b64urlJson(parts[1]);
    if (header.alg !== "RS256") return null;
    const jwk = (await teamKeys(team, fetchImpl)).find((k) => k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlToBytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    if (!ok) return null;
    const now = Math.floor(Date.now() / 1000);
    const auds = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!auds.includes(aud)) return null;
    if (!(payload.exp > now)) return null;
    if (payload.nbf && payload.nbf > now + 60) return null;
    if (payload.iss !== `https://${team}`) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function handleAdmin(request, env, respond, fetchImpl = fetch) {
  const url = new URL(request.url);
  // The breaking-news switch, the page pictures' schedule, the notice and a
  // feed re-check are the only admin writes; everything else reads.
  const write = request.method === "POST" && ["/v1/admin/breaking", "/v1/admin/extras", "/v1/admin/notice", "/v1/admin/feeds/check", "/v1/admin/probe", "/v1/admin/reports/mark", "/v1/admin/whatsnew", "/v1/admin/test-mail"].includes(url.pathname);
  if (request.method !== "GET" && !write) return respond({ ok: false, error: "GET only" }, 405);
  const who = await verifyAccessJwt(request, env, fetchImpl);
  if (!who) return respond({ ok: false, error: "Not signed in" }, 401);

  if (url.pathname === "/v1/admin/breaking") {
    if (write) {
      // Same-origin only: the admin page posts it; nothing else may.
      if (request.headers.get("Origin") !== url.origin) return respond({ ok: false, error: "Wrong origin" }, 403);
      const body = await request.json().catch(() => ({}));
      return respond({ ok: true, breaking: await writeBreaking(env, body.hours, body.note) }, 200);
    }
    return respond({ ok: true, breaking: await readBreaking(env) }, 200);
  }
  if (url.pathname === "/v1/admin/extras") {
    if (write) {
      if (request.headers.get("Origin") !== url.origin) return respond({ ok: false, error: "Wrong origin" }, 403);
      const body = await request.json().catch(() => ({}));
      try {
        return respond({ ok: true, extras: await writeExtras(env, body.reset ? null : body.schedule) }, 200);
      } catch (e) {
        return respond({ ok: false, error: e.message }, 400);
      }
    }
    return respond({ ok: true, extras: await readExtras(env) }, 200);
  }
  if (url.pathname === "/v1/admin/notice") {
    if (write) {
      if (request.headers.get("Origin") !== url.origin) return respond({ ok: false, error: "Wrong origin" }, 403);
      const body = await request.json().catch(() => ({}));
      try {
        return respond({ ok: true, notice: await writeNotice(env, body) }, 200);
      } catch (e) {
        return respond({ ok: false, error: e.message }, 400);
      }
    }
    return respond({ ok: true, notice: await readNotice(env) }, 200);
  }
  // Feeds and the market board (admin round 3): every catalog feed with its
  // last verdict from the daily sweep (curate.js), and the board's missing
  // symbols. Asked only when that view opens.
  if (url.pathname === "/v1/admin/feeds") {
    const [catalog, checks, board] = await Promise.all([loadCatalog().catch((e) => ({ error: e.message })), readChecks(env), boardHealth(env).catch((e) => ({ error: e.message }))]);
    if (catalog.error) return respond({ ok: false, error: catalog.error }, 502);
    return respond({ ok: true, staleDays: STALE_DAYS, board, feeds: catalog.feeds.map((f) => ({ ...f, check: checks[f.rss] || null })) }, 200);
  }
  // Re-check one feed now, the way the sweep confirms a finding: through the
  // site's own proxy, never a stale copy. Only feeds the catalog lists, so
  // this can't be used to fetch anything else.
  if (url.pathname === "/v1/admin/feeds/check") {
    if (request.headers.get("Origin") !== url.origin) return respond({ ok: false, error: "Wrong origin" }, 403);
    const body = await request.json().catch(() => ({}));
    const catalog = await loadCatalog().catch((e) => ({ error: e.message }));
    if (catalog.error) return respond({ ok: false, error: catalog.error }, 502);
    if (!catalog.feeds.some((f) => f.rss === body.rss)) return respond({ ok: false, error: "Not in the catalog" }, 400);
    const { problem, newest } = await probeViaSite(body.rss);
    await recordChecks(env, [{ rss: body.rss, problem, newest, via: "site" }]);
    return respond({ ok: true, check: [new Date().toISOString().slice(0, 10), problem, "site", newest] }, 200);
  }
  // Content (admin round 5): reports marked handled or to drop, What's new.
  if (url.pathname === "/v1/admin/reports/mark" || (url.pathname === "/v1/admin/whatsnew" && write)) {
    if (request.headers.get("Origin") !== url.origin) return respond({ ok: false, error: "Wrong origin" }, 403);
    const body = await request.json().catch(() => ({}));
    try {
      if (url.pathname === "/v1/admin/whatsnew") return respond({ ok: true, whatsnew: await writeWhatsNew(env, body.list) }, 200);
      return respond({ ok: true, handled: await markReport(env, body) }, 200);
    } catch (e) {
      return respond({ ok: false, error: e.message }, 400);
    }
  }
  if (url.pathname === "/v1/admin/whatsnew") return respond({ ok: true, whatsnew: await readWhatsNew(env) }, 200);
  // A test email from the digest's sender, so a mail change can be checked
  // without waiting for the next digest. Beta has no mail binding: it says so.
  if (url.pathname === "/v1/admin/test-mail") {
    if (request.headers.get("Origin") !== url.origin) return respond({ ok: false, error: "Wrong origin" }, 403);
    if (!env.ADMIN_EMAIL) return respond({ ok: false, error: "No mail binding here (beta never sends mail)" }, 400);
    try {
      const { sendHtmlMail, MAIL_FROM } = await import("./mailer.mjs");
      const to = await sendHtmlMail(env, { subject: "Test from the admin page", html: `<p>This test came from ${MAIL_FROM}, the address the digest and reminders use. If you are reading it, mail works.</p>` });
      return respond({ ok: true, from: MAIL_FROM, to }, 200);
    } catch (e) {
      return respond({ ok: false, error: String(e?.message || e).slice(0, 200) }, 502);
    }
  }
  // Upkeep (admin round 4): renewals read live; "Run now" for a probe check.
  if (url.pathname === "/v1/admin/renewals") return respond({ ok: true, renewals: await renewals(fetchImpl) }, 200);
  if (url.pathname === "/v1/admin/probe") {
    if (request.headers.get("Origin") !== url.origin) return respond({ ok: false, error: "Wrong origin" }, 403);
    const body = await request.json().catch(() => ({}));
    if (!probeAllowed(body.url)) return respond({ ok: false, error: "Only our own addresses" }, 400);
    return respond({ ok: true, probe: await runProbe(body.url, fetchImpl) }, 200);
  }
  // Its own route: Cloudflare's API is slower and rate-limited, so it is only
  // asked when that view is opened, not on every /admin load.
  if (url.pathname === "/v1/admin/cloudflare") {
    const days = url.searchParams.get("days") === "30" ? 30 : 7;
    return respond({ ok: true, cloudflare: await cloudflareAnalytics(env, days, fetchImpl) }, 200);
  }
  if (url.pathname === "/v1/admin/today") return respond({ ok: true, today: await workersToday(env, fetchImpl) }, 200);
  if (url.pathname !== "/v1/admin/summary") return respond({ ok: false, error: "Not found" }, 404);

  // Everything here is best-effort and independent: one broken source must
  // not blank the whole page.
  const since = new Date(Date.now() - 30 * 86400e3).toISOString().slice(0, 10);
  const tomorrow = daysFromNow(1);
  const [reports, pulse, sweep, reportsThrough, handled] = await Promise.all([
    summarizeReports(env, since, tomorrow).catch(() => null),
    summarizePulse(env, since, tomorrow).catch(() => null),
    env.HN_STATE_DATA?.get("curate:state", { type: "json" }).catch(() => null),
    env.HN_STATE_DATA?.get("curate:reports-through").catch(() => null),
    readHandled(env),
  ]);
  return respond({
    ok: true,
    signedInAs: who.email || "",
    windowDays: 30,
    reports,
    handled,
    pulse,
    sweep: sweep && {
      phase: sweep.phase,
      cursor: sweep.cursor,
      checked: sweep.checked,
      pending: (sweep.findings || []).length,
      confirmed: (sweep.confirmed || []).length,
      findings: (sweep.findings || []).slice(0, 100),
    },
    reportsThrough,
  }, 200);
}
