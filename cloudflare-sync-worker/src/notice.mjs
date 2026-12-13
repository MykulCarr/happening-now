// The notice to readers, posted from /admin (admin round 2, 2026-12-13): a
// title, a message and an end time, shown as the trouble bar on News,
// Weather and Markets (assets/site-status.js). One KV key, written only
// through /v1/admin/notice (Access-checked in admin.mjs) and read by anyone
// at /v1/notice. It always has an end time and KV deletes it then, so a
// forgotten notice can't linger. /status.json stays as the fallback: it is a
// static file, so it still loads on a day the free Worker limit is used up.

const KEY = "notice";
const MAX_DAYS = 14;

export async function readNotice(env) {
  try {
    const v = await env.HN_STATE_DATA.get(KEY, { type: "json", cacheTtl: 60 });
    return v && Date.parse(v.until) > Date.now() ? v : null;
  } catch {
    return null;
  }
}

// An empty message clears it. Text is stored as text; the page escapes it.
export async function writeNotice(env, { title, message, until } = {}) {
  const msg = String(message || "").trim().slice(0, 300);
  if (!msg) {
    await env.HN_STATE_DATA.delete(KEY);
    return null;
  }
  const end = Date.parse(String(until || ""));
  if (Number.isNaN(end)) throw new Error("needs an end time");
  if (end <= Date.now() + 60e3) throw new Error("the end time has passed");
  if (end > Date.now() + MAX_DAYS * 86400e3) throw new Error(`at most ${MAX_DAYS} days`);
  const v = { title: String(title || "").trim().slice(0, 80), message: msg, until: new Date(end).toISOString() };
  await env.HN_STATE_DATA.put(KEY, JSON.stringify(v), { expirationTtl: Math.ceil((end - Date.now()) / 1000) + 60 });
  return v;
}
