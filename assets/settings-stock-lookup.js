// Settings > Markets: the watchlist's add box. Typing searches Yahoo's symbol
// search through our proxy and drops the matches under the box; a tap, or
// Enter on the highlighted one, adds it to the end of the watchlist.
// Rebuilt 2026-12-09 from a pop-up window with an "Assign to row" picker.
// Loaded just before settings.js; reads and changes S.cfg (see its top).
(() => {
  "use strict";
  const S = (window.App.settingsPage ||= {});
  // From the main script, looked up when called (it loads after this file).
  const renderStocks = (...args) => S.renderStocks(...args);
  const setStatus = (...args) => S.setStatus(...args);

  const input = document.getElementById("stockLookupInput");
  const resultsEl = document.getElementById("stockLookupResults");
  const statusEl = document.getElementById("stockLookupStatus");
  if(!(input && resultsEl)) return;

  let results = [];
  let highlighted = -1;
  let runId = 0;
  let timer = 0;

  const showStatus = (msg) => { if(statusEl) statusEl.textContent = msg || ""; };

  async function search(query){
    const proxyBase = String(window.App?.RSS_PROXY_BASE || "").trim();
    if(!proxyBase) return [];
    const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=10&newsCount=0&lang=en-US&region=US`;
    const res = await fetch(`${proxyBase}${encodeURIComponent(url)}`, { cache: "no-store" });
    if(!res.ok) return [];
    const payload = await res.json();
    const seen = new Set();
    return (Array.isArray(payload?.quotes) ? payload.quotes : [])
      .map((q) => ({
        symbol: String(q?.symbol || "").trim().toUpperCase(),
        label: String(q?.shortname || q?.longname || q?.name || "").trim(),
        exchange: String(q?.exchDisp || q?.exchange || "").trim(),
      }))
      .filter((r) => r.symbol && !seen.has(r.symbol) && seen.add(r.symbol));
  }

  // Saved the way the watchlist has always stored it: "EXCHANGE:SYMBOL".
  const savedSymbol = (r) => (r.exchange && !r.symbol.includes(":") ? `${r.exchange}:${r.symbol}` : r.symbol);
  const tickerOf = (sym) => String(sym || "").split(":").pop().toUpperCase();
  const isAdded = (r) => (S.cfg.stocks || []).some((s) => tickerOf(s.symbol) === r.symbol);

  function close(){
    resultsEl.hidden = true;
    resultsEl.innerHTML = "";
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    highlighted = -1;
  }

  function render(){
    resultsEl.innerHTML = "";
    results.forEach((r, i) => {
      const added = isAdded(r);
      const opt = document.createElement("div");
      opt.id = `stockOpt${i}`;
      opt.className = "watchOption" + (i === highlighted ? " isHighlighted" : "") + (added ? " isAdded" : "");
      opt.setAttribute("role", "option");
      opt.setAttribute("aria-selected", String(i === highlighted));
      opt.innerHTML = `<b></b><span class="watchOptName"></span><span class="watchOptExch"></span><span class="watchOptAct"></span>`;
      opt.children[0].textContent = r.symbol;
      opt.children[1].textContent = r.label || "";
      opt.children[2].textContent = r.exchange;
      opt.children[3].textContent = added ? "Added" : "+ Add";
      // mousedown, not click, so the input's blur doesn't close the list first.
      opt.addEventListener("mousedown", (e) => { e.preventDefault(); add(r); });
      resultsEl.appendChild(opt);
    });
    resultsEl.hidden = results.length === 0;
    input.setAttribute("aria-expanded", String(results.length > 0));
    if(highlighted >= 0) input.setAttribute("aria-activedescendant", `stockOpt${highlighted}`);
    else input.removeAttribute("aria-activedescendant");
  }

  function add(r){
    if(isAdded(r)){ showStatus(`${r.symbol} is already on your watchlist.`); return; }
    if((S.cfg.stocks || []).length >= window.App.WATCHLIST_MAX){ showStatus(`Your watchlist holds up to ${window.App.WATCHLIST_MAX} stocks. Remove one to add another.`); return; }
    S.cfg.stocks = S.cfg.stocks || [];
    S.cfg.stocks.push({ symbol: savedSymbol(r), label: r.label || r.symbol });
    renderStocks();
    setStatus(`Added ${r.symbol}`, "unsaved");
    showStatus(`Added ${r.symbol}.`);
    input.value = "";
    results = [];
    close();
    input.focus();
  }

  async function run(query){
    const id = ++runId;
    showStatus("Searching…");
    try{
      const found = await search(query);
      if(id !== runId) return;
      results = found;
      highlighted = found.findIndex((r) => !isAdded(r));
      render();
      showStatus(found.length ? "" : "No matches. Try the ticker or the company's name.");
    }catch(error){
      if(id !== runId) return;
      window.App?.handleError?.(error, "Stock Symbol Lookup");
      results = [];
      close();
      showStatus("Symbol search is unavailable right now. Please try again shortly.");
    }
  }

  input.addEventListener("input", () => {
    window.clearTimeout(timer);
    const q = input.value.trim();
    if(!q){ runId++; results = []; close(); showStatus(""); return; }
    timer = window.setTimeout(() => run(q), 300);
  });

  input.addEventListener("keydown", (e) => {
    if(e.key === "ArrowDown" || e.key === "ArrowUp"){
      if(!results.length) return;
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      highlighted = (highlighted + step + results.length) % results.length;
      render();
    }else if(e.key === "Enter"){
      e.preventDefault();
      if(results[highlighted]) add(results[highlighted]);
    }else if(e.key === "Escape"){
      close();
    }
  });

  input.addEventListener("blur", () => window.setTimeout(close, 150));
  input.addEventListener("focus", () => { if(results.length) render(); });
})();
