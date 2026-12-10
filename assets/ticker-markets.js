// The news page ticker's two market modes (Settings > News > Ticker):
// "Market news" (Yahoo headlines about a set of stocks) and "Market prices"
// (the stocks themselves: price and day's change). The set is
// cfg.newsTickerMarket: the reader's watchlist or one of Yahoo's top-10 lists.
// Everything goes through our own Worker, so no new third party sees readers.
// news.js draws the ticker; this file only answers "which stocks" and "what
// to show for them". App.tickerMarkets.
(function () {
  const App = window.App;

  const YAHOO_HEADLINES = "https://feeds.finance.yahoo.com/rss/2.0/headline?region=US&lang=en-US&s=";
  const YAHOO_SCREENER = "https://query1.finance.yahoo.com/v1/finance/screener/predefined/saved?count=10&scrIds=";
  const LISTS = {
    watchlist: { label: "WATCHLIST" },
    trending: { label: "TRENDING", url: "https://query1.finance.yahoo.com/v1/finance/trending/US?count=10" }, // most watched on Yahoo
    active: { label: "MOST ACTIVE", url: YAHOO_SCREENER + "most_actives" },
    gainers: { label: "GAINERS", url: YAHOO_SCREENER + "day_gainers" },
    losers: { label: "LOSERS", url: YAHOO_SCREENER + "day_losers" },
  };

  // "NASDAQ:AAPL" -> "AAPL".
  const bareSymbol = (s) => String(s || "").split(":").pop().trim().toUpperCase();
  // Mutual funds (5+ letters ending in X) have prices but no headlines worth
  // showing; the same rule the Markets page's news card uses.
  const isFundLike = (s) => s.length >= 5 && s.endsWith("X");

  // Up to 10 symbols for a list. Watchlist names come along for tooltips.
  async function symbolsFor(kind) {
    if (kind === "watchlist") {
      return (App.cfg?.stocks || []).map((s) => ({ symbol: bareSymbol(s?.symbol), name: s?.label || "" }))
        .filter((s) => s.symbol).slice(0, 10);
    }
    if (!LISTS[kind]?.url) return [];
    try {
      const res = await fetch(App.RSS_PROXY_BASE + encodeURIComponent(LISTS[kind].url));
      if (!res.ok) return [];
      const quotes = (await res.json())?.finance?.result?.[0]?.quotes || [];
      return quotes.map((q) => ({ symbol: bareSymbol(q?.symbol), name: q?.shortName || "" })).filter((s) => s.symbol).slice(0, 10);
    } catch { return []; }
  }

  // Market news: one Yahoo headline feed for the whole set, in the shape
  // getTopFeedsForScope returns. [] when there is nothing to ask about.
  async function feeds(kind) {
    const symbols = (await symbolsFor(kind)).map((s) => s.symbol).filter((s) => !isFundLike(s));
    if (!symbols.length) return [];
    const label = LISTS[kind].label;
    return [{ rss: YAHOO_HEADLINES + symbols.map(encodeURIComponent).join(","), name: label, scope: kind, label }];
  }

  // Market prices: [{ symbol, name, price, changePercent }] in list order,
  // from the Worker's cached per-symbol quotes (the Markets watchlist's own
  // source). A symbol with no price is left out, never filled in.
  async function prices(kind) {
    const list = await symbolsFor(kind);
    if (!list.length) return [];
    const url = `${App.API_ORIGIN}/v1/stocks/quotes?symbols=${encodeURIComponent(list.map((s) => s.symbol).join(","))}`;
    const res = await fetch(url, { cache: "no-store" });
    const quotes = res.ok ? (await res.json())?.quotes || {} : {};
    return list.map((s) => ({ ...s, ...quotes[s.symbol] }))
      .filter((q) => Number.isFinite(q.price) && Number.isFinite(q.changePercent));
  }

  const money = (n) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: n < 1 ? 4 : 2 });

  // The inside of one price item; also what update() rewrites in place.
  function priceInner(q) {
    const up = q.changePercent >= 0;
    return `<span class="tickerSym">${App.escapeHtml(q.symbol)}</span>`
      + `<span class="tickerVal">${money(q.price)}</span>`
      + `<span class="tickerChg ${up ? "up" : "down"}">${up ? "▲" : "▼"} ${Math.abs(q.changePercent).toFixed(2)}%</span>`;
  }

  function priceItemHtml(q) {
    const url = `https://finance.yahoo.com/quote/${encodeURIComponent(q.symbol)}`;
    const label = `${q.name || q.symbol}: ${money(q.price)}, ${q.changePercent >= 0 ? "up" : "down"} ${Math.abs(q.changePercent).toFixed(2)}%`;
    return `<a class="criticalTickerItem tickerPriceItem" data-symbol="${App.escapeHtml(q.symbol)}" data-item-url="${url}" href="${url}"`
      + ` target="_blank" rel="noopener noreferrer" title="${App.escapeHtml(q.name || q.symbol)}" aria-label="${App.escapeHtml(label)}">${priceInner(q)}</a>`;
  }

  // Fresh numbers for the price items already on screen, without redrawing
  // the ticker (a redraw would jump a scrolling one back to its start).
  async function update(container, kind) {
    const fresh = await prices(kind).catch(() => []);
    for (const q of fresh) {
      container.querySelectorAll(`.tickerPriceItem[data-symbol="${CSS.escape(q.symbol)}"]`).forEach((el) => { el.innerHTML = priceInner(q); });
    }
  }

  App.tickerMarkets = { feeds, prices, priceItemHtml, update };
})();
