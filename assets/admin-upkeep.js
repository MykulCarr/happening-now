/* /admin: the Upkeep tile (admin round 4, 2026-12-13). Renewals read live
 * (/v1/admin/renewals: the domains from public RDAP, security.txt's
 * Expires), the move off happening-now.net, every MAINTENANCE.md check with
 * when it is due, and the deploy tools. The last three come from
 * /admin/build.json, which each deploy writes (scripts/admin-build-info.mjs),
 * so they describe the build that is live. "Run now" tries a check that is a
 * URL (probe:) through /v1/admin/probe; checks that run a command need the
 * PC and stay with the Projects Dashboard.
 */
(function () {
  "use strict";
  const LET_GO = "2027-04-09"; // happening-now.net, auto-renew off on purpose
  function create({ esc, rerender, currentView }) {
    let build = null, ren = null, probes = {};

    async function load() {
      const get = (u) => fetch(u, { credentials: "same-origin", cache: "no-store" }).then((r) => (r.ok ? r.json() : { error: `HTTP ${r.status}` })).catch(() => ({ error: "no answer" }));
      [build, ren] = await Promise.all([get("/admin/build.json"), get("/v1/admin/renewals").then((j) => j.renewals || { error: j.error || "no answer" })]);
      if (currentView() === "upkeep") rerender("upkeep");
    }

    const daysTo = (iso) => Math.ceil((Date.parse(iso) - Date.now()) / 864e5);
    // Registry and file dates are UTC; a bare day is a calendar day.
    const date = (iso) => new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
    // "30d", "2w", "3m", "1y", "weekly", "monthly" -> days
    function everyDays(e = "") {
      const named = { daily: 1, weekly: 7, monthly: 30, quarterly: 91, yearly: 365 }[e];
      const m = /^(\d+)\s*([dwmy])$/.exec(e);
      return named || (m ? +m[1] * { d: 1, w: 7, m: 30, y: 365 }[m[2]] : null);
    }
    // [sort key, words, bad?] for one check.
    function due(c) {
      if (c.probe) return [2, "Checked by the Projects Dashboard, which emails if it fails", false];
      if (c.run) return [2, "Run by the Projects Dashboard on your PC", false];
      const every = everyDays(c.every);
      if (!c.last || !every) return [1, c.auto ? "Runs by itself" : "No date yet", !c.auto];
      const left = every - Math.floor((Date.now() - Date.parse(`${c.last}T12:00:00`)) / 864e5);
      return left < 0 ? [0, `Overdue by ${-left} day${left === -1 ? "" : "s"} (last ${date(c.last)})`, true]
        : [1, `Due in ${left} day${left === 1 ? "" : "s"} (last ${date(c.last)})`, false];
    }
    const overdue = () => (build?.checks ? build.checks.filter((c) => due(c)[0] === 0).length : null);
    const left = () => (build?.leaving ? build.leaving.filter((l) => !l.done).length : null);

    function days(n, soon = 60) {
      return `<span class="adTag${n < soon ? " adBad" : ""}">${n < 0 ? "ran out" : `${n} days`}</span>`;
    }

    function viewRenewals() {
      if (!ren || ren.error) return `<p class="hint adBad">Couldn't read renewals (${esc(ren?.error || "no answer")}).</p>`;
      const rows = ren.domains.map((d) => d.error ? `<p class="hint adBad">${esc(d.domain)}: ${esc(d.error)}</p>`
        : `<p class="hint"><b>${esc(d.domain)}</b> runs out ${esc(date(d.expires))} ${days(daysTo(d.expires))}${d.domain === "happening-now.net" ? " · auto-renew is off on purpose; it goes after the move" : " · renews yearly; keep auto-renew on in Cloudflare"}</p>`).join("");
      const s = ren.security;
      return rows + (s.error ? `<p class="hint adBad">security.txt: ${esc(s.error)}</p>`
        : `<p class="hint"><b>security.txt</b> runs out ${esc(date(s.expires))} ${days(daysTo(s.expires))} · every deploy renews it a year out</p>`);
    }

    function viewLeaving() {
      const n = daysTo(`${LET_GO}T00:00:00Z`);
      const items = build.leaving.map((l) => `<div style="padding:6px 0;border-top:1px solid var(--border)">${l.done ? "✓" : "○"} ${esc(l.what)}
        ${l.done ? `<span class="adSmall">done</span>` : `<p class="adSmall" style="overflow-wrap:anywhere">Still in: ${l.where.map((w) => esc(w.split("/").pop())).join(", ")}</p>`}</div>`).join("");
      return `<p class="hint">happening-now.net goes on ${esc(date(LET_GO))} ${days(n, 90)}. Each deploy searches the code, so these tick off by themselves.</p>${items}
        <div style="padding:6px 0;border-top:1px solid var(--border)">○ FlightTrack off flights.happening-now.net <span class="adSmall">(its own project; requested, not checked here)</span></div>
        <div style="padding:6px 0;border-top:1px solid var(--border)">○ Search Console and Bing change of address <span class="adSmall">(your turn; not checked here)</span></div>`;
    }

    function viewChecks() {
      return build.checks.map((c, i) => [c, i, due(c)]).sort((a, b) => a[2][0] - b[2][0]).map(([c, i, [, words, bad]]) => {
        const p = probes[i];
        return `<div style="padding:8px 0;border-top:1px solid var(--border)"><div>${esc(c.what)}</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:4px"><span class="adSmall${bad ? " adBad" : ""}">${esc(words)}${c.every ? ` · every ${esc(c.every)}` : ""}</span>
          ${c.probe ? `<button type="button" class="adKitSet" data-upkeep="${i}"${p === "busy" ? " disabled" : ""}>${p === "busy" ? "Checking…" : "Run now"}</button>` : ""}
          ${p && p !== "busy" ? `<span class="adTag${p.ok ? "" : " adBad"}">${p.ok ? "Passed" : "Failed"} · HTTP ${p.status || "none"} · ${p.ms} ms</span>` : ""}</div></div>`;
      }).join("");
    }

    // The outside services that watch the site's health: MAINTENANCE.md's
    // "Health watch" dep lines, so the list is kept in one place.
    function viewWatchers() {
      const rows = (build.deps || []).filter((d) => d.what.startsWith("Health watch: "));
      if (!rows.length) return `<p class="hint">None listed.</p>`;
      return `<ul class="hint">${rows.map((d) => `<li><strong>${esc(d.what.slice(14))}</strong>${d.why ? `: ${esc(d.why)}` : ""}</li>`).join("")}</ul>`;
    }

    function viewTools() {
      const t = build.tools, behind = Object.entries({ ...t.local, ...t.global }).filter(([k]) => k !== "error");
      return `<p class="hint">This build: ${esc(date(build.builtAt))} at ${esc(new Date(build.builtAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }))}, commit <code>${esc(build.commit)}</code>${build.dirty ? " (with changes not yet committed)" : ""}.</p>
        <p class="hint">${behind.length ? `Behind when it was built: ${behind.map(([k, v]) => `${esc(k)} ${esc(v.current || "?")} → ${esc(v.latest || "?")}`).join(", ")}. Update, test, beta, then live.` : "Deploy tools (esbuild, wrangler) were current when it was built."}</p>`;
    }

    function view() {
      if (!build) { load(); return `<p class="hint">Loading…</p>`; }
      const deps = (build.deps || []).filter((d) => d.expires && !d.what.startsWith("Health watch: ")).sort((a, b) => a.expires.localeCompare(b.expires));
      return `<h3 class="adH3">Renewals</h3>${viewRenewals()}
        ${deps.length ? `<p class="adSmall">Also in MAINTENANCE.md: ${deps.map((d) => `${esc(d.what.split(" (")[0])} runs out ${esc(date(d.expires))}`).join("; ")}.</p>` : ""}
        ${build.error ? `<p class="hint adBad">No build report (${esc(build.error)}): it is written by each deploy, so the next one adds it.</p>` : `
        <h3 class="adH3">Leaving happening-now.net</h3>${viewLeaving()}
        <h3 class="adH3">Who watches the site</h3>${viewWatchers()}
        <h3 class="adH3">Checks (MAINTENANCE.md)</h3>${viewChecks()}
        <h3 class="adH3">Deploy tools</h3>${viewTools()}`}
        <h3 class="adH3">Email</h3>
        <p class="hint">The feed digest and the reminders come from digest@thegnus.net.</p>
        <button type="button" class="adKitSet" data-upkeep="mail"${probes.mail === "busy" ? " disabled" : ""}>${probes.mail === "busy" ? "Sending…" : "Send a test email"}</button>
        ${probes.mail && probes.mail !== "busy" ? `<p class="adSmall${probes.mail.ok ? "" : " adBad"}">${probes.mail.ok ? `Sent from ${esc(probes.mail.from)} to ${esc(probes.mail.to)}. Check that inbox (and its spam folder).` : `Not sent: ${esc(probes.mail.error || "no answer")}`}</p>` : ""}`;
    }

    async function onClick(e) {
      const b = e.target.closest("[data-upkeep]");
      if (!b) return false;
      if (b.dataset.upkeep === "mail") {
        probes.mail = "busy"; rerender("upkeep");
        probes.mail = await fetch("/v1/admin/test-mail", { method: "POST", credentials: "same-origin" }).then((r) => r.json()).catch(() => ({ error: "no answer" }));
        rerender("upkeep");
        return true;
      }
      const i = +b.dataset.upkeep;
      probes[i] = "busy"; rerender("upkeep");
      const j = await fetch("/v1/admin/probe", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: build.checks[i].probe }) }).then((r) => r.json()).catch(() => ({ error: "no answer" }));
      probes[i] = j.ok ? j.probe : { ok: false, status: 0, ms: 0 };
      rerender("upkeep");
      return true;
    }

    return { load, view, onClick, overdue, left };
  }
  window.HNAdminUpkeep = { create };
})();
