/* /admin: the Feeds tile (admin round 3, 2026-12-13). Every catalog feed with
 * its last verdict from the daily sweep (curate.js records one per feed it
 * checks, about 40 a day, so a full round takes about ten days), places left
 * with no working feed, and the market board's missing symbols. "Re-check"
 * runs one feed through the site's own proxy now, the same test the sweep
 * uses before it emails anything (/v1/admin/feeds/check, Access-checked and
 * same-origin in admin.mjs, catalog feeds only).
 */
(function () {
  "use strict";
  function create({ esc, rerender, currentView }) {
    let st = null, filter = "problems", query = "", busy = new Set();

    async function load() {
      const j = await fetch("/v1/admin/feeds", { credentials: "same-origin", cache: "no-store" }).then((r) => r.json()).catch(() => ({ error: "no answer" }));
      st = j.ok ? j : { error: j.error || "no answer" };
      if (currentView() === "feeds") rerender("feeds");
    }

    // A check is [day, problem ("" = fine), "direct" | "site", newest story ms].
    function verdict(f) {
      const c = f.check;
      if (!c) return ["unchecked", "Not checked yet"];
      if (c[1] && c[2] === "site") return ["broken", `Broken: ${c[1]}`];
      if (c[1]) return ["lead", `Refused a direct check (${c[1]}); the site may still get it`];
      if (c[3] && Date.now() - c[3] > st.staleDays * 864e5) return ["stale", `Nothing new since ${day(new Date(c[3]).toISOString().slice(0, 10))}`];
      return ["ok", "Working"];
    }
    const day = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    const where = (f) => (f.state === "topic" ? `Topic · ${f.place}` : f.state === "news" ? `News · ${f.place}` : `${f.state} · ${f.place}`);
    const ago = (iso) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };

    // Places whose every checked feed failed, and none worked.
    function deadPlaces() {
      const by = new Map();
      for (const f of st.feeds) {
        if (f.state === "topic" || f.state === "news") continue;
        const k = `${f.state} · ${f.place}`, v = verdict(f)[0];
        const p = by.get(k) || { ok: 0, bad: 0 };
        if (v === "ok" || v === "stale") p.ok++; else if (v !== "unchecked") p.bad++;
        by.set(k, p);
      }
      return [...by].filter(([, p]) => p.bad && !p.ok).map(([k]) => k);
    }

    function counts() {
      const n = { ok: 0, broken: 0, lead: 0, stale: 0, unchecked: 0 };
      for (const f of st.feeds) n[verdict(f)[0]]++;
      return n;
    }
    // For the tile: what needs a look.
    const problems = () => (st?.feeds ? counts().broken + counts().stale + deadPlaces().length : null);

    function viewBoard() {
      const b = st.board;
      if (!b || b.error) return `<p class="hint adBad">Market board: ${esc(b?.error || "no answer")}.</p>`;
      const all = b.count >= b.expected;
      return `<p class="hint"><b>${b.count} of ${b.expected}</b> board tiles quoting, updated ${esc(ago(b.fetchedAt))}.${all ? " Nothing missing." : ""}</p>
        ${all ? "" : `<p class="adSmall">Missing (Yahoo sent nothing for these; a symbol that stays missing has probably stopped trading or been renamed): ${b.missing.map((m) => `${esc(m.name)} <code>${esc(m.symbol)}</code>`).join(", ")}</p>`}`;
    }

    function view() {
      if (!st) { load(); return `<p class="hint">Loading every feed…</p>`; }
      if (st.error) return `<p class="hint adBad">Couldn't load the feeds (${esc(st.error)}).</p>`;
      const n = counts(), dead = deadPlaces();
      const chips = [["problems", `Needs a look (${n.broken + n.stale})`], ["lead", `Refused direct (${n.lead})`], ["unchecked", `Not checked yet (${n.unchecked})`], ["all", `All (${st.feeds.length})`]]
        .map(([k, l]) => `<button type="button" class="adKitSet${filter === k ? " active" : ""}" data-feeds="filter:${k}">${esc(l)}</button>`).join("");
      const q = query.toLowerCase();
      const shown = st.feeds.map((f, i) => [f, i, verdict(f)]).filter(([f, , [v]]) =>
        (filter === "all" || (filter === "problems" ? v === "broken" || v === "stale" : v === filter))
        && (!q || `${f.name} ${where(f)} ${f.rss}`.toLowerCase().includes(q)));
      const rows = shown.slice(0, 200).map(([f, i, [v, words]]) => `<div style="padding:10px 0;border-top:1px solid var(--border)">
          <div style="display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center"><b>${esc(f.name)}</b><span class="adSmall">${esc(where(f))}</span>
            <span class="adTag${v === "broken" || v === "stale" ? " adBad" : ""}">${esc(words)}</span></div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:4px">
            <span class="adSmall">${f.check ? `Checked ${esc(day(f.check[0]))} (${f.check[2] === "site" ? "through the site" : "direct"})` : ""}</span>
            <button type="button" class="adKitSet" data-feeds="check:${i}"${busy.has(i) ? " disabled" : ""}>${busy.has(i) ? "Checking…" : "Re-check now"}</button>
            <a class="adLink" href="${esc(f.rss)}" target="_blank" rel="noopener" style="overflow-wrap:anywhere">${esc(f.rss)}</a></div></div>`).join("");
      return `<div class="adStats">
          <div class="adStat"><span class="adStatNum">${n.ok}</span><span class="adSmall">Working</span></div>
          <div class="adStat"><span class="adStatNum">${n.broken}</span><span class="adSmall">Broken through the site</span></div>
          <div class="adStat"><span class="adStatNum">${n.stale}</span><span class="adSmall">Stale (${st.staleDays}+ days)</span></div>
          <div class="adStat"><span class="adStatNum">${dead.length}</span><span class="adSmall">Places with no working feed</span></div></div>
        ${dead.length ? `<p class="hint adBad">No working feed at the last check: ${dead.map(esc).join("; ")}.</p>` : ""}
        <h3 class="adH3">Market board</h3>${viewBoard()}
        <h3 class="adH3">Every feed</h3>
        <p class="adSmall">The daily sweep checks about 40 feeds a day straight from the publisher, so each feed gets a look about every ten days. A refusal there is only a lead (many publishers turn away Cloudflare's servers now and then); anything that fails gets a second look through the site before you're emailed. Re-check runs that second look now. Dropping a feed is a change to the catalog in the repo, so ask in a session.</p>
        <div class="adKitSets">${chips}</div>
        <input id="adFeedSearch" class="adInput" value="${esc(query)}" placeholder="Search by name, place or address" aria-label="Search feeds" style="margin:8px 0">
        ${rows || `<p class="hint">Nothing here.</p>`}${shown.length > 200 ? `<p class="adSmall">Showing 200 of ${shown.length}; search to narrow it.</p>` : ""}`;
    }

    async function onClick(e) {
      const b = e.target.closest("[data-feeds]");
      if (!b) return false;
      const [act, arg] = b.dataset.feeds.split(":");
      if (act === "filter") { filter = arg; rerender("feeds"); return true; }
      const i = +arg, f = st.feeds[i];
      busy.add(i); rerender("feeds");
      const j = await fetch("/v1/admin/feeds/check", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rss: f.rss }) }).then((r) => r.json()).catch(() => ({ error: "no answer" }));
      busy.delete(i);
      if (j.ok) f.check = j.check; else alert(`Couldn't re-check: ${j.error || "no answer"}`);
      rerender("feeds");
      return true;
    }

    // Search narrows the list as you type; the box keeps focus and caret.
    document.addEventListener("input", (e) => {
      if (e.target.id !== "adFeedSearch") return;
      query = e.target.value;
      const at = e.target.selectionStart;
      rerender("feeds");
      const box = document.getElementById("adFeedSearch");
      box?.focus(); box?.setSelectionRange(at, at);
    });

    return { load, view, onClick, problems };
  }
  window.HNAdminFeeds = { create };
})();
