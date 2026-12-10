// The dateline between a page's heading and its buttons (2026-12-10,
// option D of the "Page heading fillers" mock-up): today's date and the
// reader's edition, like a print masthead. Fills the .pageDateline the
// page's markup already holds, so nothing moves: the long form on wide
// screens (sized by its room in styles.css), the short form in its own row
// on phones. The Today view uses App.dateline.text() in its header line.
// The date is the reader's own clock; the place is their saved location,
// never a lookup (autoDetect off).
(function () {
  const App = window.App;
  if (!App) return;

  async function edition() {
    const loc = await App.resolvePreferredLocation?.({ cfg: App.cfg, autoDetect: false }).catch(() => null);
    if (!loc?.city) return "National edition";
    const state = loc.state ? App.abbreviateState(loc.state).toUpperCase().replace(/^US-/, "") : "";
    return `${loc.city}${state ? `, ${state}` : ""} edition`;
  }

  // "Thursday, December 10, 2026 · Jackson, MI edition", or short:
  // "Thu, Dec 10, 2026 · Jackson, MI edition".
  async function text(short = false) {
    const long = short ? "short" : "long";
    const day = new Date().toLocaleDateString("en-US", { weekday: long, month: long, day: "numeric", year: "numeric" });
    return `${day} · ${await edition()}`;
  }
  App.dateline = { text };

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

  draw();
  new ResizeObserver(fit).observe(box);
  // A page left open past midnight turns the page, and a new location changes the edition.
  let today = new Date().toDateString();
  setInterval(() => { if (new Date().toDateString() !== today) { today = new Date().toDateString(); draw(); } }, 60000);
  window.addEventListener("hn:config-saved", draw);
})();
