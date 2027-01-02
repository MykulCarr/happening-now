(() => {
  "use strict";

  const { cfg, loadConfig, saveConfig, geocodeZip, fetchCurrentWeather, wmoDesc, getWeatherIcon, formatTime, formatDate, getTimezoneLabel, TIMEZONES, escapeHtml, applyThemeDensity } = window.App;

  // Apply theme, density, and font size on page load
  applyThemeDensity(cfg);

  let weatherData = null;
  let timeInterval = null;
  let weatherInterval = null;

  // Persist the last successful topbar weather snapshot so a slow / failed
  // fetch on the next page load doesn't fall back to "--°". As long as the
  // saved data is fresh enough and matches the user's current ZIP, render
  // it immediately on load while the live fetch happens in the background.
  const TOPBAR_WX_KEY = "hn_topbar_weather_v1";
  const TOPBAR_WX_MAX_AGE_MS = 6 * 60 * 60 * 1000; // 6 hours

  function loadPersistedWeather(currentZip){
    try {
      const raw = localStorage.getItem(TOPBAR_WX_KEY);
      if(!raw) return null;
      const obj = JSON.parse(raw);
      if(!obj?.data || typeof obj.savedAt !== "number") return null;
      if(Date.now() - obj.savedAt > TOPBAR_WX_MAX_AGE_MS) return null;
      if(currentZip && obj.zip && obj.zip !== currentZip) return null;
      return obj;
    } catch { return null; }
  }

  function persistWeather(zip, data){
    try {
      // Merge new fields into the previous same-ZIP snapshot instead of
      // replacing it wholesale. The current + daily fetches happen
      // sequentially; if the second one fails (transient 5xx, network
      // blip, or an outage like Open-Meteo's /v1/forecast going down),
      // a flat replace would blow away the previously-good fields and
      // leave the topbar showing partial data (e.g. temp present but
      // high/low "--°/--°") for the lifetime of the cache.
      let prev = null;
      try {
        const raw = localStorage.getItem(TOPBAR_WX_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        if(parsed?.zip === zip && parsed?.data && typeof parsed.data === "object"){
          prev = parsed.data;
        }
      } catch {}
      const merged = { ...(prev || {}) };
      for(const [k, v] of Object.entries(data || {})){
        if(v !== undefined && v !== null) merged[k] = v;
      }
      localStorage.setItem(TOPBAR_WX_KEY, JSON.stringify({ zip, data: merged, savedAt: Date.now() }));
    } catch {}
  }

  function createTopbarWidgets(){

    // Time display for topbar header (time + date inline)
    const timeDisplay = document.createElement("div");
    timeDisplay.className = "hn-time-display";
    timeDisplay.id = "timeDisplay";
    timeDisplay.innerHTML = `
      <div class="time-value" id="timeDisplayValue">--:-- --</div>
      <div class="time-date" id="timeDisplayDate">--</div>
    `;
    timeDisplay.setAttribute("aria-label", "Current time and date");

    // Weather widget
    const weatherWidget = document.createElement("div");
    weatherWidget.className = "infoBarWidget weatherWidget";
    weatherWidget.id = "weatherWidget";
    weatherWidget.innerHTML = `
      <div class="weatherWidgetIcon" aria-hidden="true">🌤️</div>
      <div class="weatherWidgetContent">
        <div class="weatherWidgetTemp">--°</div>
        <div class="weatherWidgetRange"><span class="weatherLo">--</span>°/<span class="weatherHi">--</span>°</div>
        <div class="weatherWidgetLocation"></div>
      </div>
      <div class="weatherWidgetDetails">
        <div class="weatherDetail">
          <span class="weatherDetailLabel">Feels</span>
          <span class="weatherDetailValue weatherFeels">--°</span>
        </div>
        <div class="weatherDetail">
          <span class="weatherDetailLabel">Wind</span>
          <span class="weatherDetailValue weatherWind">-- <span class="windArrow">↑</span></span>
        </div>
        <div class="weatherDetail humiditySection">
          <span class="weatherDetailLabel">Humidity</span>
          <div class="humidityBar">
            <div class="humidityFill"></div>
          </div>
        </div>
        <div class="weatherDetail precipSection">
          <span class="weatherDetailLabel">Precip</span>
          <div class="precipBar">
            <div class="precipFill"></div>
          </div>
        </div>
      </div>
    `;
    // No aria-label — accessible name comes from visible text inside
    // (.weatherWidgetTemp, .weatherWidgetRange, .weatherDetail*) so axe's
    // label-content-name-mismatch rule passes regardless of weather state.
    weatherWidget.addEventListener("click", () => {
      window.location.href = "/weather";
    });
    weatherWidget.setAttribute("role", "button");
    weatherWidget.setAttribute("tabindex", "0");
    weatherWidget.addEventListener("keydown", (e) => {
      if(e.key === "Enter" || e.key === " "){
        e.preventDefault();
        window.location.href = "/weather";
      }
    });

    // Search area
    const searchWrap = document.createElement('div');
    searchWrap.className = 'hn-inlineSearch';
    searchWrap.innerHTML = `
      <form id="hnSearchForm" class="hn-search" action="#" role="search">
        <input id="hnSearchInput" class="searchBar" type="search" placeholder="Search DuckDuckGo…" aria-label="Search" />
      </form>
    `;

    return { timeDisplay, weatherWidget, searchWrap };
  }

  async function loadWeather(){
    // Always read fresh config so location changes are picked up immediately
    const liveCfg = window.App?.cfg || loadConfig();
    const hasDevice = liveCfg.useDeviceLocation
      && Number.isFinite(Number(liveCfg.deviceLat))
      && Number.isFinite(Number(liveCfg.deviceLon));
    const hasOverride = !!window.App?.getActiveLocationOverride?.();
    const savedZip = /^\d{5}$/.test(liveCfg.zipCode || "") ? liveCfg.zipCode : "";
    // No location anywhere yet: show the default place (App.WEATHER_DEFAULT_ZIP)
    // rather than an empty widget. Its town name is shown, so it reads as a place.
    const zip = savedZip || (hasDevice || hasOverride ? "" : (window.App?.WEATHER_DEFAULT_ZIP || ""));

    // Render last-known weather immediately so the widget never starts at "--°"
    // on a slow/failed fetch. Only do this if the persisted ZIP still matches
    // (so a ZIP change doesn't briefly show old-location weather).
    const persisted = loadPersistedWeather(zip);
    if(persisted?.data){
      updateWeatherDisplay(persisted.data);
    }

    try{
      if(!zip || !/^\d{5}$/.test(zip)){
        if(!persisted) updateWeatherDisplay({});
        return;
      }

      let geo;
      try {
        geo = await geocodeZip(zip);
      } catch(e) {
        console.error("Failed to geocode ZIP:", e);
        // Keep persisted data on screen rather than flashing to error.
        if(!persisted) updateWeatherDisplay(true);
        return;
      }

      // Fetch both current and daily weather data
      const weatherData = {};
      try {
        const current = await fetchCurrentWeather(geo.lat, geo.lon);
        Object.assign(weatherData, current);
        if(current) window.App.setSky?.(current.code, current.isDay);
      } catch(e) {
        console.error("Error fetching current weather:", e);
      }

      // Fetch daily high/low
      try {
        const dailyUrl = `https://api.open-meteo.com/v1/forecast?latitude=${geo.lat}&longitude=${geo.lon}&daily=temperature_2m_max,temperature_2m_min&temperature_unit=fahrenheit`;
        const dailyRes = await fetch(dailyUrl, { cache: "no-store" });
        if(dailyRes.ok) {
          const dailyData = await dailyRes.json();
          weatherData.dailyHi = (dailyData.daily?.temperature_2m_max || [])[0];
          weatherData.dailyLo = (dailyData.daily?.temperature_2m_min || [])[0];
        }
      } catch(e) {
        console.error("Error fetching daily weather:", e);
      }

      if(weatherData.temp !== undefined){
        Object.assign(weatherData, { location: `${geo.city}, ${geo.state}` });
        updateWeatherDisplay(weatherData);
        persistWeather(zip, weatherData);

        // If the center search exists in the infoBar, wire its form
        const searchForm = document.getElementById('hnSearchForm');
        const searchInput = document.getElementById('hnSearchInput');
        if(searchForm && searchInput){
          searchForm.addEventListener('submit', (ev) => {
            ev.preventDefault();
            const q = searchInput.value.trim();
            if(!q) return;
            const url = `https://duckduckgo.com/?q=${encodeURIComponent(q)}`;
            window.open(url, '_blank', 'noopener,noreferrer');
          });
        }
      }else{
        // Live fetch produced nothing usable. Keep the persisted snapshot
        // visible if we have one; only fall back to "--°" otherwise.
        if(!persisted) updateWeatherDisplay({});
      }
    }catch(error){
      console.error("Failed to load weather:", error);
      if(!persisted) updateWeatherDisplay(true);
    }
  }

  function updateWeatherDisplay(data=null){
    const widget = document.getElementById("weatherWidget");
    if(!widget) return;

    // "No location" sentinel: show a clear "Set location" prompt instead of
    // placeholder "--°" so the user knows there's an action to take. The
    // widget's existing click handler still navigates to weather.html where
    // the "Set My Location" button awaits.
    if(data === "no-location"){
      const iconEl = widget.querySelector(".weatherWidgetIcon");
      const tempEl = widget.querySelector(".weatherWidgetTemp");
      const rangeEl = widget.querySelector(".weatherWidgetRange");
      const feelsEl = widget.querySelector(".weatherFeels");
      const windEl = widget.querySelector(".weatherWind");
      const locEl = widget.querySelector(".weatherWidgetLocation");
      if(iconEl) iconEl.textContent = "📍";
      if(tempEl) tempEl.textContent = "Set location";
      if(feelsEl) feelsEl.textContent = "—";
      if(windEl) windEl.textContent = "—";
      if(locEl) locEl.textContent = "";
      const humidityFill = widget.querySelector(".humidityFill");
      if(humidityFill) humidityFill.style.width = "0%";
      const precipFill = widget.querySelector(".precipFill");
      if(precipFill) precipFill.style.width = "0%";
      widget.classList.add("isNoLocation");
      return;
    }
    widget.classList.remove("isNoLocation");

    // If data is true (error flag) or falsy, show error state
    if(!data || data === true){
      widget.querySelector(".weatherWidgetIcon").textContent = "⚠️";
      widget.querySelector(".weatherWidgetTemp").textContent = "--°";
      widget.querySelector(".weatherWidgetRange").textContent = "--°/--°";
      widget.querySelector(".weatherFeels").textContent = "--°";
      widget.querySelector(".weatherWind").textContent = "--";
      const locEl = widget.querySelector(".weatherWidgetLocation");
      if(locEl) locEl.textContent = "";
      const humidityFill = widget.querySelector(".humidityFill");
      if(humidityFill) humidityFill.style.width = "0%";
      const precipFill = widget.querySelector(".precipFill");
      if(precipFill) precipFill.style.width = "0%";
      return;
    }

    weatherData = data;
    const icon = getWeatherIcon(weatherData.code);
    const temp = weatherData.temp != null ? `${Math.round(weatherData.temp)}°` : "--°";
    const hi = weatherData.dailyHi != null ? `${Math.round(weatherData.dailyHi)}` : "--";
    const lo = weatherData.dailyLo != null ? `${Math.round(weatherData.dailyLo)}` : "--";
    const feels = weatherData.feels != null ? `${Math.round(weatherData.feels)}°` : "--°";
    const wind = weatherData.wind != null ? `${Math.round(weatherData.wind)}` : "--";
    const windGust = weatherData.windGust != null ? ` (${Math.round(weatherData.windGust)})` : "";
    const humidity = weatherData.humidity != null ? `${weatherData.humidity}%` : "--";

    widget.querySelector(".weatherWidgetIcon").textContent = icon;
    widget.querySelector(".weatherWidgetTemp").textContent = temp;
    widget.querySelector(".weatherLo").textContent = lo;
    widget.querySelector(".weatherHi").textContent = hi;
    // loadWeather attaches `location` ("City, ST") to the data when a fresh
    // fetch succeeds. Persisted snapshots also carry it forward via persistWeather.
    const locEl = widget.querySelector(".weatherWidgetLocation");
    if(locEl) locEl.textContent = weatherData.location || "";
    
    // Precipitation
    const precip = weatherData.precip != null ? `${Math.round(weatherData.precip * 100)}%` : "0%";
    const precipFill = widget.querySelector(".precipFill");
    if(precipFill){
      precipFill.style.width = `${Math.min(100, weatherData.precip * 100 || 0)}%`;
    }
    
    // Details
    widget.querySelector(".weatherFeels").textContent = feels;
    widget.querySelector(".weatherWind").textContent = wind + windGust;
    
    // Humidity bar fill
    const humidityFill = widget.querySelector(".humidityFill");
    if(humidityFill){
      humidityFill.style.width = `${Math.min(100, weatherData.humidity || 0)}%`;
    }
    
    // Wind direction arrow
    const windArrow = widget.querySelector(".windArrow");
    if(windArrow && weatherData.windDirection != null){
      windArrow.style.transform = `rotate(${weatherData.windDirection}deg)`;
    }
    
    // Color code based on temperature
    let tempClass = "tempCold";
    if(weatherData.temp != null){
      if(weatherData.temp > 85) tempClass = "tempHot";
      else if(weatherData.temp > 70) tempClass = "tempWarm";
      else if(weatherData.temp > 50) tempClass = "tempMild";
    }
    widget.className = `infoBarWidget weatherWidget ${tempClass}`;
    // No aria-label — see createTopbarWidgets; visible text is the name.
  }

  function updateTime(){
    const timeVal = document.getElementById("timeDisplayValue");
    const dateVal = document.getElementById("timeDisplayDate");
    
    if(!timeVal || !dateVal) return;

    const timeSelect = document.getElementById("timezoneSelect");
    const selectedTimezone = timeSelect?.value || cfg.timezone;
    const now = new Date();

    const timeStr = formatTime(now, selectedTimezone);
    const dateStr = formatDate(now, selectedTimezone);

    // The seconds get their own span so narrow desktop widths can hide
    // them (topbar.css, .time-sec) instead of hiding the whole clock.
    const m = timeStr.match(/^(.*\d)(:\d\d)(\D*)$/);
    if(m){
      timeVal.replaceChildren(m[1], Object.assign(document.createElement("span"), { className: "time-sec", textContent: m[2] }), m[3]);
    }else{
      timeVal.textContent = timeStr;
    }
    dateVal.textContent = dateStr;
  }

  function updateNewsStats(stats){
    // Target the news page status line (statusLine)
    const statusEl = document.getElementById("statusLine");
    if(statusEl && stats){
      statusEl.textContent = stats;
    }
  }

  function init(){
    const { timeDisplay, weatherWidget, searchWrap } = createTopbarWidgets();
    const timeSection = document.getElementById('hnTimeSection');
    const searchHost = document.getElementById('hnSearchHost');
    const weatherHost = document.getElementById('hnWeatherHost');

    if(timeSection) timeSection.appendChild(timeDisplay);
    if(searchHost) searchHost.appendChild(searchWrap);
    if(weatherHost) weatherHost.appendChild(weatherWidget);

    // Load weather
    loadWeather();
    // Wire search form immediately so it's available even if loadWeather is slow
    const searchFormInit = document.getElementById('hnSearchForm');
    const searchInputInit = document.getElementById('hnSearchInput');
    if(searchFormInit && searchInputInit){
      searchFormInit.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const q = searchInputInit.value.trim();
        if(!q) return;
        const url = `https://duckduckgo.com/?q=${encodeURIComponent(q)}`;
        window.open(url, '_blank', 'noopener,noreferrer');
      });
    }
    
    // Both timers below rest while the page is hidden.
    // A plain timer if this browser still holds a common.js from before
    // everyWhileVisible existed (assets may be cached for an hour; 2026-12-09
    // that mismatch blanked the Weather page's forecasts).
    const every = window.App.everyWhileVisible || ((fn, ms) => { const id = setInterval(fn, ms); return () => clearInterval(id); });

    // Update time immediately and then every second
    updateTime();
    timeInterval = every(updateTime, 1000);

    // Refresh weather every 5 minutes
    weatherInterval = every(loadWeather, 5 * 60 * 1000);

    // No timezone dropdown: city display is updated after geocode in loadWeather
  }

  // Cleanup on page unload
  window.addEventListener("beforeunload", () => {
    if(timeInterval) timeInterval();
    if(weatherInterval) weatherInterval();
  });

  // Export function to update stats from news.js
  window.updateNewsStats = updateNewsStats;

  // Expose weather refresh so other pages can trigger a topbar update after a location change
  window.refreshTopbarWeather = loadWeather;

  // Initialize when DOM is ready
  if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", init);
  }else{
    init();
  }
})();
