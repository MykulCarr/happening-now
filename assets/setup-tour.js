// The welcome card and setup tour (#yygsk, 2026-12-12), built from
// docs/setup-tour-mockup/ with Mike's answers: one card (a bottom sheet on a
// phone, a dialog on desktop), shown once on a first visit to any page, five
// steps (logo, place, news, watchlist, look) and a summary.
//
// topbar.js loads this file only when it is needed (a first visit, or the
// About page's "Take the setup tour" button), so returning readers never
// download it. Every choice saves at once through App.saveConfig, so leaving
// early keeps what was picked; "Skip" puts the step back the way it was.
// The page reloads when the tour closes after a change, so every part of it
// redraws with the new settings.
//
// "Don't show this again" is hn_tour_v1 in localStorage, outside cfg on
// purpose: it is per browser and must not travel in a settings export.
(function () {
  "use strict";
  const App = window.App;
  if (!App || App.setupTour) return;

  const WELCOMED_KEY = "jas_welcomed_v1";
  const OFF_KEY = "hn_tour_v1";
  const LOGOS = [["gnu", "Gnu"], ["bluebird", "Bluebird"], ["cardinal", "Cardinal"], ["vixen", "Vixen"], ["wolf", "Wolf"],
    ["on-air", "On air"], ["sunrise", "Sunrise"], ["classic", "Classic"]];
  // Saved the way Settings' stock search saves them ("EXCHANGE:SYMBOL");
  // funds and crypto work bare, since only the part after ":" is fetched.
  const POPULAR = [["NASDAQ:NVDA", "NVIDIA"], ["NASDAQ:AAPL", "Apple"], ["NASDAQ:MSFT", "Microsoft"],
    ["NASDAQ:AMZN", "Amazon"], ["NASDAQ:GOOGL", "Alphabet"], ["NASDAQ:TSLA", "Tesla"],
    ["SPY", "S&P 500 fund"], ["QQQ", "Nasdaq-100 fund"], ["BTC-USD", "Bitcoin"]];

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const tickerOf = (sym) => String(sym || "").split(":").pop().toUpperCase();
  const store = (k, v) => { try { localStorage.setItem(k, v); } catch { } };

  let overlay = null, sheet = null, step = 0, entered = null, changed = false;

  function save(patch) {
    App.saveConfig({ ...App.cfg, ...patch });
    App.applyThemeDensity?.(App.cfg);
    changed = true;
  }

  function cssOnce() {
    if (document.getElementById("hnTourCss")) return;
    const l = document.createElement("link");
    l.id = "hnTourCss"; l.rel = "stylesheet"; l.href = "/assets/setup-tour.css";
    document.head.appendChild(l);
  }

  function frame() {
    cssOnce();
    overlay = document.createElement("div");
    overlay.className = "hnTour";
    overlay.innerHTML = `<div class="hnTourSheet" role="dialog" aria-modal="true" aria-labelledby="hnTourTitle"></div>`;
    sheet = overlay.firstChild;
    overlay.addEventListener("keydown", (e) => { if (e.key === "Escape" && !document.getElementById("locationPickerModal")) close(); });
    document.body.appendChild(overlay);
  }

  function close() {
    overlay?.remove();
    overlay = null;
    if (changed) location.reload();
  }

  function focusFirst() {
    requestAnimationFrame(() => sheet?.querySelector(".hnTourPrimary")?.focus());
  }

  // ── Welcome ──────────────────────────────────────────────────────────────
  function welcome() {
    if (overlay) return;
    frame();
    sheet.innerHTML = `
      <div class="hnTourBody">
        <h2 id="hnTourTitle">Welcome to The Gnus</h2>
        <p>News, weather and markets on one page, set up your way. Want a quick tour? It's five quick choices and you can leave at any point.</p>
        <label class="hnTourCheck"><input type="checkbox" data-off> Don't show this again</label>
      </div>
      <div class="hnTourFoot">
        <button class="hnTourLink" type="button" data-act="place" data-analytics="tour-place">Just set my location</button>
        <span class="hnTourGap"></span>
        <button class="btn" type="button" data-act="no" data-analytics="tour-no">No thanks</button>
        <button class="btn primary hnTourPrimary" type="button" data-act="yes" data-analytics="tour-start">Show me around</button>
      </div>`;
    sheet.addEventListener("click", function onWelcome(e) {
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (!act) return;
      store(WELCOMED_KEY, "1");
      if (sheet.querySelector("[data-off]")?.checked) store(OFF_KEY, "off");
      sheet.removeEventListener("click", onWelcome);
      if (act === "yes") return open();
      close();
      if (act === "place") openPicker();
    });
    focusFirst();
  }

  // The shared location picker, with "Save as my home location" ticked: in
  // the tour the reader is setting their own place, not peeking at another.
  function openPicker(onApply) {
    App.openLocationPicker?.({ onApply: () => { changed = true; onApply?.(); } });
    const box = document.getElementById("locationPickerSaveCheck");
    if (box) box.checked = true;
  }

  // ── The five steps ───────────────────────────────────────────────────────
  const STEPS = [null,
    { title: "Pick your page pictures", draw: drawLogo },
    { title: "Where are you?", draw: drawPlace },
    { title: "Your news", draw: drawNews },
    { title: "Your watchlist", draw: drawWatch },
    { title: "How it looks", draw: drawLook },
    { title: "All set", draw: drawDone }];
  const LAST = STEPS.length - 2; // steps before the summary

  function showStep(n) {
    if (!overlay) frame();
    step = n;
    entered = JSON.parse(JSON.stringify(App.cfg));
    const done = n > LAST;
    sheet.innerHTML = `
      <div class="hnTourHead"><span>${done ? "Finished" : `Step ${n} of ${LAST}`}</span>
        <button class="hnTourLeave" type="button" data-act="leave">Leave tour ✕</button></div>
      <div class="hnTourBar"><i style="width:${Math.round(Math.min(n, LAST) / LAST * 100)}%"></i></div>
      <div class="hnTourBody"><h2 id="hnTourTitle">${STEPS[n].title}</h2><div data-step></div></div>
      <div class="hnTourFoot">${done
        ? `<span class="hnTourGap"></span><button class="btn primary hnTourPrimary" type="button" data-act="leave" data-analytics="tour-done">Start reading</button>`
        : `${n > 1 ? `<button class="btn" type="button" data-act="back">Back</button>` : ""}<span class="hnTourGap"></span>
           <button class="btn" type="button" data-act="skip">Skip</button>
           <button class="btn primary hnTourPrimary" type="button" data-act="next">Next</button>`}</div>`;
    sheet.onclick = (e) => {
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (act === "leave") close();
      else if (act === "back") showStep(n - 1);
      else if (act === "next") showStep(n + 1);
      else if (act === "skip") { App.saveConfig(entered); App.applyThemeDensity?.(App.cfg); showStep(n + 1); }
    };
    STEPS[n].draw(sheet.querySelector("[data-step]"));
    focusFirst();
  }

  function choiceGrid(el, cls, items, current, onPick) {
    el.innerHTML = items.map(([id, html]) =>
      `<button type="button" class="${cls}${id === current ? " isOn" : ""}" data-id="${esc(id)}" aria-pressed="${id === current}">${html}</button>`).join("");
    el.onclick = (e) => {
      const b = e.target.closest("[data-id]");
      if (!b) return;
      onPick(b.dataset.id);
      el.querySelectorAll("[data-id]").forEach((x) => { x.classList.toggle("isOn", x === b); x.setAttribute("aria-pressed", String(x === b)); });
    };
  }

  function drawLogo(el) {
    el.innerHTML = `<p>Its pictures sit beside the News, Weather and Markets headings. The top bar keeps the gnu, the site's own logo.</p>
      <div class="hnTourLogos"></div>
      <div class="hnTourIcons">Page pictures: <span data-icons></span></div>
      <label class="hnTourCheck"><input type="checkbox" data-icons-on> Show the page pictures</label>`;
    const icons = () => {
      const id = App.cfg.logo;
      const names = id === "sunrise" ? ["sky-clear", "sky-rain", "sky-night"] : ["news", "weather", "markets"].map((p) => `${id}-${p}`);
      el.querySelector("[data-icons]").innerHTML = names.map((n) => `<img src="/assets/logos/pages/${n}.svg" alt="" width="34" height="34">`).join("");
    };
    choiceGrid(el.querySelector(".hnTourLogos"), "hnTourLogo",
      LOGOS.map(([id, name]) => [id, `<img src="/assets/logos/${id}.svg" alt="" width="40" height="40">${name}`]),
      App.cfg.logo, (id) => { save({ logo: id }); icons(); });
    const box = el.querySelector("[data-icons-on]");
    box.checked = App.cfg.pageIcons !== false;
    box.onchange = () => save({ pageIcons: box.checked });
    icons();
  }

  function placeLabel() {
    const c = App.cfg;
    if (c.useDeviceLocation && c.deviceLocationLabel) return c.deviceLocationLabel;
    return c.zipCode ? `ZIP ${c.zipCode}` : "";
  }

  function drawPlace(el) {
    el.innerHTML = `<p>For your weather, local news and the clock's time zone. It stays in this browser.</p>
      <div class="hnTourRow"><input class="input" type="text" inputmode="numeric" maxlength="5" placeholder="ZIP code" aria-label="ZIP code" autocomplete="postal-code">
        <button class="btn" type="button" data-zip>Look up</button></div>
      <button class="hnTourLink" type="button" data-more>Use a city name or this device instead</button>
      <div class="hnTourFound" role="status"></div>`;
    const input = el.querySelector("input"), found = el.querySelector(".hnTourFound");
    const show = (msg, bad) => { found.textContent = msg; found.classList.toggle("isBad", !!bad); };
    if (placeLabel()) show(`✓ ${placeLabel()}`);
    async function lookup() {
      const zip = input.value.trim();
      if (!/^\d{5}$/.test(zip)) return show("Enter a 5-digit ZIP code.", true);
      show("Looking up…");
      try {
        const geo = await App.geocodeZip(zip);
        if (!geo?.lat) return show("No place found for that ZIP.", true);
        save({ zipCode: zip, useDeviceLocation: false });
        App.clearActiveLocationOverride?.();
        show(`✓ ${geo.city && geo.state ? `${geo.city}, ${geo.state}` : `ZIP ${zip}`}`);
      } catch { show("Lookup failed. Try again.", true); }
    }
    el.querySelector("[data-zip]").onclick = lookup;
    input.onkeydown = (e) => { if (e.key === "Enter") lookup(); };
    el.querySelector("[data-more]").onclick = () => openPicker(() => show(`✓ ${placeLabel() || "Saved"}`));
  }

  async function drawNews(el) {
    el.innerHTML = `<p>Six national outlets are already on. Add a few near you:</p><div data-list><p class="hnTourMuted">Looking for outlets near you…</p></div>
      <p class="hnTourMuted">Every source, and the topic tabs, are in Settings &gt; News.</p>`;
    const list = el.querySelector("[data-list]");
    let geo = null;
    try { geo = await App.resolvePickerGeo?.(); } catch { }
    if (!el.isConnected) return;
    if (!geo || !App.getStationsForGeo) { list.innerHTML = `<p class="hnTourMuted">Set your place in step 2 to see outlets near you.</p>`; return; }
    const state = await App.getStationsForGeo(geo, "regional");
    const stateRss = new Set(state.map((s) => s.rss));
    const local = (await App.getStationsForGeo(geo, "local")).filter((s) => !stateRss.has(s.rss));
    const rows = [...local.slice(0, 4).map((s) => [s, "localSources", "Local"]), ...state.slice(0, 3).map((s) => [s, "regionalSources", "State"])];
    if (!el.isConnected) return;
    if (!rows.length) { list.innerHTML = `<p class="hnTourMuted">We don't list outlets for ${esc(geo.city || geo.fullState || "your area")} yet.</p>`; return; }
    const has = (key, rss) => (App.cfg[key] || []).some((s) => s.rss === rss);
    const draw = () => {
      list.innerHTML = `<div class="hnTourGroup">Near ${esc([geo.city, geo.state].filter(Boolean).join(", "))}</div>` +
        rows.map(([s, key, kind], i) => {
          const on = has(key, s.rss);
          return `<div class="hnTourItem"><span class="hnTourName">${esc(s.name)}<small>${kind}</small></span>
            <button type="button" class="hnTourAdd${on ? " isOn" : ""}" data-i="${i}">${on ? "✓ Added" : "+ Add"}</button></div>`;
        }).join("");
    };
    list.onclick = (e) => {
      const b = e.target.closest("[data-i]");
      if (!b) return;
      const [s, key] = rows[+b.dataset.i];
      const cur = App.cfg[key] || [];
      if (has(key, s.rss)) save({ [key]: cur.filter((x) => x.rss !== s.rss) });
      else if (cur.length < 8) save({ [key]: [...cur, { name: s.name, rss: s.rss, site: s.site || "", headlinesCount: 8 }] });
      draw();
    };
    draw();
  }

  function drawWatch(el) {
    el.innerHTML = `<p>Stocks, funds or crypto to follow on Markets. Up to ${App.WATCHLIST_MAX}; search for any other in Settings &gt; Markets.</p><div data-list></div>`;
    const list = el.querySelector("[data-list]");
    const draw = () => {
      const mine = App.cfg.stocks || [];
      const extra = POPULAR.filter(([sym]) => !mine.some((s) => tickerOf(s.symbol) === tickerOf(sym)));
      list.innerHTML = `<div class="hnTourGroup">On your watchlist</div>` +
        (mine.length ? mine.map((s, i) => `<div class="hnTourItem"><b>${esc(tickerOf(s.symbol))}</b><span class="hnTourName"><small>${esc(s.label)}</small></span>
          <button type="button" class="hnTourAdd isOn" data-del="${i}" aria-label="Remove ${esc(s.label)}">✓ Added</button></div>`).join("")
          : `<p class="hnTourMuted">Nothing yet.</p>`) +
        (extra.length ? `<div class="hnTourGroup">Popular</div>` + extra.map(([sym, label], i) => `<div class="hnTourItem"><b>${esc(tickerOf(sym))}</b><span class="hnTourName"><small>${esc(label)}</small></span>
          <button type="button" class="hnTourAdd" data-add="${i}">+ Add</button></div>`).join("") : "");
      list.onclick = (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        if (b.dataset.del != null) save({ stocks: mine.filter((_, i) => i !== +b.dataset.del) });
        else if (b.dataset.add != null && mine.length < App.WATCHLIST_MAX) {
          const [symbol, label] = extra[+b.dataset.add];
          save({ stocks: [...mine, { symbol, label }] });
        }
        draw();
      };
    };
    draw();
  }

  function drawLook(el) {
    el.innerHTML = `<p>Changes show right away behind this card.</p>
      <div class="hnTourThemes"></div><div class="hnTourGroup">Text size</div><div class="hnTourSizes"></div>`;
    choiceGrid(el.querySelector(".hnTourThemes"), "hnTourTheme",
      [["dark", "<i></i>Dark"], ["middle", "<i></i>Middle"], ["light", "<i></i>Light"]], App.cfg.theme, (id) => save({ theme: id }));
    choiceGrid(el.querySelector(".hnTourSizes"), "hnTourSize",
      [["small", "Small"], ["normal", "Normal"], ["large", "Large"], ["larger", "Larger"]], App.cfg.textSize, (id) => save({ textSize: id }));
  }

  function drawDone(el) {
    const c = App.cfg;
    const logo = (LOGOS.find(([id]) => id === c.logo) || [, c.logo])[1];
    const news = (c.localSources || []).length + (c.regionalSources || []).length;
    const stocks = (c.stocks || []).map((s) => tickerOf(s.symbol));
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    el.innerHTML = `<p>Here's what you picked. Change any of it in <a href="/settings">Settings</a>.</p>
      <ul class="hnTourDone">
        <li>Logo: ${esc(logo)}, page pictures ${c.pageIcons === false ? "off" : "on"}</li>
        <li>Place: ${esc(placeLabel() || "not set")}</li>
        <li>News: ${news ? `${news} local or state outlet${news === 1 ? "" : "s"}` : "national outlets"}</li>
        <li>Watchlist: ${esc(stocks.length ? stocks.join(", ") : "empty")}</li>
        <li>${cap(c.theme)} theme, ${esc(c.textSize)} text</li>
      </ul>
      <p class="hnTourMuted">Run the tour again from the <a href="/about#tour">About page</a> any time.</p>`;
  }

  // The tour wants common-sources.js (outlets near you), which some pages
  // (About, Privacy, ...) don't load; fetch it once when the tour starts.
  function open() {
    if (!App.getStationsForGeo && !document.getElementById("hnTourSources")) {
      const s = document.createElement("script");
      s.id = "hnTourSources"; s.src = "/assets/common-sources.js";
      document.head.appendChild(s);
    }
    overlay?.remove(); overlay = null;
    showStep(1);
  }

  App.setupTour = { welcome, open, OFF_KEY, WELCOMED_KEY };
})();
