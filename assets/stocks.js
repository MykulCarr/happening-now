(() => {
  "use strict";

  // Check if window.App exists first
  if (!window.App) {
    console.error("window.App not found - common.js may not have loaded");
    return;
  }

  const {
    cfg,
    fetchRssItems,
    getRssCooldownStatus,
    getRssLastSuccessAgeMs,
    clearRssCache,
    escapeHtml,
    stripTags,
    formatAge,
    cacheAgeMs,
    fetchStockPrice,
    fetchStockCandles,
    fetchStockGainers,
    fetchStockLosers,
    fetchStockMovers,
    fetchYahooBatchQuotes,
    applyThemeDensity,
    MARKET_INDEX_DEFS,
    MARKETS_SNAPSHOT_URL
  } = window.App;
  // ---- pieces of this page that live in their own files ----
  // Files split out of this one load just before it and put their parts
  // on S; they reach this file's helpers and shared variables through S.
  const S = (window.App.marketsPage ||= {});
  Object.defineProperty(S, "newsMode", { get: () => newsMode, set: (v) => { newsMode = v; }, configurable: true });
  const { MAJOR_NEWS_FEED_URLS, WATCHLIST_NEWS_SYMBOL_LIMIT, renderNews, stocksNewsRssQueryForSymbol } = S;
  S.parseMoverResult = parseMoverResult;
  const { renderMovers, sourceLabel } = S;
  
  // Apply theme, density, and font size on page load
  applyThemeDensity(cfg);
  
  // Debug logging
  console.log("Stocks page initializing...", { 
    hasCfg: !!cfg, 
    hasStocks: !!(cfg && cfg.stocks),
    stocksCount: cfg?.stocks?.length || 0,
    configObject: cfg
  });
  
  if (!cfg) {
    console.error("No config found - window.App.cfg is missing");
    return;
  }
  
  if (!cfg.stocks) {
    console.warn("No stocks in config - initializing empty array");
    cfg.stocks = [];
  }

  const NEWS_MODE_KEY = "jas_stock_news_mode_v1";
  const WATCHLIST_CANDLE_RESOLUTION = "30";
  const WATCHLIST_CANDLE_DAYS = 5;
  // Built from App.RSS_PROXY_BASE rather than a literal path so it carries the
  // API_ORIGIN prefix. Hardcoding "/v1/..." made this probe 404 against a local
  // dev server and report the proxy "unreachable" while it was working fine.
  const RSS_PROXY_PROBE_URL =
    window.App.RSS_PROXY_BASE + encodeURIComponent("https://feeds.npr.org/1001/rss.xml");
  const stocksDiag = document.getElementById("stocksDiag");

  async function probeEndpoint(url, timeoutMs = 4500){
    try{
      const signal = (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function")
        ? AbortSignal.timeout(timeoutMs)
        : undefined;
      const res = await fetch(url, { cache: "no-store", signal });
      return res.ok;
    }catch{
      return false;
    }
  }

  function getNewsDiagnosticQueries(){
    if(newsMode === "watchlist"){
      const watchlist = Array.isArray(cfg.stocks) ? cfg.stocks.slice(0, WATCHLIST_NEWS_SYMBOL_LIMIT) : [];
      return watchlist.map((stock) => stocksNewsRssQueryForSymbol(stock.symbol, stock.label));
    }
    return MAJOR_NEWS_FEED_URLS.slice();
  }

  async function updateStocksDiagnostics(){
    if(!stocksDiag) return;

    const [backendOk, proxyOk] = await Promise.all([
      probeEndpoint("/v1/health"),
      probeEndpoint(RSS_PROXY_PROBE_URL)
    ]);

    const queries = getNewsDiagnosticQueries();
    let routesOnCooldown = 0;
    let totalRoutes = 0;
    let bestSuccessAgeMs = Infinity;

    if(typeof getRssCooldownStatus === "function"){
      queries.forEach((query) => {
        const status = getRssCooldownStatus(query);
        routesOnCooldown += Number(status?.routesOnCooldown || 0);
        totalRoutes += Number(status?.totalRoutes || 0);
      });
    }

    if(typeof getRssLastSuccessAgeMs === "function"){
      queries.forEach((query) => {
        const ageMs = getRssLastSuccessAgeMs(query);
        if(Number.isFinite(ageMs)) bestSuccessAgeMs = Math.min(bestSuccessAgeMs, ageMs);
      });
    }

    const successLabel = Number.isFinite(bestSuccessAgeMs)
      ? `${formatAge(bestSuccessAgeMs)} ago`
      : "none yet";

    const status = (backendOk && proxyOk)
      ? "healthy"
      : (backendOk || proxyOk)
        ? "partial"
        : "down";
    const proxyLabel = proxyOk ? "reachable" : "unreachable";

    stocksDiag.className = `sub diagLine ${status === "healthy" ? "isHealthy" : status === "partial" ? "isPartial" : "isDown"}`;
    stocksDiag.textContent =
      `Backend ${status} • RSS proxy ${proxyLabel} • last RSS success ${successLabel} • cooldowns ${routesOnCooldown}/${totalRoutes}`;
  }

  const LEGACY_MARKET_INDEX_NAME_TO_KEY = {
    "DOW": "dow",
    "S&P 500": "sp500",
    "NASDAQ": "nasdaq",
    "RUSSELL 2000": "russell2000",
    "GOLD": "gold",
    "SILVER": "silver",
    "CRUDE OIL": "crudeoil",
    "NAT GAS": "natgas",
    "BITCOIN": "bitcoin"
  };

  const INDEX_NEWS_QUERY_OVERRIDES = {
    dow: "Dow Jones Industrial Average breaking news",
    sp500: "S&P 500 market news",
    nasdaq: "NASDAQ Composite market news",
    russell2000: "Russell 2000 market news",
    sp400: "S&P MidCap 400 market news",
    sp600: "S&P SmallCap 600 market news",
    microcap: "US microcap market news",
    vix: "CBOE VIX volatility index news",
    ftse100: "FTSE 100 market news",
    dax: "DAX index market news",
    nikkei225: "Nikkei 225 market news",
    hangseng: "Hang Seng market news",
    gold: "gold market news",
    silver: "silver market news",
    copper: "copper market news",
    crudeoil: "WTI crude oil market news",
    brent: "Brent crude oil market news",
    natgas: "natural gas market news",
    us10y: "US 10-year Treasury yield news",
    dxy: "US Dollar Index DXY news",
    eurusd: "EUR USD forex news",
    bitcoin: "Bitcoin market news",
    ethereum: "Ethereum market news",
    // Everything else falls back to "<NAME> market news", which reads fine for
    // the likes of PLATINUM or NIFTY 50. These are the ones where the tile name
    // alone would fetch the wrong thing.
    vxn: "CBOE VXN Nasdaq volatility index news",
    sti: "Straits Times Index news",
    setindex: "Thailand SET Index news",
    ta125: "Tel Aviv 125 index news",
    gasoline: "RBOB gasoline futures news",
    oats: "oat futures market news",
    us3m: "US 3-month Treasury bill yield news",
    us5y: "US 5-year Treasury yield news",
    us30y: "US 30-year Treasury yield news",
    gbpusd: "GBP USD forex news",
    audusd: "AUD USD forex news",
    usdjpy: "USD JPY forex news",
    usdchf: "USD CHF forex news",
    usdcad: "USD CAD forex news",
    usdcny: "USD CNY forex news",
    bnb: "BNB Binance Coin news",
    tron: "TRON TRX crypto news"
  };

  // Where a tile's "Direct Source" link goes. Free-to-read only: these were
  // Reuters (metered since Oct 2024), WSJ and Bloomberg (hard paywalls), so a
  // tap from the board landed most readers on a subscribe page. Yahoo Finance
  // is where the numbers come from anyway, and its market pages are free.
  const YAHOO_MARKETS = {
    us: "https://finance.yahoo.com/markets/",
    world: "https://finance.yahoo.com/markets/world-indices/",
    commodities: "https://finance.yahoo.com/markets/commodities/",
    bonds: "https://finance.yahoo.com/markets/bonds/",
    currencies: "https://finance.yahoo.com/markets/currencies/"
  };
  const INDEX_DIRECT_SOURCE_URLS = {
    dow: YAHOO_MARKETS.us,
    sp500: YAHOO_MARKETS.us,
    nasdaq: YAHOO_MARKETS.us,
    russell2000: YAHOO_MARKETS.us,
    sp400: YAHOO_MARKETS.us,
    sp600: YAHOO_MARKETS.us,
    microcap: YAHOO_MARKETS.us,
    vix: "https://www.cboe.com/tradable_products/vix/",
    ftse100: YAHOO_MARKETS.world,
    dax: YAHOO_MARKETS.world,
    nikkei225: YAHOO_MARKETS.world,
    hangseng: YAHOO_MARKETS.world,
    gold: YAHOO_MARKETS.commodities,
    silver: YAHOO_MARKETS.commodities,
    copper: YAHOO_MARKETS.commodities,
    crudeoil: YAHOO_MARKETS.commodities,
    brent: YAHOO_MARKETS.commodities,
    natgas: YAHOO_MARKETS.commodities,
    us10y: YAHOO_MARKETS.bonds,
    dxy: YAHOO_MARKETS.currencies,
    eurusd: YAHOO_MARKETS.currencies,
    bitcoin: "https://www.coindesk.com/markets/",
    ethereum: "https://www.coindesk.com/markets/"
  };

  // Every key not named here reads "Yahoo Finance".
  const INDEX_DIRECT_SOURCE_LABELS = {
    vix: "CBOE",
    bitcoin: "CoinDesk",
    ethereum: "CoinDesk"
  };

  // Per-key entries above cover the original two dozen tiles; the rest of the
  // catalog lands here by group. Before this existed a key with no entry fell
  // through to Google News while the badge still read "Direct Source" — with a
  // hundred tiles that would have been the common case rather than the corner.
  const GROUP_DIRECT_SOURCES = {
    "us-indices": [YAHOO_MARKETS.us, "Yahoo Finance"],
    "global-indices": [YAHOO_MARKETS.world, "Yahoo Finance"],
    commodities: [YAHOO_MARKETS.commodities, "Yahoo Finance"],
    rates: [YAHOO_MARKETS.bonds, "Yahoo Finance"],
    crypto: ["https://www.coindesk.com/markets/", "CoinDesk"],
    currencies: [YAHOO_MARKETS.currencies, "Yahoo Finance"]
  };

  // common.js always provides the catalog. The old fallback here carried
  // invented index values, which the site must never show (real data or nothing).
  const marketIndexCatalog = Array.isArray(MARKET_INDEX_DEFS) ? MARKET_INDEX_DEFS : [];


  // Only where convention beats magnitude: yields are quoted to three places
  // and FX majors to four, whatever their size.
  const INDEX_VALUE_DECIMALS = {
    us3m: 3,
    us5y: 3,
    us10y: 3,
    us30y: 3,
    natgas: 3,
    eurusd: 4,
    gbpusd: 4,
    audusd: 4,
    usdchf: 4
  };
  
  let pins = loadPins();
  let sortMode = cfg.stockSortMode || "pinned";
  let newsMode = cfg.stocksNewsMode || localStorage.getItem(NEWS_MODE_KEY) || "watchlist";
  // Which market group the board is filtered to, or "all". Read from the
  // config so Settings > Stocks and the board's own tab row are one setting
  // rather than a default racing a separate per-browser key.
  let activeMarketGroup = cfg.marketGroup || "us-indices";
  let lastUpdateTime = null;
  // The board used to be a drag-scrollable ticker, which carried its own
  // pointer/RAF machinery and owned the click-to-open-news behaviour. The grid
  // needs neither, but the tiles are still links — this is that behaviour, kept.
  // A tile with a symbol opens the quote pop-up (assets/quote-popup.js), whose
  // "Headlines" button keeps the old news link. A tile the snapshot sent
  // without a symbol still opens its news directly.
  document.addEventListener("click", (event) => {
    const tile = event.target?.closest?.(".indexItem[data-news-url]");
    if(!tile) return;
    const url = tile.dataset.newsUrl;
    if(tile.dataset.quoteSymbol && window.App.quotePopup){
      window.App.quotePopup.open({
        symbol: tile.dataset.quoteSymbol,
        title: tile.dataset.quoteName,
        unit: tile.dataset.quoteUnit,
        money: false,
        newsUrl: url,
      });
      return;
    }
    if(!url) return;
    const target = cfg.marketNewsOpenMode === "same-tab" ? "_self" : "_blank";
    window.open(url, target, target === "_blank" ? "noopener,noreferrer" : "");
  });

  document.addEventListener("keydown", (event) => {
    if(event.key !== "Enter" && event.key !== " ") return;
    const tile = event.target?.closest?.(".indexItem[data-news-url], .stockItem[data-symbol]");
    if(!tile || event.target.closest(".pinBtn")) return;
    event.preventDefault();
    tile.click();
  });

  document.addEventListener("click", (event) => {
    const btn = event.target?.closest?.("[data-market-group]");
    if(!btn) return;
    const next = btn.dataset.marketGroup;
    // Guarded on change: clicking the already-active tab shouldn't churn the
    // config, since every save fires hn:config-saved and settings-sync writes
    // the file on it.
    if(next === activeMarketGroup) return;
    activeMarketGroup = next;
    cfg.marketGroup = activeMarketGroup;
    window.App.saveConfig(cfg);
    applyMarketGroupFilter();
  });

  // Every group is rendered up front, so switching tabs is pure DOM — no
  // refetch, and the snapshot promise stays memoised either way.
  function applyMarketGroupFilter(){
    const container = document.getElementById("marketIndices");
    if(!container) return;
    container.dataset.activeGroup = activeMarketGroup;
    // All = your strip; a group's own chip shows that group (a browse-only
    // section when none of it is on your strip).
    container.querySelectorAll(".marketGroup").forEach((sec) => {
      sec.hidden = activeMarketGroup === "all" ? sec.dataset.browse === "1" : sec.dataset.group !== activeMarketGroup;
    });
    const empty = container.querySelector(".marketStripEmpty");
    if(empty) empty.hidden = activeMarketGroup !== "all";
    container.querySelectorAll("[data-market-group]").forEach((btn) => {
      const on = btn.dataset.marketGroup === activeMarketGroup;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", String(on));
    });
  }

  function seedFromSymbol(symbol) {
    let hash = 0;
    for (let i = 0; i < symbol.length; i++) {
      hash = ((hash << 5) - hash) + symbol.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash) || 1;
  }

  function generateWatchlistSparklineSVG(data, width = 140, height = 44, symbol = "") {
    if (!data || data.length < 2) return "";

    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    const inset = 3;
    const innerW = width - inset * 2;
    const innerH = height - inset * 2;

    const points = data.map((val, i) => {
      const x = inset + (i / (data.length - 1)) * innerW;
      const y = inset + innerH - ((val - min) / range) * innerH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    const lastValue = data[data.length - 1];
    const firstValue = data[0];
    const trendUp = lastValue >= firstValue;
    const lineColor = trendUp ? "#22c55e" : "#f43f5e";
    const gradId = `watchGrad_${seedFromSymbol(symbol)}`;
    const areaPath = `M ${points[0]} L ${points.slice(1).join(" L ")} L ${width - inset},${height - inset} L ${inset},${height - inset} Z`;
    const lastPoint = points[points.length - 1].split(",").map(Number);

    return `
      <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" class="sparkline sparkline--watch" aria-hidden="true">
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${lineColor}" stop-opacity="0.35" />
            <stop offset="100%" stop-color="${lineColor}" stop-opacity="0" />
          </linearGradient>
        </defs>
        <path d="${areaPath}" fill="url(#${gradId})" />
        <polyline points="${points.join(" ")}" fill="none" stroke="${lineColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        <circle cx="${lastPoint[0]}" cy="${lastPoint[1]}" r="2.8" fill="${lineColor}" />
      </svg>
    `;
  }

  // ===== MARKET STATUS + INDICES =====
  function getConfiguredIndices(){
    const rawSelection = Array.isArray(cfg.marketIndices) ? cfg.marketIndices : [];
    const isLegacySelection = rawSelection.length > 0 && typeof rawSelection[0] === "string";

    const visibleByKey = new Map();
    const orderedKeys = [];
    const seenKeys = new Set();
    if(isLegacySelection){
      rawSelection.forEach((name) => {
        const key = LEGACY_MARKET_INDEX_NAME_TO_KEY[name] || String(name || "").trim().toLowerCase();
        if(!key || seenKeys.has(key)) return;
        seenKeys.add(key);
        orderedKeys.push(key);
        visibleByKey.set(key, true);
      });
    } else {
      rawSelection.forEach((entry) => {
        if(!entry || typeof entry !== "object") return;
        const key = String(entry.key || "").trim().toLowerCase();
        if(!key || seenKeys.has(key)) return;
        seenKeys.add(key);
        orderedKeys.push(key);
        visibleByKey.set(key, entry.visible !== false);
      });
    }

    const byKey = new Map(marketIndexCatalog.map((item) => [item.key, item]));
    const orderedVisible = orderedKeys
      .filter((key) => {
        if(isLegacySelection) return visibleByKey.get(key) === true;
        return visibleByKey.size === 0 ? true : visibleByKey.get(key) !== false;
      })
      .map((key) => byKey.get(key))
      .filter(Boolean);

    // Catalog entries the saved selection has never heard of. If the user has
    // made any choice at all, a key they've never seen stays off — the catalog
    // grew to a hundred instruments, and defaulting the unknown ones to visible
    // would bury a six-tile board under ninety-five uninvited ones.
    const fallbackVisible = marketIndexCatalog.filter((idx) => {
      if(seenKeys.has(idx.key)) return false;
      if(isLegacySelection) return false;
      return visibleByKey.size === 0;
    });

    // Always catalog order (2026-12-09): Settings no longer reorders the
    // strip, so an order saved before then must not linger.
    const rank = new Map(marketIndexCatalog.map((item, i) => [item.key, i]));
    return [...orderedVisible, ...fallbackVisible].sort((a, b) => rank.get(a.key) - rank.get(b.key));
  }

  // One cached bundle from the Worker rather than a quote call per tile. The
  // free provider tiers cannot survive per-visitor fan-out (TwelveData allows
  // 8 credits a minute and charges one per symbol even in a batch), so the
  // board is fetched once server-side and shared — see
  // cloudflare-sync-worker/src/markets.js.
  let marketSnapshotPromise = null;
  function fetchMarketSnapshot(){
    if(!marketSnapshotPromise){
      marketSnapshotPromise = fetch(MARKETS_SNAPSHOT_URL, { cache: "no-store" })
        .then(res => res.ok ? res.json() : null)
        .catch(() => null)
        .then(json => { window.App.pageAlert?.markets(json); return json; });
    }
    return marketSnapshotPromise;
  }

  async function hydrateIndicesWithLiveQuotes(indices){
    const snapshot = await fetchMarketSnapshot();
    const byKey = new Map((snapshot?.items || []).map(item => [item.key, item]));

    return indices.map((idx) => {
      const hit = byKey.get(idx.key);
      const price = Number(hit?.price);
      if(!Number.isFinite(price)) return idx;
      return {
        ...idx,
        symbol: hit.symbol || null,
        value: price,
        change: Number.isFinite(Number(hit.change)) ? Number(hit.change) : 0,
        changePercent: Number.isFinite(Number(hit.changePercent)) ? Number(hit.changePercent) : 0
      };
    });
  }

  // Two decimals suits an index level or a dollar price, but it renders Shiba
  // Inu as "0.00" and the Kuwaiti dinar as "0.31". Small numbers get the extra
  // places they need to say anything at all.
  function indexDecimals(index){
    if(Number.isFinite(INDEX_VALUE_DECIMALS[index.key])) return INDEX_VALUE_DECIMALS[index.key];
    const value = Math.abs(Number(index.value));
    if(value >= 1) return 2;
    if(value >= 0.01) return 4;
    if(value >= 0.0001) return 6;
    return 8;
  }

  // What the number on a tile is measured in. A bare "2,341.50" could be
  // dollars, cents or index points, so every tile says which. Futures quoted by
  // Yahoo in US cents (grains, softs, livestock) are labelled ¢, not USD.
  const TILE_UNITS = {
    gold: "USD / troy oz", silver: "USD / troy oz", platinum: "USD / troy oz", palladium: "USD / troy oz",
    copper: "USD / lb", aluminium: "USD / tonne",
    crudeoil: "USD / barrel", brent: "USD / barrel", natgas: "USD / MMBtu",
    heatingoil: "USD / gallon", gasoline: "USD / gallon",
    corn: "¢ / bushel", wheat: "¢ / bushel", soybeans: "¢ / bushel", oats: "¢ / bushel",
    coffee: "¢ / lb", sugar: "¢ / lb", cotton: "¢ / lb", orangejuice: "¢ / lb",
    cocoa: "USD / tonne", lumber: "USD / 1,000 board ft",
    livecattle: "¢ / lb", leanhogs: "¢ / lb",
    dxy: "index pts (USD vs basket)",
    eurusd: "USD per EUR", gbpusd: "USD per GBP", audusd: "USD per AUD"
  };

  function tileUnit(idx){
    if(TILE_UNITS[idx.key]) return TILE_UNITS[idx.key];
    if(idx.group === "currencies"){
      const quote = String(idx.name || "").split("/")[1];
      return quote ? `${quote} per 1 USD` : "";
    }
    if(/^usd[a-z]{3}$/.test(idx.key)) return `${idx.key.slice(3).toUpperCase()} per USD`;
    if(/^us\d+[my]$/.test(idx.key)) return "yield, % per year";
    if(idx.group === "crypto") return "USD per coin";
    if(idx.key === "vix" || idx.key === "vxn") return "volatility pts";
    return "index pts";
  }

  function formatIndexValue(index){
    const decimals = indexDecimals(index);
    return Number(index.value).toLocaleString("en-US", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  // Board layout. Order here is the order the groups appear on the page.
  // [key, heading, tab label]. The short label keeps the tab row from
  // overflowing a phone; the heading still reads in full above the grid.
  const MARKET_GROUPS = [
    ["us-indices", "US Indices", "US"],
    ["global-indices", "Global Indices", "Global"],
    ["commodities", "Commodities", "Commodities"],
    ["rates", "Rates & FX", "Rates & FX"],
    ["crypto", "Crypto", "Crypto"],
    ["currencies", "World Currencies", "Currencies"],
  ];

  function indexTileHtml(idx, now){
    const hasData = Number.isFinite(idx.value) && idx.value > 0;
    // A move that rounds away to nothing is flat, not down. Currencies pegged
    // to the dollar drift by a fraction of a basis point, and signing that as
    // "▼ -0.00%" reads like a fall rather than a peg holding.
    const isFlat = Number.isFinite(idx.changePercent) && Math.abs(idx.changePercent) < 0.005;
    const isPositive = hasData ? idx.change >= 0 : true;
    const cls = isFlat ? "" : isPositive ? "positive" : "negative";
    const sign = isPositive ? "+" : "";
    const session = getMarketSessionStatus(idx, now);
    const newsUrl = getIndexNewsUrl(idx);

    const valueHtml = hasData ? formatIndexValue(idx) : `<span class="indexUnavailable">—</span>`;

    // The muted branch is for a quote that arrived without a previous close, so
    // there is no move to state. Showing a flat 0.00% would read as "the market
    // didn't move" rather than "this isn't measured here".
    let changeHtml;
    if(!hasData){
      changeHtml = `<span class="indexUnavailable">Unavailable</span>`;
    } else if(idx.changePercent == null || idx.change == null){
      changeHtml = `<span class="indexChangeMuted">${escapeHtml(idx.label || "no change data")}</span>`;
    } else if(isFlat){
      changeHtml = `<span class="indexChangeMuted">0.00%</span>`;
    } else {
      const arrow = isPositive ? "▲" : "▼";
      changeHtml = `${arrow} ${sign}${idx.changePercent.toFixed(2)}%`;
    }

    const changeCls = hasData && idx.changePercent != null ? cls : "";
    // The session badge became a dot to buy back a line; its text moves to
    // the label/tooltip so the state is still announced and hoverable.
    const dotHtml = session
      ? `<span class="indexDot ${session.tone}" role="img" aria-label="${escapeHtml(session.label)}" title="${escapeHtml(session.label)}"></span>`
      : "";

    // A currency tile reads "USD/SEK"; its friendly name used to sit where the
    // change figure now goes, so it moves into the title and the label a screen
    // reader announces rather than being dropped.
    const unit = hasData ? tileUnit(idx) : "";
    const fullName = (idx.label ? `${idx.name} — ${idx.label}` : idx.name) + (unit ? ` (${unit})` : "");
    const unitHtml = unit ? `<div class="indexUnit">${escapeHtml(unit)}</div>` : "";

    const popupAttrs = idx.symbol && hasData
      ? `data-quote-symbol="${escapeHtml(idx.symbol)}" data-quote-name="${escapeHtml(idx.name)}" data-quote-unit="${escapeHtml(unit)}" role="button" aria-label="Show ${escapeHtml(fullName)} price and charts"`
      : `role="link" aria-label="Open ${escapeHtml(fullName)} news"`;

    return `
      <div class="indexItem indexItemLink" data-news-url="${escapeHtml(newsUrl)}" title="${escapeHtml(fullName)}" tabindex="0" ${popupAttrs}>
        <div class="indexTopRow">
          <div class="indexName">${escapeHtml(idx.name)}</div>
          ${dotHtml}
        </div>
        <div class="indexBottomRow">
          <div class="indexValue">${valueHtml}</div>
          <div class="indexChange ${changeCls}">${changeHtml}</div>
        </div>
        ${unitHtml}
      </div>
    `;
  }

  // World currencies ride along in the same snapshot, so showing them costs no
  // extra request. cfg.currencies picks which of the four dozen appear.
  //
  // They used to arrive from a once-a-day rate feed and were pinned to a null
  // change on purpose. They're live FX quotes now, so the real move comes
  // through like any other tile — the null coalescing below is just the guard
  // for a symbol the upstream answered without a previous close.
  function getCurrencyTiles(snapshot){
    const wanted = Array.isArray(cfg.currencies) ? cfg.currencies : [];
    if(!wanted.length) return [];
    const byKey = new Map((snapshot?.items || []).map(item => [item.key, item]));
    return wanted
      .map(code => byKey.get(`fx-${String(code).toLowerCase()}`))
      .filter(Boolean)
      .map(item => ({
        key: item.key,
        name: item.name,
        label: item.label,
        group: "currencies",
        region: "Global",
        symbol: item.symbol || null,
        value: Number(item.price),
        change: Number.isFinite(Number(item.change)) ? Number(item.change) : null,
        changePercent: Number.isFinite(Number(item.changePercent)) ? Number(item.changePercent) : null,
      }));
  }

  // Every market of one group from the snapshot, for a group with nothing on
  // the strip. Indices take their catalog entry (region drives the session
  // dot); currencies are built the same way as the strip's own.
  function browseTiles(snapshot, group){
    const byKey = new Map(marketIndexCatalog.map((d) => [d.key, d]));
    return (snapshot?.items || [])
      .filter((item) => item.group === group)
      .map((item) => {
        const base = group === "currencies"
          ? { key: item.key, name: item.name, label: item.label, group, region: "Global" }
          : byKey.get(item.key);
        if(!base || !Number.isFinite(Number(item.price))) return null;
        return {
          ...base,
          group,
          symbol: item.symbol || null,
          value: Number(item.price),
          change: Number.isFinite(Number(item.change)) ? Number(item.change) : null,
          changePercent: Number.isFinite(Number(item.changePercent)) ? Number(item.changePercent) : null,
        };
      })
      .filter(Boolean);
  }

  async function renderIndices() {
    const container = document.getElementById("marketIndices");
    if (!container) {
      console.warn("marketIndices container not found");
      return;
    }

    try {
      const configured = getConfiguredIndices().filter(Boolean);
      const [indices, snapshot] = await Promise.all([
        hydrateIndicesWithLiveQuotes(configured),
        fetchMarketSnapshot(),
      ]);
      const tiles = [...indices, ...getCurrencyTiles(snapshot)];

      // Every group gets a chip, so any market can be looked at from here
      // (Mike, 2026-12-09). A group with some of it on the strip shows just
      // those; one with none shows the whole group, labelled as not yours.
      const now = new Date();
      const groups = MARKET_GROUPS
        .map(([group, label, tabLabel]) => {
          const mine = tiles.filter(t => (t.group || "us-indices") === group);
          return { group, label, tabLabel, browse: !mine.length, items: mine.length ? mine : browseTiles(snapshot, group) };
        })
        .filter(g => g.items.length);

      if(!groups.length){
        container.innerHTML = `<h2 class="marketIndicesLabel">Indices</h2><div class="hint">The ticker tape ran out. Yahoo Finance isn't sending prices right now.</div>`;
        return;
      }
      if(activeMarketGroup !== "all" && !groups.some(g => g.group === activeMarketGroup)){
        activeMarketGroup = "all";
      }

      // One scrolling row beside the heading: it slides off the right edge
      // on a narrow screen rather than wrapping.
      const tabsHtml = `<div class="tabsRow marketTabs" role="group" aria-label="Show markets">${
        [["all", "My strip"], ...groups.map(g => [g.group, g.tabLabel])]
          .map(([key, tabLabel]) => {
            const on = key === activeMarketGroup;
            return `<button class="tabPill${on ? " active" : ""}" type="button" data-market-group="${escapeHtml(key)}" data-analytics-tab="${escapeHtml(key)}" aria-pressed="${on}">${escapeHtml(tabLabel)}</button>`;
          })
          .join("")
      }</div>`;

      const sections = groups.map(g => `
          <section class="marketGroup" data-group="${escapeHtml(g.group)}"${g.browse ? ` data-browse="1"` : ""}>
            <h3 class="marketGroupLabel">${escapeHtml(g.label)}</h3>
            ${g.browse ? `<p class="hint marketBrowseNote">None of these are on your strip. Showing all ${g.items.length}; choose yours in <a href="/settings#market-strip">Settings</a>.</p>` : ""}
            <div class="marketGrid">${g.items.map(t => indexTileHtml(t, now)).join("")}</div>
          </section>
        `).join("");
      const emptyHtml = tiles.length ? "" : `<p class="hint marketStripEmpty">Nothing is on your strip yet. Pick a group above to see its markets, or choose yours in <a href="/settings#market-strip">Settings</a>.</p>`;

      container.innerHTML = `<div class="marketHead"><h2 class="marketIndicesLabel">Indices</h2>${tabsHtml}</div>${emptyHtml}${sections}`;
      applyMarketGroupFilter();
    } catch (error) {
      console.error("Error rendering indices:", error);
      container.innerHTML = `<h2 class="marketIndicesLabel">Indices</h2><div class="hint">Error loading markets</div>`;
    }
  }

  function getIndexNewsUrl(indexDef){
    const key = String(indexDef?.key || "").toLowerCase();
    const group = String(indexDef?.group || "us-indices");
    const sourceMode = cfg.marketNewsSourceMode === "direct" ? "direct" : "google";

    if(sourceMode === "direct"){
      const directUrl = INDEX_DIRECT_SOURCE_URLS[key] || GROUP_DIRECT_SOURCES[group]?.[0];
      if(directUrl) return directUrl;
    }

    const fallbackName = String(indexDef?.name || "market");
    // A currency tile is named "USD/SEK"; searching that finds a rate table,
    // not news. Its friendly label ("Swedish Krona") reads far better.
    const query = INDEX_NEWS_QUERY_OVERRIDES[key]
      || (group === "currencies" && indexDef?.label ? `${indexDef.label} exchange rate news` : null)
      || `${fallbackName} market news`;
    return `https://news.google.com/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`;
  }

  function getIndexSourceLabel(indexDef){
    const key = String(indexDef?.key || "").toLowerCase();
    const group = String(indexDef?.group || "us-indices");
    const sourceMode = cfg.marketNewsSourceMode === "direct" ? "direct" : "google";
    if(sourceMode === "direct"){
      return INDEX_DIRECT_SOURCE_LABELS[key] || GROUP_DIRECT_SOURCES[group]?.[1] || "Direct Source";
    }
    return "Google News";
  }

  function getIndexSourceClass(indexDef){
    const sourceLabel = getIndexSourceLabel(indexDef).toLowerCase();
    if(sourceLabel.includes("google")) return "isGoogle";
    if(sourceLabel.includes("reuters")) return "isReuters";
    if(sourceLabel.includes("bloomberg")) return "isBloomberg";
    if(sourceLabel.includes("coindesk")) return "isCoinDesk";
    if(sourceLabel.includes("cboe")) return "isCboe";
    if(sourceLabel.includes("wsj")) return "isWsj";
    return "isDirect";
  }

  function openMarketNewsUrl(url){
    if(!url) return;
    const openMode = cfg.marketNewsOpenMode === "same-tab" ? "same-tab" : "new-tab";
    if(openMode === "same-tab"){
      window.location.href = url;
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function getClockParts(timeZone, now = new Date()){
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).formatToParts(now);

    const toVal = (type) => parts.find((p) => p.type === type)?.value || "";
    const hour = Number(toVal("hour"));
    const minute = Number(toVal("minute"));
    return {
      day: toVal("weekday"),
      minutes: (Number.isFinite(hour) ? hour : 0) * 60 + (Number.isFinite(minute) ? minute : 0)
    };
  }

  function isWeekendDay(day){
    return day === "Sat" || day === "Sun";
  }

  function getUsEquitySession(now){
    const et = getClockParts("America/New_York", now);
    if(isWeekendDay(et.day)) return { tone: "closed", label: "CLOSED" };
    if(et.minutes >= 240 && et.minutes < 570) return { tone: "premarket", label: "PRE" };
    if(et.minutes >= 570 && et.minutes < 960) return { tone: "open", label: "OPEN" };
    if(et.minutes >= 960 && et.minutes < 1200) return { tone: "afterhours", label: "AFTER" };
    return { tone: "closed", label: "CLOSED" };
  }

  function getTwentyFourFiveSession(now){
    const et = getClockParts("America/New_York", now);
    if(et.day === "Sat") return { tone: "closed", label: "WEEKEND" };
    if(et.day === "Sun" && et.minutes < 1080) return { tone: "closed", label: "WEEKEND" };
    if(et.day === "Fri" && et.minutes >= 1020) return { tone: "closed", label: "WEEKEND" };
    if(et.minutes >= 1020 && et.minutes < 1080) return { tone: "paused", label: "PAUSE" };
    return { tone: "open", label: "OPEN" };
  }

  // Trading hours per catalog region, in that exchange's own local time.
  // `lunch` is the midday break some Asian exchanges take; `weekend` is only
  // set where it isn't Saturday/Sunday — Tel Aviv and Cairo trade Sunday to
  // Thursday, so assuming Sat/Sun would show them open on their day off and
  // closed on a normal trading Sunday.
  //
  // Keys are the `region` values in MARKET_INDEX_DEFS (assets/common.js). A
  // region with no row here reads CLOSED around the clock, which is the visible
  // symptom of adding an index without adding its exchange.
  const EXCHANGE_HOURS = {
    "United Kingdom": { tz: "Europe/London", open: "08:00", close: "16:30" },
    "Germany": { tz: "Europe/Berlin", open: "09:00", close: "17:30" },
    "France": { tz: "Europe/Paris", open: "09:00", close: "17:30" },
    "Spain": { tz: "Europe/Madrid", open: "09:00", close: "17:30" },
    "Italy": { tz: "Europe/Rome", open: "09:00", close: "17:30" },
    "Switzerland": { tz: "Europe/Zurich", open: "09:00", close: "17:30" },
    "Netherlands": { tz: "Europe/Amsterdam", open: "09:00", close: "17:30" },
    "Belgium": { tz: "Europe/Brussels", open: "09:00", close: "17:30" },
    "Sweden": { tz: "Europe/Stockholm", open: "09:00", close: "17:30" },
    "Euro Area": { tz: "Europe/Paris", open: "09:00", close: "17:30" },
    "Canada": { tz: "America/Toronto", open: "09:30", close: "16:00" },
    "Australia": { tz: "Australia/Sydney", open: "10:00", close: "16:00" },
    "New Zealand": { tz: "Pacific/Auckland", open: "10:00", close: "16:45" },
    "Japan": { tz: "Asia/Tokyo", open: "09:00", close: "15:30", lunch: ["11:30", "12:30"] },
    "Hong Kong": { tz: "Asia/Hong_Kong", open: "09:30", close: "16:00", lunch: ["12:00", "13:00"] },
    "South Korea": { tz: "Asia/Seoul", open: "09:00", close: "15:30" },
    "China": { tz: "Asia/Shanghai", open: "09:30", close: "15:00", lunch: ["11:30", "13:00"] },
    "Taiwan": { tz: "Asia/Taipei", open: "09:00", close: "13:30" },
    "Singapore": { tz: "Asia/Singapore", open: "09:00", close: "17:00", lunch: ["12:00", "13:00"] },
    "Indonesia": { tz: "Asia/Jakarta", open: "09:00", close: "15:50", lunch: ["11:30", "13:30"] },
    "Malaysia": { tz: "Asia/Kuala_Lumpur", open: "09:00", close: "17:00", lunch: ["12:30", "14:30"] },
    "Thailand": { tz: "Asia/Bangkok", open: "10:00", close: "16:30", lunch: ["12:30", "14:30"] },
    "India": { tz: "Asia/Kolkata", open: "09:15", close: "15:30" },
    "Brazil": { tz: "America/Sao_Paulo", open: "10:00", close: "17:55" },
    "Mexico": { tz: "America/Mexico_City", open: "08:30", close: "15:00" },
    "Argentina": { tz: "America/Argentina/Buenos_Aires", open: "11:00", close: "17:00" },
    "Israel": { tz: "Asia/Jerusalem", open: "10:00", close: "17:15", weekend: ["Fri", "Sat"] },
    "Egypt": { tz: "Africa/Cairo", open: "10:00", close: "14:30", weekend: ["Fri", "Sat"] },
    "South Africa": { tz: "Africa/Johannesburg", open: "09:00", close: "17:00" }
  };

  function hm(text){
    const [hours, minutes] = String(text).split(":");
    return Number(hours) * 60 + Number(minutes);
  }

  function getExchangeSession(region, now){
    const hours = EXCHANGE_HOURS[region];
    if(!hours) return { tone: "closed", label: "CLOSED" };

    const local = getClockParts(hours.tz, now);
    const weekend = hours.weekend || ["Sat", "Sun"];
    if(weekend.includes(local.day)) return { tone: "closed", label: "CLOSED" };
    if(local.minutes < hm(hours.open) || local.minutes >= hm(hours.close)){
      return { tone: "closed", label: "CLOSED" };
    }
    if(hours.lunch && local.minutes >= hm(hours.lunch[0]) && local.minutes < hm(hours.lunch[1])){
      return { tone: "paused", label: "LUNCH" };
    }
    return { tone: "open", label: "OPEN" };
  }

  // Group first, then region: the group says what kind of clock an instrument
  // runs on, and only listed equities need a specific exchange. That keeps the
  // US Treasury tiles on the 24/5 futures clock rather than NYSE hours, even
  // though the catalog files them under the United States.
  function getMarketSessionStatus(index, now = new Date()){
    const group = String(index?.group || "us-indices");
    if(group === "crypto") return { tone: "open", label: "24/7" };
    if(group === "us-indices") return getUsEquitySession(now);
    if(group === "global-indices") return getExchangeSession(index?.region, now);
    // Commodities, rates and FX — including the currency tiles, which trade
    // round the clock on weekdays now that they carry a live quote.
    return getTwentyFourFiveSession(now);
  }

  // ===== PIN MANAGEMENT =====
  // A pin is a flag on the watchlist entry (cfg.stocks[i].pinned), so it
  // syncs and backs up with the rest of the settings. `pins` is a lookup
  // by symbol, rebuilt after each change.
  function loadPins() {
    return Object.fromEntries((cfg.stocks || []).filter((s) => s.pinned).map((s) => [s.symbol, true]));
  }

  function togglePin(symbol) {
    const stock = (cfg.stocks || []).find((s) => s.symbol === symbol);
    if (!stock) return;
    if (stock.pinned) delete stock.pinned; else stock.pinned = true;
    window.App.saveConfig(cfg);
    pins = loadPins();
    renderWatchlist(); // async, but we don't need to await
  }

  // Watchlist symbols carry an exchange prefix ("NASDAQ:NVDA"). Yahoo wants the
  // bare symbol, and names crypto pairs with a dash ("BITSTAMP:BTCUSD" -> BTC-USD).
  function yahooSymbol(symbol) {
    const [prefix, base] = symbol.includes(":") ? symbol.split(":") : ["", symbol];
    if (/^(BITSTAMP|COINBASE|BINANCE)$/i.test(prefix) && /USD$/i.test(base)) return `${base.slice(0, -3)}-USD`.toUpperCase();
    return base.toUpperCase();
  }

  // ===== SORTING =====
  function sortedStocks(list, pins, mode) {
    const copy = [...list];
    if (mode === "pinned") {
      return copy.sort((a, b) => {
        const aPin = pins[a.symbol] ? 1 : 0;
        const bPin = pins[b.symbol] ? 1 : 0;
        if (aPin !== bPin) return bPin - aPin;
        return 0; // then the order set in Settings (sort is stable)
      });
    } else if (mode === "az") {
      return copy.sort((a, b) => a.label.localeCompare(b.label));
    } else {
      return copy.sort((a, b) => a.symbol.localeCompare(b.symbol));
    }
  }

  // ===== WATCHLIST RENDERING (using real prices) =====
  async function renderWatchlist() {
    const container = document.getElementById("stocksBody");
    if (!container) {
      console.warn("stocksBody container not found");
      return;
    }

    // Lists saved before the 18-stock cap keep every entry; only the first
    // 18 (pinned ones first) load, and the page says so.
    const all = sortedStocks(cfg.stocks || [], pins, sortMode);
    const sorted = all.slice(0, window.App.WATCHLIST_MAX);
    const overCap = all.length > sorted.length
      ? `<div class="hint">Showing ${sorted.length} of ${all.length}. The watchlist holds up to ${window.App.WATCHLIST_MAX}; remove some in <a href="/settings#stocks">Settings</a>.</div>`
      : "";
    lastUpdateTime = Date.now();
    updateLastUpdated();

    if (sorted.length === 0) {
      container.innerHTML = `<div class="hint">No stocks added yet. Visit <a href="/settings">Settings</a> to add stocks.</div>`;
      return;
    }

    try {
      // Batch-fetch all watchlist prices in one Yahoo Finance v7 request
      const baseSymbols = sorted.map(s => s.symbol.includes(":") ? s.symbol.split(":")[1] : s.symbol);
      // Prices and charts each come as one batch; per-stock calls only fill gaps.
      const [batchPrices, batchCandles] = await Promise.all([
        fetchYahooBatchQuotes(baseSymbols).catch(() => null),
        window.App.fetchSparkCandles(baseSymbols).catch(() => ({})),
      ]);

      const pricePromises = sorted.map(async (stock) => {
        const baseSymbol = stock.symbol.includes(":") ? stock.symbol.split(":")[1] : stock.symbol;
        let price = batchPrices?.[baseSymbol] || null;
        let candles = batchCandles[baseSymbol.toUpperCase()] || null;
        let candleError = null;

        if(!price){
          try{
            price = await fetchStockPrice(stock.symbol);
          }catch(err){
            console.warn(`Failed to fetch price for ${stock.symbol}:`, err);
          }
        }

        if(price && !candles){
          try{
            const candleResult = await fetchStockCandles(stock.symbol, {
              resolution: WATCHLIST_CANDLE_RESOLUTION,
              days: WATCHLIST_CANDLE_DAYS
            });
            candles = candleResult?.data || null;
            candleError = candleResult?.error || null;
          }catch(err){
            console.warn(`Failed to fetch candles for ${stock.symbol}:`, err);
            candleError = err?.message || "Candle fetch failed";
          }
        }

        return { stock, price, candles, candleError };
      });
      const results = await Promise.all(pricePromises);

      // Now render with prices or fallback
      container.innerHTML = results.map(({ stock, price, candles, candleError }) => {
        const isPinned = !!pins[stock.symbol];
        
        if (!price) {
          // No price data - show basic card
          const helpMsg = "Price data unavailable from current providers for this symbol.";
          
          return `
            <div class="stockItem" data-symbol="${escapeHtml(stock.symbol)}" data-label="${escapeHtml(stock.label)}" role="button" tabindex="0" aria-label="Show ${escapeHtml(stock.symbol)} price and charts">
              <div class="stockItemLeft">
                <div class="stockItemInfo">
                  <div class="stockItemSymbol">${escapeHtml(stock.symbol)}</div>
                  <div class="stockItemName">${escapeHtml(stock.label)}</div>
                  <div class="stockItemStats" style="color: var(--muted); font-size: 12px;">
                    ${helpMsg}
                  </div>
                </div>
              </div>
              <div class="stockItemRight">
                <button class="pinBtn ${isPinned ? 'pinned' : ''}" 
                        data-symbol="${escapeHtml(stock.symbol)}" 
                        type="button" 
                        aria-label="${isPinned ? 'Unpin' : 'Pin'} ${escapeHtml(stock.symbol)}">
                  ${isPinned ? '📌' : '📍'}
                </button>
              </div>
            </div>
          `;
        }

        // Has real price data
        const isPositive = price.changePercent >= 0;
        const isNeutral = Math.abs(price.changePercent) < 0.01;
        const arrow = isPositive ? "▲" : "▼";
        const changeCls = isNeutral ? "neutral" : (isPositive ? "positive" : "negative");
        const sign = isPositive ? "+" : "";
        const watchSpark = candles
          ? generateWatchlistSparklineSVG(candles, 140, 44, stock.symbol)
          : "";
        const reasonText = candleError || "No candle data available";
        const sparkMarkup = watchSpark
          ? watchSpark
          : `<div class="sparklineEmpty">No Data: ${escapeHtml(reasonText)}</div>`;

        const candleValues = Array.isArray(candles)
          ? candles.map((value) => Number(value)).filter((value) => Number.isFinite(value) && value > 0)
          : [];
        const fallbackLow = candleValues.length ? Math.min(...candleValues) : null;
        const fallbackHigh = candleValues.length ? Math.max(...candleValues) : null;
        const rangeLow = Number.isFinite(price.low) && price.low > 0 ? price.low : fallbackLow;
        const rangeHigh = Number.isFinite(price.high) && price.high > 0 ? price.high : fallbackHigh;
        const hasRange = Number.isFinite(rangeLow) && Number.isFinite(rangeHigh);
        const rangeMarkup = hasRange
          ? `<span class="statLow">L $${rangeLow.toFixed(2)}</span><span class="statSep">•</span><span class="statHigh">H $${rangeHigh.toFixed(2)}</span>`
          : `<span class="statMissing">Range unavailable</span>`;

        return `
          <div class="stockItem watchlistItem" data-symbol="${escapeHtml(stock.symbol)}" data-label="${escapeHtml(stock.label)}" role="button" tabindex="0" aria-label="Show ${escapeHtml(stock.symbol)} price and charts">
            <div class="stockItemLeft">
              <div class="stockItemInfo">
                <div class="stockItemSymbol">${escapeHtml(stock.symbol)}</div>
                <div class="stockItemName">${escapeHtml(stock.label)}</div>
                <div class="stockItemStats">
                  <span class="statLabel">Range:</span>
                  ${rangeMarkup}
                </div>
              </div>
              <div class="watchSparkline ${watchSpark ? "" : "isEmpty"}">
                ${sparkMarkup}
              </div>
            </div>
            <div class="stockItemRight">
              <div class="stockItemPrice">
                <div class="stockPrice">$${price.price.toFixed(2)}</div>
                <div class="stockChange ${changeCls}">
                  ${arrow} ${sign}${price.changePercent.toFixed(2)}%
                </div>
              </div>
              <button class="pinBtn ${isPinned ? 'pinned' : ''}" 
                      data-symbol="${escapeHtml(stock.symbol)}" 
                      type="button" 
                      aria-label="${isPinned ? 'Unpin' : 'Pin'} ${escapeHtml(stock.symbol)}">
                ${isPinned ? '📌' : '📍'}
              </button>
            </div>
          </div>
        `;
      }).join('') + overCap;

      // Attach pin listeners
      container.querySelectorAll(".pinBtn").forEach(btn => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const symbol = btn.dataset.symbol;
          togglePin(symbol);
        });
      });

      // A row opens the quote pop-up (assets/quote-popup.js); its "More on
      // Yahoo Finance" button replaces the row's old direct link.
      container.querySelectorAll(".stockItem").forEach(item => {
        item.addEventListener("click", (e) => {
          if (e.target.closest(".pinBtn") || !window.App.quotePopup) return;
          const symbol = item.dataset.symbol;
          window.App.quotePopup.open({
            symbol: yahooSymbol(symbol),
            title: symbol.includes(":") ? symbol.split(":")[1] : symbol,
            money: true,
            pin: {
              pinned: !!pins[symbol],
              toggle: () => { togglePin(symbol); return !!pins[symbol]; },
            },
          });
        });
      });
    } catch (error) {
      console.error("Error rendering watchlist:", error);
      container.innerHTML = `<div class="hint" style="color:var(--muted);">Error loading watchlist. Check console.</div>`;
    }
  }

  // ===== LAST UPDATED =====
  function updateLastUpdated() {
    const el = document.getElementById("lastUpdated");
    if (!el || !lastUpdateTime) return;
    
    const age = Date.now() - lastUpdateTime;
    const formatted = formatAge(age);
    el.textContent = `Updated ${formatted} ago`;
  }

  // ===== TOP GAINERS/LOSERS =====
  function parseMoverResult(result){
    if(Array.isArray(result)){
      return { items: result, source: "unknown" };
    }
    const items = Array.isArray(result?.items) ? result.items : [];
    return { items, source: String(result?.source || "unknown") };
  }

  // ===== EVENT HANDLERS =====
  function attachEventListeners() {
    // Sort dropdown
    const sortSelect = document.getElementById("stocksSort");
    if (sortSelect) {
      sortSelect.value = sortMode;
      sortSelect.addEventListener("change", (e) => {
        sortMode = e.target.value;
        cfg.stockSortMode = sortMode;
        window.App.saveConfig(cfg);
        renderWatchlist(); // async, but we don't need to await
      });
    }

    // News tabs
    const newsTabs = document.getElementById("newsTabs");
    if (newsTabs) {
      newsTabs.querySelectorAll(".tabPill").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.newsMode === newsMode);
        
        btn.addEventListener("click", async () => {
          newsMode = btn.dataset.newsMode;
          cfg.stocksNewsMode = newsMode;
          localStorage.setItem(NEWS_MODE_KEY, newsMode);
          
          newsTabs.querySelectorAll(".tabPill").forEach(b => b.classList.remove("active"));
          btn.classList.add("active");
          
          await renderNews();
          await updateStocksDiagnostics();
        });
      });
    }

    // Refresh button
    const refreshBtn = document.getElementById("stocksRefreshBtn");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", () => {
        refresh();
      });
    }

    const retryNewsBtn = document.getElementById("stocksNewsRetryBtn");
    if (retryNewsBtn) {
      retryNewsBtn.addEventListener("click", async () => {
        retryNewsBtn.disabled = true;
        const originalLabel = retryNewsBtn.textContent;
        retryNewsBtn.textContent = "Retrying...";
        try {
          if (typeof clearRssCache === "function") clearRssCache();
          await renderNews();
          await updateStocksDiagnostics();
        } finally {
          retryNewsBtn.textContent = originalLabel || "Retry now";
          retryNewsBtn.disabled = false;
        }
      });
    }
  }

  // ===== MAIN REFRESH =====
  // Section visibility lets the user hide cards via Settings; we also skip
  // the data fetches for hidden sections to save round-trips and CPU.
  // `indices` and `watchlist` are vital and always rendered (nothing to skip).
  async function refresh() {
    const hidden = (key) => window.App?.isSectionHidden?.("stocks", key) === true;

    // Skipping a section's render is not the same as hiding it: the markup
    // ships with placeholder text ("Loading…", "Backend: checking…") that
    // simply never gets replaced, so a skipped section sat on the page looking
    // stuck. This never showed while every stocks section defaulted visible.
    document.querySelectorAll("[data-section]").forEach((el) => {
      el.style.display = hidden(el.dataset.section) ? "none" : "";
    });

    if(!hidden("indices")){
      await renderIndices();
    }
    if(!hidden("watchlist")){
      await renderWatchlist();
    }
    renderMovers();          // already gates gainers/losers/trending internally
    if(!hidden("news")){
      await renderNews();
    }
    if(!hidden("diagnostic")){
      await updateStocksDiagnostics();
    }
  }

  // stocks.html holds the board and first-row cards at last visit's height
  // while data loads. Once they've rendered: let them size to content again,
  // and remember that size (per narrow/wide screen) for the next visit.
  function releaseLayoutHold() {
    const root = document.documentElement;
    if (!root.style.getPropertyValue("--reserve-indices")) return;
    for (const key of ["indices", "watchlist", "news"]) root.style.removeProperty(`--reserve-${key}`);
    try {
      const size = innerWidth < 700 ? "narrow" : "wide";
      const all = JSON.parse(localStorage.getItem("hn_layout_stocks_v1") || "{}");
      all[size] = {};
      for (const key of ["indices", "watchlist", "news"]) {
        const h = Math.round(document.querySelector(`[data-section="${key}"]`)?.getBoundingClientRect().height || 0);
        if (h) all[size][key] = h;
      }
      localStorage.setItem("hn_layout_stocks_v1", JSON.stringify(all));
    } catch {}
  }

  // ===== INIT =====
  function init() {
    console.log("Init called");
    console.log("Config stocks:", cfg.stocks);
    
    // Test: Can we find the containers?
    console.log("stocksBody exists:", !!document.getElementById("stocksBody"));
    console.log("topGainers exists:", !!document.getElementById("topGainers"));
    console.log("stocksNews exists:", !!document.getElementById("stocksNews"));
    
    attachEventListeners();
    console.log("Event listeners attached");
    refresh().catch(() => {}).finally(releaseLayoutHold); // release even if a section failed
    console.log("Initial refresh called");
    
    // Board every minute, movers every 5, only while the page is seen.
    // A plain timer if this browser still holds a common.js from before
    // everyWhileVisible existed (assets may be cached for an hour; 2026-12-09
    // that mismatch blanked the Weather page's forecasts).
    const every = window.App.everyWhileVisible || ((fn, ms) => { const id = setInterval(fn, ms); return () => clearInterval(id); });
    every(() => {
      renderIndices().catch((err) => {
        console.warn("Auto-refresh indices failed:", err);
      });
      updateLastUpdated();
    }, 60000);
    every(renderMovers, 5 * 60 * 1000);
    
    // Update "last updated" every 10 seconds
    setInterval(updateLastUpdated, 10000);
  }

  console.log("Document ready state:", document.readyState);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
