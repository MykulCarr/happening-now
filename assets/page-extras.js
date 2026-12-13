/* Page pictures that change on their own (#vhi6p, 2026-12-13, from
 * docs/changing-icons-mockup/ round 2; Mike's answers 1a, 2 as listed, 3a,
 * 4a, 5a, 6a, 7a). The picture beside the News, Weather and Markets headings
 * gets one extra at a time, chosen by date and the reader's clock
 * (cfg.timezone, like the top bar):
 *
 *   an alert (page-alerts.js; CSS hides these extras while one shows)
 *   > the admin's override for the day
 *   > a holiday: a hat fitted to each set's picture (FIT)
 *   > market hours, Markets only: an OPEN / PRE / AFTER / CLOSED pill,
 *     New York time, closed on NYSE holidays, short on its early-close days
 *   > time of day: dawn 5-8am, dusk 6-9pm, night 9pm-5am
 *   > the season (fixed dates near the solstices and equinoxes).
 *
 * The admin's Page pictures tile edits all of that but the market hours
 * (holiday dates and hats, the hours, each kind on or off, dated
 * overrides); it reaches readers through /v1/extras (the Worker's
 * extras.mjs). With nothing stored, DEFAULT below is the calendar.
 *
 * The Sunrise set follows the sky already and has no head for a hat, so it
 * takes only the market pill. Readers turn the extras off in Settings >
 * General (cfg.pageExtras). Loaded on News, Weather, Markets and /admin,
 * whose Page pictures tile draws every version with App.pageExtras.
 */
