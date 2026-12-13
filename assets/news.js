(() => {
  "use strict";

  const { cfg, fetchNewsItems, escapeHtml, createCardHeader, handleError, showError, applyThemeDensity, saveConfig, geocodeZip } = window.App;
  // Built from App.RSS_PROXY_BASE rather than a literal path so it carries the
  // API_ORIGIN prefix. Hardcoding "/v1/..." made this probe 404 against a local
  // dev server and report the proxy "unreachable" while it was working fine.
  const RSS_PROXY_PROBE_URL =
    window.App.RSS_PROXY_BASE + encodeURIComponent("https://feeds.npr.org/1001/rss.xml");

  // Apply theme, density, and font size on page load
  applyThemeDensity(cfg);

  const newsGrid = document.getElementById("newsGrid");
  const criticalNewsBar = document.getElementById("criticalNewsBar");
  const tickerScopeBar = document.getElementById("tickerScopeBar");
  const refreshBtn = document.getElementById("refreshBtn");
  const statusLine = document.getElementById("statusLine");

  const NEWS_CACHE_KEY = "jas_cache_news_v1";
  const NEWS_MAX_AGE_MS = 10 * 60 * 1000; // 10 minutes


  // Single state for the four scope tabs (LOCAL/REGIONAL/NATIONAL/INTERNATIONAL).
  // Drives both the critical ticker and the main news grid. Reads the old
  // `newsTickerScope` key for back-compat with users who only had the ticker.
  let currentScope = cfg.newsScope || cfg.newsTickerScope || "national";
  let geoCache = null;
  let criticalTickerState = null;
  let criticalTickerPopup = null;
  let criticalTickerHoverController = null;
  let criticalTickerHoverTimeout = null;
  let criticalTickerCloseTimeout = null;
  // Monotonic id, incremented at the top of every renderCriticalTicker call.
  // After each `await` we compare the captured value to the current one and
  // bail if it changed — keeps stale fetches from overwriting fresh content
  // (the "last-fetch-wins instead of last-click-wins" bug when scope buttons
  // are clicked rapidly).
  let criticalTickerGen = 0;

  function destroyCriticalTicker() {
    if (!criticalTickerState) return;
    if (criticalTickerState.resumeTimer) window.clearTimeout(criticalTickerState.resumeTimer);
    if (criticalTickerState.rafId) window.cancelAnimationFrame(criticalTickerState.rafId);
    if (criticalTickerState.abortController) criticalTickerState.abortController.abort();
    criticalTickerState = null;
  }

  function clearCriticalTickerPopup() {
    if (criticalTickerPopup) { criticalTickerPopup.remove(); criticalTickerPopup = null; }
  }

  function clearCriticalTickerTimers() {
    if (criticalTickerHoverTimeout) { window.clearTimeout(criticalTickerHoverTimeout); criticalTickerHoverTimeout = null; }
    if (criticalTickerCloseTimeout) { window.clearTimeout(criticalTickerCloseTimeout); criticalTickerCloseTimeout = null; }
  }

  function destroyCriticalTickerHover() {
    clearCriticalTickerTimers();
    clearCriticalTickerPopup();
    if (criticalTickerHoverController) { criticalTickerHoverController.abort(); criticalTickerHoverController = null; }
  }

  function setupCriticalTicker(container) {
    destroyCriticalTicker();
    container.classList.add("criticalTickerReady");

    const viewport = container.querySelector(".criticalTickerViewport");
    const track = container.querySelector(".criticalTickerTrack");
    const firstGroup = container.querySelector(".criticalTickerGroup");
    if (!viewport || !track || !firstGroup) return;

    const abortController = new AbortController();
    const speedPxPerSecond = 22;
    const gap = Number.parseFloat(window.getComputedStyle(track).columnGap || window.getComputedStyle(track).gap || "0") || 0;

    let cycleWidth = 0;
    let paused = false;
    let dragging = false;
    let activePointerId = null;
    let lastPointerX = 0;
    let dragDistancePx = 0;
    let pointerDownUrl = "";
    let offsetPx = 0;
    const hoverPauseGraceMs = 1200;
    let hoverPauseReadyAt = 0;
    let lastFrameTs = 0;
    let lastMeasureTs = 0;
    let rafId = 0;
    let resumeTimer = 0;

    function measure(resetPosition = false) {
      // offsetWidth (integer) avoids sub-pixel drift that makes the cycle wrap
      // look jumpy when offsetPx wraps from cycleWidth back to 0.
      cycleWidth = firstGroup.offsetWidth + gap;
      if (resetPosition && cycleWidth > 0) { offsetPx = 0; applyTrackTransform(); }
    }

    function applyTrackTransform() {
      track.style.transform = `translate3d(${-Math.round(offsetPx)}px, 0, 0)`;
    }

    function normalizeScroll() {
      if (cycleWidth <= 0) return;
      while (offsetPx >= cycleWidth) offsetPx -= cycleWidth;
      while (offsetPx < 0) offsetPx += cycleWidth;
    }

    function clearResumeTimer() {
      if (resumeTimer) { window.clearTimeout(resumeTimer); resumeTimer = 0; }
    }

    function queueAutoResume(delayMs = 600) {
      clearResumeTimer();
      resumeTimer = window.setTimeout(() => { paused = false; }, delayMs);
    }

    function tick(timestamp) {
      if (!lastFrameTs) lastFrameTs = timestamp;
      const dt = (timestamp - lastFrameTs) / 1000;
      lastFrameTs = timestamp;
      const hoverPaused = timestamp >= hoverPauseReadyAt && viewport.matches(":hover") && !dragging;

      if (paused && !dragging && !hoverPaused && !resumeTimer) paused = false;

      if (cycleWidth <= 0) {
        if (!lastMeasureTs || (timestamp - lastMeasureTs) >= 250) {
          lastMeasureTs = timestamp;
          measure(false);
          if (cycleWidth > 0) { normalizeScroll(); applyTrackTransform(); }
        }
      } else if (!paused && !dragging && !hoverPaused) {
        offsetPx += speedPxPerSecond * dt;
        normalizeScroll();
        applyTrackTransform();
      }

      rafId = window.requestAnimationFrame(tick);
      if (criticalTickerState) { criticalTickerState.rafId = rafId; criticalTickerState.resumeTimer = resumeTimer; }
    }

    measure(true);
    hoverPauseReadyAt = (window.performance?.now?.() || 0) + hoverPauseGraceMs;
    window.requestAnimationFrame(() => {
      measure(false);
      if (cycleWidth > 0) { normalizeScroll(); applyTrackTransform(); }
    });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        measure(false);
        if (cycleWidth > 0) { normalizeScroll(); applyTrackTransform(); }
      }).catch(() => { });
    }

    viewport.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (activePointerId !== null) return;
      event.preventDefault();
      if (cycleWidth <= 0) measure(false);
      clearResumeTimer();
      dragging = true;
      paused = true;
      activePointerId = event.pointerId;
      lastPointerX = event.clientX;
      dragDistancePx = 0;
      pointerDownUrl = event.target?.closest(".criticalTickerItem[data-item-url]")?.dataset?.itemUrl || "";
      viewport.classList.add("isDragging");
      viewport.setPointerCapture(event.pointerId);
    }, { signal: abortController.signal });

    viewport.addEventListener("pointermove", (event) => {
      if (!dragging || event.pointerId !== activePointerId) return;
      event.preventDefault();
      const dx = event.clientX - lastPointerX;
      lastPointerX = event.clientX;
      dragDistancePx += Math.abs(dx);
      offsetPx -= dx;
      normalizeScroll();
      applyTrackTransform();
    }, { signal: abortController.signal });

    function endDrag(event) {
      if (!dragging || event.pointerId !== activePointerId) return;
      const shouldOpenLink = event.type === "pointerup" && dragDistancePx < 8 && pointerDownUrl;
      dragging = false;
      activePointerId = null;
      viewport.classList.remove("isDragging");
      if (viewport.hasPointerCapture(event.pointerId)) viewport.releasePointerCapture(event.pointerId);
      dragDistancePx = 0;
      if (shouldOpenLink) window.open(pointerDownUrl, "_blank", "noopener,noreferrer");
      pointerDownUrl = "";
      queueAutoResume(350);
      hoverPauseReadyAt = (window.performance?.now?.() || 0) + hoverPauseGraceMs;
    }

    viewport.addEventListener("pointerup", endDrag, { signal: abortController.signal });
    viewport.addEventListener("pointercancel", endDrag, { signal: abortController.signal });
    viewport.addEventListener("lostpointercapture", endDrag, { signal: abortController.signal });
    viewport.addEventListener("dragstart", (event) => { event.preventDefault(); }, { signal: abortController.signal });

    viewport.addEventListener("wheel", (event) => {
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (!delta) return;
      event.preventDefault();
      clearResumeTimer();
      paused = true;
      offsetPx += delta;
      normalizeScroll();
      applyTrackTransform();
      queueAutoResume(700);
    }, { passive: false, signal: abortController.signal });

    window.addEventListener("resize", () => {
      measure(false);
      if (cycleWidth > 0) { normalizeScroll(); applyTrackTransform(); }
    }, { signal: abortController.signal });

    rafId = window.requestAnimationFrame(tick);
    criticalTickerState = { abortController, rafId, resumeTimer };
  }

  function setupCriticalTickerHover(container, items) {
    destroyCriticalTickerHover();
    const controller = new AbortController();
    criticalTickerHoverController = controller;

    const clearCloseTimeout = () => {
      if (criticalTickerCloseTimeout) { window.clearTimeout(criticalTickerCloseTimeout); criticalTickerCloseTimeout = null; }
    };

    const schedulePopupClose = (delayMs = 500) => {
      clearCloseTimeout();
      if (!criticalTickerPopup) return;
      criticalTickerCloseTimeout = window.setTimeout(() => {
        if (criticalTickerPopup && !criticalTickerPopup.matches(":hover")) clearCriticalTickerPopup();
      }, delayMs);
    };

    container.addEventListener("mousemove", (e) => {
      const viewport = container.querySelector(".criticalTickerViewport");
      if (viewport?.classList.contains("isDragging")) return;

      const itemEl = e.target.closest(".criticalTickerItem[data-item-idx]");
      if (!itemEl) {
        if (criticalTickerHoverTimeout) { window.clearTimeout(criticalTickerHoverTimeout); criticalTickerHoverTimeout = null; }
        schedulePopupClose(400);
        return;
      }

      const idx = parseInt(itemEl.dataset.itemIdx, 10);
      const item = items[idx];
      if (!item) return;

      if (criticalTickerHoverTimeout) window.clearTimeout(criticalTickerHoverTimeout);
      clearCloseTimeout();

      criticalTickerHoverTimeout = window.setTimeout(() => {
        clearCriticalTickerPopup();

        const popup = document.createElement("div");
        popup.className = "alertHoverPopup";
        popup.innerHTML = `
          <div class="popupTitle"><span class="localAlertBadge">${escapeHtml(item.label || item.scope.toUpperCase())}</span> ${escapeHtml(item.title)}</div>
          <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" class="popupLink">Read Article →</a>
        `;

        popup.style.left = Math.min(e.clientX + 12, window.innerWidth - 420) + "px";
        popup.style.top = Math.min(e.clientY + 12, window.innerHeight - 300) + "px";

        document.body.appendChild(popup);
        criticalTickerPopup = popup;

        popup.addEventListener("mouseenter", () => { clearCloseTimeout(); }, { signal: controller.signal });
        popup.addEventListener("mouseleave", () => { schedulePopupClose(400); }, { signal: controller.signal });
      }, 1500);
    }, { signal: controller.signal });

    container.addEventListener("mouseleave", () => {
      if (criticalTickerHoverTimeout) { window.clearTimeout(criticalTickerHoverTimeout); criticalTickerHoverTimeout = null; }
      schedulePopupClose(400);
    }, { signal: controller.signal });

    container.addEventListener("mouseenter", () => { clearCloseTimeout(); }, { signal: controller.signal });
  }

  function normalizeTickerItems(items, scope, label) {
    return items.map((item) => ({
      scope,
      label: label || scope.toUpperCase(),
      title: item.title || "Untitled",
      url: item.url || "",
      pubDate: item.pubDate || ""
    })).filter((item) => Boolean(item.url));
  }

  async function getGeoForScope() {
    if (geoCache) return geoCache;
    // Honor whatever source the user set their location with — GPS, saved
    // device coords, or ZIP. Same resolver that weather.js uses, so the
    // user only sets location once.
    const liveCfg = window.App?.cfg || cfg;
    try {
      if (typeof window.App?.resolvePreferredLocation === "function") {
        const loc = await window.App.resolvePreferredLocation({ cfg: liveCfg, autoDetect: false });
        if (loc?.city) {
          geoCache = { lat: Number(loc.lat), lon: Number(loc.lon), city: loc.city, state: loc.state || "" };
          return geoCache;
        }
      }
    } catch { }
    const zip = liveCfg.zipCode;
    if (!zip || !/^\d{5}$/.test(zip)) return null;
    try {
      geoCache = await geocodeZip(zip);
      return geoCache;
    } catch {
      return null;
    }
  }

  // Which feeds the ticker reads for a category lives in assets/top-feeds.js
  // (App.getTopFeedsForScope), shared with the Today view in widget.js.

  // The picker modal moved to common.js so both news.js
  // and settings.js can open it. Use window.App.openSourcePicker(scope, onSaved).

  // Pick the news-grid widgets for the active scope.
  // - national / international: filter cfg.widgets by their `scopes` tag.
  //   Widgets without a `scopes` field count as ["national","international"]
  //   so older saved configs keep rendering on those views.
  // - local / regional: synthesize a Google News search widget from the user's
  //   geocoded city/state. If no ZIP, returns []; the caller renders a hint.
  async function getWidgetsForScope(scope, sourceCfg, { quiet = false } = {}) {
    // Which sources is App.getCategorySources (top-feeds.js), shared with the
    // Android widget link. This page adds the one thing that has a side
    // effect: with nothing saved and the picker never dismissed, open it. Its
    // onSaved re-renders so the page picks up the new sources. `quiet` is the
    // pre-loader looking ahead at a tab nobody has opened.
    const result = await window.App.getCategorySources(scope, sourceCfg, getGeoForScope);
    if (result.offerPicker && !quiet) window.App?.openSourcePicker?.(scope, () => render(true));
    return result;
  }

  function dedupeTickerItems(items) {
    const seen = new Set();
    return items.filter((item) => {
      const key = `${item.title}|${item.url}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  async function renderCriticalTicker(force = false) {
    if (!criticalNewsBar) return;

    // Bump the generation and capture it locally. Each `await` below checks
    // that nobody else has called renderCriticalTicker since — if they have,
    // we discard the result silently rather than racing the fresher render
    // to write innerHTML.
    const myGen = ++criticalTickerGen;

    // Tear down both the scroll AND hover state up front so the previous
    // render's listeners don't linger during the (slow) fetch window. Old
    // path only cleaned hover lazily inside setupCriticalTickerHover, which
    // ran AFTER the fetch resolved — leaving the prior render's hover
    // handlers wired to a stale `items` array.
    destroyCriticalTicker();
    destroyCriticalTickerHover();
    // A still (static) ticker keeps its headlines up during its timed
    // refresh rather than flashing "Loading".
    if (!criticalNewsBar.classList.contains("isStatic")) {
      criticalNewsBar.innerHTML = `<span class="criticalTickerEmpty">Loading headlines...</span>`;
    }

    try {
      // Settings > News > Ticker: News follows the tab below; Market prices
      // and Market news show cfg.newsTickerMarket (watchlist, trending, ...)
      // on every tab (ticker-markets.js).
      const content = window.App.cfg?.newsTickerContent || "news";
      const market = window.App.cfg?.newsTickerMarket || "watchlist";
      const sep = '<span class="criticalTickerSep" aria-hidden="true">•</span>';
      let itemsHtml = "";
      let headlines = null; // the hover pop-up's items; prices have none

      if (content === "prices") {
        const quotes = await window.App.tickerMarkets.prices(market);
        if (myGen !== criticalTickerGen) return;
        window.App.pageAlert?.news(null);
        itemsHtml = quotes.map(window.App.tickerMarkets.priceItemHtml).join(sep);
      } else {
        const feeds = content === "news"
          ? await window.App.getTopFeedsForScope(currentScope, getGeoForScope)
          : await window.App.tickerMarkets.feeds(market);
        if (myGen !== criticalTickerGen) return;

        // A market choice is one feed, so it may fill all 16 slots.
        const perFeed = content === "news" ? 12 : 16;
        // Kept in feed order, not arrival order. A newer render may start
        // while we wait; the generation check below throws this one's
        // results away (fetchNewsItems can't be aborted).
        const perFeedItems = await Promise.all(feeds.map(async (feed) =>
          normalizeTickerItems(await fetchNewsItems(feed.rss, perFeed, !force), feed.scope, feed.label)));
        if (myGen !== criticalTickerGen) return;
        headlines = dedupeTickerItems(perFeedItems.flat()).slice(0, 16);
        window.App.pageAlert?.news(content === "news" ? perFeedItems : null, currentScope);
        itemsHtml = headlines.map((item, idx) => {
          return `<a class="criticalTickerItem" data-item-idx="${idx}" data-item-url="${escapeHtml(item.url)}" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(item.label)}: ${escapeHtml(item.title)}"><span class="criticalBadge ${escapeHtml(item.scope)}">${escapeHtml(item.label)}</span><span>${escapeHtml(item.title)}</span></a>`;
        }).join(sep);
      }

      criticalNewsBar.classList.remove("isStatic");
      if (!itemsHtml) {
        criticalNewsBar.innerHTML = content === "prices"
          ? `<span class="criticalTickerEmpty tickerTapeOut">${window.App.statusIcons?.tape || ""}<span>The ticker tape ran out. Yahoo Finance isn't sending prices right now.</span></span>`
          : `<span class="criticalTickerEmpty">No headlines right now.</span>`;
        return;
      }

      criticalNewsBar.innerHTML = `
        <div class="criticalTickerViewport" aria-live="polite" aria-label="${content === "prices" ? "Prices ticker" : "Headlines ticker"}">
          <div class="criticalTickerTrack">
            <div class="criticalTickerGroup">${itemsHtml}</div>
            <div class="criticalTickerGroup" aria-hidden="true">${itemsHtml}</div>
          </div>
        </div>
      `;

      // Too little to fill the bar (a five-stock watchlist, say): no loop.
      // Show one copy, still and centred; the timers below keep it current.
      if (tickerFits()) {
        criticalNewsBar.querySelector('.criticalTickerGroup[aria-hidden="true"]')?.remove();
        criticalNewsBar.classList.add("isStatic");
      } else {
        setupCriticalTicker(criticalNewsBar);
      }
      if (headlines) setupCriticalTickerHover(criticalNewsBar, headlines);
    } catch (error) {
      if (myGen !== criticalTickerGen) return;
      handleError(error, "Critical ticker");
      criticalNewsBar.innerHTML = `<span class="criticalTickerEmpty">Ticker unavailable right now.</span>`;
    }
  }

  // One publisher not answering is that card's business, not the site's: a
  // quiet note in the card, no site-wide bar (site-status.js).
  function sourceDownHtml(name) {
    // During a site-wide problem the publisher isn't to blame; say so.
    const ours = window.App.siteStatus?.problem?.();
    const text = ours ? window.App.siteStatus.ourTrouble : `${name} isn't picking up. We'll ring again on the next refresh.`;
    return `<div class="sourceDown" role="status">${window.App.statusIcons?.phone || ""}<span>${escapeHtml(text)}</span></div>`;
  }

  function tickerFits() {
    const viewport = criticalNewsBar.querySelector(".criticalTickerViewport");
    const group = criticalNewsBar.querySelector(".criticalTickerGroup");
    return Boolean(viewport && group && group.scrollWidth <= viewport.clientWidth);
  }

  // A still ticker is redrawn every 5 minutes; a scrolling one is not, since
  // a redraw would jump it back to the start mid-read. Prices are rewritten
  // in place every 5 minutes, scrolling or not: the Worker refreshes each
  // stock's price that often (quotes.js FRESH_MS), so asking more often only
  // spends the daily request allowance. Both timers rest while hidden.
  window.App.everyWhileVisible(() => {
    if (criticalNewsBar?.classList.contains("isStatic")) renderCriticalTicker(true);
  }, 5 * 60 * 1000);
  window.App.everyWhileVisible(() => {
    if (criticalNewsBar && window.App.cfg?.newsTickerContent === "prices") {
      window.App.tickerMarkets.update(criticalNewsBar, window.App.cfg.newsTickerMarket || "watchlist");
    }
  }, 5 * 60 * 1000);
  // Narrower window or bigger text: still headlines that no longer fit go
  // back to scrolling (redrawn from the feed cache).
  window.addEventListener("resize", () => {
    if (criticalNewsBar?.classList.contains("isStatic") && !tickerFits()) renderCriticalTicker(false);
  });

  function applyNewsStamps(savedAt) {
    const age = window.App.cacheAgeMs(savedAt);
    const stale = age > NEWS_MAX_AGE_MS;
    const tz = (window.App?.cfg?.timezone) || Intl.DateTimeFormat().resolvedOptions().timeZone;

    document.querySelectorAll(".newsCard .modStamp").forEach(el => {
      const t = window.App.formatTime(new Date(savedAt), tz);
      el.innerHTML = `<b>${t}</b> • ${window.App.formatAge(age)}${stale ? ` • <span class="stale">Stale</span>` : ""}`;
    });
  }

  function restoreNewsFromCache() {
    const cached = window.App.cacheGet(NEWS_CACHE_KEY);
    if (!cached?.html || !cached?.savedAt) return false;

    newsGrid.innerHTML = cached.html;
    applyNewsStamps(cached.savedAt);
    return true;
  }

  function buildCard(widget) {
    const card = document.createElement("article");
    card.className = "card newsCard";
    card.setAttribute("aria-label", `News feed from ${widget.name}`);

    const head = createCardHeader({
      name: widget.name,
      site: widget.site,
      onOpen: (site) => window.open(site, "_blank", "noopener,noreferrer")
    });

    const body = document.createElement("div");
    body.className = "cardBody";

    const widgetName = String(widget?.name || "").trim();
    const categoryParts = widgetName.split(" - ");
    const category = categoryParts.length > 1 ? String(categoryParts.slice(1).join(" - ")).trim() : "";
    if (category) {
      const categoryBadge = document.createElement("div");
      categoryBadge.className = "newsSourceCategory";
      categoryBadge.textContent = category;
      body.appendChild(categoryBadge);
    }

    const list = document.createElement("div");
    list.className = "rssList";

    // Create skeleton loaders
    const skeletonCount = Math.max(3, widget.headlinesCount || 6);
    for (let i = 0; i < skeletonCount; i++) {
      const sk = document.createElement("div");
      sk.className = "skeleton";
      sk.setAttribute("aria-hidden", "true");
      list.appendChild(sk);
    }

    body.appendChild(list);
    card.appendChild(head);
    card.appendChild(body);

    return { card, list };
  }

  let inFlight = false;

  function updateStatus(message, isError = false) {
    if (statusLine) {
      statusLine.textContent = message;
      statusLine.setAttribute("aria-live", "polite");
      if (isError) {
        statusLine.setAttribute("aria-label", `Error: ${message}`);
      }
    }
  }

  async function probeRssProxy() {
    try {
      const signal = (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function")
        ? AbortSignal.timeout(4500)
        : undefined;
      const res = await fetch(RSS_PROXY_PROBE_URL, {
        cache: "no-store",
        signal
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  function summarizeRssRouteHealth(widgets) {
    let totalRoutes = 0;
    let routesOnCooldown = 0;
    let bestSuccessAgeMs = Infinity;

    widgets.forEach((widget) => {
      const source = String(widget?.rss || "").trim();
      if (!source) return;

      const status = window.App.getRssCooldownStatus(source);
      totalRoutes += Number(status?.totalRoutes || 0);
      routesOnCooldown += Number(status?.routesOnCooldown || 0);

      const lastAgeMs = window.App.getRssLastSuccessAgeMs(source);
      if (Number.isFinite(lastAgeMs)) {
        bestSuccessAgeMs = Math.min(bestSuccessAgeMs, lastAgeMs);
      }
    });

    const lastSuccessLabel = Number.isFinite(bestSuccessAgeMs)
      ? `${window.App.formatAge(bestSuccessAgeMs)} ago`
      : "none yet";

    return {
      totalRoutes,
      routesOnCooldown,
      lastSuccessLabel
    };
  }

  async function appendRssDiagnostics(baseMessage, widgets, isError = false) {
    if (!statusLine) return;

    const proxyOk = await probeRssProxy();
    const route = summarizeRssRouteHealth(widgets);
    const health = proxyOk ? "reachable" : "unreachable";
    const detail =
      `RSS proxy ${health} • last success ${route.lastSuccessLabel} • cooldowns ${route.routesOnCooldown}/${route.totalRoutes}`;

    updateStatus(`${baseMessage} • ${detail}`, isError || !proxyOk);
  }

  // `source` is the widget this item came from. Only sources explicitly
  // flagged embed:true in data/topic-sources.json render their image — see
  // that file's _meta.copyright. Showing a comic is republishing it, and only
  // xkcd's licence (CC BY-NC 2.5) permits that.
  function createRssItem(item, source) {
    const container = document.createElement("a");
    container.className = "rssItem";
    container.href = item.url;
    container.target = "_blank";
    container.rel = "noopener noreferrer";
    // No aria-label — the accessible name is the link's text content
    // (date + title + description), which already includes the article title.
    // axe's label-content-name-mismatch rule fails when aria-label omits any
    // visible substring (e.g. the date), so let the natural name win.

    // Publication date
    const dateDiv = document.createElement("div");
    dateDiv.className = "rssItemDate";
    if (item.pubDate) {
      dateDiv.textContent = item.pubDate;
    } else {
      dateDiv.textContent = "Date unavailable";
    }

    // Article title
    const titleDiv = document.createElement("div");
    titleDiv.className = "rssItemTitle";
    titleDiv.textContent = item.title;

    // Article description/blurb
    const descDiv = document.createElement("div");
    descDiv.className = "rssItemDesc";
    if (item.desc) {
      descDiv.textContent = item.desc;
    } else {
      descDiv.textContent = "No description available";
    }

    container.appendChild(dateDiv);
    container.appendChild(titleDiv);

    if (source?.embed === true && item.image) {
      const fig = document.createElement("figure");
      fig.className = "rssItemComic";

      const img = document.createElement("img");
      img.src = item.image;
      img.alt = item.imageTitle || item.title || "Comic";
      img.loading = "lazy";
      img.decoding = "async";
      // referrerpolicy keeps us from leaking the reader's page to the host
      // while still loading from the publisher, which is where the licence
      // expects the image to come from.
      img.referrerPolicy = "no-referrer";
      fig.appendChild(img);

      // The <img title> is the punchline on most webcomics; showing it means
      // it works on touch, where there's no hover.
      if (item.imageTitle) {
        const cap = document.createElement("figcaption");
        cap.className = "rssItemComicAlt";
        cap.textContent = item.imageTitle;
        fig.appendChild(cap);
      }

      // Attribution is a condition of the licence, so it renders with the
      // image rather than being left to the surrounding card.
      const credit = document.createElement("div");
      credit.className = "rssItemComicCredit";
      credit.textContent = source.license
        ? `${source.name} — ${source.license}`
        : source.name || "";
      fig.appendChild(credit);

      container.appendChild(fig);
    } else {
      container.appendChild(descDiv);
    }

    return container;
  }

  // ---- pre-load the neighbouring categories --------------------------------
  // Once a category has rendered, quietly fetch the feeds of the tabs either
  // side of it into the feed cache, so a swipe or tap to a neighbour draws
  // from memory instead of the network. It costs roughly one extra category
  // of downloads per move, so it stays off when the reader has asked the
  // browser to save data, on a 2G connection, or while the tab is hidden.
  let preloadRun = 0;
  function schedulePreload() {
    const run = ++preloadRun;
    const conn = navigator.connection;
    if (conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType || "")) return;
    setTimeout(async () => {
      try {
        const tabs = [...(tickerScopeBar?.querySelectorAll(".tickerScopeBtn") || [])].map(b => b.dataset.scope);
        const at = tabs.indexOf(currentScope);
        if (at < 0 || tabs.length < 2) return;
        const neighbours = new Set([tabs[(at + 1) % tabs.length], tabs[(at - 1 + tabs.length) % tabs.length]]);
        for (const scope of neighbours) {
          const { widgets } = await getWidgetsForScope(scope, window.App?.cfg || cfg, { quiet: true });
          const ticker = await window.App.getTopFeedsForScope(scope, getGeoForScope);
          // The same (feed, count) pairs render() and the ticker will ask for,
          // because the cache is keyed on both.
          const wanted = [
            ...widgets.slice(0, 15).map(w => [w.rss, w.headlinesCount || 6]),
            ...ticker.map(f => [f.rss, 12]),
          ];
          for (let i = 0; i < wanted.length; i += 3) {          // three at a time: gentle on the connection
            if (run !== preloadRun || document.hidden) return;  // the reader moved on
            await Promise.all(wanted.slice(i, i + 3).map(([rss, count]) => fetchNewsItems(rss, count, true).catch(() => {})));
          }
        }
      } catch { /* pre-loading is a nicety; the page works without it */ }
    }, 1200);
  }

  // `force` runs even when another render is in flight (a tab switch must
  // win). `fresh` skips the 5-minute feed cache. It defaults to `force`; only
  // a category switch passes fresh:false, which is what makes moving between
  // categories quick — every switch used to re-download every feed.
  async function render(force = false, { fresh = force } = {}) {
    if (inFlight && !force) return;
    inFlight = true;

    const priorGridHeight = Math.ceil(newsGrid.getBoundingClientRect().height || 0);
    if (priorGridHeight > 0) {
      newsGrid.style.minHeight = `${priorGridHeight}px`;
    }

    updateStatus("Loading news…");
    renderCriticalTicker(fresh);
    newsGrid.innerHTML = "";
    newsGrid.setAttribute("aria-busy", "true");

    const liveCfg = window.App?.cfg || cfg;
    const { widgets: scopeWidgets, reason } = await getWidgetsForScope(currentScope, liveCfg);
    const widgets = scopeWidgets.slice(0, 15);

    if (widgets.length === 0) {
      let hint;
      if (reason === "no-geo") {
        updateStatus("Set your location to see what's happening near you", true);
        hint = `Set your location in <a class="subLink" href="/settings#weather-location">SETTINGS</a> to see ${currentScope === "local" ? "what's happening near you" : "your state"}.`;
      } else if (reason === "no-coverage") {
        updateStatus(`No ${currentScope} sources for your area yet`, true);
        hint = `We don't have built-in ${currentScope} sources for your area. <a class="subLink editSourcesLink" href="#" data-edit-scope="${currentScope}">Open the picker</a> to add custom RSS feeds or nearby cities we do cover.`;
      } else if (reason === "no-match") {
        updateStatus(`No sources tagged "${currentScope}"`, true);
        hint = `None of your configured sources are tagged for the ${currentScope.toUpperCase()} scope. Adjust their tags in <a class="subLink" href="/settings#news">SETTINGS</a>.`;
      } else {
        updateStatus("No news sources configured", true);
        hint = `Please configure news sources in <a class="subLink" href="/settings#news">SETTINGS</a>.`;
      }
      newsGrid.innerHTML = `<div class="hint" style="grid-column:1/-1;text-align:center;padding:20px;">${hint}</div>`;
      newsGrid.setAttribute("aria-busy", "false");
      inFlight = false;
      newsGrid.style.removeProperty("min-height");
      document.documentElement.style.removeProperty("--newsGridReserve");   // no cards: drop the hold, don't remember this height
      return;
    }

    const shells = widgets.map(w => buildCard(w));
    shells.forEach(s => newsGrid.appendChild(s.card));

    let successCount = 0;
    let errorCount = 0;

    await Promise.all(widgets.map(async (w, idx) => {
      const { card, list } = shells[idx];
      try {
        const items = await fetchNewsItems(w.rss, w.headlinesCount || 6, !fresh);

        // A feed that failed comes back empty too, but leaves a retry wait
        // behind: that is the publisher not answering, not a quiet feed.
        if (items.length === 0 && window.App.getRssCooldownStatus?.(w.rss)?.routesOnCooldown > 0) {
          list.innerHTML = sourceDownHtml(w.name);
          errorCount++;
          return;
        }
        if (items.length === 0) {
          list.innerHTML = "";
          const emptyMsg = document.createElement("div");
          emptyMsg.className = "hint";
          emptyMsg.textContent = "No articles available";
          emptyMsg.setAttribute("aria-live", "polite");
          list.appendChild(emptyMsg);
          errorCount++;
          return;
        }

        list.innerHTML = "";
        items.forEach(item => {
          // report.js adds the "Report a problem" button; the page works without it.
          const link = createRssItem(item, w);
          list.appendChild(window.HNReport ? window.HNReport.wrap(link, item, w.rss) : link);
        });
        successCount++;
      } catch (error) {
        handleError(error, `Loading ${w.name}`);
        list.innerHTML = sourceDownHtml(w.name);
        errorCount++;
      }
    }));

    newsGrid.setAttribute("aria-busy", "false");

    let statusMsg = "";
    let isErrorStatus = false;
    if (errorCount > 0 && successCount === 0) {
      statusMsg = `Failed to load news (${errorCount} errors)`;
      isErrorStatus = true;
      updateStatus(statusMsg, true);
    } else if (errorCount > 0) {
      statusMsg = `Loaded with ${errorCount} error${errorCount > 1 ? 's' : ''}`;
      updateStatus(statusMsg);
    } else {
      statusMsg = `Ready • ${successCount} source${successCount > 1 ? 's' : ''} loaded`;
      updateStatus(statusMsg);
    }

    await appendRssDiagnostics(statusMsg, widgets, isErrorStatus);

    // Update stats widget if available
    if (typeof window.updateNewsStats === "function") {
      const totalArticles = shells.reduce((sum, shell) => {
        return sum + shell.list.querySelectorAll(".rssItem").length;
      }, 0);
      window.updateNewsStats(`${successCount} source${successCount !== 1 ? 's' : ''} • ${totalArticles} article${totalArticles !== 1 ? 's' : ''}`);
    }

    inFlight = false;
    newsGrid.style.removeProperty("min-height");
    releaseFirstLoadHold();
    schedulePreload();
  }

  // index.html holds the grid at last visit's height until the first render;
  // drop that hold now and remember the real height for next time.
  function releaseFirstLoadHold() {
    const root = document.documentElement;
    if (!root.style.getPropertyValue("--newsGridReserve")) return;
    root.style.removeProperty("--newsGridReserve");
    try {
      const all = JSON.parse(localStorage.getItem("hn_layout_news_v1") || "{}");
      all[innerWidth < 720 ? "narrow" : "wide"] = Math.round(newsGrid.getBoundingClientRect().height);
      localStorage.setItem("hn_layout_news_v1", JSON.stringify(all));
    } catch {}
  }

  // (tickers removed) top headline tickers were intentionally removed per user request

  // Clear stale news cache on page load to ensure fresh content
  window.App.clearRssCache();

  // Initialize scope button active state from saved config
  function syncScopeButtons(scope, glide = false) {
    let active = null;
    document.querySelectorAll(".tickerScopeBtn").forEach(btn => {
      const on = btn.dataset.scope === scope;
      btn.classList.toggle("active", on);
      if (on) active = btn;
    });
    // On a phone the tabs are one sideways-scrolling row, so the active one
    // can be off-screen — most obviously on load, when the page reopens on a
    // category far along the row. Centre it. Done here because every route to
    // a new category (load, tap, swipe, topic tabs arriving) passes through.
    if (active && tickerScopeBar?.contains(active)) {
      tickerScopeBar.scrollTo({
        left: active.offsetLeft - (tickerScopeBar.clientWidth - active.offsetWidth) / 2,
        behavior: glide ? "smooth" : "instant", // glide on a tap or swipe, jump on load
      });
    }
    syncEditSourcesLink(scope);
    updatePageHeading(scope);
  }

  // Rewrite the page H1 to reflect the active scope so the user sees what
  // they're looking at without reading the (active) scope chip.
  //   national      → "US News"
  //   international → "International News"
  //   regional      → "{Full State Name} News"  (e.g., "Michigan News")
  //   local         → "{City} News"             (e.g., "Jackson News")
  // For local/regional, geo may not be resolved yet — show a placeholder
  // first and update asynchronously. We capture the scope at call time so a
  // stale fetch can't overwrite a heading set by a later scope change.
  async function updatePageHeading(scope) {
    const h1 = document.getElementById("newsPageHeading");
    if (!h1) return;
    if (scope === "national") { h1.textContent = "US News"; return; }
    if (scope === "international") { h1.textContent = "International News"; return; }
    const topic = (await window.App?.getAllTopics?.() || []).find(x => x.id === scope);
    if (topic) { h1.textContent = topic.title; return; }
    // Local/regional: show generic placeholder while we wait for geo.
    h1.textContent = scope === "local" ? "Local News" : "Regional News";
    const requestedScope = scope;
    try {
      const geo = await getGeoForScope();
      if (currentScope !== requestedScope) return; // scope changed mid-fetch
      if (!geo) return; // leave the placeholder; user hasn't set a location
      if (requestedScope === "local") {
        const city = String(geo.city || "").trim();
        if (city) h1.textContent = `${city} News`;
      } else {
        const fullState = window.App?.expandStateName?.(geo.state) || geo.state || "";
        if (fullState) h1.textContent = `${fullState} News`;
      }
    } catch { /* keep placeholder */ }
  }

  // Show "Edit sources" only on local/regional and only when something is
  // saved (or skipped) — gives users a way back to the picker.
  function syncEditSourcesLink(scope) {
    const host = document.getElementById("editSourcesHost");
    if (!host) return;
    const liveCfg = window.App?.cfg || cfg;
    const showable = scope === "local" || scope === "regional";
    const key = scope === "local" ? "localSources" : "regionalSources";
    const skipKey = scope === "local" ? "localSourcesSkipped" : "regionalSourcesSkipped";
    const has = (liveCfg?.[key] || []).length > 0 || liveCfg?.[skipKey] === true;
    host.innerHTML = (showable && has)
      ? `<a href="#" class="subLink editSourcesLink" data-edit-scope="${scope}">${scope === "local" ? "• Edit Local news sources" : "• Edit state sources"}</a>`
      : "";
    host.querySelector(".editSourcesLink")?.addEventListener("click", (e) => {
      e.preventDefault();
      const sc = e.currentTarget.dataset.editScope;
      // Clear skip so the picker opens fresh; saved sources are still shown
      // pre-checked since the picker uses suggestions, not pre-existing picks
      // (custom URLs the user previously added would need re-adding — kept
      // intentionally simple for now).
      const next = { ...window.App.cfg };
      if (sc === "local") next.localSourcesSkipped = false;
      else next.regionalSourcesSkipped = false;
      saveConfig(next);
      window.App?.openSourcePicker?.(sc, () => render(true));
    });
  }
  syncScopeButtons(currentScope);

  // Wire scope buttons — drive both the critical ticker AND the news grid
  // off the same scope state so the whole page reflects the chosen perspective.
  // Delegated rather than bound per button: the topic tabs are injected
  // asynchronously below (they depend on saved config), and delegation means
  // they work without re-wiring anything.
  tickerScopeBar?.addEventListener("click", (ev) => {
    const btn = ev.target.closest(".tickerScopeBtn");
    if (!btn || !tickerScopeBar.contains(btn)) return;
    const scope = btn.dataset.scope;
    if (!scope || scope === currentScope) return;
    currentScope = scope;
    syncScopeButtons(scope, true);
    // Persist as newsScope; keep newsTickerScope in sync for any older code
    // that still reads it (back-compat across deploys).
    saveConfig({ ...window.App.cfg, newsScope: scope, newsTickerScope: scope });
    geoCache = null;
    scrollGridToTop();
    render(true, { fresh: false }); // from the feed cache when it has this category; render() redraws the ticker too
    // Local/Regional need a saved location to be useful. Prompt the
    // first-run welcome if no cfg.zipCode or device coords are set.
    if (scope === "local" || scope === "regional") {
      window.App?.openWelcomeIfNeeded?.();
    }
  });

  // The category buttons are pinned (.pageSticky), so they can be tapped from
  // halfway down the old list. Bring the new category in from its first story
  // rather than leaving the reader mid-page. Only scrolls up: a reader who
  // hasn't scrolled past the start of the grid is left where they are.
  function scrollGridToTop() {
    const band = document.querySelector(".pageSticky");
    if (!band) return;
    const offset = newsGrid.getBoundingClientRect().top - band.getBoundingClientRect().bottom;
    if (offset < 0) window.scrollTo({ top: window.scrollY + offset, behavior: "instant" });
  }

  // Append a tab for each topic the user has enabled. Runs after the static
  // four so the geographic tabs keep their familiar position, and re-syncs the
  // active state in case the saved scope IS a topic (the button it needs to
  // highlight didn't exist when syncScopeButtons first ran).
  async function renderTopicTabs() {
    if (!tickerScopeBar) return;
    tickerScopeBar.querySelectorAll(".tickerScopeBtn[data-topic]").forEach(b => b.remove());
    let topics = [];
    try { topics = await window.App?.getEnabledTopics?.() || []; } catch { return; }
    for (const t of topics) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tickerScopeBtn";
      btn.dataset.scope = t.id;
      btn.dataset.topic = "1";
      btn.dataset.analyticsTab = t.id;
      btn.textContent = t.label;
      tickerScopeBar.appendChild(btn);
    }
    syncScopeButtons(currentScope);
  }
  renderTopicTabs();

  // Settings saves cfg.topics without a reload, so pick the change up live.
  window.addEventListener("hn:topicschange", renderTopicTabs);

  // Keyboard accessibility for refresh button
  refreshBtn?.addEventListener("click", () => render(true));
  refreshBtn?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      render(true);
    }
  });

  // The Location action now lives in the topbar (handled by topbar.js).
  // The hn:locationchange listener below re-renders this page when the
  // picker applies a new location.

  // When the active session override flips from anywhere (Weather page,
  // topbar widget, banner reset), re-resolve geo and re-render this page.
  window.addEventListener("hn:locationchange", () => {
    geoCache = null;
    renderCriticalTicker(true);
    render(true);
    // City/state in the H1 (local/regional) is stale once the user switches
    // location — re-resolve and rewrite it.
    updatePageHeading(currentScope);
  });

  // "Sources" button: opens the Settings section that manages the tab being
  // read (#<section name>, see settings-nav.js). Any other tab is a news
  // category, and those are all chosen in one place.
  const SOURCES_SECTION = {
    local: "news-local-sources-body",
    regional: "news-regional-sources-body",
    national: "news-national",
    international: "news-international",
  };
  document.getElementById("manageSourcesBtn")?.addEventListener("click", () => {
    // A category tab: Settings opens with that category's outlets showing.
    if (!SOURCES_SECTION[currentScope]) try { sessionStorage.setItem("hn_topic_edit_v1", currentScope); } catch {}
    window.location.href = `/settings#${SOURCES_SECTION[currentScope] || "news-topic-sources-body"}`;
  });

  // Initial render
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { render(true); }); // force=true to bypass cache
  } else {
    render(true); // force=true to bypass cache on page load
  }
})();
