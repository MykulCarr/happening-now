/* /admin: the Page pictures tile (#vhi6p; admin round 1, 2026-12-13). Edits
 * the schedule every reader's page pictures follow: each holiday's dates,
 * hat and on/off, your own holidays, the dawn / dusk / night hours, which
 * kinds of extra are on, and dated overrides. Saved through
 * /v1/admin/extras (Access-checked and same-origin in the Worker's
 * admin.mjs, validated in extras.mjs). It also draws every version, on any
 * logo set, with the same code the pages use (App.pageExtras), and says
 * when each shows, for how long and on which pages.
 */
(function () {
  "use strict";
  function create({ esc, rerender, currentView }) {
    const SETS = ["gnu", "bluebird", "cardinal", "vixen", "wolf", "on-air", "classic"];
    const PAGES = ["news", "weather", "markets"];
    const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const X = () => window.App.pageExtras;
    const clone = (v) => JSON.parse(JSON.stringify(v));
    let set = "gnu", saved = null, draft = null, dirty = false, msg = "", error = "";

    async function load() {
      const j = await fetch("/v1/admin/extras", { credentials: "same-origin", cache: "no-store" }).then((r) => r.json()).catch(() => ({ error: "no answer" }));
      error = j.ok ? "" : j.error || "no answer";
      saved = j.ok ? j.extras : null;
      if (X()) { draft = clone(saved || X().DEFAULT); dirty = false; }
      if (currentView() === "pictures") rerender("pictures");
    }

    // ── Words for when, how long, where ─────────────────────────────────
    const fmt = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
    const md = (s) => `${MONTHS[+s.slice(0, 2) - 1]} ${+s.slice(3)}`;
    const hr = (h) => (h === 0 ? "midnight" : h === 12 ? "noon" : h < 12 ? `${h}am` : `${h - 12}pm`);
    const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
    const dayNo = (s) => (Date.UTC(2025, +s.slice(0, 2) - 1, +s.slice(3)) - Date.UTC(2025, 0, 1)) / 864e5;
    const holWhen = (h) => (h.id === "thanksgiving" ? "4th Thursday of November · 1 day"
      : `${h.from === h.to ? md(h.from) : `${md(h.from)} - ${md(h.to)}`} · ${plural(((dayNo(h.to) - dayNo(h.from) + 365) % 365) + 1, "day")}`);
    const versionLabel = (k) => X().VERSIONS.find((v) => v[0] === k)?.[1] || "No extras";
    function when(key, kind) {
      const o = draft.hours, k = draft.kinds;
      const off = (on, what) => (on ? "" : ` (${what} are off)`);
      if (kind === "Hat") {
        const uses = draft.holidays.filter((h) => h.hat === key && h.on);
        return (uses.length ? uses.map((h) => `${h.name}: ${holWhen(h)}`).join("; ") : "No holiday uses it now (an override still can)")
          + ` · all day, each reader's own clock · News, Weather and Markets${off(k.holiday, "holidays")}`;
      }
      if (kind === "Markets") {
        return ({ open: "Weekdays 9:30am - 4pm New York time (1pm on early-close days)", pre: "Weekdays 4 - 9:30am New York time",
          after: "Weekdays 4 - 8pm New York time (1 - 5pm on early-close days)", closed: "Nights, weekends and NYSE holidays" })[key]
          + ` · Markets only, unless a holiday hat or override shows${off(k.market, "market pills")}`;
      }
      const where = k.market ? "News and Weather (Markets shows the market pill)" : "News, Weather and Markets";
      if (kind === "Time of day") {
        const span = { dawn: [o.dawn, o.day], dusk: [o.dusk, o.night], night: [o.night, o.dawn] }[key];
        const len = (span[1] - span[0] + 24) % 24;
        return `${hr(span[0])} - ${hr(span[1])} every day, each reader's clock · ${plural(len, "hour")} · ${where}, when no holiday${off(k.time, "times of day")}`;
      }
      const starts = { spring: "Mar 20 - Jun 20", summer: "Jun 21 - Sep 21", fall: "Sep 22 - Dec 20", winter: "Dec 21 - Mar 19" }[key];
      return `${starts} · the hours left over: ${hr(o.day)} - ${hr(o.dusk)}${k.time ? "" : " (all day while times of day are off)"} · ${where}, when no holiday${off(k.season, "seasons")}`;
    }

    // ── Drawing ─────────────────────────────────────────────────────────
    function pic(page, key, size = 72) {
      return `<span style="position:relative;display:inline-block;width:${size}px;height:${size}px;vertical-align:middle">`
        + `<img src="/assets/logos/pages/${set}-${page}.svg" width="${size}" height="${size}" alt="${esc(set)} ${page}" loading="lazy">${key ? X().svg(set, page, key) : ""}</span>`;
    }
    const opts = (list, cur) => list.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(cur) ? " selected" : ""}>${esc(l)}</option>`).join("");
    const sel = (f, i, list, cur, label, w = 90) => `<select class="adInput" data-px-f="${f}" data-i="${i}" aria-label="${esc(label)}" style="width:auto;min-width:${w}px">${opts(list, cur)}</select>`;
    const monthSel = (f, i, cur, label) => sel(f, i, MONTHS.map((m, n) => [n + 1, m]), +cur.slice(0, 2), label, 80);
    const daySel = (f, i, cur, label) => sel(f, i, Array.from({ length: 31 }, (_, n) => [n + 1, n + 1]), +cur.slice(3), label, 70);
    const hats = () => X().VERSIONS.filter((v) => v[2] === "Hat").map((v) => [v[0], v[1]]);
    const check = (f, on, label) => `<label class="adSmall" style="display:inline-flex;align-items:center;gap:6px;min-height:44px;margin-right:14px"><input type="checkbox" data-px-f="${f}"${on ? " checked" : ""}> ${esc(label)}</label>`;

    function holidayRow(h, i) {
      const dates = h.id === "thanksgiving" ? `<span class="adSmall">4th Thursday of November</span>`
        : `<span style="display:inline-flex;gap:6px;align-items:center">${monthSel("fromM", i, h.from, "From month")}${daySel("fromD", i, h.from, "From day")}</span>
          <span style="display:inline-flex;gap:6px;align-items:center"><span class="adSmall">to</span>${monthSel("toM", i, h.to, "To month")}${daySel("toD", i, h.to, "To day")}</span>`;
      return `<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 0;border-top:1px solid var(--border)">
        ${pic("news", h.on ? h.hat : "", 48)}
        <label style="display:inline-flex;align-items:center;min-height:44px"><input type="checkbox" data-px-f="on" data-i="${i}"${h.on ? " checked" : ""} aria-label="${esc(h.name)} on"></label>
        <input class="adInput" data-px-f="name" data-i="${i}" value="${esc(h.name)}" maxlength="40" aria-label="Name" style="max-width:220px">
        ${dates} ${sel("hat", i, hats(), h.hat, "Hat", 150)}
        ${h.id.startsWith("custom-") ? `<button type="button" class="adKitSet" data-px="rm-hol" data-i="${i}">Remove</button>` : ""}
        <span class="adSmall" style="flex-basis:100%">${esc(holWhen(h))}${h.on ? "" : " · off"}</span></div>`;
    }

    function view() {
      if (!X()) return `<p class="hint adBad">page-extras.js didn't load.</p>`;
      if (!draft) draft = clone(X().DEFAULT);
      const today = X().localDay(new Date()), o = draft.hours, hours = Array.from({ length: 24 }, (_, h) => [h, hr(h)]);
      const now = PAGES.map((p) => pic(p, X().pick({ page: p, set, schedule: draft }))).join(" ");
      const overrideOpts = [["none", "No extras"], ...X().VERSIONS.filter((v) => v[2] !== "Markets").map((v) => [v[0], v[1]])];
      const overrides = draft.overrides.map((v, i) => `<tr><td>${esc(fmt(v.date))}</td><td>${pic("news", v.extra === "none" ? "" : v.extra, 36)} ${esc(versionLabel(v.extra))}</td>
        <td><button type="button" class="adKitSet" data-px="rm-ovr" data-i="${i}">Remove</button></td></tr>`).join("");
      const coming = X().upcoming(new Date(), 8, draft).map((u) => `<tr><td>${esc(fmt(u.date))}</td><td>${esc(u.label)}</td><td>${u.days ? esc(plural(u.days, "day")) : "until the next season"}</td></tr>`).join("");
      const every = X().VERSIONS.map(([k, label, kind]) => `<figure style="margin:0 0 14px">
          <div>${(kind === "Markets" ? ["markets"] : PAGES).map((p) => pic(p, k)).join(" ")}</div>
          <figcaption class="adSmall"><b>${esc(label)}</b> · ${esc(kind)} · ${esc(when(k, kind))}</figcaption></figure>`).join("");
      const state = error ? `Couldn't read the saved schedule (${esc(error)}); showing the built-in one.`
        : saved ? "Running on your saved schedule." : "Running on the built-in calendar (nothing saved yet).";
      return `<div class="adKitSets">${SETS.map((s) => `<button type="button" class="adKitSet${s === set ? " active" : ""}" data-px-set="${s}">${esc(s)}</button>`).join("")}</div>
        <h3 class="adH3">Right now (${esc(fmt(today))}, your clock)${dirty ? ", with your unsaved changes" : ""}</h3><div>${now}</div>
        <p class="adSmall">What wins: an alert (breaking news, severe weather, a 3% market swing) > an override > a holiday hat > the market pill (Markets) > time of day > season. Readers can turn these off in Settings › General. The Sunrise set takes only the market pill.</p>
        <p class="hint">${state}</p>
        <div style="display:flex;flex-wrap:wrap;gap:8px;position:sticky;top:0;background:var(--panel, var(--bg));padding:6px 0;z-index:1">
          <button type="button" class="adKitSet${dirty ? " active" : ""}" data-px="save"${dirty ? "" : " disabled"}>Save changes</button>
          <button type="button" class="adKitSet" data-px="undo"${dirty ? "" : " disabled"}>Undo changes</button>
          <button type="button" class="adKitSet" data-px="reset"${saved ? "" : " disabled"}>Back to the built-in calendar</button></div>
        ${msg ? `<p class="adSmall">${esc(msg)}</p>` : ""}

        <h3 class="adH3">What's on</h3>
        <div>${check("k-holiday", draft.kinds.holiday, "Holiday hats")}${check("k-market", draft.kinds.market, "Market pill on Markets")}${check("k-time", draft.kinds.time, "Time of day")}${check("k-season", draft.kinds.season, "Seasons")}</div>

        <h3 class="adH3">Holidays</h3>
        <p class="adSmall">Each shows all day, midnight to midnight on each reader's own clock, from the first date through the last. When two cover one day, the higher one in this list wins.</p>
        ${draft.holidays.map(holidayRow).join("")}
        <button type="button" class="adKitSet" data-px="add-hol" style="margin-top:8px">Add a holiday</button>

        <h3 class="adH3">Times of day (each reader's clock)</h3>
        <div style="display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center">
          <span class="adSmall">Dawn from ${sel("h-dawn", 0, hours, o.dawn, "Dawn starts")}</span>
          <span class="adSmall">to ${sel("h-day", 0, hours, o.day, "Dawn ends")}</span>
          <span class="adSmall">Dusk from ${sel("h-dusk", 0, hours, o.dusk, "Dusk starts")}</span>
          <span class="adSmall">Night from ${sel("h-night", 0, hours, o.night, "Night starts")} until dawn</span></div>

        <h3 class="adH3">Overrides</h3>
        <p class="adSmall">One day, everywhere, over everything but an alert. Each goes away by itself once its day is over.</p>
        ${overrides ? `<table class="adTable"><tbody>${overrides}</tbody></table>` : `<p class="hint">None.</p>`}
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px">
          <input type="date" id="adPxDate" class="adInput" value="${esc(today)}" min="${esc(today)}" aria-label="Day" style="max-width:180px">
          <select id="adPxExtra" class="adInput" aria-label="What shows" style="max-width:240px">${opts(overrideOpts, "none")}</select>
          <button type="button" class="adKitSet" data-px="add-ovr">Add</button></div>

        <h3 class="adH3">Coming up</h3><table class="adTable"><tbody>${coming}</tbody></table>
        <h3 class="adH3">Every version (${esc(set)}): when, how long, where</h3>${every}`;
    }

    // ── Editing ─────────────────────────────────────────────────────────
    // Reads every field back into the draft, so a rerender keeps typing.
    function readForm() {
      const f = (name, i = 0) => document.querySelector(`[data-px-f="${name}"][data-i="${i}"]`) || document.querySelector(`[data-px-f="${name}"]`);
      if (!draft || !f("on")) return;
      const two = (n) => String(n).padStart(2, "0");
      draft.holidays.forEach((h, i) => {
        h.on = f("on", i).checked;
        h.name = f("name", i).value.trim() || h.name;
        h.hat = f("hat", i).value;
        if (h.id === "thanksgiving") return;
        h.from = `${two(f("fromM", i).value)}-${two(f("fromD", i).value)}`;
        h.to = `${two(f("toM", i).value)}-${two(f("toD", i).value)}`;
      });
      for (const k of ["holiday", "market", "time", "season"]) draft.kinds[k] = f(`k-${k}`).checked;
      for (const k of ["dawn", "day", "dusk", "night"]) draft.hours[k] = +f(`h-${k}`).value;
    }

    async function save(body, done) {
      const j = await fetch("/v1/admin/extras", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body) }).then((r) => r.json()).catch(() => ({ error: "no answer" }));
      if (j.ok) { saved = j.extras; draft = clone(saved || X().DEFAULT); dirty = false; msg = done; }
      else msg = `Not saved: ${j.error || "no answer"}`;
    }

    async function onClick(e) {
      const s = e.target.closest("[data-px-set]");
      const a = e.target.closest("[data-px]");
      if (!s && !a) return false;
      readForm();
      msg = "";
      if (s) set = s.dataset.pxSet;
      const act = a?.dataset.px, i = +a?.dataset.i;
      if (act === "add-hol") {
        const t = X().localDay(new Date()).slice(5);
        draft.holidays.push({ id: `custom-${Date.now().toString(36)}`, name: "New holiday", on: true, from: t, to: t, hat: "newyear" });
        dirty = true;
      }
      if (act === "rm-hol") { draft.holidays.splice(i, 1); dirty = true; }
      if (act === "rm-ovr") { draft.overrides.splice(i, 1); dirty = true; }
      if (act === "add-ovr") {
        const date = document.getElementById("adPxDate")?.value, extra = document.getElementById("adPxExtra")?.value;
        if (date) {
          draft.overrides = draft.overrides.filter((v) => v.date !== date).concat({ date, extra }).sort((x, y) => x.date.localeCompare(y.date));
          dirty = true;
        }
      }
      if (act === "undo") { draft = clone(saved || X().DEFAULT); dirty = false; }
      if (act === "save") await save({ schedule: draft }, "Saved. Readers see it within about five minutes.");
      if (act === "reset" && confirm("Forget the saved schedule and go back to the built-in calendar?")) await save({ reset: true }, "Back on the built-in calendar.");
      rerender("pictures");
      return true;
    }

    // A changed checkbox or list redraws the previews and words at once; a
    // typed name waits (redrawing then would swallow the next click).
    document.addEventListener("change", (e) => {
      if (!e.target.closest?.("[data-px-f]")) return;
      readForm();
      dirty = true;
      if (e.target.tagName !== "INPUT" || e.target.type === "checkbox") rerender("pictures");
    });
    document.addEventListener("input", (e) => {
      if (!e.target.closest?.('[data-px-f="name"]')) return;
      dirty = true;
      document.querySelectorAll('[data-px="save"], [data-px="undo"]').forEach((b) => { b.disabled = false; });
    });

    return { load, view, onClick };
  }
  window.HNAdminExtras = { create };
})();