(function () {
  "use strict";
  const App = (window.App = window.App || {});

  // ── Drawings ──────────────────────────────────────────────────────────
  // Hats are drawn 40 units wide, centered on x=0, brim on y=0; FIT drops
  // one onto a picture (120 units square) by brim point, width and tilt.
  const HAT = {
    newyear: '<path d="M-14 0 L0 -38 L14 0Z" fill="#7C3AED"/><path d="M-10 -10 L10 -10 M-6 -21 L6 -21 M-3 -30 L3 -30" stroke="#FACC15" stroke-width="3.5" stroke-linecap="round"/><circle cy="-39" r="5" fill="#FACC15"/><path d="M-17 0 h34" stroke="#FACC15" stroke-width="3" stroke-linecap="round"/><g fill="#F472B6"><rect x="-26" y="-30" width="4" height="4" transform="rotate(20 -24 -28)"/><rect x="20" y="-24" width="4" height="4"/></g><rect x="17" y="-38" width="3.5" height="3.5" fill="#22D3EE"/>',
    valentine: '<path d="M-18 0 Q0 -14 18 0" stroke="#BE123C" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M-8 -7 Q-11 -16 -13 -22 M8 -7 Q11 -16 13 -22" stroke="#9F1239" stroke-width="2" fill="none"/><path d="M-13 -20 C-24 -27 -21 -37 -13 -32 C-5 -37 -2 -27 -13 -20Z M13 -20 C2 -27 5 -37 13 -32 C21 -37 24 -27 13 -20Z" fill="#E11D48"/>',
    stpat: '<path d="M-20 0 h40" stroke="#14532D" stroke-width="5" stroke-linecap="round"/><path d="M-13 -1 L-11 -30 h22 L13 -1Z" fill="#16A34A"/><rect x="-12.5" y="-11" width="25" height="6" fill="#111827"/><rect x="-4" y="-12" width="8" height="8" fill="none" stroke="#FACC15" stroke-width="2"/><g fill="#4ADE80"><circle cx="15" cy="-30" r="3.5"/><circle cx="20" cy="-30" r="3.5"/><circle cx="17.5" cy="-34" r="3.5"/></g>',
    july4: '<path d="M-20 0 h40" stroke="#1E3A8A" stroke-width="5" stroke-linecap="round"/><path d="M-12 -1 L-11 -34 h22 L12 -1Z" fill="#F8FAFC"/><path d="M-11.5 -25 h23 M-11.8 -17 h23.6 M-12 -9 h24" stroke="#DC2626" stroke-width="4"/><rect x="-12" y="-38" width="24" height="9" fill="#1D4ED8"/><g fill="#fff"><circle cx="-6" cy="-33.5" r="1.5"/><circle cx="0" cy="-33.5" r="1.5"/><circle cx="6" cy="-33.5" r="1.5"/></g>',
    halloween: '<path d="M-22 0 Q0 -7 22 0 Q0 5 -22 0Z" fill="#1F2937"/><path d="M-12 -2 Q-4 -24 2 -36 Q8 -42 16 -36 Q8 -34 6 -26 L12 -2Z" fill="#111827"/><path d="M-11 -6 Q0 -9 11.5 -6" stroke="#EA580C" stroke-width="3.5" fill="none"/>',
    thanksgiving: '<path d="M-20 0 h40" stroke="#111827" stroke-width="5" stroke-linecap="round"/><path d="M-12 -1 L-9 -30 h18 L12 -1Z" fill="#1F2937"/><rect x="-11" y="-11" width="22" height="6" fill="#78350F"/><rect x="-4.5" y="-12.5" width="9" height="9" fill="none" stroke="#D6D3D1" stroke-width="2.2"/>',
    christmas: '<path d="M-16 -3 Q-6 -36 14 -30 Q24 -26 24 -14 L18 -14 Q16 -24 8 -22 Q4 -14 16 -3Z" fill="#DC2626"/><circle cx="21" cy="-12" r="5" fill="#F8FAFC"/><rect x="-19" y="-6" width="38" height="8" rx="4" fill="#F8FAFC"/>',
  };
  // Where the brim sits on each picture: x, y, width, tilt.
  const FIT = {
    "bluebird-news": [76, 31, 30, -8], "bluebird-weather": [80, 30, 26, -8], "bluebird-markets": [73, 24, 28, -8],
    "cardinal-news": [76, 35, 30, -6], "cardinal-weather": [75, 35, 30, -6], "cardinal-markets": [52, 24, 24, -6],
    "vixen-news": [60, 18, 34, 0], "vixen-weather": [60, 30, 34, 0], "vixen-markets": [60, 27, 34, 0],
    "wolf-news": [60, 22, 34, 0], "wolf-weather": [60, 25, 34, 0], "wolf-markets": [77, 72, 22, 0],
    "gnu-news": [61, 14, 26, 0], "gnu-weather": [83, 50, 18, 0], "gnu-markets": [41, 24, 26, 0],
    "on-air-news": [60, 36, 26, 0], "on-air-weather": [48, 38, 30, -10], "on-air-markets": [95, 33, 20, 6],
    "classic-news": [72, 37, 28, -6], "classic-weather": [60, 47, 24, 0], "classic-markets": [91, 30, 18, 0],
  };
  // Corner extras, kept clear of the animal.
  const SNOW = '<g fill="#fff" opacity=".9"><circle cx="14" cy="16" r="3"/><circle cx="30" cy="8" r="2"/><circle cx="104" cy="14" r="3"/><circle cx="92" cy="30" r="2"/><circle cx="20" cy="40" r="2"/></g>';
  const CORNER = {
    spring: '<circle cx="16" cy="104" r="7" fill="#F9A8D4"/><circle cx="16" cy="104" r="3" fill="#FDE047"/><circle cx="32" cy="110" r="5" fill="#F9A8D4"/><circle cx="32" cy="110" r="2" fill="#FDE047"/>',
    summer: '<circle cx="18" cy="18" r="10" fill="#FACC15"/><path d="M18 2v4M18 30v4M2 18h4M30 18h4M7 7l3 3M26 26l3 3M29 7l-3 3M7 29l3-3" stroke="#FACC15" stroke-width="3" stroke-linecap="round"/>',
    fall: '<path d="M14 20l6-8 6 8-6 8z" fill="#EA580C"/><path d="M100 14l5-7 5 7-5 7z" fill="#B91C1C"/><path d="M22 100l5-7 5 7-5 7z" fill="#CA8A04"/>',
    winter: SNOW,
    dawn: '<rect width="120" height="56" fill="#FB923C" opacity=".22"/><rect width="120" height="28" fill="#FB923C" opacity=".18"/>',
    dusk: '<rect width="120" height="120" fill="#7C3AED" opacity=".22"/>',
    night: '<rect width="120" height="120" fill="#020617" opacity=".42"/><path d="M24 8a12 12 0 1 0 10 18a10 10 0 1 1 -10 -18z" fill="#FEF3C7"/><g fill="#fff"><circle cx="100" cy="12" r="1.6"/><circle cx="110" cy="26" r="1.2"/><circle cx="88" cy="22" r="1"/></g>',
  };
  // Market pill, big enough to read at 59px; bottom right, clear of heads.
  const pill = (text, fill) => {
    const w = text.length * 15 + 18;
    return `<rect x="${116 - w}" y="88" width="${w}" height="28" rx="14" fill="${fill}" stroke="#0C3142" stroke-width="2"/>`
      + `<text x="${116 - w / 2}" y="108" font-size="20" font-weight="800" fill="#fff" text-anchor="middle" font-family="system-ui,sans-serif">${text}</text>`;
  };
  const MARKET = { open: pill("OPEN", "#16A34A"), pre: pill("PRE", "#D97706"), after: pill("AFTER", "#D97706"), closed: pill("CLOSED", "#475569") };

  // [key, label, kind]; the order the admin tile shows them in.
  const VERSIONS = [
    ["newyear", "Party hat", "Hat"], ["valentine", "Heart antennae", "Hat"], ["stpat", "Green top hat", "Hat"],
    ["july4", "Stars and stripes hat", "Hat"], ["halloween", "Witch's hat", "Hat"], ["thanksgiving", "Pilgrim hat", "Hat"],
    ["christmas", "Santa hat", "Hat"],
    ["open", "Market open", "Markets"], ["pre", "Pre-market", "Markets"], ["after", "After hours", "Markets"], ["closed", "Market closed", "Markets"],
    ["dawn", "Dawn", "Time of day"], ["dusk", "Dusk", "Time of day"], ["night", "Night", "Time of day"],
    ["spring", "Spring", "Season"], ["summer", "Summer", "Season"], ["fall", "Fall", "Season"], ["winter", "Winter", "Season"],
  ];
  // Season start days (month * 100 + day); each runs to the day before the next.
  const SEASONS = [[320, "spring"], [621, "summer"], [922, "fall"], [1221, "winter"]];

  // The built-in calendar; the admin's stored schedule has the same shape.
  // Holiday dates are month-day, from and to both included, and may wrap the
  // year (12-31 to 01-01). Thanksgiving has none: it is the 4th Thursday.
  const DEFAULT = {
    holidays: [
      { id: "newyear", name: "New Year's Day", on: true, from: "01-01", to: "01-01", hat: "newyear" },
      { id: "valentine", name: "Valentine's Day", on: true, from: "02-14", to: "02-14", hat: "valentine" },
      { id: "stpat", name: "St. Patrick's Day", on: true, from: "03-17", to: "03-17", hat: "stpat" },
      { id: "july4", name: "Independence Day", on: true, from: "07-04", to: "07-04", hat: "july4" },
      { id: "halloween", name: "Halloween", on: true, from: "10-31", to: "10-31", hat: "halloween" },
      { id: "thanksgiving", name: "Thanksgiving", on: true, hat: "thanksgiving" },
      { id: "christmas", name: "Christmas Eve and Day", on: true, from: "12-24", to: "12-25", hat: "christmas" },
    ],
    hours: { dawn: 5, day: 8, dusk: 18, night: 21 },
    kinds: { holiday: true, market: true, time: true, season: true },
    overrides: [],
  };

  // ── Calendar ──────────────────────────────────────────────────────────
  // Year, month, day, hour, minute and weekday of a moment in a time zone.
  function partsIn(date, tz) {
    const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", weekday: "short", hourCycle: "h23" });
    const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]));
    return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute, dow: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday) };
  }
  const dowOf = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const nthWeekday = (y, m, dow, n) => 1 + ((dow - dowOf(y, m, 1) + 7) % 7) + (n - 1) * 7;
  const lastWeekday = (y, m, dow) => { const last = new Date(Date.UTC(y, m, 0)).getUTCDate(); return last - ((dowOf(y, m, last) - dow + 7) % 7); };
  const iso = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const md = (m, d) => m * 100 + d;

  const mdOf = (s) => +s.slice(0, 2) * 100 + +s.slice(3);
  // The first holiday that is on and covers this date, or null.
  function holidayOn(y, m, d, list = DEFAULT.holidays) {
    const k = md(m, d);
    return list.find((h) => {
      if (!h.on) return false;
      if (h.id === "thanksgiving") return m === 11 && d === nthWeekday(y, 11, 4, 4);
      const f = mdOf(h.from), t = mdOf(h.to);
      return f <= t ? k >= f && k <= t : k >= f || k <= t;
    }) || null;
  }
  const seasonOn = (m, d) => { const k = md(m, d); return (SEASONS.filter(([s]) => s <= k).pop() || SEASONS[3])[1]; };
  const timeOfDay = (h, o = DEFAULT.hours) => (h >= o.dawn && h < o.day ? "dawn" : h >= o.dusk && h < o.night ? "dusk" : h >= o.night || h < o.dawn ? "night" : null);

  // NYSE holidays and early closes (1pm), by the exchange's published rules:
  // a Saturday holiday is taken the Friday before (except New Year's Day),
  // a Sunday one the Monday after.
  function easter(y) { // Gregorian computus
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
      h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    return [Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1];
  }
  function observed(y, m, d, sat = true) {
    const w = dowOf(y, m, d), t = new Date(Date.UTC(y, m - 1, d));
    if (w === 6 && !sat) return null;
    if (w === 6) t.setUTCDate(t.getUTCDate() - 1);
    if (w === 0) t.setUTCDate(t.getUTCDate() + 1);
    return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
  }
  function nyseDays(y) {
    const [em, ed] = easter(y), gf = new Date(Date.UTC(y, em - 1, ed - 2));
    const closed = [observed(y, 1, 1, false), iso(y, 1, nthWeekday(y, 1, 1, 3)), iso(y, 2, nthWeekday(y, 2, 1, 3)),
      iso(y, gf.getUTCMonth() + 1, gf.getUTCDate()), iso(y, 5, lastWeekday(y, 5, 1)), observed(y, 6, 19), observed(y, 7, 4),
      iso(y, 9, nthWeekday(y, 9, 1, 1)), iso(y, 11, nthWeekday(y, 11, 4, 4)), observed(y, 12, 25)].filter(Boolean);
    const early = [];
    if ([2, 3, 4, 5].includes(dowOf(y, 7, 4))) early.push(iso(y, 7, 3));
    const tg = nthWeekday(y, 11, 4, 4); early.push(iso(y, 11, tg + 1));
    if ([1, 2, 3, 4].includes(dowOf(y, 12, 24))) early.push(iso(y, 12, 24));
    return { closed, early };
  }
  function marketSession(now) {
    const p = partsIn(now, "America/New_York"), day = iso(p.y, p.m, p.d), t = p.h * 60 + p.min, cal = nyseDays(p.y);
    if (p.dow === 0 || p.dow === 6 || cal.closed.includes(day)) return "closed";
    const close = cal.early.includes(day) ? 13 * 60 : 16 * 60, afterEnd = cal.early.includes(day) ? 17 * 60 : 20 * 60;
    return t >= 4 * 60 && t < 9 * 60 + 30 ? "pre" : t >= 9 * 60 + 30 && t < close ? "open" : t >= close && t < afterEnd ? "after" : "closed";
  }

  // ── Choosing and drawing ──────────────────────────────────────────────
  const tz = () => App.cfg?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const localDay = (now) => { const p = partsIn(now, tz()); return iso(p.y, p.m, p.d); };

  // The admin's schedule, or the built-in one; a missing part is the default.
  const plan = (s) => ({ ...DEFAULT, ...(s || {}), hours: { ...DEFAULT.hours, ...s?.hours }, kinds: { ...DEFAULT.kinds, ...s?.kinds } });

  // The one extra for this page and set right now, or null.
  function pick({ now = new Date(), page, set, schedule = null }) {
    const s = plan(schedule), p = partsIn(now, tz());
    const ovr = s.overrides.find((o) => o.date === iso(p.y, p.m, p.d))?.extra;
    if (ovr === "none") return null;
    const hatOk = !!FIT[`${set}-${page}`];
    if (ovr && (HAT[ovr] ? hatOk : set !== "sunrise")) return ovr;
    const hol = s.kinds.holiday && holidayOn(p.y, p.m, p.d, s.holidays);
    if (hol && hatOk) return hol.hat;
    if (page === "markets" && s.kinds.market) return marketSession(now);
    if (set === "sunrise") return null;
    return (s.kinds.time && timeOfDay(p.h, s.hours)) || (s.kinds.season ? seasonOn(p.m, p.d) : null);
  }

  let clipN = 0;
  // The overlay for one picture (same 120-unit square, same rounded corners).
  function svg(set, page, key) {
    let art = "";
    if (HAT[key] && FIT[`${set}-${page}`]) {
      const [x, y, w, r] = FIT[`${set}-${page}`];
      art = `<g transform="translate(${x} ${y}) rotate(${r}) scale(${w / 40})">${HAT[key]}</g>`;
    } else art = CORNER[key] || MARKET[key] || "";
    if (!art) return "";
    const id = `hnPx${++clipN}`;
    return `<svg class="pageExtra" viewBox="0 0 120 120" aria-hidden="true"><clipPath id="${id}"><rect width="120" height="120" rx="26"/></clipPath><g clip-path="url(#${id})">${art}</g></svg>`;
  }

  // The next few dated extras (overrides, holidays, season starts) for the
  // admin, each with how many days it lasts.
  function upcoming(now = new Date(), count = 6, schedule = null) {
    const s = plan(schedule), out = [], start = partsIn(now, tz());
    const t = new Date(Date.UTC(start.y, start.m - 1, start.d));
    let prev = null, run = null;
    for (let i = 0; i < 400; i++, t.setUTCDate(t.getUTCDate() + 1)) {
      const y = t.getUTCFullYear(), m = t.getUTCMonth() + 1, d = t.getUTCDate(), day = iso(y, m, d);
      const ovr = s.overrides.find((o) => o.date === day);
      const hol = s.kinds.holiday ? holidayOn(y, m, d, s.holidays) : null;
      const season = s.kinds.season && SEASONS.find(([k]) => k === md(m, d))?.[1];
      if (ovr) out.push({ date: day, key: ovr.extra, days: 1, label: `Override: ${ovr.extra === "none" ? "no extras" : VERSIONS.find((v) => v[0] === ovr.extra)[1]}` });
      if (hol && hol === prev) run.days++;
      else if (hol) out.push(run = { date: day, key: hol.hat, days: 1, label: hol.name });
      if (season) out.push({ date: day, key: season, label: `${VERSIONS.find((v) => v[0] === season)[1]} begins` });
      prev = hol;
    }
    return out.slice(0, count);
  }

  // ── On the page ───────────────────────────────────────────────────────
  let schedule = null;
  function apply() {
    const pics = document.querySelectorAll(".pageHeadLogo[data-page]");
    if (!pics.length) return;
    const on = App.cfg?.pageExtras !== false;
    const set = document.documentElement.getAttribute("data-logo") || "gnu";
    pics.forEach((el) => {
      const key = on ? pick({ page: el.dataset.page, set, schedule }) : null;
      if (el.dataset.extra === (key || "")) return;
      el.dataset.extra = key || "";
      el.querySelector(".pageExtra")?.remove();
      if (key) el.insertAdjacentHTML("beforeend", svg(set, el.dataset.page, key));
    });
  }

  App.pageExtras = { pick, svg, upcoming, marketSession, nyseDays, holidayOn, localDay, VERSIONS, DEFAULT, apply };

  function start() {
    if (!document.querySelector(".pageHeadLogo[data-page]")) return;
    apply();
    if (App.cfg?.pageExtras === false) return;
    // The admin's schedule. Cached by the browser for a few minutes (the
    // Worker says so), so a page view rarely costs a request.
    fetch(`${App.API_ORIGIN || ""}/v1/extras`).then((r) => r.json()).then((j) => { schedule = j?.extras?.holidays ? j.extras : null; apply(); }).catch(() => {});
    (App.everyWhileVisible || ((fn, ms) => setInterval(fn, ms)))(apply, 60000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
