(() => {
  "use strict";

  const LS_KEY = "jas_cfg_v3";
  const GEO_PREF_KEY = "jas_geo_pref_v1";

  // Empty in production so /v1 stays same-origin; absolute when the page is
  // served from a local dev server, which has no /v1 routes of its own. This is
  // what makes feed, stock and market data all come from the production Worker
  // during local development, and is why localhost is listed in the Worker's
  // ALLOWED_ORIGINS — on port 8080, the `python -m http.server 8080` in
  // CLAUDE.md. Serve on another port and the Worker will refuse the origin.
  const API_ORIGIN =
    (location.hostname === "localhost" || location.hostname === "127.0.0.1")
      ? "https://thegnus.net"
      : "";

  // First-party RSS proxy route served by cloudflare-sync-worker. Without the
  // API_ORIGIN prefix this 404s on a local dev server and every feed fails.
  const RSS_PROXY_BASE = `${API_ORIGIN}/v1/rss/raw?url=`;

  // One route, deliberately. This used to fall through to api.codetabs.com,
  // which was never a reliable safety net: it was down (522) for all of
  // 2026-09-12 while every feed that reached it paid a 9s timeout before
  // giving up, and it could not cover the outage that would matter most —
  // this Worker being unavailable — because these pages are served by Workers
  // too. It also handed a third party each reader's IP and the feeds they read.
  //
  // Resilience lives in the Worker instead: /v1/rss/raw keeps the last good
  // copy of every feed and serves that when a publisher is down or blocking
  // Cloudflare IPs. See cloudflare-sync-worker/src/rss-cache.mjs. Adding
  // another public proxy here would trade a real fallback for a slower one.

  // RSS Aggregator endpoints - RSSHub is a robust alternative for hard-to-reach feeds
  const RSS_AGGREGATORS = {
    rsshub: "https://rsshub.app",           // Primary: RSSHub (open-source, reliable)
    rsshubBackup: "https://rss.shab.fun",   // Backup RSSHub instance
    feedbin: "https://feedbin.com",         // Feedly alternative (requires account)
  };

  // First-party stock routes served by cloudflare-sync-worker. Finnhub and
  // TwelveData are reached only through these; their keys live as Worker secrets
  // (FINNHUB_KEY, TWELVEDATA_KEY) and must never be written into this file.
  // Everything here ships to the browser as readable text, so a key added below
  // is a published key — that is exactly how two live keys leaked before.
  const STOCKS_PROXY_BASE = `${API_ORIGIN}/v1/stocks`;

  // The whole index/commodity/currency board in one cached bundle. Replaces a
  // quote call per tile — see cloudflare-sync-worker/src/markets.js.
  const MARKETS_SNAPSHOT_URL = `${API_ORIGIN}/v1/markets/snapshot`;

  // Source icons, proxied so Google never sees a reader's IP — see
  // cloudflare-sync-worker/src/favicon.js. Like every first-party route this is
  // built from API_ORIGIN; a bare "/v1/favicon" works in production and 404s
  // every icon on the local dev server.
  const FAVICON_BASE = `${API_ORIGIN}/v1/favicon`;

  // US State name to abbreviation mapping
  const STATE_ABBREVIATIONS = {
    "Alabama": "AL", "Alaska": "AK", "Arizona": "AZ", "Arkansas": "AR",
    "California": "CA", "Colorado": "CO", "Connecticut": "CT", "Delaware": "DE",
    "Florida": "FL", "Georgia": "GA", "Hawaii": "HI", "Idaho": "ID",
    "Illinois": "IL", "Indiana": "IN", "Iowa": "IA", "Kansas": "KS",
    "Kentucky": "KY", "Louisiana": "LA", "Maine": "ME", "Maryland": "MD",
    "Massachusetts": "MA", "Michigan": "MI", "Minnesota": "MN", "Mississippi": "MS",
    "Missouri": "MO", "Montana": "MT", "Nebraska": "NE", "Nevada": "NV",
    "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY",
    "North Carolina": "NC", "North Dakota": "ND", "Ohio": "OH", "Oklahoma": "OK",
    "Oregon": "OR", "Pennsylvania": "PA", "Rhode Island": "RI", "South Carolina": "SC",
    "South Dakota": "SD", "Tennessee": "TN", "Texas": "TX", "Utah": "UT",
    "Vermont": "VT", "Virginia": "VA", "Washington": "WA", "West Virginia": "WV",
    "Wisconsin": "WI", "Wyoming": "WY", "District of Columbia": "DC"
  };

  function abbreviateState(stateName) {
    if (!stateName) return "";
    const raw = String(stateName).trim();
    // ISO 3166-2 form ("US-MI") shows up in cached overrides + some geocoder
    // responses. Strip the country prefix so downstream matchers see "MI".
    const stripped = raw.replace(/^US[-_]/i, "");
    // Check direct match first (case-insensitive)
    const abbr = STATE_ABBREVIATIONS[stripped];
    if (abbr) return abbr;
    // If it's already 2 characters, assume it's an abbreviation
    if (stripped.length === 2) return stripped.toUpperCase();
    // Return the full name if no abbreviation found
    return stripped;
  }

  // Reverse lookup: "NY" -> "New York". Falls back to the input if it's
  // already a full name or doesn't match any known abbreviation.
  function expandStateName(stateAbbrOrName) {
    if (!stateAbbrOrName) return "";
    // Through abbreviateState first, so the geocoder's "US-MI" form expands
    // too — it used to fall through and the heading read "US-MI News".
    const upper = abbreviateState(stateAbbrOrName).toUpperCase();
    if (upper.length === 2) {
      for (const [name, abbr] of Object.entries(STATE_ABBREVIATIONS)) {
        if (abbr === upper) return name;
      }
    }
    return stateAbbrOrName;
  }

  // Shared market-strip catalog used by Stocks and Settings.
  // value/change/changePercent are populated at runtime from live quotes; no defaults here
  // so that failed fetches render "—" rather than convincing-looking stale numbers.
  // Shown on a first visit. The other hundred stay one tick away in Settings —
  // this is about what a new visitor meets, not what is available. All 23 were
  // visible by default, and each tile then cost its own quote lookup: a cold
  // stocks page fired 39 of them, well past Finnhub's 60/min free tier, so the
  // page was rate-limiting itself before anyone touched it. Tiles are free now
  // (one cached snapshot covers the lot), but a readable board still isn't.
  const DEFAULT_VISIBLE_INDICES = new Set([
    "dow", "sp500", "nasdaq", "russell2000", "gold", "bitcoin",
  ]);

  // Which group the markets board opens on; "all" shows every group at once.
  // Display order and labels live in assets/stocks.js (MARKET_GROUPS) — this
  // list is only what a saved or imported config is allowed to hold.
  const MARKET_GROUP_VALUES = [
    "all", "us-indices", "global-indices", "commodities", "rates", "crypto", "currencies",
  ];

  // `group` drives how the markets board arranges its tiles, and matches the
  // group each item carries in /v1/markets/snapshot. `type` and `region` are
  // what Settings sorts the picker by, and `region` is also how stocks.js finds
  // the exchange hours behind each tile's session dot — so an entry with a new
  // region needs a matching row in EXCHANGE_HOURS there, or it reads "CLOSED".
  //
  // Keys and names must stay in step with INSTRUMENTS in the Worker's
  // markets.js; a key here with no counterpart there is a permanently empty tile.
  const MARKET_INDEX_DEFS = [
    { key: "dow", name: "DOW", group: "us-indices", type: "US Equity", region: "United States" },
    { key: "sp500", name: "S&P 500", group: "us-indices", type: "US Equity", region: "United States" },
    { key: "nasdaq", name: "NASDAQ", group: "us-indices", type: "US Equity", region: "United States" },
    { key: "nasdaq100", name: "NASDAQ 100", group: "us-indices", type: "US Equity", region: "United States" },
    { key: "sp100", name: "S&P 100", group: "us-indices", type: "US Equity", region: "United States" },
    { key: "nyse", name: "NYSE COMPOSITE", group: "us-indices", type: "US Equity", region: "United States" },
    { key: "wilshire5000", name: "WILSHIRE 5000", group: "us-indices", type: "US Equity", region: "United States" },
    { key: "russell1000", name: "RUSSELL 1000", group: "us-indices", type: "US Equity", region: "United States" },
    { key: "russell2000", name: "RUSSELL 2000", group: "us-indices", type: "US Equity", region: "United States" },
    { key: "russell3000", name: "RUSSELL 3000", group: "us-indices", type: "US Equity", region: "United States" },
    { key: "sp400", name: "S&P MIDCAP 400", group: "us-indices", type: "US Equity", region: "United States" },
    { key: "sp600", name: "S&P SMALLCAP 600", group: "us-indices", type: "US Equity", region: "United States" },
    { key: "microcap", name: "MICROCAP", group: "us-indices", type: "US Equity", region: "United States" },
    { key: "djtransport", name: "DOW TRANSPORTS", group: "us-indices", type: "US Equity", region: "United States" },
    { key: "djutility", name: "DOW UTILITIES", group: "us-indices", type: "US Equity", region: "United States" },
    { key: "vix", name: "VIX", group: "us-indices", type: "Volatility", region: "United States" },
    { key: "vxn", name: "VXN", group: "us-indices", type: "Volatility", region: "United States" },

    { key: "ftse100", name: "FTSE 100", group: "global-indices", type: "Global Equity", region: "United Kingdom" },
    { key: "dax", name: "DAX", group: "global-indices", type: "Global Equity", region: "Germany" },
    { key: "cac40", name: "CAC 40", group: "global-indices", type: "Global Equity", region: "France" },
    { key: "ibex35", name: "IBEX 35", group: "global-indices", type: "Global Equity", region: "Spain" },
    { key: "ftsemib", name: "FTSE MIB", group: "global-indices", type: "Global Equity", region: "Italy" },
    { key: "smi", name: "SWISS SMI", group: "global-indices", type: "Global Equity", region: "Switzerland" },
    { key: "aex", name: "AEX", group: "global-indices", type: "Global Equity", region: "Netherlands" },
    { key: "bel20", name: "BEL 20", group: "global-indices", type: "Global Equity", region: "Belgium" },
    { key: "omx30", name: "OMX STOCKHOLM 30", group: "global-indices", type: "Global Equity", region: "Sweden" },
    { key: "estoxx50", name: "EURO STOXX 50", group: "global-indices", type: "Global Equity", region: "Euro Area" },
    { key: "stoxx600", name: "STOXX EUROPE 600", group: "global-indices", type: "Global Equity", region: "Euro Area" },
    { key: "euronext100", name: "EURONEXT 100", group: "global-indices", type: "Global Equity", region: "Euro Area" },
    { key: "tsx", name: "S&P/TSX", group: "global-indices", type: "Global Equity", region: "Canada" },
    { key: "asx200", name: "ASX 200", group: "global-indices", type: "Global Equity", region: "Australia" },
    { key: "nzx50", name: "NZX 50", group: "global-indices", type: "Global Equity", region: "New Zealand" },
    { key: "nikkei225", name: "NIKKEI 225", group: "global-indices", type: "Global Equity", region: "Japan" },
    { key: "hangseng", name: "HANG SENG", group: "global-indices", type: "Global Equity", region: "Hong Kong" },
    { key: "kospi", name: "KOSPI", group: "global-indices", type: "Global Equity", region: "South Korea" },
    { key: "shanghai", name: "SHANGHAI COMP", group: "global-indices", type: "Global Equity", region: "China" },
    { key: "shenzhen", name: "SHENZHEN COMP", group: "global-indices", type: "Global Equity", region: "China" },
    { key: "taiex", name: "TAIEX", group: "global-indices", type: "Global Equity", region: "Taiwan" },
    { key: "sti", name: "STRAITS TIMES", group: "global-indices", type: "Global Equity", region: "Singapore" },
    { key: "jakarta", name: "JAKARTA COMP", group: "global-indices", type: "Global Equity", region: "Indonesia" },
    { key: "klci", name: "MALAYSIA KLCI", group: "global-indices", type: "Global Equity", region: "Malaysia" },
    { key: "setindex", name: "SET THAILAND", group: "global-indices", type: "Global Equity", region: "Thailand" },
    { key: "sensex", name: "BSE SENSEX", group: "global-indices", type: "Global Equity", region: "India" },
    { key: "nifty50", name: "NIFTY 50", group: "global-indices", type: "Global Equity", region: "India" },
    { key: "bovespa", name: "BOVESPA", group: "global-indices", type: "Global Equity", region: "Brazil" },
    { key: "ipcmexico", name: "IPC MEXICO", group: "global-indices", type: "Global Equity", region: "Mexico" },
    { key: "merval", name: "MERVAL", group: "global-indices", type: "Global Equity", region: "Argentina" },
    { key: "ta125", name: "TA-125", group: "global-indices", type: "Global Equity", region: "Israel" },
    { key: "egx30", name: "EGX 30", group: "global-indices", type: "Global Equity", region: "Egypt" },
    { key: "jsetop40", name: "JSE TOP 40", group: "global-indices", type: "Global Equity", region: "South Africa" },

    { key: "gold", name: "GOLD", group: "commodities", type: "Metals", region: "Global" },
    { key: "silver", name: "SILVER", group: "commodities", type: "Metals", region: "Global" },
    { key: "platinum", name: "PLATINUM", group: "commodities", type: "Metals", region: "Global" },
    { key: "palladium", name: "PALLADIUM", group: "commodities", type: "Metals", region: "Global" },
    { key: "copper", name: "COPPER", group: "commodities", type: "Metals", region: "Global" },
    { key: "aluminium", name: "ALUMINIUM", group: "commodities", type: "Metals", region: "Global" },
    { key: "crudeoil", name: "CRUDE OIL", group: "commodities", type: "Energy", region: "Global" },
    { key: "brent", name: "BRENT", group: "commodities", type: "Energy", region: "Global" },
    { key: "natgas", name: "NAT GAS", group: "commodities", type: "Energy", region: "Global" },
    { key: "heatingoil", name: "HEATING OIL", group: "commodities", type: "Energy", region: "Global" },
    { key: "gasoline", name: "GASOLINE", group: "commodities", type: "Energy", region: "Global" },
    { key: "corn", name: "CORN", group: "commodities", type: "Agriculture", region: "Global" },
    { key: "wheat", name: "WHEAT", group: "commodities", type: "Agriculture", region: "Global" },
    { key: "soybeans", name: "SOYBEANS", group: "commodities", type: "Agriculture", region: "Global" },
    { key: "oats", name: "OATS", group: "commodities", type: "Agriculture", region: "Global" },
    { key: "coffee", name: "COFFEE", group: "commodities", type: "Agriculture", region: "Global" },
    { key: "sugar", name: "SUGAR", group: "commodities", type: "Agriculture", region: "Global" },
    { key: "cocoa", name: "COCOA", group: "commodities", type: "Agriculture", region: "Global" },
    { key: "cotton", name: "COTTON", group: "commodities", type: "Agriculture", region: "Global" },
    { key: "orangejuice", name: "ORANGE JUICE", group: "commodities", type: "Agriculture", region: "Global" },
    { key: "lumber", name: "LUMBER", group: "commodities", type: "Agriculture", region: "Global" },
    { key: "livecattle", name: "LIVE CATTLE", group: "commodities", type: "Livestock", region: "Global" },
    { key: "leanhogs", name: "LEAN HOGS", group: "commodities", type: "Livestock", region: "Global" },
    { key: "gsci", name: "S&P GSCI", group: "commodities", type: "Commodities", region: "Global" },

    { key: "us3m", name: "US 3M", group: "rates", type: "Rates", region: "United States" },
    { key: "us5y", name: "US 5Y", group: "rates", type: "Rates", region: "United States" },
    { key: "us10y", name: "US 10Y", group: "rates", type: "Rates", region: "United States" },
    { key: "us30y", name: "US 30Y", group: "rates", type: "Rates", region: "United States" },
    { key: "dxy", name: "DXY", group: "rates", type: "FX", region: "United States" },
    { key: "eurusd", name: "EUR/USD", group: "rates", type: "FX", region: "Global" },
    { key: "gbpusd", name: "GBP/USD", group: "rates", type: "FX", region: "Global" },
    { key: "audusd", name: "AUD/USD", group: "rates", type: "FX", region: "Global" },
    { key: "usdjpy", name: "USD/JPY", group: "rates", type: "FX", region: "Global" },
    { key: "usdchf", name: "USD/CHF", group: "rates", type: "FX", region: "Global" },
    { key: "usdcad", name: "USD/CAD", group: "rates", type: "FX", region: "Global" },
    { key: "usdcny", name: "USD/CNY", group: "rates", type: "FX", region: "Global" },

    { key: "bitcoin", name: "BITCOIN", group: "crypto", type: "Crypto", region: "Global" },
    { key: "ethereum", name: "ETHEREUM", group: "crypto", type: "Crypto", region: "Global" },
    { key: "bnb", name: "BNB", group: "crypto", type: "Crypto", region: "Global" },
    { key: "solana", name: "SOLANA", group: "crypto", type: "Crypto", region: "Global" },
    { key: "xrp", name: "XRP", group: "crypto", type: "Crypto", region: "Global" },
    { key: "cardano", name: "CARDANO", group: "crypto", type: "Crypto", region: "Global" },
    { key: "dogecoin", name: "DOGECOIN", group: "crypto", type: "Crypto", region: "Global" },
    { key: "tron", name: "TRON", group: "crypto", type: "Crypto", region: "Global" },
    { key: "chainlink", name: "CHAINLINK", group: "crypto", type: "Crypto", region: "Global" },
    { key: "avalanche", name: "AVALANCHE", group: "crypto", type: "Crypto", region: "Global" },
    { key: "litecoin", name: "LITECOIN", group: "crypto", type: "Crypto", region: "Global" },
    { key: "bitcoincash", name: "BITCOIN CASH", group: "crypto", type: "Crypto", region: "Global" },
    { key: "stellar", name: "STELLAR", group: "crypto", type: "Crypto", region: "Global" },
    { key: "polkadot", name: "POLKADOT", group: "crypto", type: "Crypto", region: "Global" },
    { key: "shiba", name: "SHIBA INU", group: "crypto", type: "Crypto", region: "Global" }
  ];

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

  const TEXT_SIZES = ["small", "normal", "large", "larger"];

  const DEFAULTS = {
    theme: "dark",
    density: "compact",
    renderMode: "smooth",
    // Whole-site text size (styles.css scales the page with zoom) and the
    // top-bar clock's format; both set on Settings > General.
    textSize: "normal", logo: "gnu", pageIcons: true, pageExtras: true, logoPop: true, // logo: Settings > General (assets/logos/<id>.svg); the gnu is the main logo (The Gnus, 2026-12-13)
    clock24: false,
    startupPage: "news",
    // What the Markets page and the Today view show first: the board or the
    // watchlist (Settings > Markets > Page sections).
    marketsFirst: "board",
    zipCode: "",
    weatherRefreshMinutes: 10,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York",

    // Page visibility
    pageVisibility: { news: true, weather: true, stocks: true },

    // Weather preferences
    weatherAlertScope: "local",
    forecastLength: 7,
    weatherDefaultMapLayer: "radar",
    weatherTempUnit: "fahrenheit",
    weatherWindUnit: "mph",
    weatherPrecipUnit: "inch",
    weatherShowMap: true,
    weatherStaleWarnMinutes: 30,

    // Stock preferences
    stockSortMode: "pinned",
    stocksNewsMode: "watchlist",
    marketNewsSourceMode: "google",
    marketNewsOpenMode: "new-tab",
    // First visit opens on US Indices; "all" and the other groups are a tap
    // away on the board's tab row, and this is settable in Settings > Stocks.
    marketGroup: "us-indices",
    marketIndices: MARKET_INDEX_DEFS.map((item) => ({
      key: item.key,
      visible: DEFAULT_VISIBLE_INDICES.has(item.key),
    })),

    // World currencies shown on the markets board, by ISO code. The snapshot
    // carries four dozen; this is the starting set so the board stays scannable.
    currencies: ["EUR", "GBP", "JPY", "CAD", "AUD", "CHF", "CNY", "MXN"],

    // News preferences
    newsLayout: "text-only",
    newsTickerScope: "national",
    newsTickerContent: "news", newsTickerMarket: "watchlist", // news | prices | marketnews; which stocks (ticker-markets.js)

    // User-curated local/regional news sources. Populated by the picker
    // modal (news.js) on first scope click; empty arrays mean "user hasn't
    // chosen yet" and the picker will open. localSourcesSkipped/regionalSourcesSkipped
    // remember a user's choice to fall back to auto-search instead.
    localSources: [],
    regionalSources: [],
    // { science: [source...] }, only for categories the reader changed (#hgcjt);
    // the rest follow data/topic-sources.json. Read via App.getTopicSources.
    topicSources: {},
    // Topic tabs the user has turned on (ids from data/topic-sources.json).
    // These render as buttons in the scope bar and only fetch when one is
    // clicked, so the list costs nothing on first paint — it is chosen for a
    // useful spread, not to keep the page light. Tab order comes from
    // topic-sources.json, not from this array, so keep it grouped for reading.
    // Deliberately excludes "conspiracies" — opt-in only, never shown unasked.
    topics: [
      // everyday
      "health", "tech", "business", "entertainment", "science",
      // lighter reading
      "humaninterest", "music", "sports", "food", "oddnews"
    ],
    localSourcesSkipped: false,
    regionalSourcesSkipped: false,

    // Per-page section visibility. Each key maps a section to true/false.
    // Missing keys are treated as `true` (visible) by readers, so adding a
    // new section in the future doesn't surprise existing users.
    sectionVisibility: {
      weather: {
        topAlertsTicker: true,
        current: true,   // recommended
        hourly: true,
        forecast: true,   // recommended
        radar: true,
        alerts: true,
        news: true
      },
      stocks: {
        indices: true,  // recommended
        watchlist: true,  // recommended
        news: true,
        gainers: true,
        losers: true,
        trending: true,
        // A new key, not the old "calendar": that one was saved as false in
        // most configs, and the made-up card it hid is gone.
        econCalendar: true,
        // Off for a new visitor: the diagnostic dock is a debugging aid.
        // It switches on in Settings.
        diagnostic: false
      }
    },

    // Content arrays
    widgets: [
      // All working RSS feeds - verified and tested.
      // `scopes` controls which scope tab(s) on the news page show this widget.
      // Widgets without a `scopes` field are treated as ["national","international"]
      // by getWidgetsForScope so older saved configs still render.
      // The six-per-scope starter set. Every entry must also be marked
      // `default: true` in data/news-sources.json (the picker's catalog) —
      // this copy exists because a first visit can't wait on that fetch.
      // Chosen for: free to read, posts many times a day, and broad — between
      // them politics, breaking news, business, science and people stories.
      { name: "NPR", rss: "https://feeds.npr.org/1001/rss.xml", site: "https://www.npr.org", headlinesCount: 5, scopes: ["national"] },
      { name: "CBS News", rss: "https://www.cbsnews.com/latest/rss/main", site: "https://www.cbsnews.com", headlinesCount: 5, scopes: ["national"] },
      { name: "Axios", rss: "https://api.axios.com/feed/", site: "https://www.axios.com", headlinesCount: 5, scopes: ["national"] },
      { name: "The Hill", rss: "https://thehill.com/feed/", site: "https://thehill.com", headlinesCount: 5, scopes: ["national"] },
      { name: "Fox News", rss: "https://moxie.foxnews.com/google-publisher/latest.xml", site: "https://www.foxnews.com", headlinesCount: 5, scopes: ["national"] },
      { name: "NBC News", rss: "https://feeds.nbcnews.com/nbcnews/public/news", site: "https://www.nbcnews.com", headlinesCount: 5, scopes: ["national"] },
      { name: "Al Jazeera", rss: "https://www.aljazeera.com/xml/rss/all.xml", site: "https://www.aljazeera.com", headlinesCount: 5, scopes: ["international"] },
      { name: "The Guardian (World)", rss: "https://www.theguardian.com/world/rss", site: "https://www.theguardian.com/world", headlinesCount: 5, scopes: ["international"] },
      { name: "DW", rss: "https://rss.dw.com/rdf/rss-en-all", site: "https://www.dw.com", headlinesCount: 5, scopes: ["international"] },
      { name: "France 24", rss: "https://www.france24.com/en/rss", site: "https://www.france24.com/en", headlinesCount: 5, scopes: ["international"] },
      { name: "CNA", rss: "https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml", site: "https://www.channelnewsasia.com", headlinesCount: 5, scopes: ["international"] },
      { name: "Africanews", rss: "https://www.africanews.com/feed/rss", site: "https://www.africanews.com", headlinesCount: 5, scopes: ["international"] }
    ],

    // Four household names a first-time visitor will recognise. The previous
    // default was a personal portfolio — a small-cap plus four retirement
    // funds — which read as someone else's account rather than a starting
    // point. It also fetched badly: symbols ending in X are mutual funds,
    // which shouldSkipFinnhubSymbol skips, so four of the five could never
    // use the primary quote provider at all.
    stocks: [
      { symbol: "NASDAQ:NVDA", label: "NVIDIA" },
      { symbol: "NASDAQ:AAPL", label: "Apple" },
      { symbol: "NASDAQ:MSFT", label: "Microsoft" },
      { symbol: "NASDAQ:TSLA", label: "Tesla" }
    ]
  };

  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  // Migrate old RSS feeds to working alternatives
  function migrateWidgets(widgets) {
    if (!Array.isArray(widgets)) return clone(DEFAULTS.widgets);
    // The Atlantic went behind a paywall; drop it from configs saved before the swap.
    return widgets.filter(w => !/theatlantic\.com/.test(w && w.rss || ""));
  }

  function normalizeConfig(cfg) {
    const out = { ...clone(DEFAULTS), ...(cfg || {}) };

    out.theme = ["light", "middle"].includes(out.theme) ? out.theme : "dark";
    out.density = ["compact", "cozy", "comfortable"].includes(out.density) ? out.density : "comfortable";
    out.renderMode = ["smooth", "stable"].includes(String(out.renderMode || "").toLowerCase())
      ? String(out.renderMode).toLowerCase()
      : DEFAULTS.renderMode;
    out.textSize = TEXT_SIZES.includes(out.textSize) ? out.textSize : DEFAULTS.textSize;
    out.pageIcons = out.pageIcons !== false;
    out.pageExtras = out.pageExtras !== false;
    out.logoPop = out.logoPop !== false;
    out.marketsFirst = out.marketsFirst === "watchlist" ? "watchlist" : "board";
    out.logo = /^(classic|sunrise|on-air|cardinal|bluebird|vixen|wolf|gnu)$/.test(out.logo) ? out.logo : DEFAULTS.logo;
    out.clock24 = out.clock24 === true;
    out.startupPage = ["news", "weather", "stocks", "today"].includes(out.startupPage) ? out.startupPage : DEFAULTS.startupPage;
    out.stocksNewsMode = ["watchlist", "major"].includes(out.stocksNewsMode) ? out.stocksNewsMode : DEFAULTS.stocksNewsMode;
    out.marketGroup = MARKET_GROUP_VALUES.includes(out.marketGroup) ? out.marketGroup : DEFAULTS.marketGroup;

    out.zipCode = String(out.zipCode || "").trim();
    if (!/^\d{5}$/.test(out.zipCode)) out.zipCode = DEFAULTS.zipCode;

    out.useDeviceLocation = out.useDeviceLocation === true;
    out.deviceLat = Number(out.deviceLat);
    out.deviceLon = Number(out.deviceLon);
    if (!Number.isFinite(out.deviceLat) || !Number.isFinite(out.deviceLon)) {
      out.useDeviceLocation = false;
      out.deviceLat = null;
      out.deviceLon = null;
    }
    out.deviceLocationLabel = String(out.deviceLocationLabel || "").trim().slice(0, 120);

    out.weatherRefreshMinutes = Number(out.weatherRefreshMinutes || DEFAULTS.weatherRefreshMinutes);
    if (!Number.isFinite(out.weatherRefreshMinutes) || out.weatherRefreshMinutes < 2) out.weatherRefreshMinutes = 10;

    out.timezone = String(out.timezone || DEFAULTS.timezone).trim();
    // Validate timezone exists in our list or is a valid IANA timezone
    if (!TIMEZONES.find(t => t.value === out.timezone)) {
      try {
        Intl.DateTimeFormat(undefined, { timeZone: out.timezone });
      } catch {
        out.timezone = DEFAULTS.timezone;
      }
    }

    if (!Array.isArray(out.widgets)) out.widgets = clone(DEFAULTS.widgets);
    // Migrate old feeds to NewsAPI
    out.widgets = migrateWidgets(out.widgets);
    // Lookup table for restoring `scopes` on legacy saved configs whose
    // widgets predate the field. Built from DEFAULTS.widgets so the 9
    // canonical sources keep their intended scope after a config reload.
    // Old default feeds that were international, so a saved config from
    // before 2026-10-18 that lacks `scopes` still files them correctly.
    const defaultScopesByRss = {
      "https://feeds.bbci.co.uk/news/rss.xml": ["international"],
      "https://theconversation.com/global/articles.atom": ["international"]
    };
    for (const dw of DEFAULTS.widgets || []) {
      if (dw?.rss && Array.isArray(dw?.scopes) && dw.scopes.length) {
        defaultScopesByRss[dw.rss] = clone(dw.scopes);
      }
    }
    // Heal saved configs whose RSS URLs have gone stale. Two flavors:
    //
    // RSS_URL_FIXUPS — pure URL swap (publisher and editorial intent
    //   unchanged, just the canonical URL moved). e.g. Bridge Michigan.
    //
    // WIDGET_ENTRY_MIGRATIONS — full publisher swap (URL points at a
    //   different outlet, so the displayed name + site link also have to
    //   change or the widget header lies about its content). e.g. PBS
    //   NewsHour replaced with ProPublica after PBS started returning
    //   202 + empty body to every Cloudflare Worker IP. Name/site only
    //   overwrite if the user's saved values still match the prior
    //   defaults (preserves any custom rename).
    const RSS_URL_FIXUPS = {
      "https://www.bridgemi.com/rss.xml": "https://bridgemi.com/feed/?partner-feed=latest-articles",
      "https://bridgemi.com/rss.xml": "https://bridgemi.com/feed/?partner-feed=latest-articles",
      "https://www.pbs.org/newshour/feeds/rss/headlines": "https://www.propublica.org/feeds/propublica/main"
    };
    const WIDGET_ENTRY_MIGRATIONS = {
      "https://www.pbs.org/newshour/feeds/rss/headlines": {
        name: "ProPublica",
        site: "https://www.propublica.org",
        oldName: "PBS NewsHour",
        oldSite: "https://www.pbs.org/newshour"
      }
    };

    // Sources taken off the site: a saved copy is dropped on load. Reddit
    // ended its RSS feeds on 2026-11-13 (a permanently empty slot); Nature
    // is a full paywall (removed 2026-12-23, #1wyid).
    const isRetiredFeed = rss => /^https?:\/\/(www\.|old\.)?reddit\.com\//i.test(rss)
      || /^https?:\/\/([a-z0-9-]+\.)?nature\.com\//i.test(rss);

    out.widgets = out.widgets.map(w => {
      const rawRss = String(w?.rss || "").trim();
      const rawName = String(w?.name || "").trim();
      const rawSite = String(w?.site || "").trim();

      const rss = RSS_URL_FIXUPS[rawRss] || rawRss;
      const entryMig = WIDGET_ENTRY_MIGRATIONS[rawRss];
      const name = (entryMig && rawName === entryMig.oldName) ? entryMig.name : (rawName || "Source");
      const site = (entryMig && rawSite === entryMig.oldSite) ? entryMig.site : rawSite;

      // Preserve incoming scopes; otherwise fall back to the canonical
      // tag for known default RSS URLs; otherwise default to ["national"]
      // (single scope) so an unrecognized custom widget doesn't pollute
      // every scope tab the way ["national","international"] would.
      let scopes;
      if (Array.isArray(w?.scopes) && w.scopes.length) {
        scopes = w.scopes.filter(s => typeof s === "string");
      } else if (defaultScopesByRss[rss]) {
        scopes = clone(defaultScopesByRss[rss]);
      } else {
        scopes = ["national"];
      }
      return {
        name,
        rss,
        site,
        headlinesCount: Math.max(1, Math.min(20, Number(w?.headlinesCount || 6))),
        scopes
      };
    }).filter(w => w.rss && !isRetiredFeed(w.rss));
    // Dedupe by rss URL — keep first occurrence. Heals saved configs that
    // accumulated duplicate entries (e.g. an Atlantic widget seeded twice).
    {
      const seenRss = new Set();
      out.widgets = out.widgets.filter(w => {
        if (seenRss.has(w.rss)) return false;
        seenRss.add(w.rss);
        return true;
      });
    }
    out.widgets = out.widgets.slice(0, 15); // Max 15 sources

    // Normalize user-curated local/regional source lists. Each entry mirrors
    // a widget shape so the news.js render path can use them directly.
    // RSS_URL_FIXUPS is the hoisted map declared above for widgets; both
    // call sites share it so a stale URL only needs to be listed once.
    function normalizeSourceList(list) {
      if (!Array.isArray(list)) return [];
      return list.map(s => {
        const rawRss = String(s?.rss || "").trim();
        const rss = RSS_URL_FIXUPS[rawRss] || rawRss;
        return {
          name: String(s?.name || "").trim() || "Source",
          rss,
          site: String(s?.site || "").trim(),
          headlinesCount: Math.max(1, Math.min(20, Number(s?.headlinesCount || 8)))
        };
      }).filter(s => s.rss && !isRetiredFeed(s.rss)).slice(0, 8);
    }
    out.localSources = normalizeSourceList(out.localSources);
    out.regionalSources = normalizeSourceList(out.regionalSources);
    const savedTopicSources = out.topicSources && typeof out.topicSources === "object" && !Array.isArray(out.topicSources) ? out.topicSources : {};
    out.topicSources = {};
    for (const [id, list] of Object.entries(savedTopicSources)) {
      if (/^[a-z0-9-]+$/.test(id) && Array.isArray(list)) out.topicSources[id] = normalizeSourceList(list);
    }
    // Ids only — anything else in saved config is discarded rather than
    // trusted, since these become tab names and scope keys.
    // ISO 4217 codes only; a malformed saved value falls back to the default
    // set rather than reaching the board or the Settings picker.
    out.currencies = Array.isArray(out.currencies)
      ? out.currencies.filter(code => typeof code === "string" && /^[A-Z]{3}$/.test(code))
      : clone(DEFAULTS.currencies);

    out.topics = Array.isArray(out.topics)
      ? out.topics.filter(id => typeof id === "string" && /^[a-z0-9-]+$/.test(id))
      : [];
    out.localSourcesSkipped = out.localSourcesSkipped === true;
    out.regionalSourcesSkipped = out.regionalSourcesSkipped === true;

    if (!Array.isArray(out.stocks)) out.stocks = clone(DEFAULTS.stocks);
    out.stocks = out.stocks.map(s => ({
      symbol: String(s?.symbol || "").trim(),
      label: String(s?.label || "").trim() || String(s?.symbol || "").trim(),
      market: String(s?.market || "").trim(),
      // Pinned lives on the entry (2026-12-09) so it travels with sync,
      // backups and transfer links, and goes when the stock does.
      ...(s?.pinned === true ? { pinned: true } : {})
    })).filter(s => s.symbol);

    // Normalize new preference fields
    if (typeof out.pageVisibility !== "object" || !out.pageVisibility) {
      out.pageVisibility = clone(DEFAULTS.pageVisibility);
    } else {
      out.pageVisibility = {
        news: out.pageVisibility.news !== false,
        weather: out.pageVisibility.weather !== false,
        stocks: out.pageVisibility.stocks !== false
      };
    }

    out.weatherAlertScope = ["local", "national", "both"].includes(out.weatherAlertScope) ? out.weatherAlertScope : "local";
    out.forecastLength = [3, 7, 14].includes(out.forecastLength) ? out.forecastLength : 7;
    out.weatherDefaultMapLayer = ["radar", "wind", "temp", "clouds", "air"].includes(out.weatherDefaultMapLayer) ? out.weatherDefaultMapLayer : "radar";
    out.weatherTempUnit = ["fahrenheit", "celsius"].includes(out.weatherTempUnit) ? out.weatherTempUnit : "fahrenheit";
    out.weatherWindUnit = ["mph", "kmh", "ms"].includes(out.weatherWindUnit) ? out.weatherWindUnit : "mph";
    out.weatherPrecipUnit = ["inch", "mm"].includes(out.weatherPrecipUnit) ? out.weatherPrecipUnit : "inch";
    out.weatherShowMap = out.weatherShowMap !== false;
    delete out.weatherMapRings;   // the rings were removed 2026-12-01
    out.weatherStaleWarnMinutes = Number(out.weatherStaleWarnMinutes ?? DEFAULTS.weatherStaleWarnMinutes);
    if (!Number.isFinite(out.weatherStaleWarnMinutes)) out.weatherStaleWarnMinutes = DEFAULTS.weatherStaleWarnMinutes;
    out.weatherStaleWarnMinutes = Math.max(5, Math.min(180, Math.round(out.weatherStaleWarnMinutes)));
    out.stockSortMode = ["pinned", "az", "symbol"].includes(out.stockSortMode) ? out.stockSortMode : "pinned";
    out.marketNewsSourceMode = ["google", "direct"].includes(out.marketNewsSourceMode) ? out.marketNewsSourceMode : "google";
    out.marketNewsOpenMode = ["new-tab", "same-tab"].includes(out.marketNewsOpenMode) ? out.marketNewsOpenMode : "new-tab";
    out.newsTickerScope = ["local", "regional", "national", "international"].includes(out.newsTickerScope) ? out.newsTickerScope : "national";
    out.newsTickerContent = ["prices", "marketnews"].includes(out.newsTickerContent) ? out.newsTickerContent : "news";
    out.newsTickerMarket = ["trending", "active", "gainers", "losers"].includes(out.newsTickerMarket) ? out.newsTickerMarket : "watchlist";

    if (!Array.isArray(out.marketIndices)) out.marketIndices = clone(DEFAULTS.marketIndices);
    const validKeys = new Set(MARKET_INDEX_DEFS.map(item => item.key));

    // Migrate older string-based arrays (stored as market names) to key+visible objects.
    const isLegacyMarketArray = out.marketIndices.every(item => typeof item === "string");
    if (isLegacyMarketArray) {
      const selectedOrdered = [];
      const selectedSeen = new Set();

      out.marketIndices.forEach((name) => {
        const key = LEGACY_MARKET_INDEX_NAME_TO_KEY[name] || String(name || "").trim().toLowerCase();
        if (!validKeys.has(key) || selectedSeen.has(key)) return;
        selectedSeen.add(key);
        selectedOrdered.push(key);
      });

      out.marketIndices = selectedOrdered.length > 0
        ? [
          ...selectedOrdered.map((key) => ({ key, visible: true })),
          ...MARKET_INDEX_DEFS
            .filter((item) => !selectedSeen.has(item.key))
            .map((item) => ({ key: item.key, visible: false }))
        ]
        : clone(DEFAULTS.marketIndices);
    } else {
      const explicitVisibility = new Map();
      const explicitOrder = [];
      const seenKeys = new Set();

      out.marketIndices.forEach((entry) => {
        if (!entry || typeof entry !== "object") return;
        const key = String(entry.key || "").trim().toLowerCase();
        if (!validKeys.has(key) || seenKeys.has(key)) return;
        seenKeys.add(key);
        explicitOrder.push(key);
        explicitVisibility.set(key, entry.visible !== false);
      });

      out.marketIndices = [
        ...explicitOrder.map((key) => ({
          key,
          visible: explicitVisibility.has(key) ? explicitVisibility.get(key) : true
        })),
        // Keys the catalog has gained since this config was saved. They default
        // to hidden, not visible: the catalog grew from 23 instruments to 101,
        // and inheriting `true` here would have turned every existing board
        // into a wall of ninety-odd tiles without anyone asking for them.
        ...MARKET_INDEX_DEFS
          .filter((item) => !seenKeys.has(item.key))
          .map((item) => ({ key: item.key, visible: DEFAULT_VISIBLE_INDICES.has(item.key) }))
      ];
    }
    return out;
  }

  // Watchlist pins used to sit in their own key, outside the config, so no
  // sync or backup carried them. Moved onto the stocks once, then dropped.
  const OLD_PINS_KEY = "jas_stock_pins_v1";
  function movePinsIntoConfig(stored) {
    let pins;
    try { pins = JSON.parse(localStorage.getItem(OLD_PINS_KEY) || "null"); } catch { return false; }
    if (!pins || typeof pins !== "object") return false;
    (Array.isArray(stored.stocks) ? stored.stocks : []).forEach((st) => { if (st && pins[st.symbol]) st.pinned = true; });
    return true;
  }

  function loadConfig() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return normalizeConfig(clone(DEFAULTS));

      const stored = JSON.parse(raw);
      const pinsMoved = movePinsIntoConfig(stored);
      const normalized = normalizeConfig(stored);

      // Check if migration occurred by comparing widgets
      const needsSave = JSON.stringify(stored.widgets) !== JSON.stringify(normalized.widgets);

      if (needsSave) {
        console.log("Config migrated to reliable RSS feeds, clearing cache and saving...");
        localStorage.setItem(LS_KEY, JSON.stringify(normalized));
        // Clear localStorage news cache
        try { localStorage.removeItem("jas_cache_news_v1"); } catch { }
      } else if (pinsMoved) {
        localStorage.setItem(LS_KEY, JSON.stringify(normalized));
      }
      if (pinsMoved) try { localStorage.removeItem(OLD_PINS_KEY); } catch { }

      return normalized;
    } catch {
      return normalizeConfig(clone(DEFAULTS));
    }
  }

  function saveConfig(cfg) {
    const clean = normalizeConfig(cfg);
    localStorage.setItem(LS_KEY, JSON.stringify(clean));
    if (window.App) window.App.cfg = clean;  // keep global in sync
    // Announce every write, including the ones made from inside this file, so
    // optional extras (settings-sync.js) can react without each save site
    // having to know about them.
    try { window.dispatchEvent(new CustomEvent("hn:config-saved", { detail: clean })); } catch { }
    return clean;
  }

  function hasValidDeviceCoords(config) {
    return Number.isFinite(Number(config?.deviceLat)) && Number.isFinite(Number(config?.deviceLon));
  }

  function loadGeoPref() {
    try {
      const raw = localStorage.getItem(GEO_PREF_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveGeoPref(pref) {
    try {
      localStorage.setItem(GEO_PREF_KEY, JSON.stringify(pref || {}));
    } catch { }
  }

  function shouldAutoDetectLocation(config) {
    if (typeof navigator === "undefined" || !navigator.geolocation) return false;
    if (typeof window !== "undefined" && window.isSecureContext === false) return false;
    if (hasValidDeviceCoords(config) && config?.useDeviceLocation) return false;

    // Only silently re-use geolocation if the user has previously explicitly granted it.
    // Never trigger the browser permission prompt without a direct user gesture.
    const pref = loadGeoPref();
    return pref?.granted === true;
  }

  function getCurrentPositionAsync(options = {}) {
    return new Promise((resolve, reject) => {
      if (typeof navigator === "undefined" || !navigator.geolocation) {
        reject(new Error("Geolocation unavailable"));
        return;
      }
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: Number(options.timeoutMs) || 10000,
        maximumAge: Number(options.maximumAgeMs) || (5 * 60 * 1000)
      });
    });
  }

  async function reverseGeocodeCoords(lat, lon) {
    try {
      // Try Nominatim first (more reliable for city names)
      try {
        const nominatimUrl =
          `https://nominatim.openstreetmap.org/reverse` +
          `?lat=${encodeURIComponent(lat)}` +
          `&lon=${encodeURIComponent(lon)}` +
          `&format=json&language=en&zoom=10&addressdetails=1`;

        const res = await fetch(nominatimUrl, {
          cache: "no-store",
          headers: { "User-Agent": "HAPPENING-NOW/1.0" }
        });

        if (res.ok) {
          const j = await res.json();
          const address = j?.address || {};

          // Try to extract city/town from Nominatim response (in priority order)
          const city = String(
            address.city ||
            address.town ||
            address.village ||
            address.hamlet ||
            address.county ||
            address.municipality ||
            address.district ||
            ""
          ).trim();

          const state = String(address.state || address.province || "").trim();
          const abbrevState = abbreviateState(state);
          const zip = String(address.postcode || "").trim();
          const label = [city, abbrevState].filter(Boolean).join(", ");

          if (city) {
            console.log("[geocode] Nominatim found:", { city, state });
            return {
              city,
              state,
              zipCode: /^\d{5}$/.test(zip) ? zip : "",
              label: label || city
            };
          }
        }
      } catch (nomErr) {
        console.log("[geocode] Nominatim error:", nomErr.message);
      }

      // Fallback: try open-meteo reverse geocoding
      try {
        const openMeteoUrl =
          `https://geocoding-api.open-meteo.com/v1/reverse` +
          `?latitude=${encodeURIComponent(lat)}` +
          `&longitude=${encodeURIComponent(lon)}` +
          `&language=en&format=json`;

        const res = await fetch(openMeteoUrl, { cache: "no-store" });
        if (res.ok) {
          const j = await res.json();
          const row = Array.isArray(j?.results) ? j.results[0] : null;

          if (row && String(row.name || "").trim()) {
            const city = String(row.name || "").trim();
            const state = String(row.admin1 || "").trim();
            const abbrevState = abbreviateState(state);
            const zip = String(row.postcode || "").trim();
            const label = [city, abbrevState].filter(Boolean).join(", ");

            console.log("[geocode] OpenMeteo found:", { city, state });
            return {
              city,
              state,
              zipCode: /^\d{5}$/.test(zip) ? zip : "",
              label: label || city
            };
          }
        }
      } catch (omErr) {
        console.log("[geocode] OpenMeteo error:", omErr.message);
      }

      // Return null if both services failed
      console.log("[geocode] No city found for", { lat, lon });
      return null;
    } catch (e) {
      console.error("[geocode] reverseGeocodeCoords error:", e);
      return null;
    }
  }

  function startTopClock(getCfg) {
    const timeEl = document.getElementById("topClockTime");
    const dateEl = document.getElementById("topClockDate");
    const tzEl = document.getElementById("topClockTz");
    if (!timeEl || !dateEl || !tzEl) return;

    if (window.__jasTopClockTimer) clearInterval(window.__jasTopClockTimer);

    const tick = () => {
      const cfgNow = (typeof getCfg === "function" ? getCfg() : null) || loadConfig();
      const tz = cfgNow.timezone || DEFAULTS.timezone;
      const now = new Date();
      timeEl.textContent = formatTime(now, tz);
      dateEl.textContent = formatDate(now, tz);
      tzEl.textContent = getTimezoneAbbrev(tz);
      tzEl.title = getTimezoneLabel(tz);
    };

    tick();
    window.__jasTopClockTimer = setInterval(tick, 1000);
  }

  function applyThemeDensity(cfg) {
    document.documentElement.setAttribute("data-theme", cfg.theme);
    // Light and middle share the light-surface rules (styles.css: data-tone).
    document.documentElement.setAttribute("data-tone", cfg.theme === "dark" ? "dark" : "light");
    document.documentElement.setAttribute("data-density", cfg.density);
    document.documentElement.setAttribute("data-render-mode", cfg.renderMode || "smooth");
    document.documentElement.setAttribute("data-font-size", "normal");
    document.documentElement.setAttribute("data-text-size", cfg.textSize || "normal"); document.documentElement.setAttribute("data-logo", cfg.logo || "classic");
    document.documentElement.setAttribute("data-page-icons", cfg.pageIcons === false ? "off" : "on");
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function stripTags(html) {
    return String(html || "")
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
      .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
      .replace(/<\/?[^>]+(>|$)/g, "")
      // Some feeds (Fox News) double-encode, so `&apos;` survives XML parsing
      // and printed literally. Decode the harmless entities; never < or >,
      // which could turn text back into markup for a caller using innerHTML.
      .replace(/&(apos|#39|#x27);/gi, "'")
      .replace(/&quot;/g, '"')
      .replace(/&nbsp;/g, " ")
      .replace(/&#(\d+);/g, (m, n) => (n === "60" || n === "62") ? m : String.fromCodePoint(Number(n)))
      .replace(/&amp;/g, "&")
      .replace(/\s+/g, " ")
      .trim();
  }

  // Accepts a full URL (news cards pass the configured `site`) or a bare
  // hostname (the stocks list passes extractDomain output). Returns "" for
  // anything that isn't a hostname, which leaves img.src empty and lets the
  // call sites' onerror handlers hide the icon.
  function faviconUrl(site, size = 64) {
    let host;
    try {
      host = new URL(site).hostname;
    } catch {
      host = String(site || "").trim();
    }
    host = host.toLowerCase();
    if (!/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/.test(host)) return "";
    return `${FAVICON_BASE}?domain=${encodeURIComponent(host)}&sz=${size}`;
  }

  function normalizeOutboundLink(url) {
    try {
      if (!url) return url;
      const u = new URL(url);

      // Google News RSS often wraps outbound links
      if (u.hostname.includes("news.google.com")) {
        const real = u.searchParams.get("url") || u.searchParams.get("u");
        if (real) return decodeURIComponent(real);
      }
      if (u.hostname.includes("google.com") && u.pathname === "/url") {
        const q = u.searchParams.get("q");
        if (q) return q;
      }
      return url;
    } catch {
      return url;
    }
  }

  // Simple cache for API calls (5 minute TTL)
  const cache = new Map();
  const CACHE_TTL = 5 * 60 * 1000; // 5 minutes
  const RSS_STALE_CACHE_MAX_AGE_MS = 30 * 60 * 1000; // serve stale for up to 30 minutes on failures

  // Persist successful RSS fetches across page navigations so a refresh
  // doesn't have to re-fetch every feed from scratch (and so transient
  // upstream errors don't leave the user staring at empty cards).
  const RSS_LS_KEY = "hn_rss_cache_v1";
  const RSS_LS_MAX_ENTRIES = 60;
  let rssLsSaveTimer = null;

  function hydrateRssCacheFromStorage() {
    try {
      const raw = localStorage.getItem(RSS_LS_KEY);
      if (!raw) return;
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== "object") return;
      const now = Date.now();
      const maxAge = CACHE_TTL + RSS_STALE_CACHE_MAX_AGE_MS;
      for (const [k, v] of Object.entries(obj)) {
        if (!v || typeof v.timestamp !== "number") continue;
        if ((now - v.timestamp) > maxAge) continue;
        cache.set(k, v);
      }
    } catch { }
  }

  function persistRssCacheToStorage() {
    if (rssLsSaveTimer) return;
    // Coalesce bursts of setCached calls (e.g. 5 widgets settling on
    // load) into a single localStorage write a tick later.
    rssLsSaveTimer = setTimeout(() => {
      rssLsSaveTimer = null;
      try {
        const entries = [];
        for (const [k, v] of cache.entries()) {
          if (typeof k === "string" && k.startsWith("rss:") && v?.timestamp) {
            entries.push([k, v]);
          }
        }
        // Keep only the freshest N entries to bound localStorage usage.
        entries.sort((a, b) => b[1].timestamp - a[1].timestamp);
        const trimmed = Object.fromEntries(entries.slice(0, RSS_LS_MAX_ENTRIES));
        localStorage.setItem(RSS_LS_KEY, JSON.stringify(trimmed));
      } catch { }
    }, 250);
  }

  // Restore previously-fetched RSS into the in-memory cache before any
  // fetch fires, so the first render can fall back to fresh-but-stored
  // results when proxies are slow / 5xx'ing.
  hydrateRssCacheFromStorage();

  function timeoutSignal(timeoutMs) {
    if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
      return AbortSignal.timeout(timeoutMs);
    }
    return null;
  }

  function getCached(key) {
    const entry = cache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.timestamp > CACHE_TTL) {
      cache.delete(key);
      return null;
    }
    return entry.data;
  }

  function setCached(key, data) {
    cache.set(key, { data, timestamp: Date.now() });
    // Persist RSS results so a later page load can show content
    // immediately even if the upstream fetch is failing.
    if (typeof key === "string" && key.startsWith("rss:")) {
      persistRssCacheToStorage();
    }
  }

  // Drop every cached entry whose key passes the test (common-feeds.js's
  // clearRssCache uses it; the cache is shared with the stock quotes).
  function forgetCached(test) {
    for (const key of [...cache.keys()]) if (typeof key === "string" && test(key)) cache.delete(key);
  }

  function getCachedStale(key, maxStaleAgeMs = RSS_STALE_CACHE_MAX_AGE_MS) {
    const entry = cache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.timestamp > CACHE_TTL + maxStaleAgeMs) {
      return null;
    }
    return entry.data;
  }

  // Error handling utility
  function handleError(error, context = "Operation") {
    console.error(`[${context}]`, error);
    return {
      error: true,
      message: error.message || `${context} failed. Please try again.`,
      context
    };
  }

  // Show user-friendly error message
  function showError(message, element) {
    if (!element) return;
    const errorEl = document.createElement("div");
    errorEl.className = "errorMessage";
    errorEl.setAttribute("role", "alert");
    errorEl.setAttribute("aria-live", "polite");
    errorEl.textContent = message;
    element.innerHTML = "";
    element.appendChild(errorEl);
  }

  // The real implementation is in common-weather.js, which has
  // fetchCurrentWeather. This copy used to duplicate it and call both helpers
  // by bare name, so it threw and silently left the clock on the default zone.
  async function syncTimezoneFromZip(cfg) {
    const sync = window.App?.syncTimezoneFromZip;
    return typeof sync === "function" && sync !== syncTimezoneFromZip ? sync(cfg) : cfg;
  }

  function renderTopbar(cfg) {
    const key = (p) => String(p || "").toLowerCase();
    const path = key(location.pathname.split("/").pop());
    const active = (name) => {
      if (name === "news" && (path === "" || path === "index.html" || path === "index")) return true;
      return path === `${name}.html` || path === name;
    };

    const topbar = document.getElementById("topbar");
    if (!topbar) return;

    topbar.innerHTML = `
      <div class="topbarInner">
        <a href="/" class="brand" aria-label="Home">
          <div class="dot" aria-hidden="true"></div>
          <div>
            <div class="brandTitle">The Gnus!</div>
            <div class="brandSub">News • Weather • Stocks</div>
          </div>
        </a>

        <div class="navCenter">
          <form class="searchForm" action="https://duckduckgo.com/" method="GET" target="_blank" rel="noopener noreferrer">
            <span class="ddgLogo" aria-hidden="true">🦆</span>
            <input type="text" name="q" class="searchBar" placeholder="Search DuckDuckGo..." aria-label="Search">
          </form>
          
          <nav class="nav" role="navigation" aria-label="Main navigation">
            <div class="navMain">
              ${active("news")
        ? `<span class="btn btnMain btnActive btnDisabled" aria-current="page">News</span>`
        : `<a class="btn btnMain" href="/">News</a>`}

              ${active("weather")
        ? `<span class="btn btnMain btnActive btnDisabled" aria-current="page">Weather</span>`
        : `<a class="btn btnMain" href="/weather">Weather</a>`}

              ${active("markets")
        ? `<span class="btn btnMain btnActive btnDisabled" aria-current="page">Markets</span>`
        : `<a class="btn btnMain" href="/markets">Markets</a>`}
            </div>

            <div class="navSettings">
              ${active("settings")
        ? `<span class="btn btnSettings btnActive btnDisabled" aria-current="page">Settings</span>`
        : `<a class="btn btnSettings" href="/settings">Settings</a>`}
            </div>
          </nav>
        </div>

        <div class="topRight">
          <a class="topClockLink" href="/settings" aria-label="Open settings">
            <div class="topClock" aria-label="Local time and date">
              <div class="topClockDate" id="topClockDate">—</div>
              <div class="topClockTime" id="topClockTime">--:--:--</div>
              <div class="topClockTz" id="topClockTz">--</div>
            </div>
          </a>
        </div>
      </div>
    `;
    // start/refresh the clock after topbar markup exists
    syncTimezoneFromZip(cfg).then(() => {
      startTopClock(() => window.App?.cfg || cfg);
    });
  }

  async function fetchAndDisplayWeather(_cfg) {
    try {
      // Always read the latest cfg so stale references after saveConfig don't break this
      const cfg = window.App?.cfg || loadConfig();
      console.log("[topbar] fetchAndDisplayWeather start", cfg);
      const loc = await resolvePreferredLocation({
        cfg,
        autoDetect: false,
        weatherDefault: true
      });
      if (!loc || !Number.isFinite(Number(loc.lat)) || !Number.isFinite(Number(loc.lon))) {
        console.warn("[topbar] fetchAndDisplayWeather: unable to resolve location");
        const weatherEl = document.getElementById("topWeather");
        if (weatherEl) {
          weatherEl.innerHTML = `
            <a href="settings.html#weather" class="topWeatherSetLoc" aria-label="Set location for weather">
              <span class="topWeatherSetLocIcon">📍</span>
              <span class="topWeatherSetLocText">Set location</span>
            </a>
          `;
        }
        return;
      }

      const url =
        `https://api.open-meteo.com/v1/forecast` +
        `?latitude=${Number(loc.lat)}&longitude=${Number(loc.lon)}` +
        `&current=temperature_2m,weather_code,temperature_2m_min,temperature_2m_max` +
        `&daily=temperature_2m_max,temperature_2m_min` +
        `&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto`;

      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) return;

      const data = await res.json();
      const current = data.current || {};
      const daily = (data.daily?.temperature_2m_max || [])[0];
      const dailyMin = (data.daily?.temperature_2m_min || [])[0];

      const weatherEl = document.getElementById("topWeather");
      if (!weatherEl) return;

      const temp = current.temperature_2m;
      const code = current.weather_code;
      const icon = getWeatherIcon(code);
      const hi = daily;
      const lo = dailyMin;

      const tempTxt = Number.isFinite(temp) ? `${Math.round(temp)}°` : "--";
      const hiTxt = Number.isFinite(hi) ? `${Math.round(hi)}` : "--";
      const loTxt = Number.isFinite(lo) ? `${Math.round(lo)}` : "--";

      weatherEl.innerHTML = `
        <div class="weatherIcon">${icon}</div>
        <div class="weatherInfo">
          <div class="weatherTemp">${tempTxt}</div>
          <div class="weatherRange">L: ${loTxt} H: ${hiTxt}</div>
          <div class="weatherLoc">${escapeHtml(loc.city || loc.label || "Current")}</div>
        </div>
      `;
    } catch {/* best-effort only */ }
  }

  // Reusable component: News Card Header
  function createCardHeader({ name, site, onOpen }) {
    const head = document.createElement("div");
    head.className = "cardHead";

    const left = document.createElement("div");
    left.className = "cardHeadLeft";

    const fav = document.createElement("div");
    fav.className = "faviconContainer";
    fav.setAttribute("aria-hidden", "true");

    const img = document.createElement("img");
    img.alt = `${name} favicon`;
    img.src = faviconUrl(site);
    img.className = "favicon";
    img.loading = "lazy";
    img.onerror = () => { fav.style.display = "none"; };
    fav.appendChild(img);

    const title = document.createElement("div");
    title.className = "cardHeadTitle";
    title.innerHTML = `
      <div class="cardHeadName">${escapeHtml(name)}</div>
      <div class="cardHeadSite">${escapeHtml(site || "")}</div>
    `;

    left.appendChild(fav);
    left.appendChild(title);

    const open = document.createElement("button");
    open.className = "iconBtn";
    open.type = "button";
    open.setAttribute("aria-label", `Open ${name} website`);
    open.title = `Open ${name}`;
    open.textContent = "↗";
    if (onOpen) {
      open.addEventListener("click", () => onOpen(site));
    }

    head.appendChild(left);
    head.appendChild(open);

    return head;
  }

  // Reusable component: Page Header
  function createPageHeader({ title, subtitle, actions = [] }) {
    const header = document.createElement("section");
    header.className = "pageHead";

    const titleSection = document.createElement("div");
    const h1 = document.createElement("h1");
    h1.textContent = title;
    const sub = document.createElement("div");
    sub.className = "sub";
    if (subtitle) sub.textContent = subtitle;
    titleSection.appendChild(h1);
    titleSection.appendChild(sub);

    const actionsSection = document.createElement("div");
    actionsSection.className = "pageHeadActions";
    actions.forEach(action => actionsSection.appendChild(action));

    header.appendChild(titleSection);
    header.appendChild(actionsSection);

    return { header, subtitleEl: sub };
  }

  // Timezone utilities
  const TIMEZONES = [
    { value: "America/New_York", label: "Eastern (ET)", offset: -5 },
    { value: "America/Chicago", label: "Central (CT)", offset: -6 },
    { value: "America/Denver", label: "Mountain (MT)", offset: -7 },
    { value: "America/Los_Angeles", label: "Pacific (PT)", offset: -8 },
    { value: "America/Anchorage", label: "Alaska (AKT)", offset: -9 },
    { value: "Pacific/Honolulu", label: "Hawaii (HST)", offset: -10 },
    { value: "Europe/London", label: "London (GMT)", offset: 0 },
    { value: "Europe/Paris", label: "Paris (CET)", offset: 1 },
    { value: "Asia/Tokyo", label: "Tokyo (JST)", offset: 9 },
    { value: "Asia/Shanghai", label: "Shanghai (CST)", offset: 8 },
    { value: "Australia/Sydney", label: "Sydney (AEDT)", offset: 11 },
    { value: "UTC", label: "UTC", offset: 0 }
  ];

  function formatTime(date, timezone) {
    try {
      return new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        hour12: !window.App?.cfg?.clock24
      }).format(date);
    } catch {
      return date.toLocaleTimeString();
    }
  }

  function formatDate(date, timezone) {
    try {
      return new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        weekday: "short",
        month: "short",
        day: "numeric"
      }).format(date);
    } catch {
      return date.toLocaleDateString();
    }
  }

  function getTimezoneLabel(timezone) {
    const tz = TIMEZONES.find(t => t.value === timezone);
    return tz ? tz.label : timezone.split("/").pop();
  }

  function getTimezoneAbbrev(timezone) {
    const full = getTimezoneLabel(timezone);       // e.g. "Eastern (ET)"
    const m = /\(([^)]+)\)/.exec(full);
    return m ? m[1] : full;                         // => "ET"
  }

  function maybeRenderLegacyTopbar(cfg) {
    const topbar = document.getElementById("topbar");
    if (!topbar) return;
    if (topbar.classList.contains("hn-topbar")) return;
    renderTopbar(cfg);
  }

  // Global App API
  const cfg = loadConfig();
  applyThemeDensity(cfg);

  // Redirect to startup page if on index and not news, but only for external access
  // The Today view is a phone start page (Mike, 2026-12-13): a computer (mouse,
  // hover) ignores it even when synced settings carry it, and Settings hides it.
  const phoneOnlyStart = cfg.startupPage === "today" && matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (window.location.pathname === "/" && cfg.startupPage && cfg.startupPage !== "news" && !phoneOnlyStart) {
    const referrer = document.referrer;
    const currentOrigin = window.location.origin;
    if (!referrer || !referrer.startsWith(currentOrigin)) {
      // The setting still says "stocks" (saved configs hold it); the page is /markets.
      const START_PATHS = { stocks: "/markets", weather: "/weather", today: "/widget?w=all" };
      window.location.replace(START_PATHS[cfg.startupPage] || "/");
    }
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => maybeRenderLegacyTopbar(cfg), { once: true });
  } else {
    maybeRenderLegacyTopbar(cfg);
  }

  function cacheSet(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch { }
  }

  function cacheGet(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function parseDateOnlyLocal(value) {
    if (typeof value !== "string") return null;
    const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;

    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;

    return new Date(year, month - 1, day);
  }

  function parseTimeValue(value) {
    if (typeof value === "number") return value;
    if (typeof value !== "string") return NaN;

    const localDate = parseDateOnlyLocal(value);
    if (localDate) return localDate.getTime();

    return Date.parse(value);
  }

  function cacheAgeMs(savedAt) {
    const t = parseTimeValue(savedAt);
    return Number.isFinite(t) ? (Date.now() - t) : Infinity;
  }

  function formatAge(ms) {
    if (!Number.isFinite(ms) || ms < 0) return "";
    const s = Math.floor(ms / 1000);
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60);
    return `${h}h`;
  }

  // A refresh timer that rests while the page is hidden (a background tab,
  // an installed app left open) and catches up when it is seen again, so
  // nothing is fetched for nobody. Returns a function that stops it.
  function everyWhileVisible(fn, ms) {
    let last = Date.now();
    const run = () => { last = Date.now(); fn(); };
    const id = setInterval(() => { if (!document.hidden) run(); }, ms);
    const onShow = () => { if (!document.hidden && Date.now() - last >= ms) run(); };
    document.addEventListener("visibilitychange", onShow);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onShow); };
  }

  window.App = {
    everyWhileVisible,
    LS_KEY,
    API_ORIGIN,
    // Weather for a reader who hasn't set a location yet: New York City (Mike's
    // pick, 2026-12-10). Weather only: never saved to cfg, never used for local news.
    WEATHER_DEFAULT_ZIP: "10001",
    WATCHLIST_MAX: 18, // each stock costs its own chart request, so one reader's list stays cheap
    RSS_PROXY_BASE,
    RSS_AGGREGATORS,
    STOCKS_PROXY_BASE,
    MARKETS_SNAPSHOT_URL,
    MARKET_INDEX_DEFS: clone(MARKET_INDEX_DEFS),
    DEFAULTS: clone(DEFAULTS),
    cfg,
    loadConfig,
    saveConfig,
    normalizeConfig,
    applyThemeDensity,
    renderTopbar,
    escapeHtml,
    stripTags,
    faviconUrl,
    normalizeOutboundLink,
    handleError,
    showError,
    createCardHeader,
    createPageHeader,
    getCached,
    setCached,
    getCachedStale,
    forgetCached,
    timeoutSignal,
    cacheGet,
    cacheSet,
    parseDateOnlyLocal,
    cacheAgeMs,
    formatAge,
    TIMEZONES,
    formatTime,
    formatDate,
    getTimezoneLabel,
    abbreviateState,
    expandStateName,
    isSectionHidden
  };

  // Returns true when the user has disabled the given section in Settings.
  // Missing keys (not yet configured / older saved cfg) count as visible (false).
  function isSectionHidden(page, key) {
    try {
      const v = window.App?.cfg?.sectionVisibility?.[page];
      if (!v) return false;
      return v[key] === false;
    } catch { return false; }
  }

  // Register service worker for PWA functionality
  const canRegisterServiceWorker =
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    "serviceWorker" in navigator &&
    window.isSecureContext === true &&
    /^https?:$/.test(window.location.protocol);

  if (canRegisterServiceWorker) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js')
        .then(registration => {
          console.log('[SW] Service Worker registered:', registration.scope);

          // Proactively check for updates on each load.
          registration.update().catch(() => { });

          // If an update is found, ask it to install immediately.
          registration.addEventListener('updatefound', () => {
            const worker = registration.installing;
            if (!worker) return;
            worker.addEventListener('statechange', () => {
              if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                worker.postMessage({ type: 'SKIP_WAITING' });
              }
            });
          });
        })
        .catch(error => {
          console.warn('[SW] Service Worker registration failed:', error);
        });

      // Don't force a reload when a new SW takes over — that caused a visible
      // freeze/blink on every deploy and Lighthouse measured it as a 4-5s
      // "redirect" to the same URL, tanking the LCP score. The new SW will
      // serve fresh assets on the user's next natural navigation.
    });
  }
})();
