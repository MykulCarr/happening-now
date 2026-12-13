// News sources: the local station and topic catalogs (data/*.json), the
// nearest covered places, and the Local / State / National / International
// source picker (openSourcePicker; its screens are news-picker.js). Split out
// of common.js on 2026-12-09 and loaded after common-location.js, only on the
// pages that pick or show news sources (News, Settings, Today view).
(() => {
  "use strict";
  const App = window.App;
  if (!App) return;
  const { abbreviateState, expandStateName, saveConfig } = App;
  const geocodeZip = (...args) => App.geocodeZip(...args); // common-location.js

  // ──────────────────────────────────────────────────────────────────────
  // Local TV-station / paper RSS catalog (data/local-stations.json)
  // ──────────────────────────────────────────────────────────────────────
  // Readers want their actual TV station / newspaper. We bundle a curated
  // catalog and the picker surfaces it for whichever city the user is in.
  // State-level entries (`_state`) are also returned
  // for the regional scope.
  let localStationsCache = null;
  let localStationsPromise = null;

  async function loadLocalStations() {
    if (localStationsCache) return localStationsCache;
    if (localStationsPromise) return localStationsPromise;
    localStationsPromise = (async () => {
      try {
        const res = await fetch("/data/local-stations.json", { cache: "default" });
        if (!res.ok) throw new Error(`stations fetch failed: ${res.status}`);
        const data = await res.json();
        localStationsCache = (data && typeof data === "object") ? data : { states: {} };
      } catch (err) {
        console.warn("[stations] failed to load:", err?.message || err);
        localStationsCache = { states: {} };
      } finally {
        localStationsPromise = null;
      }
      return localStationsCache;
    })();
    return localStationsPromise;
  }

  // ── Topic sources ───────────────────────────────────────────────────────
  // data/topic-sources.json is the topical counterpart to local-stations.json:
  // where that one answers "what's near me", this answers "what's about
  // science". Users choose which topics appear as tabs, so nothing here shows
  // up until they opt in.
  let topicSourcesCache = null;
  let topicSourcesPromise = null;

  async function loadTopicSources() {
    if (topicSourcesCache) return topicSourcesCache;
    if (topicSourcesPromise) return topicSourcesPromise;
    topicSourcesPromise = (async () => {
      try {
        const res = await fetch("/data/topic-sources.json", { cache: "default" });
        if (!res.ok) throw new Error(`topics fetch failed: ${res.status}`);
        const data = await res.json();
        topicSourcesCache = (data && typeof data === "object") ? data : { topics: {} };
      } catch (err) {
        console.warn("[topics] failed to load:", err?.message || err);
        topicSourcesCache = { topics: {} };
      } finally {
        topicSourcesPromise = null;
      }
      return topicSourcesCache;
    })();
    return topicSourcesPromise;
  }

  // Every topic the repo ships, in file order, as { id, label, title, emoji, group }.
  // Settings renders the chooser from this, so adding a topic to the JSON is
  // all it takes for it to become selectable.
  async function getAllTopics() {
    const data = await loadTopicSources();
    return Object.entries(data?.topics || {}).map(([id, t]) => ({
      id,
      label: t.label || id.toUpperCase(),
      title: t.title || t.label || id,
      emoji: t.emoji || "",
      group: t.group || "",
      count: (t.entries || []).length,
    }));
  }

  // The topics this user turned on, in the order they saved them (Settings lets
  // them reorder; newly ticked topics append to the end). Unknown ids in saved
  // config are dropped, which keeps an old config working after a topic is
  // renamed or removed.
  async function getEnabledTopics() {
    const chosen = window.App?.cfg?.topics;
    if (!Array.isArray(chosen) || !chosen.length) return [];
    const byId = new Map((await getAllTopics()).map(t => [t.id, t]));
    return chosen.map(id => byId.get(id)).filter(Boolean);
  }

  async function getTopicEntries(id) {
    const data = await loadTopicSources();
    return data?.topics?.[id]?.entries || [];
  }

  // The outlets a category shows, in order: the reader's own list once they
  // have changed it (cfg.topicSources), otherwise our curated entries. `embed`
  // (render the feed's images, for comics) always comes from the curated
  // entry, never from saved settings, so a pasted feed can't turn it on.
  async function getTopicSources(id) {
    const entries = await getTopicEntries(id);
    const saved = window.App?.cfg?.topicSources?.[id];
    if (!Array.isArray(saved)) return entries.map((e) => ({ ...e, headlinesCount: 6 }));
    const embedded = new Set(entries.filter((e) => e.embed === true).map((e) => e.rss));
    return saved.map((s) => (embedded.has(s.rss) ? { ...s, embed: true } : s));
  }

  // True when `scope` names a topic rather than one of the four geographic
  // scopes. Callers use this to branch instead of hardcoding topic ids.
  async function isTopicScope(scope) {
    const data = await loadTopicSources();
    return Boolean(scope && data?.topics?.[scope]);
  }

  // True when the JSON has a city-level block for this geo with at least one
  // entry. Different from `getStationsForGeo(...).length > 0` because that
  // mixes in statewide entries; we want to know specifically whether we have
  // *hyperlocal* coverage, since statewide-only doesn't satisfy "near me".
  async function hasCitySources(geo) {
    if (!geo?.state || !geo?.city) return false;
    const data = await loadLocalStations();
    // abbreviateState normalizes "Michigan"/"US-MI"/"mi" → "MI" so we can
    // look up the JSON's two-letter keys regardless of how geo was stored.
    const state = data?.states?.[abbreviateState(geo.state).toUpperCase()];
    if (!state) return false;
    const cityBlock = state[String(geo.city).toLowerCase()];
    return entriesFromBlock(cityBlock).length > 0;
  }

  // Pulls the entry list out of a city/state block. The repo migrated from
  // plain arrays to { coords, entries: [...] }; both shapes are tolerated so a
  // contributor who omits coords doesn't break the picker (they just miss out
  // on the nearest-city fallback).
  function entriesFromBlock(block) {
    if (Array.isArray(block)) return block;
    if (block && Array.isArray(block.entries)) return block.entries;
    return [];
  }

  // Returns [{ name, rss, site, type }] suitable for direct rendering as
  // suggestion checkboxes in the picker. Lookup is case-insensitive on city.
  // For local scope, returns the city's entries plus the state's `_state`
  // entries (so a hyperlocal user still sees the statewide paper). For
  // regional, returns only the `_state` entries.
  async function getStationsForGeo(geo, scope) {
    if (!geo?.state) return [];
    const data = await loadLocalStations();
    // Normalize "Michigan"/"US-MI"/"mi" → "MI" so the JSON's two-letter
    // keys resolve regardless of how the caller stored the state.
    const stateKey = abbreviateState(geo.state).toUpperCase();
    const state = data?.states?.[stateKey];
    if (!state) return [];
    const out = [];
    if (scope === "local") {
      const cityKey = String(geo.city || "").toLowerCase();
      out.push(...entriesFromBlock(state[cityKey]));
    }
    out.push(...entriesFromBlock(state._state));
    // Dedupe by RSS URL in case a city entry duplicates a statewide one.
    const seen = new Set();
    return out.filter(s => {
      const k = String(s?.rss || "").toLowerCase();
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  // Great-circle distance in miles between two lat/lon points.
  function haversineMiles(lat1, lon1, lat2, lon2) {
    const toRad = d => d * Math.PI / 180;
    const R = 3958.7613; // mean Earth radius in miles
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2
      + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  // Returns the `limit` cities in the repo geographically closest to (lat, lon),
  // each as { state, city, displayCity, lat, lon, distanceMi }. Only cities with
  // coords participate; the synthetic `_state` block is excluded since picking
  // "the whole state of Texas" isn't a useful local fallback. Used by the
  // source picker to offer a fallback when the user's exact city isn't covered.
  async function getNearestCities(lat, lon, limit = 3) {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [];
    const data = await loadLocalStations();
    const states = data?.states;
    if (!states) return [];
    const candidates = [];
    for (const stateKey of Object.keys(states)) {
      const stateBlock = states[stateKey];
      if (!stateBlock || typeof stateBlock !== "object") continue;
      for (const innerKey of Object.keys(stateBlock)) {
        if (innerKey === "_state") continue;
        const block = stateBlock[innerKey];
        const coords = block && typeof block === "object" ? block.coords : null;
        if (!coords || !Number.isFinite(coords.lat) || !Number.isFinite(coords.lon)) continue;
        const entries = entriesFromBlock(block);
        if (!entries.length) continue;
        const distanceMi = haversineMiles(lat, lon, coords.lat, coords.lon);
        candidates.push({
          state: stateKey,
          city: innerKey,
          displayCity: innerKey.replace(/\b\w/g, c => c.toUpperCase()),
          lat: coords.lat,
          lon: coords.lon,
          distanceMi
        });
      }
    }
    candidates.sort((a, b) => a.distanceMi - b.distanceMi);
    return candidates.slice(0, Math.max(0, limit));
  }

  // Same idea as getNearestCities but ranges over statewide blocks. Used by
  // the regional picker fallback when the user's state isn't in the repo —
  // e.g., someone in Idaho gets offered Oregon / Washington / Utah.
  async function getNearestStates(lat, lon, limit = 3) {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [];
    const data = await loadLocalStations();
    const states = data?.states;
    if (!states) return [];
    const candidates = [];
    for (const stateKey of Object.keys(states)) {
      const stateBlock = states[stateKey];
      const stateNode = stateBlock?._state;
      const coords = stateNode && typeof stateNode === "object" ? stateNode.coords : null;
      if (!coords || !Number.isFinite(coords.lat) || !Number.isFinite(coords.lon)) continue;
      const entries = entriesFromBlock(stateNode);
      if (!entries.length) continue;
      candidates.push({
        state: stateKey,
        displayState: expandStateName ? (expandStateName(stateKey) || stateKey) : stateKey,
        lat: coords.lat,
        lon: coords.lon,
        distanceMi: haversineMiles(lat, lon, coords.lat, coords.lon)
      });
    }
    candidates.sort((a, b) => a.distanceMi - b.distanceMi);
    return candidates.slice(0, Math.max(0, limit));
  }

  // Where the Local / State picker looks. It also offered Reddit communities
  // for the place until Reddit ended its RSS feeds on 2026-11-13.
  async function resolvePickerGeo() {
    const liveCfg = App.cfg;
    // Honors GPS, saved device coords, OR ZIP — same resolver weather.js uses.
    let geo = null;
    try {
      if (typeof window.App?.resolvePreferredLocation === "function") {
        const loc = await window.App.resolvePreferredLocation({ cfg: liveCfg, autoDetect: false });
        if (loc && Number.isFinite(Number(loc.lat)) && Number.isFinite(Number(loc.lon))) {
          geo = { lat: Number(loc.lat), lon: Number(loc.lon), city: loc.city || "", state: loc.state || "" };
        }
      }
    } catch { }
    if (!geo) {
      const zip = liveCfg?.zipCode;
      if (zip && /^\d{5}$/.test(zip)) {
        try { geo = await geocodeZip(zip); } catch { }
      }
    }
    if (!geo) return null;
    // Normalize "Michigan"/"US-MI"/"mi" -> "MI" to match the JSON's keys.
    const stateAbbr = abbreviateState(geo.state).toUpperCase();
    return { ...geo, state: stateAbbr, fullState: expandStateName(stateAbbr) || stateAbbr };
  }

  // Local / State source picker. Replaced 2026-10-18: the old 500-line modal
  // here (checkbox lists, a Save button that replaced the whole list) became
  // the shared picker in assets/news-picker.js, which every scope now uses.
  // This keeps the old entry point, so news.js and settings.js are
  // unchanged, and owns the cfg side: one-tap add/remove that saves at once.
  //
  // `onSaved` runs on close if anything changed. Closing with nothing saved
  // counts as "use automatic picks" (the old Skip), so the news page doesn't
  // reopen the picker on every visit.
  const SCOPED_SOURCE_LIMIT = 8; // news.js shows the first 8 per scope
  function openSourcePicker(scope, onSaved) {
    if (scope !== "local" && scope !== "regional") return;
    if (!window.NewsPicker) return;
    const key = scope === "local" ? "localSources" : "regionalSources";
    const skipKey = scope === "local" ? "localSourcesSkipped" : "regionalSourcesSkipped";
    // Same feed arrives as .../feed and .../feed/ from different catalogues.
    const feedKey = (u) => String(u || "").trim().replace(/\/+$/, "").toLowerCase();
    const list = () => (Array.isArray(window.App.cfg?.[key]) ? window.App.cfg[key] : []);
    const write = (next, extra = {}) => saveConfig({ ...window.App.cfg, [key]: next, ...extra });
    let changed = false;

    function add(entry) {
      const cur = list();
      if (cur.some((s) => feedKey(s.rss) === feedKey(entry.rss))) return "";
      if (cur.length >= SCOPED_SOURCE_LIMIT) return `Up to ${SCOPED_SOURCE_LIMIT} sources show on the page. Remove one in Settings first.`;
      write([...cur, { name: entry.name, rss: entry.rss, site: entry.site || "", headlinesCount: 8 }], { [skipKey]: false });
      changed = true;
      return "";
    }

    window.NewsPicker.open({
      scope,
      isAdded: (rss) => list().some((s) => feedKey(s.rss) === feedKey(rss)),
      add,
      addMany: (entries) => entries.reduce((n, e) => n + (add(e) === "" && list().some((s) => feedKey(s.rss) === feedKey(e.rss)) ? 1 : 0), 0),
      remove: (rss) => { write(list().filter((s) => feedKey(s.rss) !== feedKey(rss))); changed = true; },
      addCustom: async (rss) => {
        let name = "Custom feed";
        try { name = new URL(rss).hostname.replace(/^www\./, ""); } catch {}
        return add({ name, rss, site: "" });
      },
      skip: () => { write(list(), { [skipKey]: true }); changed = true; },
      onClose: () => {
        if (!list().length && !window.App.cfg?.[skipKey]) { write([], { [skipKey]: true }); changed = true; }
        if (changed) { try { onSaved?.(); } catch { } }
      },
    });
  }

  Object.assign(App, {
    openSourcePicker,
    resolvePickerGeo,
    loadLocalStations,
    loadTopicSources,
    getAllTopics,
    getEnabledTopics,
    getTopicEntries,
    getTopicSources,
    isTopicScope,
    getStationsForGeo,
    getNearestCities,
    getNearestStates,
    hasCitySources
  });
})();
