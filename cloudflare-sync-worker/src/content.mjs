// Admin round 5 (2026-12-13): content Mike manages from /admin.
//
// Reader reports, handled: a mark per report group (feed + reason), "handled"
// or "drop" (Mike wants the source dropped; the catalogs are files in the
// repo, so scripts/check-admin-requests.mjs, run by the Projects Dashboard,
// fails until a session drops it). Private: read only through /v1/admin.
//
// What's new: entries Mike writes on /admin, shown at the top of About's
// "What's new" (assets/whats-new-live.js) from the public /v1/whatsnew.
// Plain text only; the page escapes it.

const HANDLED_KEY = "reports:handled";
const NEWS_KEY = "whatsnew";
const ACTIONS = ["handled", "drop"];

export async function readHandled(env) {
  try { return (await env.HN_STATE_DATA.get(HANDLED_KEY, { type: "json" })) || {}; } catch { return {}; }
}

// action "" clears the mark.
export async function markReport(env, { feed, reason, action } = {}) {
  if (!/^https?:\/\/\S{1,500}$/.test(String(feed || "")) || !/^[a-z-]{1,24}$/.test(String(reason || ""))) throw new Error("bad report");
  if (action && !ACTIONS.includes(action)) throw new Error("bad action");
  const map = await readHandled(env);
  const key = `${feed}\n${reason}`;
  if (action) map[key] = { action, day: new Date().toISOString().slice(0, 10) };
  else delete map[key];
  await env.HN_STATE_DATA.put(HANDLED_KEY, JSON.stringify(map));
  return map;
}

export async function readWhatsNew(env) {
  try { return (await env.HN_STATE_DATA.get(NEWS_KEY, { type: "json", cacheTtl: 60 })) || []; } catch { return []; }
}

// The whole list at once, newest first; every field checked and trimmed.
export async function writeWhatsNew(env, list) {
  if (!Array.isArray(list) || list.length > 40) throw new Error("bad list");
  const clean = list.map((e) => {
    const date = String(e?.date || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) throw new Error("bad date");
    const title = String(e.title || "").trim().slice(0, 100);
    const body = String(e.body || "").trim().slice(0, 1200);
    if (!title || !body) throw new Error("each entry needs a title and some words");
    return { date, title, body };
  }).sort((a, b) => b.date.localeCompare(a.date));
  await env.HN_STATE_DATA.put(NEWS_KEY, JSON.stringify(clean));
  return clean;
}
