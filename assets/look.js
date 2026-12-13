// The reader's look (theme, spacing, text size, logo, effects) set on <html>
// before the first paint (2026-12-10). common.js sets the same attributes,
// but it is deferred, so every page used to paint once in the default look
// and then snap to the reader's: the logo grew, the top bar re-centered,
// a light theme flashed dark. That snap was the "shake" between pages.
// Loaded first in <head> on every page, not deferred. Keep the rules in step
// with normalizeConfig and applyThemeDensity in common.js.
// Arriving from happening-now.net (docs/rename-plan.md). The old address
// 301s here with "#moved". With no settings here yet, hop once to its
// /carry page, the only place that can read what was saved there; it comes
// straight back with them after "#moved-carry=" (or "#moved-none"). They
// are taken only from the old site itself (the referrer) and only in the
// tab that started the hop (sessionStorage), so a crafted link can't plant
// settings (a sync code above all). The tab's mark, not "no settings yet",
// is the test on the way back: scripts on the page that started the hop may
// save defaults in the moment before it leaves. Runs before the analytics tags, which come after
// this file on every page, so the packed settings never reach them.
(function () {
  var h = location.hash;
  if (h !== "#moved" && h !== "#moved-none" && h.indexOf("#moved-carry=") !== 0) return;
  history.replaceState(null, "", location.pathname + location.search);
  var OLD = { "thegnus.net": "https://happening-now.net", "beta.thegnus.net": "https://beta.happening-now.net" }[location.hostname];
  if (!OLD) return;
  try {
    if (h === "#moved") {
      if (localStorage.getItem("jas_cfg_v3") || sessionStorage.getItem("hn_moved_v1")) return;
      sessionStorage.setItem("hn_moved_v1", "1");
      location.replace(OLD + "/carry?to=" + encodeURIComponent(location.pathname + location.search));
      return;
    }
    if (sessionStorage.getItem("hn_moved_v1") !== "1") return;
    sessionStorage.setItem("hn_moved_v1", "2");
    if (h === "#moved-none" || document.referrer.indexOf(OLD + "/") !== 0) return;
    // Same list as scripts/old-domain-worker.js.
    var KEYS = ["jas_cfg_v3", "jas_welcomed_v1", "hn_tour_v1", "hn_cloudsync_v1", "hn_backup_v1",
      "hn_layout_news_v1", "hn_layout_stocks_v1", "hn_layout_today_v1", "hn_topic_edit_v1",
      "jas_stock_news_mode_v1", "jas_geo_pref_v1", "jas_geo_pref", "hn_active_location_v1",
      "hn_map_consent_v1", "hn_widget_link_v1", "hn_reported_v1", "hn_pulse_v1"];
    var bin = atob(h.slice(13).replace(/-/g, "+").replace(/_/g, "/")), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var got = JSON.parse(new TextDecoder().decode(bytes));
    KEYS.forEach(function (k) { if (typeof got[k] === "string") localStorage.setItem(k, got[k]); });
  } catch (e) { /* nothing carried; the site starts fresh */ }
})();

(function () {
  var c = {};
  try { c = JSON.parse(localStorage.getItem("jas_cfg_v3") || "{}") || {}; } catch (e) { /* defaults */ }
  var pick = function (v, ok, missing, bad) { return v == null ? missing : ok.indexOf(v) >= 0 ? v : bad; };
  var theme = pick(c.theme, ["light", "middle"], "dark", "dark");
  var mode = String(c.renderMode || "smooth").toLowerCase();
  var h = document.documentElement;
  h.setAttribute("data-theme", theme);
  h.setAttribute("data-tone", theme === "dark" ? "dark" : "light");
  h.setAttribute("data-density", pick(c.density, ["compact", "cozy", "comfortable"], "compact", "comfortable"));
  h.setAttribute("data-render-mode", mode === "stable" ? "stable" : "smooth");
  h.setAttribute("data-font-size", "normal");
  h.setAttribute("data-text-size", pick(c.textSize, ["small", "normal", "large", "larger"], "normal", "normal"));
  h.setAttribute("data-page-icons", c.pageIcons === false ? "off" : "on");
  h.setAttribute("data-logo", /^(classic|sunrise|on-air|cardinal|bluebird|vixen|wolf|gnu)$/.test(c.logo) ? c.logo : "gnu");
})();
