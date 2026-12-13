// The page pictures' "override a day" (2026-12-13, #vhi6p): Mike picks a
// date and one extra (or "none") on /admin, and every reader's page pictures
// show it on that date in their own time zone (assets/page-extras.js). One
// KV key, written only through /v1/admin/extras (Access-checked in
// admin.mjs) and read by anyone at /v1/extras. It deletes itself two days
// after its date, which covers every time zone.

const KEY = "page-extras-override";
export const EXTRAS = ["newyear", "valentine", "stpat", "july4", "halloween", "thanksgiving", "christmas",
  "spring", "summer", "fall", "winter", "dawn", "dusk", "night", "none"];

export async function readExtras(env) {
  try {
    return (await env.HN_STATE_DATA.get(KEY, { type: "json", cacheTtl: 60 })) || null;
  } catch {
    return null;
  }
}

// An empty extra clears it. Anything else must be a known extra and a real
// date from yesterday on (a picked day already over is refused, not stored).
export async function writeExtras(env, date, extra) {
  if (!extra) {
    await env.HN_STATE_DATA.delete(KEY);
    return null;
  }
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(date)) ? Date.parse(`${date}T00:00:00Z`) : NaN;
  if (!EXTRAS.includes(extra) || Number.isNaN(day)) throw new Error("bad override");
  const expires = (day + 3 * 86400e3 - Date.now()) / 1000;
  if (expires < 86400) throw new Error("that day is over");
  const v = { date, extra };
  await env.HN_STATE_DATA.put(KEY, JSON.stringify(v), { expirationTtl: Math.ceil(expires) });
  return v;
}
