// Settings > Markets > Market strip: one list of every market, grouped by
// kind (US stocks, Rates & VIX, World stocks by continent, ...). A tap turns
// one on or off; the ones on are highlighted in place. The strip always shows
// them in this same catalog order, so there is nothing to reorder. Search and
// group filters narrow the list. Plus the World Currencies chips. Rebuilt
// 2026-12-09 (Mike: no separate "On your strip" pane). Loaded just before
// settings.js; reads and changes S.cfg.
(() => {
  "use strict";
  const S = (window.App.settingsPage ||= {});
  // From the main script, looked up when called (it loads after this file).
  const setStatus = (...args) => S.setStatus(...args);

  const DEFS = Array.isArray(window.App.MARKET_INDEX_DEFS) ? window.App.MARKET_INDEX_DEFS : [];
  const DEF = new Map(DEFS.map((d) => [d.key, d]));

  // Type and region come from the catalog itself (common.js), so a new
  // instrument files itself.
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
      sub: (d) => CONTINENT[d.region] || "Other" },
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

  // Every catalog key once, in catalog order, which is the order the strip
  // shows. A key the saved list has never seen is added off: the catalog
  // grew from 23 to 101 and new entries must not appear uninvited (same
  // rule as normalizeConfig in common.js).
  function normalize(){
    const visible = new Map();
    (Array.isArray(S.cfg.marketIndices) ? S.cfg.marketIndices : []).forEach((e) => {
      const key = String(e?.key || "").trim().toLowerCase();
      if(DEF.has(key) && !visible.has(key)) visible.set(key, e.visible !== false);
    });
    S.cfg.marketIndices = DEFS.map((d) => ({ key: d.key, visible: visible.get(d.key) === true }));
  }

  function toggle(key){
    const entry = S.cfg.marketIndices.find((e) => e.key === key);
    if(!entry) return;
    entry.visible = !entry.visible;
    renderList();
    container.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus();
    setStatus(entry.visible ? "Added to market strip" : "Removed from market strip", "unsaved");
  }

  // All / None on a group acts on what the list shows of it, so with a
  // search typed it covers just the matches.
  function setGroup(groupId, visible){
    const shown = new Set([...ui.list.querySelectorAll(`.stripGroup[data-group="${groupId}"] [data-key]`)].map((b) => b.dataset.key));
    S.cfg.marketIndices.forEach((e) => { if(shown.has(e.key)) e.visible = visible; });
    renderList();
    setStatus(visible ? "Added to market strip" : "Removed from market strip", "unsaved");
  }

  function buildSkeleton(){
    container.innerHTML = `
      <div class="stripPaneHead stripAddHead">
        <label class="settingsSearchBox">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-4-4"></path></svg>
          <input type="search" class="stripSearch" placeholder="Search markets, e.g. oil or Japan" aria-label="Search markets" autocomplete="off">
        </label>
        <div class="stripFilters" role="group" aria-label="Show markets from">
          ${[{ id: "all", label: "All" }, { id: "on", label: "On my strip" }, ...GROUPS.filter((g) => g.id !== "other")].map((g) =>
            `<button type="button" class="stripFilter" data-filter="${g.id}">${esc(g.label)}</button>`).join("")}
        </div>
      </div>
      <div class="stripList"></div>`;
    ui = {
      list: container.querySelector(".stripList"),
      search: container.querySelector(".stripSearch"),
      filters: container.querySelectorAll(".stripFilter"),
    };
    ui.search.addEventListener("input", () => { query = ui.search.value.trim().toLowerCase(); renderList(); });
    ui.filters.forEach((b) => b.addEventListener("click", () => { filter = b.dataset.filter; renderList(); }));
    ui.list.addEventListener("click", (e) => {
      const bulk = e.target.closest("[data-bulk]");
      if(bulk) return setGroup(bulk.closest(".stripGroup").dataset.group, bulk.dataset.bulk === "all");
      const key = e.target.closest("[data-key]")?.dataset.key;
      if(key) toggle(key);
    });
  }

  // Every market, by group then sub-group (continent, commodity type), with
  // a faint rule between each. Ones on the strip are highlighted.
  function renderList(){
    const on = new Set(S.cfg.marketIndices.filter((e) => e.visible).map((e) => e.key));
    if(countEl) countEl.textContent = `${on.size} of ${DEFS.length} on`;
    ui.filters.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.filter === filter)));
    const matches = (d) => (!query || `${d.name} ${d.region} ${d.type}`.toLowerCase().includes(query))
      && (filter !== "on" || on.has(d.key));
    let html = "";
    GROUPS.forEach((g) => {
      if(!query && filter !== "all" && filter !== "on" && filter !== g.id) return;
      const items = DEFS.filter((d) => groupOf(d) === g && matches(d));
      if(!items.length) return;
      const onHere = items.filter((d) => on.has(d.key)).length;
      html += `<div class="stripGroup" data-group="${g.id}"><div class="stripGroupHead">${esc(g.label)}
          <span class="stripGroupCount">${onHere ? `${onHere} on · ` : ""}${items.length}</span>
          <span class="bulkBtns">
            <button type="button" class="bulkBtn" data-bulk="all" aria-label="Turn on every ${esc(g.label)} market shown">All</button>
            <button type="button" class="bulkBtn" data-bulk="none" aria-label="Turn off every ${esc(g.label)} market shown">None</button>
          </span></div>`;
      const subs = g.sub ? [...new Set(items.map(g.sub))] : [""];
      subs.forEach((sub) => {
        if(sub) html += `<div class="stripSubHead">${esc(sub)}</div>`;
        html += `<div class="toggleGrid">${items.filter((d) => !sub || g.sub(d) === sub).map((d) => `
            <button type="button" class="stripItem" data-key="${esc(d.key)}" aria-pressed="${on.has(d.key)}" title="${esc([d.name, d.region].filter(Boolean).join(" · "))}">
              <span class="stripCheck" aria-hidden="true">${on.has(d.key) ? "✓" : "+"}</span>
              <span class="stripName">${esc(d.name)}</span>
            </button>`).join("")}</div>`;
      });
      html += `</div>`;
    });
    ui.list.innerHTML = html || `<div class="stripEmpty">${query ? "No markets match that search." : filter === "on" ? "Nothing on the strip yet. Tap any market to add it." : "Nothing in this group."}</div>`;
  }

  function renderMarketIndices(){
    if(!container || !DEFS.length) return;
    normalize();
    if(!ui) buildSkeleton();
    renderList();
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
    // Code and full name ("EUR Euro"), styled like the market strip.
    currencyContainer.innerHTML = catalog.map(({ code, label }) =>
      `<button type="button" class="stripItem" data-currency-code="${esc(code)}" aria-pressed="${chosen.has(code)}" title="${esc(`${code} · ${label}`)}">
        <span class="stripCheck" aria-hidden="true">${chosen.has(code) ? "✓" : "+"}</span>
        <span class="stripName">${esc(code)}</span>
        <span class="stripMeta">${esc(label)}</span>
      </button>`
    ).join("");
  }

  // Kept in catalog order so the board doesn't reshuffle as buttons are tapped.
  async function saveCurrencies(chosen, msg){
    S.cfg.currencies = (currencyCatalog || []).map((c) => c.code).filter((c) => chosen.has(c));
    setStatus(msg, "unsaved");
    await renderCurrencies();
  }

  currencyContainer?.addEventListener("click", async (event) => {
    const btn = event.target?.closest?.("[data-currency-code]");
    if(!btn) return;
    const code = btn.dataset.currencyCode;
    const chosen = new Set(Array.isArray(S.cfg.currencies) ? S.cfg.currencies : []);
    if(chosen.has(code)) chosen.delete(code); else chosen.add(code);
    await saveCurrencies(chosen, "Currencies updated");
    currencyContainer.querySelector(`[data-currency-code="${code}"]`)?.focus();
  });

  document.querySelectorAll("[data-currency-bulk]").forEach((btn) => btn.addEventListener("click", () => {
    if(!currencyCatalog) return;
    const all = btn.dataset.currencyBulk === "all";
    saveCurrencies(new Set(all ? currencyCatalog.map((c) => c.code) : []), all ? "All currencies on" : "Currencies cleared");
  }));

  Object.assign(S, { renderCurrencies, renderMarketIndices });
})();
