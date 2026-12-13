/* /admin: the Page pictures tile (#vhi6p). Draws every version of the page
 * pictures that change on their own, on any logo set, with the same code the
 * pages use (App.pageExtras in page-extras.js); lists what's coming; and sets
 * the "override a day" (/v1/admin/extras, Access-checked and same-origin in
 * the Worker's admin.mjs).
 */
(function () {
  "use strict";
  function create({ esc, rerender, currentView }) {
    const SETS = ["gnu", "bluebird", "cardinal", "vixen", "wolf", "on-air", "classic"];
    const PAGES = ["news", "weather", "markets"];
    let set = "gnu", st = null, msg = "";

    async function load() {
      st = await fetch("/v1/admin/extras", { credentials: "same-origin", cache: "no-store" })
        .then((r) => r.json()).then((j) => (j.ok ? j.extras : { error: j.error })).catch(() => ({ error: "no answer" }));
      if (currentView() === "pictures") rerender("pictures");
    }

    const fmt = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
    function pic(page, key, size = 72) {
      const X = window.App.pageExtras;
      return `<span style="position:relative;display:inline-block;width:${size}px;height:${size}px">`
        + `<img src="/assets/logos/pages/${set}-${page}.svg" width="${size}" height="${size}" alt="${esc(set)} ${page}" loading="lazy">${key ? X.svg(set, page, key) : ""}</span>`;
    }

    function view() {
      const X = window.App.pageExtras;
      if (!X) return `<p class="hint adBad">page-extras.js didn't load.</p>`;
      const over = st && !st.error ? st : null;
      const today = X.localDay(new Date());
      const now = PAGES.map((p) => pic(p, X.pick({ page: p, set, override: over }))).join(" ");
      const options = [["", "Automatic (clear)"], ["none", "No extras"], ...X.VERSIONS.filter((v) => v[3] !== "Markets").map((v) => [v[0], v[1]])]
        .map(([k, l]) => `<option value="${k}"${over?.extra === k ? " selected" : ""}>${esc(l)}</option>`).join("");
      const coming = X.upcoming(new Date(), 6).map((u) => `<tr><td>${esc(fmt(u.date))}</td><td>${esc(u.label)}</td></tr>`).join("");
      const every = X.VERSIONS.map(([k, label, when, kind]) => `<figure style="margin:0 0 12px">
          <div>${(kind === "Markets" ? ["markets"] : PAGES).map((p) => pic(p, k)).join(" ")}</div>
          <figcaption class="adSmall"><b>${esc(label)}</b> · ${esc(kind)} · ${esc(when)}</figcaption></figure>`).join("");
      return `<div class="adKitSets">${SETS.map((s) => `<button type="button" class="adKitSet${s === set ? " active" : ""}" data-px-set="${s}">${esc(s)}</button>`).join("")}</div>
        <h3 class="adH3">Right now (${esc(fmt(today))}, your clock)</h3><div>${now}</div>
        <p class="adSmall">An alert (breaking news, severe weather, a 3% market swing) replaces these while it lasts. Readers can turn them off in Settings › General. The Sunrise set takes only the market pill.</p>
        <h3 class="adH3">Override a day</h3>
        <p class="hint">${over ? `Set: <b>${esc(X.VERSIONS.find((v) => v[0] === over.extra)?.[1] || "No extras")}</b> on ${esc(fmt(over.date))}. It ends by itself after that day.` : st?.error ? `Couldn't read it (${esc(st.error)}).` : "None. Everything runs by the calendar."}</p>
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
          <input type="date" id="adPxDate" class="adInput" value="${esc(over?.date || today)}" min="${esc(today)}" aria-label="Day" style="max-width:180px">
          <select id="adPxExtra" class="adInput" aria-label="What shows" style="max-width:240px">${options}</select>
          <button type="button" class="adKitSet" data-px-save>Save</button></div>
        ${msg ? `<p class="adSmall">${esc(msg)}</p>` : ""}
        <h3 class="adH3">Coming up</h3><table class="adTable"><tbody>${coming}</tbody></table>
        <h3 class="adH3">Every version (${esc(set)})</h3>${every}`;
    }

    async function onClick(e) {
      const s = e.target.closest("[data-px-set]");
      if (s) { set = s.dataset.pxSet; rerender("pictures"); return true; }
      if (!e.target.closest("[data-px-save]")) return false;
      const date = document.getElementById("adPxDate")?.value, extra = document.getElementById("adPxExtra")?.value || "";
      const j = await fetch("/v1/admin/extras", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, extra }) }).then((r) => r.json()).catch(() => ({ error: "no answer" }));
      if (j.ok) { st = j.extras; msg = "Saved. Readers see it within about five minutes."; } else msg = `Not saved: ${j.error || "no answer"}`;
      rerender("pictures");
      return true;
    }

    return { load, view, onClick };
  }
  window.HNAdminExtras = { create };
})();
