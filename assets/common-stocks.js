(() => {
  "use strict";
  const App = window.App = window.App || {};
  const {
    RSS_PROXY_BASE,
    STOCKS_PROXY_BASE,
    getCached,
    setCached,
    handleError
  } = App;

  async function fetchStockPrice(symbol){
    const cacheKey = `stock:${symbol}`;
    const cached = getCached(cacheKey);
    if(cached && Number.isFinite(Number(cached.price)) && Number(cached.price) > 0) return cached;

    try{
      const baseSymbol = symbol.includes(':') ? symbol.split(':')[1] : symbol;
      const finnhubResult = await fetchStockPriceFromFinnhub(baseSymbol);
      if(finnhubResult){
        setCached(cacheKey, finnhubResult);
        return finnhubResult;
      }
      const tdResult = await fetchStockPriceFromTwelveData(baseSymbol);
      if(tdResult){
        setCached(cacheKey, tdResult);
        return tdResult;
      }
      const yahooResult = await fetchStockPriceFromYahooChart(baseSymbol);
      if(yahooResult){
        setCached(cacheKey, yahooResult);
        return yahooResult;
      }
      return null;
    }catch(error){
      handleError(error, "Stock Price Fetch");
      return null;
    }
  }

  async function fetchStockCandles(symbol, options = {}){
    const resolution = String(options.resolution || "30");
    const days = Number.isFinite(options.days) ? options.days : 5;
    const baseSymbol = symbol.includes(':') ? symbol.split(':')[1] : symbol;
    const now = Math.floor(Date.now() / 1000);
    const bucket = Math.max(1, Number(resolution)) * 60;
    const to = Math.floor(now / bucket) * bucket;
    const from = to - Math.max(1, days) * 24 * 60 * 60;
    const cacheKey = `candles:${baseSymbol}:${resolution}:${from}:${to}`;
    const cached = getCached(cacheKey);
    if(cached) return { data: cached, error: null, source: "cache" };

    let finnhubError = "";
    {
      const res = await fetchStockCandlesFromFinnhub(baseSymbol, resolution, from, to);
      if(res.data){
        setCached(cacheKey, res.data);
        return { data: res.data, error: null, source: "finnhub" };
      }
      finnhubError = res.error || "Finnhub: no data";
    }

    const tdRes = await fetchStockCandlesFromTwelveData(baseSymbol, resolution, days);
    if(tdRes.data){
      setCached(cacheKey, tdRes.data);
      return { data: tdRes.data, error: null, source: "twelvedata" };
    }

    const yahooRes = await fetchStockCandlesFromYahooChart(baseSymbol, days);
    if(yahooRes.data){
      setCached(cacheKey, yahooRes.data);
      return { data: yahooRes.data, error: null, source: "yahoo" };
    }


    const twelveError = tdRes.error || "Twelve Data: no data";
    const yahooError = yahooRes.error || "Yahoo: no data";
    return { data: null, error: `${finnhubError}; ${twelveError}; ${yahooError}`, source: null };
  }

  async function fetchStockPriceFromYahooChart(symbol){
    try{
      const targetUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1mo`;
      const proxyUrl = `${RSS_PROXY_BASE}${encodeURIComponent(targetUrl)}`;
      const res = await fetch(proxyUrl, { cache: "no-store" });
      if(!res.ok) return null;

      const payload = await res.json();
      const result = payload?.chart?.result?.[0];
      if(!result) return null;

      const closes = result?.indicators?.quote?.[0]?.close;
      if(!Array.isArray(closes)) return null;

      const finiteCloses = closes.filter(v => Number.isFinite(Number(v))).map(v => Number(v));
      if(finiteCloses.length === 0) return null;

      const last = finiteCloses[finiteCloses.length - 1];
      const prev = finiteCloses.length >= 2 ? finiteCloses[finiteCloses.length - 2] : null;
      const change = Number.isFinite(prev) ? (last - prev) : 0;
      const changePercent = (Number.isFinite(prev) && prev !== 0) ? (change / prev) * 100 : 0;

      const meta = result.meta || {};
      const hi = Number(meta.regularMarketDayHigh);
      const lo = Number(meta.regularMarketDayLow);
      const regular = Number(meta.regularMarketPrice);

      return {
        symbol,
        price: Number.isFinite(regular) && regular > 0 ? regular : last,
        change,
        changePercent,
        previousClose: Number.isFinite(prev) ? prev : null,
        high: Number.isFinite(hi) ? hi : null,
        low: Number.isFinite(lo) ? lo : null,
        timestamp: new Date().toISOString()
      };
    }catch{
      return null;
    }
  }

  async function fetchStockCandlesFromYahooChart(symbol, days){
    try{
      const range = Math.max(1, Number(days) || 5) <= 5 ? "1mo" : "3mo";
      const targetUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=${range}`;
      const proxyUrl = `${RSS_PROXY_BASE}${encodeURIComponent(targetUrl)}`;
      const res = await fetch(proxyUrl, { cache: "no-store" });
      if(!res.ok) return { data: null, error: `Yahoo error (${res.status})` };

      const payload = await res.json();
      const closes = payload?.chart?.result?.[0]?.indicators?.quote?.[0]?.close;
      if(!Array.isArray(closes)) return { data: null, error: "Yahoo: no data" };

      const points = closes.filter(v => Number.isFinite(Number(v))).map(v => Number(v));
      if(points.length < 2) return { data: null, error: "Yahoo: invalid data" };

      const desired = Math.max(5, Math.min(60, Math.round((Number(days) || 5) * 2)));
      return { data: points.slice(-desired), error: null };
    }catch(err){
      return { data: null, error: `Yahoo fetch error (${err?.message || "unknown"})` };
    }
  }
  function shouldSkipFinnhubSymbol(symbol){
    const normalized = String(symbol || "").trim().toUpperCase();
    if(!normalized) return true;
    const base = normalized.includes(":") ? normalized.split(":").pop() : normalized;
    if(base.startsWith("^") || base.includes("=") || base.includes("/")){
      return true;
    }
    return base.length >= 5 && base.endsWith("X");
  }

  // Finnhub deprecated /stock/candle for free plans in 2024 — every request now
  // returns 403 (Forbidden), which the browser logs as a red error before our code
  // can even read the status. Returning early keeps the function/exports intact while
  // routing all candle traffic to the working fallbacks (TwelveData and the
  // Yahoo v8 chart endpoint) inside fetchStockCandles.
  async function fetchStockCandlesFromFinnhub(_symbol, _resolution, _from, _to){
    return { data: null, error: "Finnhub candles disabled (free plan limitation)" };
  }

  async function fetchStockCandlesFromTwelveData(symbol, resolution, days){
    try{
      const interval = Number(resolution) >= 60 ? `${Math.round(Number(resolution) / 60)}h` : `${resolution}min`;
      const outputSize = Math.max(24, Math.min(240, Math.round(days * 24 * 60 / Math.max(1, Number(resolution)))));
      const url = `${STOCKS_PROXY_BASE}/ts?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}&outputsize=${encodeURIComponent(outputSize)}`;
      const res = await fetch(url, { cache: "no-store" });
      if(!res.ok){
        return { data: null, error: `Twelve Data error (${res.status})` };
      }

      const data = await res.json();
      if(data?.status === "error"){
        return { data: null, error: `Twelve Data: ${data?.message || "error"}` };
      }

      if(!Array.isArray(data?.values) || data.values.length < 2){
        return { data: null, error: "Twelve Data: no data" };
      }

      const closes = data.values
        .map(v => Number(v?.close))
        .filter(v => Number.isFinite(v))
        .reverse();

      if(closes.length < 2) return { data: null, error: "Twelve Data: invalid data" };

      const maxPoints = 60;
      const step = Math.max(1, Math.floor(closes.length / maxPoints));
      const compact = closes.filter((_, i) => i % step === 0);
      return { data: compact, error: null };
    }catch(err){
      return { data: null, error: `Twelve Data fetch error (${err?.message || "unknown"})` };
    }
  }

  async function fetchStockPriceFromFinnhub(symbol){
    if(shouldSkipFinnhubSymbol(symbol)){
      return null;
    }
    try{
      const url = `${STOCKS_PROXY_BASE}/quote?symbol=${encodeURIComponent(symbol)}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(url, { cache: "no-store", signal: controller.signal });
      clearTimeout(timeoutId);
      if(!res.ok){
        if(res.status === 403){
          console.info(`Finnhub: ${symbol} not supported on this plan; trying fallback providers.`);
        } else {
          console.warn(`Finnhub error for ${symbol}: ${res.status}`);
        }
        return null;
      }
      const data = await res.json();
      if(data.error){
        console.warn(`Finnhub API error for ${symbol}:`, data.error);
        return null;
      }
      const price = Number(data.c);
      if(Number.isFinite(price) && price > 0){
        const prevClose = Number(data.pc);
        const safePrevClose = Number.isFinite(prevClose) && prevClose > 0 ? prevClose : null;
        const rawChange = Number(data.d);
        const rawChangePercent = Number(data.dp);
        const computedChange = safePrevClose != null ? (price - safePrevClose) : 0;
        const computedPercent = safePrevClose != null ? ((computedChange / safePrevClose) * 100) : 0;
        return {
          symbol,
          price,
          change: Number.isFinite(rawChange) ? rawChange : computedChange,
          changePercent: Number.isFinite(rawChangePercent) ? rawChangePercent : computedPercent,
          previousClose: safePrevClose,
          open: data.o,
          high: data.h,
          low: data.l,
          timestamp: new Date().toISOString()
        };
      }
      return null;
    }catch(err){
      console.warn(`Finnhub fetch error for ${symbol}:`, err.message);
      return null;
    }
  }

  async function fetchStockPriceFromTwelveData(symbol){
    try{
      const res = await fetch(
        `${STOCKS_PROXY_BASE}/td-quote?symbol=${encodeURIComponent(symbol)}`,
        { cache: "no-store" }
      );
      if(!res.ok){
        return null;
      }
      const data = await res.json();
      if(data?.status === "error"){
        return null;
      }
      const price = Number(data.price ?? data.close);
      if(Number.isFinite(price) && price > 0){
        const rawChange = Number(data.change);
        const change = Number.isFinite(rawChange)
          ? rawChange
          : (Number.isFinite(Number(data.previous_close)) ? (price - Number(data.previous_close)) : 0);
        const rawPct = Number(data.percent_change);
        const changePercent = Number.isFinite(rawPct)
          ? rawPct
          : ((Number.isFinite(Number(data.previous_close)) && Number(data.previous_close) !== 0)
            ? (change / Number(data.previous_close)) * 100
            : 0);
        return {
          symbol,
          price,
          change,
          changePercent,
          previousClose: Number.isFinite(Number(data.previous_close)) ? Number(data.previous_close) : null,
          high: Number.isFinite(Number(data.high)) ? Number(data.high) : null,
          low: Number.isFinite(Number(data.low)) ? Number(data.low) : null,
          timestamp: data.timestamp || new Date().toISOString()
        };
      }
    }catch{}
    return null;
  }

  const POPULAR_STOCKS = [
    { symbol: "NVDA", name: "NVIDIA Corp" },
    { symbol: "TSLA", name: "Tesla Inc" },
    { symbol: "META", name: "Meta Platforms" },
    { symbol: "NFLX", name: "Netflix Inc" },
    { symbol: "AMD", name: "Advanced Micro Devices" },
    { symbol: "AAPL", name: "Apple Inc" },
    { symbol: "MSFT", name: "Microsoft Corp" },
    { symbol: "GOOGL", name: "Alphabet Inc" },
    { symbol: "AMZN", name: "Amazon.com Inc" },
    { symbol: "V", name: "Visa Inc" }
  ];


  async function fetchYahooMovers(scrId, limit){
    try{
      const allowed = new Set(["day_gainers", "day_losers", "most_actives"]);
      const key = String(scrId || "").trim().toLowerCase();
      if(!allowed.has(key)) return null;

      const count = Math.max(1, Math.min(25, Number(limit) || 5));
      const url = `https://query1.finance.yahoo.com/v1/finance/screener/predefined/saved?count=${count}&scrIds=${encodeURIComponent(key)}`;
      const proxied = `${RSS_PROXY_BASE}${encodeURIComponent(url)}`;
      const res = await fetch(proxied, { cache: "no-store" });
      if(!res.ok) return null;

      const data = await res.json();
      const quotes = data?.finance?.result?.[0]?.quotes;
      if(!Array.isArray(quotes) || quotes.length === 0) return null;

      const normalized = quotes.map((q) => {
        const symbol = String(q?.symbol || "").trim();
        const price = Number(q?.regularMarketPrice);
        const change = Number(q?.regularMarketChange);
        const changePercent = Number(q?.regularMarketChangePercent);
        if(!symbol || !Number.isFinite(price)) return null;
        return {
          symbol,
          name: String(q?.shortName || q?.longName || symbol).trim() || symbol,
          price,
          change: Number.isFinite(change) ? change : 0,
          changePercent: Number.isFinite(changePercent) ? changePercent : 0
        };
      }).filter(Boolean);

      return normalized.length > 0 ? normalized.slice(0, count) : null;
    }catch(err){
      console.warn(`Yahoo ${scrId} fetch failed:`, err?.message || err);
      return null;
    }
  }

  function withMoverSource(items, source){
    return {
      items: Array.isArray(items) ? items : [],
      source: String(source || "unknown")
    };
  }

  async function fetchStockGainers() {
    const cacheKey = "market:gainers";
    const cached = getCached(cacheKey);
    if(cached) return cached;

    try {
      const yahooGainers = await fetchYahooMovers("day_gainers", 5);
      if(yahooGainers && yahooGainers.length > 0){
        const payload = withMoverSource(yahooGainers, "yahoo");
        setCached(cacheKey, payload);
        return payload;
      }

      const pricePromises = POPULAR_STOCKS.map(stock => fetchStockPrice(stock.symbol));
      const prices = await Promise.all(pricePromises);
      const gainers = POPULAR_STOCKS
        .map((stock, i) => ({ ...stock, ...prices[i] }))
        .filter(s => s.price && s.changePercent !== undefined)
        .sort((a, b) => (b.changePercent || 0) - (a.changePercent || 0))
        .slice(0, 5);

      if(gainers.length > 0) {
        const payload = withMoverSource(gainers, "preset-list");
        setCached(cacheKey, payload);
        return payload;
      }
      return null;
    } catch(err) {
      console.error("Finnhub gainers fetch error:", err.message);
      return null;
    }
  }

  async function fetchStockLosers() {
    const cacheKey = "market:losers";
    const cached = getCached(cacheKey);
    if(cached) return cached;

    try {
      const yahooLosers = await fetchYahooMovers("day_losers", 5);
      if(yahooLosers && yahooLosers.length > 0){
        const payload = withMoverSource(yahooLosers, "yahoo");
        setCached(cacheKey, payload);
        return payload;
      }

      const pricePromises = POPULAR_STOCKS.map(stock => fetchStockPrice(stock.symbol));
      const prices = await Promise.all(pricePromises);
      const losers = POPULAR_STOCKS
        .map((stock, i) => ({ ...stock, ...prices[i] }))
        .filter(s => s.price && s.changePercent !== undefined)
        .sort((a, b) => (a.changePercent || 0) - (b.changePercent || 0))
        .slice(0, 5);

      if(losers.length > 0) {
        const payload = withMoverSource(losers, "preset-list");
        setCached(cacheKey, payload);
        return payload;
      }
      return null;
    } catch(err) {
      console.error("Finnhub losers fetch error:", err.message);
      return null;
    }
  }

  async function fetchStockMovers() {
    const cacheKey = "market:movers";
    const cached = getCached(cacheKey);
    if(cached) return cached;

    try {
      let allStocks = [];
      const yahooActives = await fetchYahooMovers("most_actives", 6);
      if(yahooActives && yahooActives.length > 0){
        const payload = withMoverSource(yahooActives, "yahoo");
        setCached(cacheKey, payload);
        return payload;
      }

      const pricePromises = POPULAR_STOCKS.map(stock => fetchStockPrice(stock.symbol));
      const prices = await Promise.all(pricePromises);
      const movers = POPULAR_STOCKS
        .map((stock, i) => ({ ...stock, ...prices[i] }))
        .filter(s => s.price && s.changePercent !== undefined)
        .sort((a, b) => Math.abs(b.changePercent || 0) - Math.abs(a.changePercent || 0))
        .slice(0, 6);

      if(movers.length > 0) {
        const payload = withMoverSource(movers, "preset-list");
        setCached(cacheKey, payload);
        return payload;
      }
      return null;
    } catch(err) {
      console.error("Finnhub movers fetch error:", err.message);
      return null;
    }
  }

  // The whole watchlist in one request, answered from the Worker's per-symbol
  // cache (cloudflare-sync-worker/src/quotes.js). This used to be Yahoo's v7
  // /finance/quote batch endpoint, which has needed an authenticated crumb since
  // late 2024 and answers 401 to anonymous callers, so it was stubbed out to
  // return null — which quietly sent every symbol down the fallback chain
  // starting at Finnhub, whose 60/min free tier is shared by all visitors. A
  // four-symbol watchlist was drawing 429s on a single page load.
  //
  // Callers still wrap this in `.catch(() => null)` and fall through to
  // per-symbol fetchStockPrice for anything missing, so a failure here is a
  // slower page rather than a broken one.
  async function fetchYahooBatchQuotes(symbols){
    const list = Array.from(new Set((symbols || [])
      .map(s => String(s || "").trim().toUpperCase())
      .filter(Boolean)));
    if(!list.length) return null;

    const url = `${STOCKS_PROXY_BASE}/quotes?symbols=${encodeURIComponent(list.join(","))}`;
    const res = await fetch(url, { cache: "no-store" });
    if(!res.ok) return null;

    const quotes = (await res.json())?.quotes;
    if(!quotes) return null;

    const out = {};
    Object.entries(quotes).forEach(([symbol, q]) => {
      const price = Number(q?.price);
      if(!Number.isFinite(price) || price <= 0) return;
      const change = Number(q?.change);
      const changePercent = Number(q?.changePercent);
      const prevClose = Number(q?.previousClose);
      out[symbol] = {
        symbol,
        price,
        change: Number.isFinite(change) ? change : 0,
        changePercent: Number.isFinite(changePercent) ? changePercent : 0,
        previousClose: Number.isFinite(prevClose) && prevClose > 0 ? prevClose : null,
        // Yahoo's chart meta carries no open; the cards don't show one.
        open: null,
        high: Number(q?.high),
        low: Number(q?.low),
        // For the watchlist's open tile; absent from older cached quotes.
        yearHigh: Number(q?.yearHigh),
        yearLow: Number(q?.yearLow),
        volume: Number(q?.volume),
        kind: typeof q?.kind === "string" ? q.kind : null,
        sessionStart: Number(q?.sessionStart),
        sessionEnd: Number(q?.sessionEnd),
        timestamp: q?.fetchedAt || new Date().toISOString()
      };
    });
    return Object.keys(out).length ? out : null;
  }

  // Five days of 30-minute closes for many symbols at once: Yahoo's spark
  // endpoint takes up to 20 per call (21 answers 400, see markets.js), so a
  // full watchlist costs one request instead of up to two per stock. Works
  // for stocks, funds, futures (GC=F) and crypto alike. Each symbol is cached
  // like fetchStockCandles; anything missing is left to that per-symbol path.
  async function fetchSparkCandles(symbols){
    const out = {};
    const todo = [];
    for(const s of new Set(symbols.map((x) => String(x || "").trim().toUpperCase()).filter(Boolean))){
      const hit = getCached(`spark5d:${s}`);
      if(hit) out[s] = hit; else todo.push(s);
    }
    const batches = [];
    for(let i = 0; i < todo.length; i += 20) batches.push(todo.slice(i, i + 20));
    await Promise.all(batches.map(async (batch) => {
      const target = `https://query1.finance.yahoo.com/v7/finance/spark?range=5d&interval=30m&symbols=${batch.map(encodeURIComponent).join(",")}`;
      const res = await fetch(`${RSS_PROXY_BASE}${encodeURIComponent(target)}`, { cache: "no-store" }).catch(() => null);
      if(!res?.ok) return;
      for(const r of (await res.json().catch(() => null))?.spark?.result || []){
        const closes = r?.response?.[0]?.indicators?.quote?.[0]?.close;
        const points = Array.isArray(closes) ? closes.map(Number).filter((v) => Number.isFinite(v) && v > 0) : [];
        if(points.length < 2) continue;
        const sym = String(r.symbol).toUpperCase();
        out[sym] = points;
        setCached(`spark5d:${sym}`, points);
      }
    }));
    return out;
  }

  Object.assign(App, {
    fetchSparkCandles,
    fetchStockPrice,
    fetchStockCandles,
    fetchStockGainers,
    fetchStockLosers,
    fetchStockMovers,
    fetchYahooBatchQuotes
  });
})();