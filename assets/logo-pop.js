/* The logo's pop-up (#288qn, 2026-12-13): point at the top bar's logo on a
 * computer and it grows into a card with the gnu big and a short credo
 * (the full one is on About). topbar.js loads this file the first time the
 * logo picture is hovered (or the link focused), on screens with a mouse
 * and room for it; phones have no hover, and a tap still goes home. Its
 * "Don't show this card" sets cfg.logoPop off (Settings > General).
 * The card goes on <body>, not in the top bar: the bar's frosted glass
 * (backdrop-filter) would make a fixed card position itself inside the bar.
 */
(function () {
  "use strict";
  const App = (window.App = window.App || {});
  let card = null, brand = null, closeTimer = 0;

  function build() {
    card = document.createElement("div");
    card.className = "hnLogoPop";
    card.id = "hnLogoPop";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", "About The Gnus");
    card.innerHTML = `
      <img class="hnLogoPopArt" src="/assets/icons/icon.svg" alt="" width="112" height="112">
      <p class="hnLogoPopName">THE GNUS!</p>
      <p class="hnLogoPopBy">brought to you by an implausibility of gnus</p>
      <p>One calm page for the day's news, the weather where you are and the markets you follow, straight from newsrooms that are free to read.</p>
      <p>Free, start to finish: no subscription, no ads, no sign-up, and nobody asks who you are. Your settings stay in your own browser.</p>
      <p>It's a personal site, made by one person for the fun of it. If you're cool enough to have found it, I hope you enjoy it.</p>
      <a class="hnLogoPopMore" href="/about#credo">Read the whole credo</a>
      <button type="button" class="hnLogoPopOff">Don't show this card</button>`;
    // Off for good (Settings > General > Logo card turns it back on).
    card.querySelector(".hnLogoPopOff").addEventListener("click", () => {
      if (App.cfg && App.saveConfig) App.saveConfig({ ...App.cfg, logoPop: false });
      close();
    });
    card.addEventListener("pointerenter", () => clearTimeout(closeTimer));
    card.addEventListener("pointerleave", later);
    card.addEventListener("focusout", (e) => { if (!card.contains(e.relatedTarget) && e.relatedTarget !== brand) later(); });
    document.body.appendChild(card);
  }

  function open(el) {
    clearTimeout(closeTimer);
    brand = el;
    if (!card) build();
    const r = el.getBoundingClientRect();
    card.style.top = `${Math.round(r.bottom + 8)}px`;
    card.style.left = `${Math.round(Math.max(8, Math.min(r.left, innerWidth - card.offsetWidth - 8)))}px`;
    card.classList.add("open");
  }
  function close() { card?.classList.remove("open"); }
  function later() { clearTimeout(closeTimer); closeTimer = setTimeout(close, 250); }

  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  addEventListener("scroll", close, { passive: true });

  App.logoPop = { open, later, close };
})();
