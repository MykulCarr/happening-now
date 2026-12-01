// Weather page: the radar map (Windy embed). Consent gate, layer picker,
// Recenter, and Reset.
// Split out of weather.js on 2026-11-17; loaded just before it. The map's
// privacy rules are in CLAUDE.md ("The weather map is gated"); they apply here.
(() => {
  "use strict";
  const S = (window.App.weatherPage ||= {});
  // From the main script, looked up when called (it loads after this file).
  const { cfg, getCurrentPositionAsync } = window.App;


  // Map type selector
  const mapTypeSelect = document.getElementById("mapTypeSelect");
  const weatherMapFrame = document.getElementById("weatherMapFrame");
  const weatherMapWrap = document.getElementById("weatherMapWrap");
  const weatherMapSection = document.getElementById("weatherMapSection");
  let mapLoadScheduled = false;
  let mapHasLoaded = false;
  let mapObserver = null;

  // Windy is a third-party embed, and the coordinates sit in the iframe URL, so
  // loading it hands them the viewer's location, IP and referrer before the
  // viewer has asked for a map at all. It stays gated until an explicit click.
  //
  // The remembered answer lives in its own localStorage key rather than in cfg
  // on purpose: it is a per-browser decision to share data with someone else,
  // and it must not ride along in a settings export into a browser whose owner
  // never agreed to it. Same reasoning as hn_sync_prefs_v1.
  const MAP_CONSENT_KEY = "hn_map_consent_v1";
  let mapConsented = (() => {
    try { return localStorage.getItem(MAP_CONSENT_KEY) === "always"; }
    catch { return false; }
  })();
  if (mapConsented) weatherMapWrap?.classList.remove("isGated");

  // Lifts the gate. Does not load anything itself — callers already know
  // whether they want updateMap(true) now or the deferred scheduler.
  function grantMapConsent(remember) {
    mapConsented = true;
    // The caller loads directly, so the idle timer and observer would only
    // duplicate the work.
    mapLoadScheduled = true;
    weatherMapWrap?.classList.remove("isGated");
    if (remember) {
      try { localStorage.setItem(MAP_CONSENT_KEY, "always"); } catch { /* private mode */ }
    }
  }

  document.getElementById("weatherMapLoadBtn")?.addEventListener("click", () => {
    grantMapConsent(!!document.getElementById("weatherMapRemember")?.checked);
    updateMap(true);
  });

  // Apply show/hide map preference
  if(weatherMapSection){
    weatherMapSection.style.display = cfg.weatherShowMap !== false ? "" : "none";
  }

  // Pre-select default map layer from config
  if(mapTypeSelect && cfg.weatherDefaultMapLayer){
    mapTypeSelect.value = cfg.weatherDefaultMapLayer;
  }

  const mapOverlayMap = {
    radar: "radar",
    wind: "wind",
    temp: "temp",
    clouds: "clouds",
    air: "air"
  };

  function setMapLoadingState(pending){
    if(!weatherMapWrap) return;
    weatherMapWrap.classList.toggle("isPending", !!pending);
  }

  // Reset, on the map itself once it has loaded. A tap inside Windy plants its
  // pointer and a pop-up we cannot reach or close (cross-origin, and on a
  // phone Windy offers no close button), so the way out is to load the map
  // afresh: same place, same layer, pop-up gone. Unlike the pin in the card
  // header it asks for no new GPS fix. Declared before updateMap, which shows
  // it and can run during start-up.
  //
  // There used to be distance rings over the map too (2026-10-18 to
  // 2026-12-01). Windy is cross-origin, so we could never see its pan or
  // zoom, and after any move the rings lied about the scale (#i5mzs).
  // Don't bring them back without a way to read the map's real view.
  const mapResetBtn = document.getElementById("weatherMapResetBtn");
  mapResetBtn?.addEventListener("click", () => updateMap(true));

  function updateMap(forceLoad = false) {
    if (!weatherMapFrame) return;
    if (!mapConsented) return;
    if(!forceLoad && !mapHasLoaded) return;
    // Skip the heavy Windy embed when the radar card is hidden via Settings.
    if(window.App?.isSectionHidden?.("weather","radar")) return;

    const mapType = mapTypeSelect?.value || cfg.weatherDefaultMapLayer || "radar";
    const overlay = mapOverlayMap[mapType] || "radar";

    // Get current coordinates from S.lastGeo (set during weather fetch) or default to US center
    const lat = S.lastGeo?.lat || 39.5;
    const lon = S.lastGeo?.lon || -98.35;
    // A GPS position is exact, so zoom to street-and-neighbourhood level with a
    // pin on it. A ZIP or city lookup only knows the town centre, so a pin
    // there would claim a precision we don't have: keep the wider view.
    // No location at all: US overview, no pin.
    const zoom = !S.lastGeo ? 4 : S.lastGeo.precise ? 10 : 8;
    const marker = S.lastGeo ? "true" : "";

    // Build Windy embed URL with the selected overlay
    const windyUrl = `https://embed.windy.com/embed2.html?lat=${lat}&lon=${lon}&detailLat=${lat}&detailLon=${lon}&width=650&height=450&zoom=${zoom}&level=surface&overlay=${overlay}&menu=&message=true&marker=${marker}&calendar=now&pressure=&type=map&location=coordinates&detail=&metricWind=default&metricTemp=default&radarRange=-1`;

    if(!forceLoad && weatherMapFrame.dataset.loadedSrc === windyUrl) return;

    weatherMapFrame.dataset.loadedSrc = windyUrl;
    setMapLoadingState(true);
    weatherMapFrame.src = windyUrl;
    mapHasLoaded = true;
    if(mapResetBtn) mapResetBtn.hidden = false;
  }

  weatherMapFrame?.addEventListener("load", () => setMapLoadingState(false));

  weatherMapFrame?.addEventListener("error", () => {
    setMapLoadingState(false);
  });

  // Recenter button: get a fresh GPS fix and reload the Windy iframe at
  // those coords. If GPS isn't available (denied / no support / timeout),
  // we still force-reload at the current S.lastGeo so the user's Windy pan
  // and zoom state resets to their saved location. We can't programmatically
  // pan/zoom inside the iframe — only reload it with a new URL.
  const mapRecenterBtn = document.getElementById("mapRecenterBtn");
  mapRecenterBtn?.addEventListener("click", async () => {
    if(!mapConsented) grantMapConsent(false);
    mapRecenterBtn.disabled = true;
    const originalLabel = mapRecenterBtn.textContent;
    mapRecenterBtn.textContent = "⌛";
    try {
      let lat, lon;
      if (typeof getCurrentPositionAsync === "function") {
        try {
          const pos = await getCurrentPositionAsync({ timeout: 8000 });
          lat = Number(pos?.coords?.latitude);
          lon = Number(pos?.coords?.longitude);
        } catch { /* permission denied, no fix, etc. — fall back below */ }
      }
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        S.lastGeo = { ...(S.lastGeo || {}), lat, lon, precise: true };
      }
      updateMap(true);
    } finally {
      mapRecenterBtn.textContent = originalLabel;
      mapRecenterBtn.disabled = false;
    }
  });

  function scheduleMapLoad(){
    if(!weatherMapFrame || mapLoadScheduled) return;
    if(!mapConsented) return;
    mapLoadScheduled = true;
    let triggered = false;

    const loadMapNow = () => {
      if(triggered) return;
      triggered = true;
      updateMap(true);
      if(mapObserver){
        mapObserver.disconnect();
        mapObserver = null;
      }
    };

    const idleTimer = window.setTimeout(loadMapNow, 1400);

    if(typeof window.requestIdleCallback === "function"){
      window.requestIdleCallback(() => {
        window.clearTimeout(idleTimer);
        loadMapNow();
      }, { timeout: 2200 });
    }

    if("IntersectionObserver" in window && weatherMapSection){
      mapObserver = new IntersectionObserver((entries) => {
        if(entries.some((entry) => entry.isIntersecting)){
          window.clearTimeout(idleTimer);
          loadMapNow();
        }
      }, { rootMargin: "180px 0px" });
      mapObserver.observe(weatherMapSection);
    }
  }

  if (mapTypeSelect) {
    mapTypeSelect.addEventListener("change", () => {
      // Picking a layer is an explicit request to see the map, so it lifts the
      // gate for this visit — but only the checkbox remembers the answer.
      if(!mapConsented) grantMapConsent(false);
      scheduleMapLoad();
      updateMap(true);
    });
  }

  Object.assign(S, { scheduleMapLoad, updateMap });
})();
