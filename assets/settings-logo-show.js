/* Settings > General > Logo: "Show it big". A full-size look at each logo,
 * for showing them off. Standalone: it reads the picker buttons
 * (data-cfg="logo") for the list, and "Use this one" clicks the matching
 * button, so saving stays in settings.js's configButtons wiring. */
(function () {
  const open = document.getElementById("logoShowBig");
  if (!open || !window.HTMLDialogElement) return;
  const picks = () => [...document.querySelectorAll('button[data-cfg="logo"]')];

  const css = document.createElement("style");
  css.textContent = `
    #logoBig { border: 0; padding: 0; background: transparent; max-width: 100vw; max-height: 100vh; }
    #logoBig::backdrop { background: rgba(3, 16, 24, .88); }
    #logoBig .lbWrap { display: grid; justify-items: center; gap: 14px; padding: 16px; color: #e6f1f5; font: 600 18px system-ui, sans-serif; }
    #logoBig img { width: min(78vw, 60vh, 420px); height: auto; border-radius: 22%; box-shadow: 0 12px 40px rgba(0,0,0,.5); }
    #logoBig .lbRow { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; justify-content: center; }
    #logoBig button { min-width: 48px; min-height: 48px; padding: 0 16px; border-radius: 999px; border: 1px solid #3e6273;
      background: #12384a; color: #e6f1f5; font: 600 16px system-ui, sans-serif; cursor: pointer; }
    #logoBig .lbPrev, #logoBig .lbNext { font-size: 26px; line-height: 1; }
    #logoBig button.lbUse { background: #4ade80; border-color: #4ade80; color: #0b2230; }
    #logoBig button.lbUse[disabled] { opacity: .6; cursor: default; }`;
  document.head.appendChild(css);

  const dlg = document.createElement("dialog");
  dlg.id = "logoBig";
  dlg.setAttribute("aria-label", "Logo, shown big");
  dlg.innerHTML = `<div class="lbWrap">
      <img alt="">
      <div class="lbName"></div>
      <div class="lbRow">
        <button type="button" class="lbPrev" aria-label="Previous logo">&#8249;</button>
        <button type="button" class="lbUse">Use this one</button>
        <button type="button" class="lbNext" aria-label="Next logo">&#8250;</button>
        <button type="button" class="lbClose" aria-label="Close">&#10005;</button>
      </div>
    </div>`;
  document.body.appendChild(dlg);

  let at = 0;
  function draw() {
    const b = picks()[at];
    const name = b.textContent.trim();
    dlg.querySelector("img").src = b.querySelector("img").src;
    dlg.querySelector("img").alt = `${name} logo`;
    dlg.querySelector(".lbName").textContent = name;
    const inUse = b.getAttribute("aria-pressed") === "true" || b.classList.contains("active");
    const use = dlg.querySelector(".lbUse");
    use.disabled = inUse;
    use.textContent = inUse ? "Your logo" : "Use this one";
  }
  const step = (d) => { const n = picks().length; at = (at + d + n) % n; draw(); };

  open.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-logo");
    at = Math.max(0, picks().findIndex((b) => b.dataset.value === current));
    draw();
    dlg.showModal();
  });
  dlg.querySelector(".lbPrev").addEventListener("click", () => step(-1));
  dlg.querySelector(".lbNext").addEventListener("click", () => step(1));
  dlg.querySelector(".lbClose").addEventListener("click", () => dlg.close());
  dlg.querySelector(".lbUse").addEventListener("click", () => { picks()[at].click(); draw(); });
  dlg.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  });
  // A tap on the dark backdrop (outside the content) closes it.
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  // Swipe left or right on a phone.
  let x0 = null;
  dlg.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  dlg.addEventListener("touchend", (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
  });
})();
