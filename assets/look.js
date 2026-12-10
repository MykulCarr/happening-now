// The reader's look (theme, spacing, text size, logo, effects) set on <html>
// before the first paint (2026-12-10). common.js sets the same attributes,
// but it is deferred, so every page used to paint once in the default look
// and then snap to the reader's: the logo grew, the top bar re-centered,
// a light theme flashed dark. That snap was the "shake" between pages.
// Loaded first in <head> on every page, not deferred. Keep the rules in step
// with normalizeConfig and applyThemeDensity in common.js.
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
  h.setAttribute("data-logo", /^(classic|sunrise|on-air|cardinal|bluebird|vixen|wolf|gnu)$/.test(c.logo) ? c.logo : "bluebird");
})();
