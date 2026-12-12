// Markets page: the watchlist as glance tiles that open in place (#meaas,
// design C of docs/watchlist-cards-mockup/, picked by Mike 2026-12-12).
// Loaded just before stocks.js, which fetches the prices and calls
// S.watchTileHtml for each holding.
//
// Shut, a tile is the board's index tile: symbol, open dot, price, move, and
// a strip whose strength follows the move. Tapped, it spans the row and adds
// the 5-day chart, where the price sits in the day and in the 52 weeks, and
// a few facts. Every figure comes from the quote the Worker already sends
// (Yahoo's chart call); one it doesn't send is left out, never filled in.
(() => {
  "use strict";
  const S = (window.App.marketsPage ||= {});
  const { escapeHtml } = window.App;

  // Which tiles are open survives the page's own refreshes, not a reload.
  const openSymbols = new Set();

  const real = (v) => Number.isFinite(v) && v > 0;
  const money = (v) => "$" + (v >= 1000
    ? v.toLocaleString("en-US", { maximumFractionDigits: 0 })
    : v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: v < 1 ? 4 : 2 }));
  const compact = (v) => v.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 });
  const KINDS = { EQUITY: "Stock", ETF: "ETF", MUTUALFUND: "Fund", CRYPTOCURRENCY: "Crypto", FUTURE: "Future", INDEX: "Index", CURRENCY: "Currency" };

  // Open while now is inside today's regular session, as Yahoo gives it.
  function session(price) {
    if (!real(price?.sessionStart) || !real(price?.sessionEnd)) return null;
    const now = Date.now() / 1000;
    return now >= price.sessionStart && now < price.sessionEnd
      ? { tone: "open", label: "Open" }
      : { tone: "closed", label: "Closed" };
  }

  // Where `v` sits between a low and a high, with both ends written under it.
  function rangeBar(label, v, lo, hi) {
    if (!real(lo) || !real(hi) || hi < lo) return "";
    const at = hi > lo ? Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100)) : 50;
    return `<div class="watchRange" role="img" aria-label="${label}: low ${money(lo)}, high ${money(hi)}">
        <div class="watchBar"><i style="left:${at.toFixed(1)}%"></i></div>
        <div class="watchRangeEnds"><span>${money(lo)}</span><span>${label}</span><span>${money(hi)}</span></div>
      </div>`;
  }

  S.watchTileHtml = function watchTileHtml({ stock, price, candles, pinned }) {
    const sym = stock.symbol.includes(":") ? stock.symbol.split(":")[1] : stock.symbol;
    const isOpen = openSymbols.has(stock.symbol);
    const has = real(price?.price);
    const pct = has && Number.isFinite(price.changePercent) ? price.changePercent : null;
    const flat = pct !== null && Math.abs(pct) < 0.005;
    const tone = pct === null || flat ? "" : pct > 0 ? "positive" : "negative";
    const changeHtml = pct === null ? `<span class="indexUnavailable">—</span>`
      : flat ? `<span class="indexChangeMuted">0.00%</span>`
      : `${pct > 0 ? "▲ +" : "▼ "}${pct.toFixed(2)}%`;
    const sess = has ? session(price) : null;
    const dot = sess ? `<span class="indexDot ${sess.tone}" role="img" aria-label="${sess.label}" title="${sess.label}"></span>` : "";
    // Strip strength: a 3% move or more is full strength.
    const heat = tone ? `<div class="watchHeat ${tone}" style="opacity:${Math.min(1, 0.25 + Math.abs(pct) / 3).toFixed(2)}"></div>` : `<div class="watchHeat"></div>`;

    const kind = KINDS[price?.kind];
    const facts = [
      real(price?.previousClose) && `<div>Prev close<b>${money(price.previousClose)}</b></div>`,
      real(price?.volume) && `<div>Volume<b>${compact(price.volume)}</b></div>`,
      sess && `<div>Market<b>${sess.label}</b></div>`,
    ].filter(Boolean).join("");
    // Stretched to the tile's width, whatever that is.
    const chart = has && candles
      ? S.watchSpark(candles, 320, 56, stock.symbol).replace("<svg ", '<svg preserveAspectRatio="none" ')
      : "";

    const more = `
      <div class="watchMore">
        <div class="watchName">${escapeHtml(stock.label || sym)}${kind ? ` <span class="watchKind">${kind}</span>` : ""}</div>
        ${has ? "" : `<div class="hint">No price for this symbol right now.</div>`}
        ${chart ? `<div class="watchChart" aria-label="Past 5 days">${chart}</div>` : ""}
        ${has ? rangeBar("today", price.price, price.low, price.high) : ""}
        ${has ? rangeBar("52 weeks", price.price, price.yearLow, price.yearHigh) : ""}
        ${facts ? `<div class="watchFacts">${facts}</div>` : ""}
        <div class="watchActions">
          <button type="button" class="btn" data-watch-charts>Charts &amp; news</button>
          <button type="button" class="btn" data-watch-pin aria-pressed="${pinned}">${pinned ? "📌 Unpin" : "📍 Pin to top"}</button>
        </div>
      </div>`;

    return `
      <div class="indexItem watchTile${isOpen ? " open" : ""}" data-symbol="${escapeHtml(stock.symbol)}" role="button" tabindex="0" aria-expanded="${isOpen}" aria-label="${escapeHtml(sym)}${has ? `, ${money(price.price)}` : ""}: tap for more">
        <div class="indexTopRow">
          <div class="indexName">${escapeHtml(sym)}${pinned ? ` <span aria-label="pinned">📌</span>` : ""}</div>
          ${dot}
        </div>
        <div class="indexBottomRow">
          <div class="indexValue">${has ? money(price.price) : `<span class="indexUnavailable">—</span>`}</div>
          <div class="indexChange ${tone}">${changeHtml}</div>
        </div>
        ${heat}
        ${more}
      </div>`;
  };

  // One listener for every tile, so a re-render needs no re-wiring.
  document.addEventListener("click", (event) => {
    const tile = event.target?.closest?.(".watchTile");
    if (!tile) return;
    const symbol = tile.dataset.symbol;
    if (event.target.closest("[data-watch-pin]")) { S.togglePin(symbol); return; }
    if (event.target.closest("[data-watch-charts]")) { S.openQuote(symbol); return; }
    const open = !tile.classList.contains("open");
    tile.classList.toggle("open", open);
    tile.setAttribute("aria-expanded", String(open));
    if (open) openSymbols.add(symbol); else openSymbols.delete(symbol);
  });
})();
