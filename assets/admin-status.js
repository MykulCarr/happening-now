/* /admin: the Status and Examples views.
 *
 * Status: is the data service answering, how much of today's free allowance
 * (100,000 Worker requests, reset 00:00 UTC) is used, and whether a notice is
 * posted in /status.json. Examples: every trouble notice exactly as readers
 * see it (built by site-status.js from its own wording), the real 404 page,
 * and the logos readers can pick. Read-only, like the rest of /admin.
 */
(function () {
  "use strict";
  function create({ esc, row, rerender, currentView }) {
    let st = null; // { health: {ok, ms}, notice, today }

    async function load() {
      const t0 = performance.now();
      const health = await fetch(`${window.App.API_ORIGIN}/v1/health`, { cache: "no-store" })
        .then(async (r) => ({ ok: r.ok && !!(await r.json().catch(() => null))?.ok, ms: Math.round(performance.now() - t0) }))
        .catch(() => ({ ok: false, ms: null }));
      const [notice, today] = await Promise.all([
        fetch("/status.json", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
        fetch("/v1/admin/today", { credentials: "same-origin", cache: "no-store" }).then((r) => r.json()).then((j) => j.today || { error: j.error || "no answer" }).catch(() => ({ error: "no answer from /v1/admin/today" })),
      ]);
      st = { health, notice, today };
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
      const t = st.today, n = st.notice;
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
        <h3 class="adH3">Notice to readers</h3>
        ${noticeLive(n) ? `<p class="hint"><b>${esc(n.title || "We know. We're fixing it.")}</b> ${esc(n.message)}${n.until ? ` Until ${esc(new Date(n.until).toLocaleString())}.` : ""}</p>` : `<p class="hint">Nothing posted.</p>`}
        <p class="adSmall">To post one: fill <code>message</code> (and <code>title</code>, <code>until</code>) in <code>status.json</code> and deploy. It shows on News, Weather and Markets until <code>until</code> passes.</p>`;
    }

    // [kind, when readers see it]
    const BARS = [
      ["offline", "The reader's device has no connection."],
      ["limit", "Our free daily allowance is used up (Cloudflare error 1027)."],
      ["down", "Our data service doesn't answer at all."],
      ["notice", "Something is posted in status.json (example wording)."],
    ];
    const LOGOS = [["bluebird", "Eastern bluebird (main)"], ["classic", "Classic"], ["sunrise", "Sunrise"], ["on-air", "On air"], ["cardinal", "Cardinal"], ["vixen", "Vixen"], ["wolf", "Wolf pup"], ["gnu", "Gnu"]];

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
        <div class="adLogos">${LOGOS.map(([id, name]) => `<figure><img src="/assets/logos/${id}.svg" width="72" height="72" alt=""><figcaption>${esc(name)}</figcaption></figure>`).join("")}</div>`;
    }

    return { load, fillTiles, viewStatus, viewExamples };
  }
  window.HNAdminStatus = { create };
})();
