(() => {
  "use strict";

  const mount = document.getElementById('topbar');
  if (!mount) return;

  // Get config for page visibility
  const cfg = window.App?.cfg || {};

  // Apply theme, density, and font size on page load
  if (window.App?.applyThemeDensity) {
    window.App.applyThemeDensity(cfg);
  }

  const pageVis = cfg.pageVisibility || { news: true, weather: true, stocks: true };

  // The deploy bundle injects the static topbar HTML into <header id="topbar">
  // (see scripts/stage-public-assets.ps1 + scripts/topbar-template.html) so the
  // topbar paints in its final form on first navigation, eliminating the flash
  // we used to see while this script was still building it post-load.
  // If the static HTML isn't already present (dev / pre-stage runs), build it.
  mount.classList.add('hn-topbar');
  if (!mount.querySelector('.hn-inner')) {
    const navLinkHtml = (key, href, label) =>
      pageVis[key] !== false
        ? `<a href="${href}" class="hn-nav-link" data-nav-key="${key}">${label}</a>`
        : '';
    const navHtml =
      navLinkHtml('news', '/', 'NEWS') +
      navLinkHtml('weather', '/weather', 'WEATHER') +
      navLinkHtml('stocks', '/markets', 'MARKETS') +
      '<a href="/settings" class="hn-nav-link hn-settings-link" title="Settings" aria-label="Settings"><span class="hn-settings-gear" aria-hidden="true">⚙️</span><span class="hn-settings-word">SETTINGS</span></a>' +
      '<button type="button" class="hn-nav-link hn-nav-action hn-location-nav-btn" aria-label="Change location"><span class="hn-nav-action-icon" aria-hidden="true">📍</span> LOCATION</button>';
    mount.innerHTML = `
      <div class="hn-inner">
        <div class="hn-rowTop">
          <button class="hn-hamburger" id="hnMenuToggle" aria-label="Menu" aria-expanded="false">
            <span></span>
            <span></span>
            <span></span>
          </button>
          <a href="/" class="hn-brand" id="hnBrand" aria-label="THE GNUS Home">
            <span class="hn-dot" aria-hidden="true"></span>
            <span class="hn-title">THE GNUS!</span>
          </a>
          <div class="hn-nav-section" id="hnNavDesktop">${navHtml}</div>
          <div class="hn-time-section" id="hnTimeSection" aria-live="polite"></div>
          <div class="hn-host-search" id="hnSearchHost"></div>
          <div class="hn-host-weather" id="hnWeatherHost"></div>
        </div>
        <nav class="hn-mobile-menu" id="hnMobileMenu" aria-hidden="true">
          <div class="hn-mobile-nav" id="hnNavMobile">${navHtml}</div>
        </nav>
      </div>
    `;
  } else {
    // Static topbar already present — hide any nav links the user has disabled
    // via cfg.pageVisibility. (When we built the markup ourselves above, we
    // emitted only the visible links, so this only runs on the staged path.)
    for (const key of ['news', 'weather', 'stocks']) {
      if (pageVis[key] === false) {
        mount.querySelectorAll(`.hn-nav-link[data-nav-key="${key}"]`).forEach(a => {
          a.style.display = 'none';
        });
      }
    }
  }

  const root = mount;

  function normalizePageFromPath(pathname) {
    // Extract filename from pathname, handle edge cases
    let filename = (pathname.split('/').pop() || '').trim();
    if (!filename || filename === '') {
      // Root path defaults to index
      return 'index';
    }
    // Remove .html extension and convert to lowercase
    return filename.replace(/\.html$/i, '').toLowerCase();
  }

  function syncTopbarSectionSpacing() {
    const row = root.querySelector('.hn-rowTop');
    if (!row) return;

    // Mobile layout uses separate rules and should not use desktop spacing math.
    if (window.matchMedia('(max-width: 760px)').matches) {
      root.style.removeProperty('--hn-separator-pad');
      return;
    }

    const sections = [
      row.querySelector('.hn-brand'),
      row.querySelector('.hn-nav-section'),
      row.querySelector('.hn-time-section'),
      row.querySelector('.hn-host-search'),
      row.querySelector('.hn-host-weather')
    ].filter(Boolean);

    if (!sections.length) return;

    const totalContentWidth = sections.reduce((sum, el) => {
      const rect = el.getBoundingClientRect();
      const cs = window.getComputedStyle(el);
      const padL = Number.parseFloat(cs.paddingLeft) || 0;
      const padR = Number.parseFloat(cs.paddingRight) || 0;
      return sum + Math.max(0, rect.width - padL - padR);
    }, 0);

    const rowWidth = row.getBoundingClientRect().width;
    const dividerCount = 4;
    const dividerWidth = dividerCount;

    // Padding model: brand/nav/time/search each have left+right p; weather has left p and right 0.
    const paddingSlots = 9;
    const available = rowWidth - totalContentWidth - dividerWidth;
    const computedPad = paddingSlots > 0 ? (available / paddingSlots) : 0;
    const finalPad = Math.max(0, computedPad);

    root.style.setProperty('--hn-separator-pad', `${finalPad.toFixed(2)}px`);
  }

  // Highlight the link for the page being shown. Matched by each link's
  // data-nav-key, not its href: the links became clean paths ("/weather",
  // "/") on 2026-09-21, which no longer equal the page names ("weather",
  // "index"), and the highlight had quietly stopped working since.
  const PAGE_TO_NAV_KEY = { index: 'news', weather: 'weather', markets: 'stocks', stocks: 'stocks' };
  function setActiveNav(pathname = window.location.pathname) {
    const currentPage = normalizePageFromPath(pathname);
    const key = PAGE_TO_NAV_KEY[currentPage];
    mount.querySelectorAll('.hn-nav-link[data-nav-key]').forEach(link => {
      const on = link.dataset.navKey === key;
      link.classList.toggle('active', on);
      if (on) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    });
    mount.querySelectorAll('.hn-settings-link').forEach(link => {
      const on = currentPage === 'settings';
      link.classList.toggle('active', on);
      if (on) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    });
  }

  // Mobile menu functionality
  function setupMobileMenu() {
    const hamburger = document.getElementById('hnMenuToggle');
    const mobileMenu = document.getElementById('hnMobileMenu');
    const mobileNavLinks = mobileMenu.querySelectorAll('.hn-nav-link');

    if (!hamburger) return;

    function toggleMenu() {
      const isOpen = hamburger.getAttribute('aria-expanded') === 'true';
      hamburger.setAttribute('aria-expanded', !isOpen);
      mobileMenu.setAttribute('aria-hidden', isOpen);
      mobileMenu.classList.toggle('open');
    }

    hamburger.addEventListener('click', toggleMenu);

    // Close menu when a nav link is clicked
    mobileNavLinks.forEach(link => {
      link.addEventListener('click', () => {
        hamburger.setAttribute('aria-expanded', 'false');
        mobileMenu.setAttribute('aria-hidden', 'true');
        mobileMenu.classList.remove('open');
      });
    });

    // Close menu when clicking outside
    document.addEventListener('click', (e) => {
      if (!mount.contains(e.target)) {
        hamburger.setAttribute('aria-expanded', 'false');
        mobileMenu.setAttribute('aria-hidden', 'true');
        mobileMenu.classList.remove('open');
      }
    });
  }

  // Initialize mobile menu
  setupMobileMenu();
  setActiveNav();

  // Click on brand: always navigate to the news page.
  const brand = document.getElementById('hnBrand');
  brand.addEventListener('click', (e) => {
    e.preventDefault();
    window.location.href = '/';
  });

  // Topbar Location button — wired here once (not per-page) so all pages
  // share the same affordance. The picker dispatches hn:locationchange on
  // apply; pages already listen to that event and re-render, so no onApply
  // hook is needed. Class selector covers both desktop + mobile nav copies.
  mount.querySelectorAll('.hn-location-nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.App?.openLocationPicker?.();
    });
  });

  // (Search UI moved into the info bar)

  // Expose a small API on window.App if available
  try {
    if (window.App) window.App.TopBar = { mount: root };
  } catch (err) { /* ignore */ }

  // ── First-run welcome and setup tour ───────────────────────────────────────
  // Since 2026-12-12 (#yygsk, Mike's decision 2b) the welcome shows once on a
  // first visit to any page (no saved settings, never answered, not turned
  // off) and offers the setup tour. Settings is the exception: a reader
  // arriving there (often with a transfer or sync link) came to set up already;
  // /admin is Mike's page, not a reader's.
  // The card and tour live in assets/setup-tour.js, loaded only when needed,
  // so returning readers never download it. "jas_welcomed_v1" means the
  // welcome was answered; "hn_tour_v1" is its "Don't show this again".
  function isFirstRun() {
    try {
      return !localStorage.getItem("jas_cfg_v3") && !localStorage.getItem("jas_welcomed_v1") && !localStorage.getItem("hn_tour_v1");
    } catch { return false; }
  }

  let tourScript = null;
  function loadTour() {
    if (window.App?.setupTour) return Promise.resolve(window.App.setupTour);
    tourScript = tourScript || new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "/assets/setup-tour.js";
      s.onload = () => resolve(window.App?.setupTour);
      s.onerror = reject;
      document.head.appendChild(s);
    });
    return tourScript;
  }

  // Weather and the Local / State news tabs still call this when they need a
  // location; after the first answer it does nothing.
  function openWelcomeIfNeeded() {
    if (!isFirstRun()) return false;
    loadTour().then((t) => t?.welcome()).catch(() => {});
    return true;
  }
  try {
    if (window.App) {
      window.App.openWelcomeIfNeeded = openWelcomeIfNeeded;
      window.App.isFirstRun = isFirstRun;
    }
  } catch {}
  if (!/^\/(settings|admin)/.test(location.pathname)) openWelcomeIfNeeded();
  // Any [data-setup-tour] button (About's "Take the setup tour") runs the
  // tour, even after "Don't show this again".
  document.addEventListener("click", (e) => {
    if (!e.target.closest?.("[data-setup-tour]")) return;
    e.preventDefault();
    loadTour().then((t) => t?.open()).catch(() => {});
  });
  // ── End first-run welcome ──────────────────────────────────────────────────

  // The logo's pop-up (#288qn): pointing at the logo picture for a moment
  // (not the name, which just goes home), or tabbing to the link, opens a
  // card with the gnu and a short credo (assets/logo-pop.js, fetched the
  // first time only). Computers only; Settings > General can turn it off
  // (cfg.logoPop).
  (function logoPop() {
    const media = matchMedia("(hover: hover) and (pointer: fine) and (min-width: 761px)");
    const roomy = { get matches() { return media.matches && window.App?.cfg?.logoPop !== false; } };
    let script = null, timer = 0;
    const load = () => (script = script || new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "/assets/logo-pop.js";
      s.onload = () => resolve(window.App?.logoPop);
      s.onerror = reject;
      document.head.appendChild(s);
    }));
    const show = (el, wait) => {
      clearTimeout(timer);
      timer = setTimeout(() => load().then((p) => p?.open(el)).catch(() => {}), wait);
    };
    document.addEventListener("pointerover", (e) => {
      const el = roomy.matches && e.target.closest?.("#hnBrand .hn-dot");
      if (el && !el.contains(e.relatedTarget)) show(el, 300);
    });
    document.addEventListener("pointerout", (e) => {
      const el = e.target.closest?.("#hnBrand .hn-dot");
      if (!el || el.contains(e.relatedTarget)) return;
      clearTimeout(timer);
      window.App?.logoPop?.later();
    });
    document.addEventListener("focusin", (e) => {
      const el = roomy.matches && e.target.closest?.("#hnBrand");
      if (el && e.target.matches(":focus-visible")) show(el, 0);
    });
    document.addEventListener("focusout", (e) => {
      if (e.target.closest?.("#hnBrand") && !e.relatedTarget?.closest?.("#hnLogoPop")) window.App?.logoPop?.later();
    });
  })();

  // Pinned strips (.pageSticky) sit right under the fixed top bar. Its height
  // changes with width, and it moves down when the location-override banner
  // shows, so track its bottom edge rather than hard-coding a number.
  (function trackTopbarEdge() {
    const bar = document.getElementById("topbar");
    if (!bar || !document.querySelector(".pageSticky")) return;
    const root = document.documentElement;
    // Only write on change: the observer below watches this same style
    // attribute (the override banner sets its height there), so an
    // unconditional write would loop.
    const set = () => {
      const v = `${Math.round(bar.getBoundingClientRect().bottom)}px`;
      if (root.style.getPropertyValue("--stickyTop") !== v) root.style.setProperty("--stickyTop", v);
    };
    set();
    if (window.ResizeObserver) new ResizeObserver(set).observe(bar);
    new MutationObserver(set).observe(root, { attributes: true, attributeFilter: ["data-override-active", "style"] });
  })();

})();
