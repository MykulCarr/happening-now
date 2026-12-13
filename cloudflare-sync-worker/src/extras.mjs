// The page pictures' schedule (#vhi6p, admin round 1, 2026-12-13): which
// holidays show a hat and on which days, the dawn / dusk / night hours,
// which kinds of extra are on, and any number of dated overrides. Mike edits
// it on /admin (Page pictures tile); every reader's page pictures follow it
// (assets/page-extras.js), and fall back to the built-in calendar there when
// nothing is stored. One KV key, written only through /v1/admin/extras
// (Access-checked in admin.mjs) and read by anyone at /v1/extras, so it
// holds nothing private.

const KEY = "page-extras-schedule";
export const HATS = ["newyear", "valentine", "stpat", "july4", "halloween", "thanksgiving", "christmas"];
export const EXTRAS = [...HATS, "spring", "summer", "fall", "winter", "dawn", "dusk", "night", "none"];
const KINDS = ["holiday", "market", "time", "season"];
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
// A dated override stays until its day is over in every time zone.
const over = (date) => Date.parse(`${date}T00:00:00Z`) + 2 * 86400e3 <= Date.now();

export async function readExtras(env) {
  try {
    const s = await env.HN_STATE_DATA.get(KEY, { type: "json", cacheTtl: 60 });
    if (!s) return null;
    s.overrides = (s.overrides || []).filter((o) => !over(o.date));
    return s;
  } catch {
    return null;
  }
}

const bad = (why) => { throw new Error(why); };
const monthDay = (v) => {
  const m = /^(\d{2})-(\d{2})$/.exec(String(v));
  if (!m || +m[1] < 1 || +m[1] > 12 || +m[2] < 1 || +m[2] > MONTH_DAYS[+m[1] - 1]) bad("bad month-day");
  return v;
};
const hour = (v) => (Number.isInteger(v) && v >= 0 && v <= 23 ? v : bad("bad hour"));

// Checks every field and keeps only those, so nothing unexpected is stored
// and served to readers. Thanksgiving has no dates: it is the 4th Thursday.
export function cleanSchedule(input) {
  const s = input && typeof input === "object" ? input : bad("no schedule");
  if (!Array.isArray(s.holidays) || s.holidays.length > 40) bad("bad holidays");
  const holidays = s.holidays.map((h) => {
    const id = /^[a-z0-9-]{1,24}$/.test(h?.id) ? h.id : bad("bad holiday id");
    const name = String(h.name || "").trim().slice(0, 40) || bad("a holiday needs a name");
    if (!HATS.includes(h.hat)) bad("unknown hat");
    if (id === "thanksgiving") return { id, name, on: !!h.on, hat: h.hat };
    return { id, name, on: !!h.on, from: monthDay(h.from), to: monthDay(h.to), hat: h.hat };
  });
  if (new Set(holidays.map((h) => h.id)).size !== holidays.length) bad("two holidays with one id");
  const hrs = s.hours || {};
  const hours = { dawn: hour(hrs.dawn), day: hour(hrs.day), dusk: hour(hrs.dusk), night: hour(hrs.night) };
  if (!(hours.dawn < hours.day && hours.day <= hours.dusk && hours.dusk < hours.night)) bad("hours out of order");
  const kinds = Object.fromEntries(KINDS.map((k) => [k, s.kinds?.[k] !== false]));
  if (!Array.isArray(s.overrides) || s.overrides.length > 60) bad("bad overrides");
  const overrides = s.overrides.map((o) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(o?.date)) || Number.isNaN(Date.parse(o.date)) || !EXTRAS.includes(o.extra)) bad("bad override");
    return { date: o.date, extra: o.extra };
  }).filter((o) => !over(o.date)).sort((a, b) => a.date.localeCompare(b.date));
  if (new Set(overrides.map((o) => o.date)).size !== overrides.length) bad("two overrides on one day");
  return { holidays, hours, kinds, overrides };
}

// null clears it (back to the built-in calendar).
export async function writeExtras(env, schedule) {
  if (schedule === null) {
    await env.HN_STATE_DATA.delete(KEY);
    return null;
  }
  const v = cleanSchedule(schedule);
  await env.HN_STATE_DATA.put(KEY, JSON.stringify(v));
  return v;
}
