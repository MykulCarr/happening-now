// Alert versions of the page icons (2026-12-10, from the alert mock-up Mike
// approved: badges on most sets, the bluebird and gnu react themselves).
//
// Each page tells us what it already fetched; we never fetch feeds or
// quotes of our own. Real data only: an icon goes into alert because
//   Weather  — a local NWS alert rated Severe or Extreme that hasn't ended;
//   Markets  — the S&P 500 is 3% or more down ("down") or up ("up") today,
//              on a weekday (the snapshot carries no time, so on a weekend
//              it can only be Friday's move);
//   News     — two or more outlets in the national / international ticker
//              say "breaking" within 30 minutes, or the admin switch
//              (/v1/breaking) is on.
// It sets data-alert on <html> (logo.css draws it), a tooltip on the icon,
// and "! " in front of the tab title. Cleared as soon as the reason goes.
(function () {
  const App = window.App || (window.App = {});
  const html = document.documentElement;
  const baseTitle = document.title;

  function set(kind, why) {
    const icon = document.querySelector(".pageHeadLogo");
    if (kind) {
      html.dataset.alert = kind;
      if (icon) icon.title = why;
      document.title = "! " + baseTitle;
    } else {
      delete html.dataset.alert;
      if (icon) icon.removeAttribute("title");
      document.title = baseTitle;
    }
  }

  function weather(alerts) {
    const now = Date.now();
    const bad = (alerts || []).find((a) => /^(severe|extreme)$/i.test(a.severity || "")
      && !(a.ends && Date.parse(a.ends) < now));
    set(bad ? "weather" : null, bad ? `Weather alert: ${bad.title}` : "");
  }

  function isWeekdayInNewYork() {
    const day = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short" }).format(new Date());
    return day !== "Sat" && day !== "Sun";
  }

  function markets(snapshot) {
    const sp = (snapshot?.items || []).find((i) => i.key === "sp500");
    const pct = Number(sp?.changePercent);
    if (!Number.isFinite(pct) || Math.abs(pct) < 3 || !isWeekdayInNewYork()) return set(null);
    set(pct < 0 ? "down" : "up", `The S&P 500 is ${pct < 0 ? "down" : "up"} ${Math.abs(pct).toFixed(1)}% today`);
  }

  // News: the ticker's own headlines plus the admin switch. Either one is
  // enough; both are remembered so one clearing doesn't hide the other.
  let fromTicker = null, fromSwitch = null;
  const showNews = () => set(fromSwitch || fromTicker ? "news" : null, fromSwitch || fromTicker || "");

  function news(perFeedItems, scope) {
    fromTicker = null;
    if (perFeedItems && (scope === "national" || scope === "international")) {
      const since = Date.now() - 30 * 60e3;
      const outlets = new Set();
      for (const items of perFeedItems) {
        const hit = (items || []).find((i) => /\bbreaking\b/i.test(i.title || "") && Date.parse(i.pubDate) >= since);
        if (hit) outlets.add(hit.label);
      }
      if (outlets.size >= 2) fromTicker = `Breaking news from ${[...outlets].slice(0, 3).join(", ")}`;
    }
    showNews();
  }

  async function checkSwitch() {
    try {
      const r = await fetch(`${App.API_ORIGIN || ""}/v1/breaking`, { cache: "no-store" });
      const j = r.ok ? await r.json() : null;
      fromSwitch = j?.breaking ? (j.breaking.note ? `Breaking: ${j.breaking.note}` : "Breaking news") : null;
    } catch { /* an unreachable switch reads as off */ }
    showNews();
  }

  // Only the News page asks about the switch.
  if (document.querySelector('.pageHeadLogo[data-page="news"]')) {
    checkSwitch();
    App.everyWhileVisible?.(checkSwitch, 5 * 60e3);
  }

  App.pageAlert = { weather, markets, news };
})();
