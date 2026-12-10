/* Admin page: the Sharing kit view. Flyers, QR cards and letters for each
 * logo, each with a first-page picture and open / download buttons.
 * The files and their list (files.json) are staged into /admin/kit/ by
 * scripts/stage-public-assets.ps1 from docs/sharing; /admin is behind
 * Cloudflare Access, so this public script holds no kit content itself. */
(function () {
  const KIT = "/admin/kit/";
  const TITLES = {
    flyer: ["Flyer", "Letter size, with QR tear-off tabs. For approved boards."],
    "qr-cards": ["QR cards", "Ten business cards a page (3.5 × 2 in), cut on the lines."],
    "posting-request": ["Posting request", "For whoever approves a board; offers unit news packages."],
    letter: ["Campus letter", "Screens, department news packages, newsletters."],
    "posts-and-listings": ["Posts and listings", "Ready-to-paste text for Mastodon, Reddit, AlternativeTo."],
  };
  const SET_NAMES = { plain: "Posts", "on-air": "On air" };
  const setName = (id) => SET_NAMES[id] || id.charAt(0).toUpperCase() + id.slice(1);

  function create({ esc, rerender, currentView }) {
    let kit = null;      // files.json once loaded
    let failed = "";     // why it could not load
    let picked = "bluebird";
    let loading = false;

    async function load() {
      if (loading || kit) return;
      loading = true;
      try {
        const res = await fetch(KIT + "files.json", { credentials: "same-origin", cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        kit = await res.json();
      } catch (e) {
        failed = e.message;
      }
      loading = false;
      if (currentView() === "kit") rerender("kit");
    }

    function docCard(d) {
      const [title, note] = TITLES[d.kind] || [d.kind, ""];
      const pic = d.jpg
        ? `<a class="adKitPic" href="${esc(KIT + d.pdf)}" target="_blank" rel="noopener"><img src="${esc(KIT + d.jpg)}" alt="${esc(title)}, first page" loading="lazy"></a>`
        : "";
      const odt = d.odt ? `<a href="${esc(KIT + d.odt)}" download>Download .odt</a>` : "";
      return `<article class="adKitDoc">${pic}
        <h3>${esc(title)}</h3><p class="adSmall">${esc(note)}</p>
        <div class="adLinks"><a href="${esc(KIT + d.pdf)}" target="_blank" rel="noopener">Open PDF</a>
        <a href="${esc(KIT + d.pdf)}" download>Download PDF</a>${odt}</div></article>`;
    }

    function view() {
      if (!kit) {
        load();
        if (!failed) return `<p class="adSmall">Loading the kit…</p>`;
        return `<p class="adSmall">The kit isn't here (${esc(failed)}). It is added by each deploy, beta and live, from <code>docs/sharing</code>; on a local dev server it doesn't exist.</p>`;
      }
      const sets = kit.sets || [];
      const set = sets.find((s) => s.id === picked) || sets[0];
      if (!set) return `<p class="adSmall">The kit is empty.</p>`;
      const tabs = sets.map((s) => `<button type="button" class="adKitSet${s.id === set.id ? " active" : ""}" data-kit-set="${esc(s.id)}" aria-pressed="${s.id === set.id}">
          ${s.logo ? `<img src="${esc(KIT + s.logo)}" alt="" width="28" height="28">` : ""}${esc(setName(s.id))}${s.id === "bluebird" ? " · main" : ""}</button>`).join("");
      const images = (set.images || []).map((i) => `<a href="${esc(KIT + i.href)}" download>${esc(i.name)}</a>`).join("");
      return `<p class="adSmall">Edit the .odt in LibreOffice (fill in the [BRACKETED] parts), print the PDF. Rebuilt from <code>docs/sharing</code>; its README says how.</p>
        <div class="adKitSets" role="group" aria-label="Logo set">${tabs}</div>
        <div class="adKitDocs">${(set.docs || []).map(docCard).join("")}</div>
        ${images ? `<h3 class="adH3">Pictures</h3><div class="adLinks">${images}</div>` : ""}`;
    }

    // Switching sets redraws the view; the panel body is replaced on each draw.
    document.getElementById("adDetailBody").addEventListener("click", (e) => {
      const b = e.target.closest("[data-kit-set]");
      if (!b) return;
      picked = b.dataset.kitSet;
      rerender("kit");
    });

    return { view };
  }
  window.HNAdminKit = { create };
})();
