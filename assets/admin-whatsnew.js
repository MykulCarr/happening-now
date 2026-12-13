/* /admin: the What's new tile (admin round 5, 2026-12-13). Entries written
 * here show at the top of About's "What's new" (assets/whats-new-live.js,
 * from /v1/whatsnew); the ones already in about.html stay there, so search
 * engines keep seeing them. Saved through /v1/admin/whatsnew (Access login
 * and same-origin, checked in the Worker's admin.mjs; content.mjs keeps it
 * to plain text). Each change saves the whole list at once.
 */
(function () {
  "use strict";
  function create({ esc, rerender, currentView }) {
    let list = null, editing = -1, msg = "";

    async function load() {
      const j = await fetch("/v1/admin/whatsnew", { credentials: "same-origin", cache: "no-store" }).then((r) => r.json()).catch(() => ({ error: "no answer" }));
      list = j.ok ? j.whatsnew : { error: j.error || "no answer" };
      if (currentView() === "whatsnew") rerender("whatsnew");
    }
    const count = () => (Array.isArray(list) ? list.length : null);
    const fmt = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

    function view() {
      if (!list) { load(); return `<p class="hint">Loading…</p>`; }
      if (list.error) return `<p class="hint adBad">Couldn't read the entries (${esc(list.error)}).</p>`;
      const e = list[editing] || { date: today(), title: "", body: "" };
      const rows = list.map((x, i) => `<div style="padding:10px 0;border-top:1px solid var(--border)">
          <div><b>${esc(x.title)}</b> <span class="adSmall">${esc(fmt(x.date))}</span></div>
          <p class="adSmall" style="margin:4px 0">${esc(x.body)}</p>
          <div class="adKitSets"><button type="button" class="adKitSet" data-wn="edit:${i}">Edit</button><button type="button" class="adKitSet" data-wn="del:${i}">Delete</button></div></div>`).join("");
      return `<p class="hint">These show at the top of the What's new list on <a href="/about#whats-new" target="_blank" rel="noopener">About</a>, under their month, within about five minutes. Plain text only.</p>
        <h3 class="adH3">${editing >= 0 ? "Edit the entry" : "Add an entry"}</h3>
        <input type="date" id="adWnDate" class="adInput" value="${esc(e.date)}" aria-label="Date" style="max-width:180px">
        <input id="adWnTitle" class="adInput" maxlength="100" value="${esc(e.title)}" placeholder="Headline, like: Pictures that change with the day" aria-label="Headline" style="margin-top:8px">
        <textarea id="adWnBody" class="adInput" maxlength="1200" rows="4" placeholder="What changed, in a sentence or three" aria-label="What changed" style="margin-top:8px;padding:10px 12px">${esc(e.body)}</textarea>
        <div class="adKitSets" style="margin-top:8px"><button type="button" class="adKitSet" data-wn="save">${editing >= 0 ? "Save changes" : "Add it"}</button>
          ${editing >= 0 ? `<button type="button" class="adKitSet" data-wn="cancel">Cancel</button>` : ""}</div>
        ${msg ? `<p class="adSmall">${esc(msg)}</p>` : ""}
        <h3 class="adH3">Entries (${list.length})</h3>${rows || `<p class="hint">None yet. The entries already on About stay as they are.</p>`}`;
    }

    async function save(next, done) {
      const j = await fetch("/v1/admin/whatsnew", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ list: next }) }).then((r) => r.json()).catch(() => ({ error: "no answer" }));
      if (j.ok) { list = j.whatsnew; editing = -1; msg = done; } else msg = `Not saved: ${j.error || "no answer"}`;
    }

    async function onClick(ev) {
      const b = ev.target.closest("[data-wn]");
      if (!b) return false;
      const [act, arg] = b.dataset.wn.split(":"), i = +arg;
      msg = "";
      if (act === "edit") editing = i;
      if (act === "cancel") editing = -1;
      if (act === "del" && confirm(`Delete "${list[i].title}"?`)) await save(list.filter((_, n) => n !== i), "Deleted.");
      if (act === "save") {
        const val = (id) => document.getElementById(id)?.value || "";
        const entry = { date: val("adWnDate"), title: val("adWnTitle").trim(), body: val("adWnBody").trim() };
        if (!entry.title || !entry.body) msg = "It needs a headline and some words.";
        else await save(editing >= 0 ? list.map((x, n) => (n === editing ? entry : x)) : [entry, ...list], "Saved. About shows it within about five minutes.");
      }
      rerender("whatsnew");
      return true;
    }

    return { load, view, onClick, count };
  }
  window.HNAdminWhatsNew = { create };
})();
