// The "breaking news" switch (2026-12-10): Mike turns it on from /admin for a
// few hours, and the News page's icon shows its alert version until then
// (assets/page-alerts.js). One KV key, written only through
// /v1/admin/breaking (Access-checked in admin.mjs) and read by anyone at
// /v1/breaking. Reads are cached at the edge for a minute, so flipping it
// reaches readers within about a minute.

const KEY = "breaking";
const MAX_HOURS = 24;

export async function readBreaking(env) {
  try {
    const v = await env.HN_STATE_DATA.get(KEY, { type: "json", cacheTtl: 60 });
    return v && Date.parse(v.until) > Date.now() ? v : null;
  } catch {
    return null;
  }
}

// hours <= 0 turns it off. The note is Mike's own short line, shown to
// readers as the icon's tooltip (as text, never HTML).
export async function writeBreaking(env, hours, note) {
  const h = Math.min(Number(hours) || 0, MAX_HOURS);
  if (h <= 0) {
    await env.HN_STATE_DATA.delete(KEY);
    return null;
  }
  const v = { until: new Date(Date.now() + h * 3600e3).toISOString(), note: String(note || "").trim().slice(0, 120) };
  await env.HN_STATE_DATA.put(KEY, JSON.stringify(v), { expirationTtl: Math.ceil(h * 3600) + 60 });
  return v;
}
