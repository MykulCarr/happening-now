// Hover hints for the controls on News, Weather, Markets and the Today view
// (#xshhy, 2026-12-10). One table, so a hint is easy to find and change, and
// it also reaches controls the pages draw later (tabs, watchlist rows): a
// MutationObserver re-applies it. Never overwrites a title the markup or a
// script already set. Last rule: a control with an aria-label but no title
// shows that label. Hints are plain US English, one short sentence.
(function () {
  const word = (el) => el.textContent.replace(/[→\s]+/g, " ").trim();
  const RULES = [
    [".hn-location-nav-btn", "Change the place used for weather and local news"],
    [".siteStatusClose", "Hide this notice"],
    ["#manageSourcesBtn", "Choose which news outlets you see"],
    ["#refreshBtn", "Get the latest headlines now"],
    ["#weatherRefreshBtn", "Get the latest forecast and alerts now"],
    ["#stocksRefreshBtn", "Get the latest prices now"],
    [".tickerScopeBtn, .wChip", (el) => `Switch to the ${word(el)} tab`],
    ["[data-forecast-days]", (el) => `Show the forecast for ${el.dataset.forecastDays} days`],
    ["#radarOpenBtn", "Open the National Weather Service radar for your area in a new tab"],
    ["#mapTypeSelect", "Choose what the map shows: radar, wind, temperature, clouds or air quality"],
    ["#weatherMapLoadBtn", "Load the Windy map; it receives your location"],
    ["#weatherMapRemember", "Load the map by itself on later visits"],
    ["[data-analytics='alerts-local']", "Weather alerts for your area"],
    ["[data-analytics='alerts-national']", "Weather alerts across the US"],
    ["[data-analytics='alerts-both']", "Alerts for your area and across the US"],
    ["#weatherNewsRetryBtn", "Try loading weather news again"],
    ["#weatherNewsMoreBtn", "Show more weather stories"],
    [".pageIntroDetails summary", "What this page shows and how to use it"],
    ["#stocksSub a.subLink", "Pick your watchlist stocks and the board's markets in Settings"],
    ["[data-market-group='all']", "Show the markets you picked for your strip"],
    ["[data-market-group]", (el) => `Show ${word(el)} markets on the board`],
    ["#stocksSort", "Change the order of your watchlist"],
    ["[data-news-mode='watchlist']", "News about the stocks on your watchlist"],
    ["[data-news-mode='major']", "The day's top market headlines"],
    ["#stocksNewsRetryBtn", "Get the latest market news now"],
    [".wWx", "Open the full forecast on the Weather page"],
    [".wMore", (el) => word(el)],
    ["button[aria-label], a[aria-label], select[aria-label], [role='button'][aria-label]", (el) => el.getAttribute("aria-label")],
  ];

  function apply() {
    for (const [sel, hint] of RULES) {
      for (const el of document.querySelectorAll(sel)) {
        if (el.hasAttribute("title")) continue;
        const text = typeof hint === "function" ? hint(el) : hint;
        if (text) el.title = text;
      }
    }
  }

  let queued = false;
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; apply(); }); } };
  apply();
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
})();
