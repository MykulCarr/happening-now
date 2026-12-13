/* About: What's new entries Mike writes on /admin (admin round 5,
 * 2026-12-13), from /v1/whatsnew. Each goes at the top of its month in the
 * list (a month not on the page yet gets its own heading). The entries
 * written into about.html stay as they are. Text only: built with
 * textContent, never as HTML.
 */
(function () {
  "use strict";
  const head = document.getElementById("whats-new");
  if (!head) return;
  const monthOf = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  fetch(`${window.App?.API_ORIGIN || ""}/v1/whatsnew`).then((r) => r.json()).then((j) => {
    const list = Array.isArray(j?.whatsnew) ? j.whatsnew : [];
    // Oldest first, each put on top, so the newest ends up first.
    for (const e of [...list].reverse()) {
      const month = monthOf(e.date);
      // The month's heading, or the first older one to go in front of.
      let label = null, older = null, last = head;
      for (let n = head.nextElementSibling; n && n.tagName !== "H2"; n = n.nextElementSibling) {
        last = n;
        if (n.tagName !== "P") continue;
        if (n.textContent.trim() === month) { label = n; break; }
        if (!older && Date.parse(`1 ${n.textContent.trim()}`) < Date.parse(`${e.date.slice(0, 7)}-01T12:00:00`)) older = n;
      }
      if (!label) {
        label = document.createElement("p");
        label.className = "hint";
        label.appendChild(document.createElement("strong")).textContent = month;
        const ul = document.createElement("ul");
        ul.className = "hint";
        if (older) older.before(label, ul); else last.after(label, ul);
      }
      const ul = label.nextElementSibling;
      const li = document.createElement("li");
      li.appendChild(document.createElement("strong")).textContent = e.title;
      li.append(` ${e.body}`);
      ul.prepend(li);
    }
  }).catch(() => {});
})();
