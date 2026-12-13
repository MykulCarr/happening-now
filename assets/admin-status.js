/* /admin: the Status and Examples views.
 *
 * Status: is the data service answering, how much of today's free allowance
 * (100,000 Worker requests, reset 00:00 UTC) is used, and the notice to
 * readers. Examples: every trouble notice exactly as readers see it (built
 * by site-status.js from its own wording), the real 404 page, the logos
 * readers can pick and their alert versions. It changes two things: the
 * notice (/v1/admin/notice, admin round 2) and the breaking-news switch
 * (/v1/admin/breaking); the Worker checks the Access login and the page's
 * own origin for both.
 */
(function () {
  "use strict";
  function create({ esc, row, rerender, currentView }) {
    let st = null; // { health: {ok, ms}, notice (status.json), posted (/admin), today, breaking }

    async function load() {
      const t0 = performance.now();
      const health = await fetch(`${window.App.API_ORIGIN}/v1/health`, { cache: "no-store" })
        .then(async (r) => ({ ok: r.ok && !!(await r.json().catch(() => null))?.ok, ms: Math.round(performance.now() - t0) }))
        .catch(() => ({ ok: false, ms: null }));
      const [notice, posted, today, breaking] = await Promise.all([
        fetch("/status.json", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
        fetch("/v1/admin/notice", { credentials: "same-origin", cache: "no-store" }).then((r) => r.json()).then((j) => j.ok ? j.notice : { error: j.error }).catch(() => ({ error: "no answer" })),
        fetch("/v1/admin/today", { credentials: "same-origin", cache: "no-store" }).then((r) => r.json()).then((j) => j.today || { error: j.error || "no answer" }).catch(() => ({ error: "no answer from /v1/admin/today" })),
        fetch("/v1/admin/breaking", { credentials: "same-origin", cache: "no-store" }).then((r) => r.json()).then((j) => j.ok ? j.breaking : { error: j.error }).catch(() => ({ error: "no answer" })),
      ]);
      st = { health, notice, posted, today, breaking };
      if (["status", "examples"].includes(currentView())) rerender(currentView());
    }

    const resetAt = () => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)); };
    const used = () => (st?.today?.total != null ? Math.round((st.today.total / st.today.limit) * 100) : null);
    const noticeLive = (n) => n?.message && (!n.until || Date.parse(n.until) > Date.now());

    function fillTiles($) {
      if (!st) return;
      $("tStatus").textContent = st.health.ok ? "OK" : "!";
      $("tStatusSub").textContent = !st.health.ok ? "API not answering" : used() != null ? `${used()}% of today used` : `API ${st.health.ms} ms`;
    }

    function viewStatus() {
      if (!st) { load(); return `<p class="hint">Checking…</p>`; }
      const t = st.today, n = noticeLive(st.posted) ? st.posted : st.notice;
      const usage = t?.error
        ? `<p class="hint adBad">Today's count isn't available (${esc(t.error)}). Cloudflare's dashboard has it under Workers &amp; Pages.</p>`
        : `<div class="adBar adBarWide"><span>${t.total.toLocaleString()} of ${t.limit.toLocaleString()}</span><span class="adBarTrack"><span class="adBarFill" style="width:${Math.min(100, used())}%"></span></span><span class="adBarNum">${used()}%</span></div>
           <p class="adSmall">Resets ${esc(resetAt().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", timeZoneName: "short" }))}. Static pages don't count. Past 100%, readers see "We read the whole internet today" until then.</p>
           <div class="adList">${t.workers.map((w) => row(`<span class="adCount">${w.requests.toLocaleString()}</span><span class="adName">${esc(w.name)}</span>${w.errors ? `<span class="adTag">${w.errors} errors</span>` : ""}`, `<p class="adSmall">Requests since ${esc(new Date(t.since).toLocaleString())}.</p>`)).join("")}</div>`;
      return `<div class="adStats">
          <div class="adStat"><span class="adStatNum">${st.health.ok ? "Answering" : "Not answering"}</span><span class="adSmall">Data service${st.health.ms != null ? ` · ${st.health.ms} ms` : ""}</span></div>
          <div class="adStat"><span class="adStatNum">${noticeLive(n) ? "Posted" : "None"}</span><span class="adSmall">Notice to readers</span></div>
        </div>
        <h3 class="adH3">Today's free allowance</h3>${usage}
        ${viewNotice()}
        ${viewBreaking()}`;
    }

    // The notice to readers: the bar on News, Weather and Markets. Posted
    // here it goes to KV and shows within about a minute; status.json is the
    // fallback that still loads on a limit day (edit the file and deploy).
    function viewNotice() {
      const p = st.posted, file = noticeLive(st.notice) ? st.notice : null, S = window.App.siteStatus;
      const until = (v) => new Date(v).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
      const live = noticeLive(p) ? p : file;
      const state = p?.error ? `<p class="hint adBad">Couldn't read the posted notice (${esc(p.error)}).</p>`
        : live ? `<p class="adSmall">Readers see this${live === file ? " (from status.json)" : ""}, until ${esc(until(live.until))}:</p>${S?.example ? S.example("notice", live) : ""}`
        : `<p class="hint">Nothing posted.</p>`;
      const cur = noticeLive(p) ? p : {};
      return `<h3 class="adH3">Notice to readers</h3>${state}
        <input id="adNoticeTitle" class="adInput" maxlength="80" value="${esc(cur.title || "")}" placeholder="Headline (empty: We know. We're fixing it.)" aria-label="Headline">
        <textarea id="adNoticeMsg" class="adInput" maxlength="300" rows="3" style="padding:10px 12px;margin-top:8px" placeholder="What readers should know" aria-label="Message">${esc(cur.message || "")}</textarea>
        <div class="adKitSets" style="margin-top:8px">${[[2, "2 hours"], [6, "6 hours"], [24, "1 day"], [72, "3 days"]].map(([h, l]) => `<button type="button" class="adKitSet" data-notice="${h}">Show for ${l}</button>`).join("")}
          <button type="button" class="adKitSet" data-notice="0"${noticeLive(p) ? "" : " disabled"}>Take it down</button></div>
        <p class="adSmall">Shows at the top of News, Weather and Markets within about a minute and ends by itself (14 days at most). A reader can close it for their visit. ${file && live !== file ? "status.json also has one, shown only if this one ends first." : ""}</p>`;
    }

    // The breaking-news switch: turns the News page icon to its alert
    // version for everyone, until the time picked. It also turns on by
    // itself when two outlets say "breaking" within 30 minutes.
    function viewBreaking() {
      const b = st.breaking;
      const state = b?.error ? `<p class="hint adBad">Couldn't read the switch (${esc(b.error)}).</p>`
        : b ? `<p class="hint"><b>On</b> until ${esc(new Date(b.until).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }))}${b.note ? `: ${esc(b.note)}` : ""}</p>`
        : `<p class="hint">Off. It also comes on by itself when two outlets say "breaking" within 30 minutes.</p>`;
      return `<h3 class="adH3">Breaking news alert</h3>${state}
        <input id="adBreakNote" class="adInput" maxlength="120" placeholder="What's happening (shown when someone points at the icon)" aria-label="Note">
        <div class="adKitSets">${[1, 3, 6, 12].map((h) => `<button type="button" class="adKitSet" data-breaking="${h}">On for ${h} hour${h > 1 ? "s" : ""}</button>`).join("")}
          <button type="button" class="adKitSet" data-breaking="0"${b && !b.error ? "" : " disabled"}>Turn off</button></div>
        <p class="adSmall">Readers see it within 5 minutes on the News page. It ends by itself; 24 hours at most.</p>`;
    }

    async function onClick(e) {
      const nb = e.target.closest("[data-notice]");
      if (nb) {
        nb.disabled = true;
        const h = Number(nb.dataset.notice), val = (id) => document.getElementById(id)?.value || "";
        const body = h ? { title: val("adNoticeTitle"), message: val("adNoticeMsg"), until: new Date(Date.now() + h * 3600e3).toISOString() } : { message: "" };
        if (h && !body.message.trim()) { nb.disabled = false; document.getElementById("adNoticeMsg")?.focus(); return true; }
        const j = await fetch("/v1/admin/notice", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body) }).then((r) => r.json()).catch(() => ({ error: "no answer" }));
        st.posted = j.ok ? j.notice : { error: j.error || "no answer" };
        rerender(currentView());
        return true;
      }
      const btn = e.target.closest("[data-breaking]");
      if (!btn) return false;
      btn.disabled = true;
      const note = document.getElementById("adBreakNote")?.value || "";
      const j = await fetch("/v1/admin/breaking", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hours: Number(btn.dataset.breaking), note }) }).then((r) => r.json()).catch(() => ({ error: "no answer" }));
      st.breaking = j.ok ? j.breaking : { error: j.error || "no answer" };
      rerender(currentView());
      return true;
    }

    // [kind, when readers see it]
    const BARS = [
      ["offline", "The reader's device has no connection."],
      ["limit", "Our free daily allowance is used up (Cloudflare error 1027)."],
      ["down", "Our data service doesn't answer at all."],
      ["notice", "A notice is posted from the Status tile (example wording)."],
    ];
    const ALERTS = [["news", "Breaking"], ["weather", "Weather"], ["down", "Market drop"], ["up", "Market jump"]];
    const LOGOS = [["gnu", "Gnu (main)"], ["bluebird", "Eastern bluebird"], ["classic", "Classic"], ["sunrise", "Sunrise"], ["on-air", "On air"], ["cardinal", "Cardinal"], ["vixen", "Vixen"], ["wolf", "Wolf pup"]];

    function viewExamples() {
      const S = window.App.siteStatus, I = window.App.statusIcons || {};
      const sample = { title: "", message: "We're moving to a new server tonight; news may pause for a few minutes.", until: new Date(Date.now() + 3 * 3600e3).toISOString() };
      const bars = S?.example ? BARS.map(([k, when]) => `<p class="adSmall adGap">${esc(when)}</p>${S.example(k, sample)}`).join("") : `<p class="hint adBad">site-status.js didn't load.</p>`;
      return `<h3 class="adH3">Notice bar (top of News, Weather and Markets)</h3>${bars}
        <h3 class="adH3">On a news card or the ticker</h3>
        <p class="adSmall adGap">One source doesn't answer.</p>
        <div class="sourceDown">${I.phone || ""}<span>NPR isn't picking up. We'll ring again on the next refresh.</span></div>
        <p class="adSmall adGap">The ticker is set to prices and Yahoo sends none.</p>
        <span class="criticalTickerEmpty tickerTapeOut">${I.tape || ""}<span>The ticker tape ran out. Yahoo Finance isn't sending prices right now.</span></span>
        <h3 class="adH3">Page not found (any address with no page)</h3>
        <iframe class="adFrame" src="/404" title="The 404 page" loading="lazy" sandbox="" referrerpolicy="no-referrer"></iframe>
        <p class="adSmall">Shown with its scripts off, so looking here never counts as a visit. <a href="/this-page-does-not-exist" target="_blank" rel="noopener">Open the real one</a>.</p>
        <h3 class="adH3">Logos readers can pick (Settings › General)</h3>
        <div class="adLogos">${LOGOS.map(([id, name]) => `<figure><img src="/assets/logos/${id}.svg" width="72" height="72" alt=""><figcaption>${esc(name)}</figcaption></figure>`).join("")}</div>
        <h3 class="adH3">Page pictures (beside the News, Weather and Markets headings; readers can hide them)</h3>
        <div class="adLogos">${LOGOS.filter(([id]) => id !== "sunrise").map(([id, name]) => ["news", "weather", "markets"].map((p) => `<figure><img src="/assets/logos/pages/${id}-${p}.svg" width="72" height="72" alt="" loading="lazy"><figcaption>${esc(name)} · ${p}</figcaption></figure>`).join("")).join("")
          + ["clear", "partly", "cloudy", "rain", "snow", "storm", "night"].map((k) => `<figure><img src="/assets/logos/pages/sky-${k}.svg" width="72" height="72" alt="" loading="lazy"><figcaption>Sunrise · ${k}</figcaption></figure>`).join("")}</div>
        <h3 class="adH3">Page icons in alert</h3>
        <p class="adSmall adGap">Breaking news, a severe local weather alert, the S&amp;P 500 down or up 3% in a day. The bluebird and gnu react; every other set wears the badge.</p>
        <div class="adLogos">${ALERTS.map(([k, name]) => ["bluebird", "gnu"].map((s) => `<figure><img src="/assets/logos/alerts/${s}-${k}.svg" width="72" height="72" alt=""><figcaption>${esc(name)}</figcaption></figure>`).join("")
          + `<figure class="adBadged"><img src="/assets/logos/pages/wolf-${k === "news" ? "news" : k === "weather" ? "weather" : "markets"}.svg" width="72" height="72" alt=""><img src="/assets/logos/alerts/badge-${k}.svg" width="72" height="72" alt=""><figcaption>${esc(name)} badge</figcaption></figure>`).join("")}</div>`;
    }

    return { load, fillTiles, viewStatus, viewExamples, onClick };
  }
  window.HNAdminStatus = { create };
})();
