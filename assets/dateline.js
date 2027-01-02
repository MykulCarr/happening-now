// The dateline between a page's heading and its buttons (2026-12-10,
// option D of the "Page heading fillers" mock-up): today's date and the
// reader's edition, like a print masthead. Fills the .pageDateline the
// page's markup already holds, so nothing moves: the long form on wide
// screens (sized by its room in styles.css), the short form in its own row
// on phones. The Today view uses App.dateline.text() in its header line.
// The date is in the same time zone as the top bar's clock (cfg.timezone,
// set from the reader's ZIP), so the two never disagree around midnight.
// The place is their saved location, never a GPS lookup (autoDetect off);
// with none saved it is the town the top bar's weather shows
// (weatherDefault), so the bar and the dateline name the same place (#bklwy).
(function () {
  const App = window.App;
  if (!App) return;

  async function edition() {
    const loc = await App.resolvePreferredLocation?.({ cfg: App.cfg, autoDetect: false, weatherDefault: true }).catch(() => null);
    if (!loc?.city) return "National edition";
    const state = loc.state ? App.abbreviateState(loc.state).toUpperCase().replace(/^US-/, "") : "";
    return `${loc.city}${state ? `, ${state}` : ""} edition`;
  }

  // "Thursday, December 10, 2026 · Jackson, MI edition", or short:
  // "Thu, Dec 10, 2026 · Jackson, MI edition".
  async function text(short = false) {
    const long = short ? "short" : "long";
    const day = new Date().toLocaleDateString("en-US", { weekday: long, month: long, day: "numeric", year: "numeric", timeZone: zone() });
    return `${day} · ${await edition()}`;
  }
  App.dateline = { text };

  function zone() {
    try { Intl.DateTimeFormat("en-US", { timeZone: App.cfg?.timezone }); return App.cfg?.timezone || undefined; }
    catch { return undefined; }
  }
  const dayKey = () => new Date().toLocaleDateString("en-US", { timeZone: zone() });

  const box = document.querySelector(".pageDateline");
  if (!box) return;
  const [longEl, shortEl] = box.querySelectorAll("span");

  // Show the words, measure, and hide them again in the same frame if they
  // would crowd the rules: a long city name at 14px can outgrow a narrow gap.
  function fit() {
    box.classList.remove("isTight");
    box.classList.toggle("isTight", longEl.offsetWidth > 0 && longEl.offsetWidth > box.clientWidth - 120);
  }

  async function draw() {
    longEl.textContent = await text();
    shortEl.textContent = await text(true);
    fit();
  }

  // First draw once every deferred script has run: this file loads before
  // common-weather.js, which brings resolvePreferredLocation, so drawing
  // straight away always said "National edition".
  if (App.resolvePreferredLocation) draw();
  else document.addEventListener("DOMContentLoaded", draw, { once: true });
  new ResizeObserver(fit).observe(box);
  // A page left open past midnight turns the page, and a new location changes the edition.
  let today = dayKey();
  App.everyWhileVisible(() => { if (dayKey() !== today) { today = dayKey(); draw(); } }, 60000);
  window.addEventListener("hn:config-saved", draw);
})();
