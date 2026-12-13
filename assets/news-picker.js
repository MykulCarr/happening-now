/* The news source picker, for all four scopes.
 *
 * National / International browse data/news-sources.json. Local / State
 * browse the outlets we curate near the reader
 * (assets/news-picker-local.js finds them). Either way a reader can "peek"
 * at any source before adding it: its latest real headlines, fetched live
 * through the same /v1/rss/raw path the news page uses, plus numbers measured
 * from that fetch (stories in the last 24h, time since the last one).
 * Nothing about a source's activity is typed in by hand, so the peek can't
 * flatter a feed that has gone quiet — CNN's feed parses perfectly and
 * stopped updating in 2023.
 *
 * It never touches cfg itself. The caller passes callbacks:
 *   NewsPicker.open({ scope, isAdded(rss), add(entry) -> errorText,
 *                     remove(rss), addCustom(rss) -> Promise<errorText>,
 *                     returnFocus, onClose,
 *                     // Local / State only:
 *                     addMany(entries) -> count, skip(),
 *                     // A news category (Science, Sports...): scope is its id
 *                     topic: { title, emoji, entries } })
 * A category browses only its own curated, free-to-read list (#hgcjt).
 */
(function () {
  "use strict";

  const CATALOG_URL = "/data/news-sources.json";
  const PEEK_SHOWN = 5;
  const PEEK_SAMPLE = 30;          // fetched to measure volume; only PEEK_SHOWN are listed
  const QUIET_AFTER_H = 72;        // newest story older than this gets a "quiet" warning

  const BEAT_LABELS = {
    general: "Top stories", politics: "Politics", accountability: "Investigations",
    business: "Business", science: "Science", "human-interest": "Human interest", sports: "Sports"
  };
  const REGION_LABELS = {
    global: "Global", europe: "Europe", "middle-east": "Middle East", africa: "Africa",
    "asia-pacific": "Asia-Pacific", americas: "Americas"
  };
  // Local / State filter chips, by source kind.
  const GROUP_LABELS = { tv: "TV", paper: "Newspapers", community: "Community", radio: "Radio", search: "Search results" };
  const KIND_LABELS = {
    public: "Public or state-funded", nonprofit: "Nonprofit", commercial: "Commercial", wire: "Wire service",
    tv: "Local TV", paper: "Newspaper", community: "Community news", radio: "Radio", search: "Search result"
  };
  const TITLES = { national: "National sources", international: "International sources", local: "Local sources", regional: "State & regional sources" };

  let catalogPromise = null;
  const peekCache = new Map();     // rss -> Promise<items[]>, per page load

  const esc = (s) => window.App.escapeHtml(String(s ?? ""));

  function loadCatalog() {
    if (!catalogPromise) {
      catalogPromise = fetch(CATALOG_URL)
        .then((r) => { if (!r.ok) throw new Error(`catalog ${r.status}`); return r.json(); })
        .then((j) => j.sources || [])
        .catch((e) => { catalogPromise = null; throw e; });
    }
    return catalogPromise;
  }

  function ago(ms) {
    const m = Math.max(0, Math.round(ms / 60000));
    if (m < 60) return `${m}m ago`;
    const h = Math.round(m / 60);
    if (h < 48) return `${h}h ago`;
    return `${Math.round(h / 24)} days ago`;
  }

  function peekItems(rss) {
    if (!peekCache.has(rss)) {
      const p = window.App.fetchRssItems(rss, PEEK_SAMPLE, true).catch(() => null);
      peekCache.set(rss, p);
      p.then((items) => { if (!items) peekCache.delete(rss); }); // let a failure be retried
    }
    return peekCache.get(rss);
  }

  // The honest numbers line, computed from what was just fetched.
  function peekStats(items) {
    const now = Date.now();
    const times = items.map((i) => Date.parse(i.pubDate)).filter((t) => Number.isFinite(t) && t <= now + 3600e3);
    if (!times.length) return { text: "Stories carry no dates, so we can't say how recent they are.", quiet: false };
    const newest = Math.max(...times);
    const day = times.filter((t) => now - t < 86400e3).length;
    const dayText = day >= items.length && items.length >= PEEK_SAMPLE ? `${PEEK_SAMPLE}+` : String(day);
    const quiet = now - newest > QUIET_AFTER_H * 3600e3;
    return {
      quiet,
      text: quiet
        ? `Quiet lately: newest story is from ${ago(now - newest)}.`
        : `${dayText} ${day === 1 ? "story" : "stories"} in the last 24 hours · newest ${ago(now - newest)}`
    };
  }

  function renderPeek(el, items, site) {
    if (!items || !items.length) {
      el.innerHTML = `<p class="npPeekNote">Couldn't load this feed right now. It may be a temporary hiccup at the publisher.</p>`;
      return;
    }
    const stats = peekStats(items);
    const now = Date.now();
    el.innerHTML = `
      <p class="npPeekStats${stats.quiet ? " isQuiet" : ""}">${esc(stats.text)}</p>
      <ol class="npPeekList">${items.slice(0, PEEK_SHOWN).map((i) => {
        const t = Date.parse(i.pubDate);
        return `<li><a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.title)}</a>${Number.isFinite(t) ? `<span class="npPeekAge">${ago(now - t)}</span>` : ""}</li>`;
      }).join("")}</ol>
      ${site ? `<a class="npPeekSite" href="${esc(site)}" target="_blank" rel="noopener">Visit site ↗</a>` : ""}`;
  }

  function open(opts) {
    if (document.getElementById("npOverlay")) return;
    const topic = opts.topic || null;
    const scope = topic ? opts.scope : ["national", "international", "local", "regional"].includes(opts.scope) ? opts.scope : "national";
    const intl = scope === "international";
    const geoMode = scope === "local" || scope === "regional";

    const overlay = document.createElement("div");
    overlay.id = "npOverlay";
    overlay.className = "npOverlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "npTitle");
    overlay.innerHTML = `
      <div class="npSheet">
        <div class="npHead">
          <h2 id="npTitle" class="npTitle">${topic ? esc(`${topic.emoji || ""} ${topic.title} sources`.trim()) : TITLES[scope]}</h2>
          <button type="button" class="npClose" aria-label="Close">✕</button>
        </div>
        ${geoMode ? `
          <div class="npWhere"><span class="npWhereText">Finding your area…</span>
            <button type="button" class="btn npWhereBtn">Change</button></div>
          <div class="npQuick" hidden>
            <button type="button" class="btn primary npAddAll"></button>
            <button type="button" class="btn npSkip">Use automatic picks</button>
          </div>`
        : `<p class="npLead">${topic ? "Our checked list for this category. " : ""}Every source here is free to read, with no paywall. Tap one to peek at what it's publishing right now.</p>`}
        <input type="search" class="input npSearch" placeholder="${geoMode ? "Filter, or search a place" : "Search by name or subject"}" aria-label="Search sources">
        <div class="npChips" role="group" aria-label="Filter"></div>
        <div class="npStatus" aria-live="polite"></div>
        <div class="npList" role="list"><p class="npPeekNote">Loading sources…</p></div>
        <details class="npCustom">
          <summary>Add a feed by its RSS address</summary>
          <div class="npCustomRow">
            <input type="url" class="input npCustomInput" placeholder="https://example.com/feed.xml" aria-label="RSS feed address">
            <button type="button" class="btn npCustomPeek">Peek</button>
            <button type="button" class="btn primary npCustomAdd">Add</button>
          </div>
          <div class="npPeek npCustomPeekBody" hidden></div>
        </details>
      </div>`;
    document.body.appendChild(overlay);
    document.body.classList.add("npOpen");

    const $ = (sel) => overlay.querySelector(sel);
    const listEl = $(".npList"), chipsEl = $(".npChips"), searchEl = $(".npSearch"), statusEl = $(".npStatus");
    let sources = [];
    let nearby = [];
    let filter = "all";

    const status = (msg, isError) => {
      statusEl.textContent = msg || "";
      statusEl.classList.toggle("isError", !!isError);
    };

    function close() {
      overlay.remove();
      document.body.classList.remove("npOpen");
      opts.returnFocus?.focus?.();
      try { opts.onClose?.(); } catch {}
    }
    $(".npClose").addEventListener("click", close);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
    overlay.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });

    // What a chip filters on: region (international), beat (national), kind (local/state).
    const tagsOf = (s) => (geoMode ? [s.kind] : intl ? s.regions : s.beats) || [];
    const chipLabels = topic ? {} : geoMode ? GROUP_LABELS : intl ? REGION_LABELS : BEAT_LABELS;

    function matches(src) {
      if (filter !== "all" && !tagsOf(src).includes(filter)) return false;
      const q = searchEl.value.trim().toLowerCase();
      if (!q || src.kind === "search") return true;   // search results already match their query
      const tags = [...(src.beats || []).map((b) => BEAT_LABELS[b]), ...(src.regions || []).map((r) => REGION_LABELS[r])];
      return [src.name, src.blurb, KIND_LABELS[src.kind], ...tags].join(" ").toLowerCase().includes(q);
    }

    function renderChips() {
      if (topic) return;  // one short list, nothing to filter by
      const present = Object.keys(chipLabels).filter((k) => sources.some((s) => tagsOf(s).includes(k)));
      chipsEl.innerHTML = ["all", ...present].map((k) =>
        `<button type="button" class="npChip${k === filter ? " active" : ""}" data-k="${k}" aria-pressed="${k === filter}">${k === "all" ? "All" : esc(chipLabels[k])}</button>`
      ).join("");
    }
    chipsEl.addEventListener("click", (e) => {
      const b = e.target.closest(".npChip");
      if (!b) return;
      filter = b.dataset.k;
      renderChips();
      renderList();
    });
    searchEl.addEventListener("input", () => renderList());

    function addButtonState(btn, src) {
      const added = opts.isAdded(src.rss);
      btn.textContent = added ? "✓ Added" : "+ Add";
      btn.classList.toggle("isAdded", added);
      btn.setAttribute("aria-pressed", String(added));
      btn.setAttribute("aria-label", `${added ? "Remove" : "Add"} ${src.name}`);
    }

    function card(src) {
      const el = document.createElement("div");
      el.className = "npCard";
      el.setAttribute("role", "listitem");
      const where = intl ? (src.regions || []).map((r) => REGION_LABELS[r]).join(", ") : (src.where || "");
      el.innerHTML = `
        <div class="npCardRow">
          <button type="button" class="npCardMain" aria-expanded="false">
            <img class="npIcon" alt="" loading="lazy" src="${esc(window.App.faviconUrl(src.site || src.rss, 32))}">
            <span class="npCardText">
              <span class="npName">${esc(src.name)}${src.default ? `<span class="npBadge">Starter</span>` : ""}${src.suggested ? `<span class="npBadge">Suggested</span>` : ""}</span>
              ${src.blurb ? `<span class="npBlurb">${esc(src.blurb)}</span>` : ""}
              <span class="npMeta">${[KIND_LABELS[src.kind], where].filter(Boolean).map((t) => `${esc(t)} · `).join("")}<span class="npPeekHint">Peek ▾</span></span>
            </span>
          </button>
          <button type="button" class="btn npAdd"></button>
        </div>
        <div class="npPeek" hidden></div>`;
      const addBtn = el.querySelector(".npAdd");
      addButtonState(addBtn, src);
      addBtn.addEventListener("click", () => {
        if (opts.isAdded(src.rss)) { opts.remove(src.rss); status(`Removed ${src.name}.`); }
        else {
          const err = opts.add(src);
          status(err || `Added ${src.name}.`, !!err);
        }
        addButtonState(addBtn, src);
        updateQuick();
      });
      const main = el.querySelector(".npCardMain");
      const peekEl = el.querySelector(".npPeek");
      main.addEventListener("click", async () => {
        const opening = peekEl.hidden;
        peekEl.hidden = !opening;
        main.setAttribute("aria-expanded", String(opening));
        el.querySelector(".npPeekHint").textContent = opening ? "Hide ▴" : "Peek ▾";
        if (!opening || peekEl.dataset.loaded) return;
        peekEl.innerHTML = `<p class="npPeekNote">Fetching the latest from ${esc(src.name)}…</p>`;
        const items = await peekItems(src.rss);
        if (items) peekEl.dataset.loaded = "1";
        renderPeek(peekEl, items, src.site);
      });
      return el;
    }

    function renderList() {
      const shown = sources.filter(matches);
      listEl.innerHTML = "";
      for (const src of shown) listEl.appendChild(card(src));
      // Local / State: offer the nearest places we cover when we don't cover theirs.
      if (geoMode && nearby.length && filter === "all") {
        const box = document.createElement("div");
        box.className = "npNearby";
        box.innerHTML = `<p class="npPeekNote">${scope === "local" ? "Nearest cities we cover:" : "Nearest states we cover:"}</p>`;
        for (const n of nearby) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "btn npNearbyBtn";
          b.textContent = `${n.label} · ${Math.round(n.distanceMi)} mi`;
          b.addEventListener("click", () => loadGeo(n.geo));
          box.appendChild(b);
        }
        listEl.appendChild(box);
      }
      // Local / State: a typed place can search beyond this list.
      const q = searchEl.value.trim();
      if (geoMode && q.length >= 3 && window.App.searchSources) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn npSearchMore";
        b.textContent = `Search places for “${q}”`;
        b.addEventListener("click", () => runSearch(q));
        listEl.appendChild(b);
      }
      if (!listEl.children.length) {
        listEl.innerHTML = `<p class="npPeekNote">Nothing matches. Try another word, or add a feed by its address below.</p>`;
      }
    }

    // ── Local / State ──
    function updateQuick() {
      if (!geoMode) return;
      const todo = sources.filter((s) => s.suggested && !opts.isAdded(s.rss));
      $(".npQuick").hidden = !sources.length;
      const addAll = $(".npAddAll");
      addAll.hidden = !todo.length;
      addAll.textContent = `Add all suggested (${todo.length})`;
    }

    async function loadGeo(geoOverride) {
      listEl.innerHTML = `<p class="npPeekNote">Loading sources…</p>`;
      const res = await window.NewsPickerLocal.load(scope, geoOverride).catch(() => null);
      if (!res) { listEl.innerHTML = `<p class="npPeekNote">Couldn't load sources. You can still add a feed by its address below.</p>`; return; }
      if (!res.geo) {
        $(".npWhereText").textContent = scope === "local" ? "We need your area to find local sources." : "We need your state.";
        $(".npWhereBtn").textContent = "📍 Set location";
        sources = []; nearby = [];
        listEl.innerHTML = "";
        updateQuick();
        return;
      }
      $(".npWhereText").innerHTML = res.whereHtml;
      $(".npWhereBtn").textContent = "Change";
      sources = res.sources;
      nearby = res.nearby;
      filter = "all";
      renderChips();
      renderList();
      updateQuick();
    }

    async function runSearch(q) {
      status(`Searching for “${q}”…`);
      try {
        const groups = await window.App.searchSources(q);
        const found = groups.flatMap((g) => g.items.map((it) => ({
          name: it.name, rss: it.rss, site: it.site || "",
          kind: "search", blurb: it.detail || "", where: g.label,
        })));
        sources = [...found, ...sources.filter((s) => s.kind !== "search" && !found.some((f) => f.rss === s.rss))];
        filter = found.length ? "search" : "all";
        searchEl.value = "";
        renderChips();
        renderList();
        status(found.length ? `${found.length} result${found.length === 1 ? "" : "s"} for “${q}”.` : `Nothing found for “${q}”.`, !found.length);
      } catch {
        status("Search failed. Try again in a moment.", true);
      }
    }

    if (geoMode) {
      $(".npWhereBtn").addEventListener("click", () => {
        window.App.openLocationPicker?.({ onApply: () => loadGeo() });
      });
      $(".npAddAll").addEventListener("click", () => {
        const todo = sources.filter((s) => s.suggested && !opts.isAdded(s.rss));
        const n = opts.addMany(todo);
        status(!n ? "No room left: the page shows up to 8 here. Remove one first."
          : n < todo.length ? `Added ${n}. The page shows up to 8 here, so ${todo.length - n} didn't fit.`
          : `Added ${n} source${n === 1 ? "" : "s"}.`, !n);
        renderList();
        updateQuick();
      });
      $(".npSkip").addEventListener("click", () => { opts.skip(); close(); });
    }

    // Custom feed: the same peek, then Add.
    const customInput = $(".npCustomInput"), customPeek = $(".npCustomPeekBody");
    const customUrl = () => {
      try {
        const u = new URL(customInput.value.trim());
        return /^https?:$/.test(u.protocol) ? u.href : "";
      } catch { return ""; }
    };
    $(".npCustomPeek").addEventListener("click", async () => {
      const url = customUrl();
      if (!url) { status("That doesn't look like a web address.", true); return; }
      customPeek.hidden = false;
      customPeek.innerHTML = `<p class="npPeekNote">Fetching…</p>`;
      renderPeek(customPeek, await peekItems(url), "");
    });
    $(".npCustomAdd").addEventListener("click", async () => {
      const url = customUrl();
      if (!url) { status("That doesn't look like a web address.", true); return; }
      status("Checking the feed…");
      const items = await peekItems(url);
      if (!items || !items.length) { status("Couldn't read any stories from that address, so it wasn't added.", true); return; }
      const err = await opts.addCustom(url);
      status(err || "Added.", !!err);
      if (!err) { customInput.value = ""; customPeek.hidden = true; }
    });

    if (geoMode) {
      loadGeo();
    } else if (topic) {
      sources = topic.entries || [];
      renderList();
    } else {
      loadCatalog().then((all) => {
        sources = all.filter((s) => s.scope === scope);
        renderChips();
        renderList();
      }).catch(() => {
        listEl.innerHTML = `<p class="npPeekNote">Couldn't load the source list. You can still add a feed by its address below.</p>`;
      });
    }
    searchEl.focus();
  }

  window.NewsPicker = { open };
})();
