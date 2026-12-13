/* /admin: a side menu of summary tiles; tapping one opens its view beside it
 * (on a phone the menu and the view are separate screens). Rows in a detail view are one line each and expand on
 * tap. The open view lives in the URL hash (#status, #plan, #kit, #reports, #pulse, #cloudflare, #sweep, #examples) so
 * refresh and Back keep your place. Read-only. Status and Examples are
 * in admin-status.js.
 *
 * Data comes from /v1/admin/summary, which needs a Cloudflare Access login.
 * Same-origin only: on localhost there is no Access session, so this page
 * only works on thegnus.net.
 */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => window.App.escapeHtml(String(s ?? ""));
  const VIEWS = { status: "Status · right now", examples: "What readers see when something goes wrong", feeds: "Feeds and the market board", upkeep: "Upkeep · renewals, checks, the move", whatsnew: "What's new on About", pictures: "Page pictures · what shows when", plan: "Marketing plan", kit: "Sharing kit", reports: "Reader reports · last 30 days", pulse: "Is it useful? · last 30 days", cloudflare: "Cloudflare analytics", sweep: "Feed sweep" };
  let data = null;
  let names = null;          // rss URL -> source name, from the three catalogs
  let reasonFilter = "all";
  let showMarked = false;

  async function loadNames() {
    if (names) return;
    names = new Map();
    const get = (p) => fetch(p).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [news, topics, local] = await Promise.all([get("/data/news-sources.json"), get("/data/topic-sources.json"), get("/data/local-stations.json")]);
    for (const s of news?.sources || []) names.set(s.rss, s.name);
    for (const t of Object.values(topics?.topics || {})) for (const e of t.entries || []) names.set(e.rss, e.name);
    for (const st of Object.values(local?.states || {})) for (const n of Object.values(st)) for (const e of n.entries || []) names.set(e.rss, e.name);
  }
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };
  const nameOf = (rss) => names?.get(rss) || host(rss);
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

  // ── tiles ──
  function renderTiles() {
    const r = data?.reports, p = data?.pulse, s = data?.sweep;
    $("tReports").textContent = r ? r.total : "!";
    const open = r ? r.rows.filter((x) => { const m = data.handled?.[`${x.feed}\n${x.reason}`]; return !m || x.last > m.day; }) : [];
    $("tReportsSub").textContent = !r ? "couldn't read" : !r.rows.length ? "none" : open.length ? `${open.length} open · top: ${open[0].label.toLowerCase()}` : "all dealt with";
    $("tPulse").textContent = !p ? "!" : p.total ? `${Math.round((p.useful.yes / p.total) * 100)}%` : "–";
    $("tPulseSub").textContent = !p ? "couldn't read" : p.total ? plural(p.total, "answer") : "no answers";
    $("tSweep").textContent = s ? (s.phase === "verify" ? `${s.cursor}/${s.pending}` : String(s.cursor)) : "–";
    $("tSweepSub").textContent = !s ? "not started" : s.phase === "verify" ? "verifying" : `${plural(s.pending, "suspect")}`;
  }

  // ── detail views ──
  // One expandable row: a summary line, and a body revealed on tap.
  const row = (summary, body) => `
    <details class="adRow">
      <summary>${summary}</summary>
      <div class="adRowBody">${body}</div>
    </details>`;
  const links = (urls) => urls.map((a) => `<a class="adLink" href="${esc(a)}" target="_blank" rel="noopener">${esc(a)}</a>`).join("");

  function viewReports() {
    const r = data?.reports;
    if (!r) return `<p class="hint adBad">Couldn't read reports.</p>`;
    if (!r.rows.length) return `<p class="hint">No reports in the last 30 days.</p>`;
    const reasons = [...new Map(r.rows.map((x) => [x.reason, x.label])).entries()];
    const chips = `<div class="adChips">${[["all", "All"], ...reasons].map(([k, l]) =>
      `<button type="button" class="npChip${k === reasonFilter ? " active" : ""}" data-reason="${esc(k)}">${esc(l)}</button>`).join("")}</div>`;
    // Marked on this page (admin round 5): handled, or asked to drop. A mark
    // stands until a report newer than it arrives.
    const mark = (x) => { const m = data.handled?.[`${x.feed}\n${x.reason}`]; return m && !(x.last > m.day) ? m : null; };
    const fresh = (x) => !!data.handled?.[`${x.feed}\n${x.reason}`] && !mark(x);
    const inReason = r.rows.filter((x) => reasonFilter === "all" || x.reason === reasonFilter);
    const shown = inReason.filter((x) => showMarked || !mark(x));
    const marked = inReason.length - inReason.filter((x) => !mark(x)).length;
    const btn = (i, act, label) => `<button type="button" class="adKitSet" data-rmark="${act}" data-i="${i}">${label}</button>`;
    return `${chips}
      ${r.capped.length ? `<p class="hint adBad">Daily cap hit on ${esc(r.capped.join(", "))}: some reports were dropped.</p>` : ""}
      ${marked ? `<p class="adSmall"><button type="button" class="adKitSet" data-rmark="toggle">${showMarked ? "Hide" : "Show"} ${marked} you've dealt with</button></p>` : ""}
      ${shown.length ? "" : `<p class="hint">Nothing open. Everything here has been dealt with.</p>`}
      <div class="adList">${shown.map((x) => { const i = r.rows.indexOf(x), m = mark(x); return row(
        `<span class="adCount">${x.n}×</span><span class="adName">${esc(nameOf(x.feed))}</span><span class="adTag">${esc(x.label)}</span>${m ? `<span class="adTag">${m.action === "drop" ? "to drop" : "handled"}</span>` : fresh(x) ? `<span class="adTag adBad">new since</span>` : ""}`,
        `<p class="adSmall">Example${x.articles.length === 1 ? "" : "s"}:</p>${links(x.articles)}
         <p class="adSmall">Feed:</p>${links([x.feed])}
         <div class="adKitSets" style="margin-top:8px">${m ? btn(i, "", "Undo") : `${btn(i, "handled", "Mark handled")}${btn(i, "drop", "Ask to drop this source")}`}</div>
         ${m?.action === "drop" ? `<p class="adSmall">Waiting for a session to take it out of the catalog; the Projects Dashboard's daily check flags it until then.</p>` : ""}`); }).join("")}</div>`;
  }

  async function markReport(b) {
    if (b.dataset.rmark === "toggle") { showMarked = !showMarked; show("reports"); return; }
    const x = data.reports.rows[+b.dataset.i];
    b.disabled = true;
    const j = await fetch("/v1/admin/reports/mark", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ feed: x.feed, reason: x.reason, action: b.dataset.rmark }) }).then((r) => r.json()).catch(() => ({ error: "no answer" }));
    if (j.ok) data.handled = j.handled; else alert(`Not saved: ${j.error || "no answer"}`);
    show("reports");
    renderTiles();
  }

  function bar(label, n, total) {
    const pct = total ? Math.round((n / total) * 100) : 0;
    return `<div class="adBar"><span>${esc(label)}</span><span class="adBarTrack"><span class="adBarFill" style="width:${pct}%"></span></span><span class="adBarNum">${n}</span></div>`;
  }
  function viewPulse() {
    const p = data?.pulse;
    if (!p) return `<p class="hint adBad">Couldn't read answers.</p>`;
    if (!p.total) return `<p class="hint">No answers in the last 30 days.</p>`;
    return `<p class="hint">${plural(p.total, "answer")}</p>
      ${bar("Yes", p.useful.yes, p.total)}${bar("Somewhat", p.useful.somewhat, p.total)}${bar("Not really", p.useful.no, p.total)}
      <p class="adSmall adGap">Use most (people can pick more than one)</p>
      ${bar("News", p.uses.news, p.total)}${bar("Weather", p.uses.weather, p.total)}${bar("Markets", p.uses.stocks, p.total)}`;
  }

  function viewSweep() {
    const s = data?.sweep;
    if (!s) return `<p class="hint">No sweep state yet: the daily check hasn't run since the last digest.</p>`;
    const verifying = s.phase === "verify";
    const done = verifying ? s.cursor : s.cursor, of = verifying ? s.pending : null;
    const line = verifying
      ? `Re-checking ${plural(s.pending, "suspect feed")} through the site: ${s.cursor}/${s.pending} done, ${s.confirmed} confirmed broken so far.`
      : `${done} feeds checked this round, ${plural(s.pending, "suspect")} so far. Suspects get a second check before anything is emailed.`;
    return `<p class="hint">${esc(line)}</p>
      ${of ? `<div class="adBar"><span>Progress</span><span class="adBarTrack"><span class="adBarFill" style="width:${Math.round((done / of) * 100)}%"></span></span><span class="adBarNum">${done}</span></div>` : ""}
      ${s.findings?.length ? `<div class="adList">${s.findings.map((f) => row(
        `<span class="adName">${esc(f.name)}</span><span class="adTag">${esc(f.problem || "suspect")}</span>`,
        `<p class="adSmall">${esc(f.state === "news" || f.state === "topic" ? `${f.state} · ${f.place}` : `${f.state} / ${f.place}`)}</p>${links([f.rss])}`)).join("")}</div>` : ""}
      <p class="adSmall adGap">Reports last emailed through ${esc(data.reportsThrough || "never")}. The digest goes out when a round finishes.</p>`;
  }

  // Cloudflare lives in admin-analytics.js; usage is on analytics.happening-now.net.
  const analytics = window.HNAdminAnalytics.create({
    esc, row, getData: () => data, rerender: (v) => show(v), currentView: () => currentView(),
  });
  // Status and Examples live in admin-status.js.
  const status = window.HNAdminStatus.create({ esc, row, rerender: (v) => show(v), currentView: () => currentView() });
  // The plan is static text kept in admin.html (Access-protected), not in this public script.
  const viewPlan = () => $("adPlanTpl")?.innerHTML || "";
  const kit = window.HNAdminKit.create({ esc, rerender: (v) => show(v), currentView: () => currentView() });
  const pictures = window.HNAdminExtras.create({ esc, rerender: (v) => show(v), currentView: () => currentView() });
  const feeds = window.HNAdminFeeds.create({ esc, rerender: (v) => { show(v); fillFeeds(); }, currentView: () => currentView() });
  function fillFeeds() {
    const n = feeds.problems();
    if (n == null) return;
    $("tFeeds").textContent = n;
    $("tFeedsSub").textContent = n ? "need a look" : "all working";
  }
  const upkeep = window.HNAdminUpkeep.create({ esc, rerender: (v) => { show(v); fillUpkeep(); }, currentView: () => currentView() });
  function fillUpkeep() {
    const n = upkeep.overdue();
    if (n == null) return;
    $("tUpkeep").textContent = n;
    $("tUpkeepSub").textContent = `${n ? "overdue" : "nothing overdue"} · ${upkeep.left()} left to move`;
  }
  const whatsnew = window.HNAdminWhatsNew.create({ esc, rerender: (v) => { show(v); $("tWhatsNew").textContent = whatsnew.count() ?? "–"; }, currentView: () => currentView() });
  const RENDER = { whatsnew: whatsnew.view, upkeep: upkeep.view, feeds: feeds.view, status: status.viewStatus, examples: status.viewExamples, pictures: pictures.view, plan: viewPlan, kit: kit.view, reports: viewReports, pulse: viewPulse, cloudflare: analytics.viewCloudflare, sweep: viewSweep };

  // Side menu (2026-12-13): on a computer a section is always open (Status
  // when the address names none); on a phone the menu is its own screen.
  const wide = matchMedia("(min-width: 761px)");
  wide.addEventListener("change", () => show(currentView()));
  function show(view) {
    if (!view && wide.matches) view = "status";
    const open = RENDER[view] && (data || ["status", "examples", "feeds", "upkeep", "whatsnew", "pictures", "plan", "kit"].includes(view)) ? view : "";
    document.querySelector(".adPage").classList.toggle("adViewing", !!open);
    document.querySelectorAll(".adTile[data-view]").forEach((t) => {
      const on = t.dataset.view === open;
      t.classList.toggle("active", on);
      t.setAttribute("aria-selected", String(on));
    });
    $("adDetail").hidden = !open;
    if (!open) return;
    $("adDetailTitle").textContent = VIEWS[open];
    $("adDetailBody").innerHTML = RENDER[open]();
  }
  const currentView = () => location.hash.slice(1);

  document.querySelectorAll(".adTile[data-view]").forEach((t) => t.addEventListener("click", () => {
    const next = t.dataset.view;
    if (currentView() !== next) history.pushState(null, "", `#${next}`);
    show(next);
    // On a phone the section replaces the menu, so start at its top.
    if (!wide.matches) scrollTo(0, 0);
  }));
  $("adClose").addEventListener("click", () => { history.pushState(null, "", location.pathname); show(""); });
  window.addEventListener("popstate", () => show(currentView()));
  $("adDetailBody").addEventListener("click", (e) => {
    if (analytics.onClick(e)) return;
    if (e.target.closest("[data-px-set], [data-px]")) { pictures.onClick(e); return; }
    if (e.target.closest("[data-feeds]")) { feeds.onClick(e); return; }
    if (e.target.closest("[data-upkeep]")) { upkeep.onClick(e); return; }
    if (e.target.closest("[data-wn]")) { whatsnew.onClick(e); return; }
    const rm = e.target.closest("[data-rmark]");
    if (rm) { markReport(rm); return; }
    if (e.target.closest("[data-breaking], [data-notice]")) { status.onClick(e); return; }
    const chip = e.target.closest("[data-reason]");
    if (!chip) return;
    reasonFilter = chip.dataset.reason;
    show("reports");
  });

  async function load() {
    $("adSignedIn").textContent = "Loading…";
    try {
      const [res] = await Promise.all([fetch("/v1/admin/summary", { credentials: "same-origin", cache: "no-store" }), loadNames()]);
      if (res.status === 401) throw new Error("Not signed in. Reload to log in.");
      if (!res.ok) throw new Error(`Couldn't load (HTTP ${res.status}).`);
      data = await res.json();
      $("adSignedIn").textContent = `${data.signedInAs || "admin"} · ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
      renderTiles();
      show(currentView());
      analytics.fillTiles($);
    } catch (e) {
      $("adSignedIn").textContent = e.message;
    }
  }
  const loadAll = () => { load(); status.load().then(() => status.fillTiles($)); pictures.load(); feeds.load().then(fillFeeds); upkeep.load().then(fillUpkeep); whatsnew.load().then(() => { $("tWhatsNew").textContent = whatsnew.count() ?? "–"; }); };
  $("adRefresh").addEventListener("click", loadAll);
  // Beta and live each have their own admin page; this button jumps to the
  // other one, keeping the open view (#kit, #status...).
  const onBeta = location.hostname.startsWith("beta.");
  $("adWhere").textContent = onBeta ? "· Beta" : location.hostname === "thegnus.net" ? "· Live" : "· Local";
  $("adSwitch").textContent = onBeta ? "Open live admin ↗" : "Open beta admin ↗";
  $("adSwitch").addEventListener("click", (e) => {
    e.preventDefault();
    location.href = (onBeta ? "https://thegnus.net/admin" : "https://beta.thegnus.net/admin") + location.hash;
  });
  show(currentView()); // views that need no data (plan, examples) open at once
  loadAll();
})();
