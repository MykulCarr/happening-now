// Settings > Markets > Market strip: two panes. "On your strip" lists what
// the Markets page shows, in order (↑/↓, ✕); "Add markets" lists the rest,
// filtered by group or by a search, each a tap to add. Plus the World
// Currencies chips. Rebuilt 2026-12-09 from a grid of 101 checkbox cards
// with sort modes. Loaded just before settings.js; reads and changes S.cfg.
(() => {
  "use strict";
  const S = (window.App.settingsPage ||= {});
  // From the main script, looked up when called (it loads after this file).
  const setStatus = (...args) => S.setStatus(...args);

  const DEFS = Array.isArray(window.App.MARKET_INDEX_DEFS) ? window.App.MARKET_INDEX_DEFS : [];
  const DEF = new Map(DEFS.map((d) => [d.key, d]));

  // Groups for the add list. Type and region come from the catalog itself
  // (common.js), so a new instrument files itself.
  const CONTINENT = {
    "Canada": "Americas", "Mexico": "Americas", "Brazil": "Americas", "Argentina": "Americas",
    "United Kingdom": "Europe", "Euro Area": "Europe", "Germany": "Europe", "France": "Europe",
    "Netherlands": "Europe", "Belgium": "Europe", "Spain": "Europe", "Italy": "Europe",
    "Switzerland": "Europe", "Sweden": "Europe",
    "South Africa": "Middle East & Africa", "Egypt": "Middle East & Africa", "Israel": "Middle East & Africa",
    "India": "Asia-Pacific", "Thailand": "Asia-Pacific", "Indonesia": "Asia-Pacific",
    "Singapore": "Asia-Pacific", "Malaysia": "Asia-Pacific", "Hong Kong": "Asia-Pacific",
    "China": "Asia-Pacific", "Taiwan": "Asia-Pacific", "South Korea": "Asia-Pacific",
    "Japan": "Asia-Pacific", "Australia": "Asia-Pacific", "New Zealand": "Asia-Pacific",
  };
  const COMMODITY_TYPES = ["Metals", "Energy", "Agriculture", "Livestock", "Commodities"];
  const GROUPS = [
    { id: "us", label: "US stocks", has: (d) => d.type === "US Equity" },
    { id: "rates", label: "Rates & VIX", has: (d) => d.type === "Rates" || d.type === "Volatility" },
    { id: "world", label: "World stocks", has: (d) => d.type === "Global Equity",
      sub: (d) => CONTINENT[d.region] || "Other", meta: (d) => d.region },
    { id: "commodities", label: "Commodities", has: (d) => COMMODITY_TYPES.includes(d.type),
      sub: (d) => (d.type === "Commodities" ? "Index" : d.type) },
    { id: "fx", label: "Currencies", has: (d) => d.type === "FX" },
    { id: "crypto", label: "Crypto", has: (d) => d.type === "Crypto" },
    { id: "other", label: "Other", has: () => true },
  ];
  const groupOf = (d) => GROUPS.find((g) => g.has(d));

  const container = document.getElementById("marketIndicesCheckboxes");
  const countEl = document.getElementById("marketStripCount");
  const currencyContainer = document.getElementById("currencyCheckboxes");
  let filter = "all";
  let query = "";
  let ui = null;

  const esc = (s) => window.App.escapeHtml(String(s ?? ""));

  // Every catalog key once, in saved order. A key the saved list has never
  // seen is added hidden: the catalog grew from 23 to 101 and new entries
  // must not appear uninvited (same rule as normalizeConfig in common.js).
  function normalize(){
    const seen = new Set();
    const out = [];
    (Array.isArray(S.cfg.marketIndices) ? S.cfg.marketIndices : []).forEach((e) => {
      const key = String(e?.key || "").trim().toLowerCase();
      if(!DEF.has(key) || seen.has(key)) return;
      seen.add(key);
      out.push({ key, visible: e.visible !== false });
    });
    DEFS.forEach((d) => { if(!seen.has(d.key)) out.push({ key: d.key, visible: false }); });
    S.cfg.marketIndices = out;
  }

  function changed(msg){
    renderMarketIndices();
    setStatus(msg, "unsaved");
  }

  // Order is the order of visible entries in cfg.marketIndices. Moving one
  // swaps it with the visible neighbour; hidden entries keep their places.
  function move(key, dir){
    const list = S.cfg.marketIndices;
    const shown = list.filter((e) => e.visible);
    const i = shown.findIndex((e) => e.key === key);
    const other = shown[i + dir];
    if(!other) return;
    const a = list.findIndex((e) => e.key === key);
    const b = list.findIndex((e) => e.key === other.key);
    [list[a], list[b]] = [list[b], list[a]];
    changed("Market strip reordered");
    ui.on.querySelector(`[data-key="${key}"] .${dir < 0 ? "stripUp" : "stripDown"}`)?.focus();
  }

  function setVisible(key, visible){
    const list = S.cfg.marketIndices;
    const i = list.findIndex((e) => e.key === key);
    if(i < 0) return;
    const [entry] = list.splice(i, 1);
    entry.visible = visible;
    // Added markets go to the end of the strip.
    const lastShown = visible ? list.map((e) => e.visible).lastIndexOf(true) : i - 1;
    list.splice(visible ? lastShown + 1 : i, 0, entry);
    changed(visible ? "Added to market strip" : "Removed from market strip");
  }

  function buildSkeleton(){
    container.innerHTML = `
      <section class="stripPane">
        <div class="stripPaneHead"><b>On your strip</b><span class="stripPaneNote">in this order</span></div>
        <ol class="stripOnList"></ol>
      </section>
      <section class="stripPane">
        <div class="stripPaneHead stripAddHead">
          <label class="settingsSearchBox">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-4-4"></path></svg>
            <input type="search" class="stripSearch" placeholder="Search markets, e.g. oil or Japan" aria-label="Search markets" autocomplete="off">
          </label>
          <div class="stripFilters" role="group" aria-label="Show markets from">
            ${[{ id: "all", label: "All" }, ...GROUPS.filter((g) => g.id !== "other")].map((g) =>
              `<button type="button" class="stripFilter" data-filter="${g.id}">${esc(g.label)}</button>`).join("")}
          </div>
        </div>
        <div class="stripAddList"></div>
      </section>`;
    ui = {
      on: container.querySelector(".stripOnList"),
      add: container.querySelector(".stripAddList"),
      search: container.querySelector(".stripSearch"),
      filters: container.querySelectorAll(".stripFilter"),
    };
    ui.search.addEventListener("input", () => { query = ui.search.value.trim().toLowerCase(); renderAddList(); });
    ui.filters.forEach((b) => b.addEventListener("click", () => { filter = b.dataset.filter; renderAddList(); }));
    ui.on.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      const key = btn?.closest("[data-key]")?.dataset.key;
      if(!key) return;
      if(btn.classList.contains("stripUp")) move(key, -1);
      else if(btn.classList.contains("stripDown")) move(key, 1);
      else if(btn.classList.contains("stripRemove")) setVisible(key, false);
    });
    ui.add.addEventListener("click", (e) => {
      const key = e.target.closest("[data-add]")?.dataset.add;
      if(key) setVisible(key, true);
    });
  }

  function renderOnList(){
    const shown = S.cfg.marketIndices.filter((e) => e.visible);
    ui.on.innerHTML = shown.length ? shown.map((e, i) => {
      const d = DEF.get(e.key);
      return `<li class="stripRow" data-key="${esc(e.key)}">
          <span class="stripName">${esc(d.name)}</span>
          <span class="stripMeta">${esc(groupOf(d).label)}</span>
          <span class="stripActions">
            <button type="button" class="iconBtn stripUp" aria-label="Move ${esc(d.name)} up" ${i === 0 ? "disabled" : ""}>↑</button>
            <button type="button" class="iconBtn stripDown" aria-label="Move ${esc(d.name)} down" ${i === shown.length - 1 ? "disabled" : ""}>↓</button>
            <button type="button" class="iconBtn stripRemove" aria-label="Remove ${esc(d.name)}">✕</button>
          </span>
        </li>`;
    }).join("") : `<li class="stripEmpty">Nothing on the strip yet. Add markets from the list.</li>`;
    if(countEl) countEl.textContent = `${shown.length} of ${DEFS.length} on`;
  }

  // Hidden markets, by group then sub-group (continent, commodity type),
  // with a faint rule between each.
  function renderAddList(){
    ui.filters.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.filter === filter)));
    const hidden = S.cfg.marketIndices.filter((e) => !e.visible).map((e) => DEF.get(e.key));
    const matches = (d) => !query || `${d.name} ${d.region} ${d.type}`.toLowerCase().includes(query);
    let html = "";
    GROUPS.forEach((g) => {
      if(!query && filter !== "all" && filter !== g.id) return;
      const items = hidden.filter((d) => groupOf(d) === g && matches(d));
      if(!items.length) return;
      html += `<div class="stripGroup"><div class="stripGroupHead">${esc(g.label)}<span>${items.length}</span></div>`;
      const subs = g.sub ? [...new Set(items.map(g.sub))] : [""];
      subs.forEach((sub) => {
        if(sub) html += `<div class="stripSubHead">${esc(sub)}</div>`;
        html += `<div class="stripAddRows">${items.filter((d) => !sub || g.sub(d) === sub).map((d) => `
            <button type="button" class="stripAddRow" data-add="${esc(d.key)}" aria-label="Add ${esc(d.name)}">
              <span class="stripName">${esc(d.name)}</span>
              ${g.meta ? `<span class="stripMeta">${esc(g.meta(d))}</span>` : ""}
              <span class="stripPlus" aria-hidden="true">+</span>
            </button>`).join("")}</div>`;
      });
      html += `</div>`;
    });
    ui.add.innerHTML = html || `<div class="stripEmpty">${query ? "No markets match that search." : "Everything in this group is already on your strip."}</div>`;
  }

  function renderMarketIndices(){
    if(!container || !DEFS.length) return;
    normalize();
    if(!ui) buildSkeleton();
    renderOnList();
    renderAddList();
  }

  // ── World Currencies ──────────────────────────────────────────────────
  // The list lives in the Worker: the page reads whatever
  // /v1/markets/snapshot carries, so the two can't drift. A failed fetch
  // leaves the saved selection alone rather than showing an empty list.
  let currencyCatalog = null;
  async function loadCurrencyCatalog(){
    if(currencyCatalog) return currencyCatalog;
    try{
      const res = await fetch(window.App.MARKETS_SNAPSHOT_URL, { cache: "no-store" });
      if(!res.ok) return null;
      const data = await res.json();
      currencyCatalog = (data?.items || [])
        .filter((item) => item.group === "currencies")
        .map((item) => ({ code: String(item.currency || "").toUpperCase(), label: item.label || item.name }))
        .filter((item) => item.code);
      return currencyCatalog;
    }catch{
      return null;
    }
  }

  async function renderCurrencies(){
    if(!currencyContainer) return;
    const catalog = await loadCurrencyCatalog();
    if(!catalog || !catalog.length){
      currencyContainer.innerHTML = `<div class="hint">Currency list unavailable right now; your saved selection is unchanged.</div>`;
      return;
    }
    const chosen = new Set(Array.isArray(S.cfg.currencies) ? S.cfg.currencies : []);
    currencyContainer.innerHTML = catalog.map(({ code, label }) =>
      `<button type="button" class="chipToggle" data-currency-code="${esc(code)}" aria-pressed="${chosen.has(code)}" title="${esc(label)}">${esc(code)}</button>`
    ).join("");
  }

  currencyContainer?.addEventListener("click", (event) => {
    const btn = event.target?.closest?.("[data-currency-code]");
    if(!btn) return;
    const code = btn.dataset.currencyCode;
    const chosen = new Set(Array.isArray(S.cfg.currencies) ? S.cfg.currencies : []);
    if(chosen.has(code)) chosen.delete(code); else chosen.add(code);
    btn.setAttribute("aria-pressed", String(chosen.has(code)));
    // Kept in catalog order so the board doesn't reshuffle as chips are tapped.
    S.cfg.currencies = (currencyCatalog || []).map((c) => c.code).filter((c) => chosen.has(c));
    setStatus("Currencies updated", "unsaved");
  });

  Object.assign(S, { renderCurrencies, renderMarketIndices });
})();
