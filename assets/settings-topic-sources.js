// Outlets per news category (#hgcjt, 2026-12-12; option A of the category
// source picker mock-up Mike chose). In Settings > Categories, tapping a
// turned-on category's name in the tab-order list shows its outlets below it,
// with the tools National has: Browse (only that category's curated,
// free-to-read list), peek, add, remove, up/down and a headline count.
//
// A category is saved in cfg.topicSources only once the reader changes it;
// until then it follows data/topic-sources.json, so outlets we add later show
// up on their own. "Reset to our picks" removes the saved list again.
// App.getTopicSources (common-sources.js) is what the news page reads.
(function () {
  "use strict";
  const App = window.App;
  const S = (App.settingsPage ||= {});
  const MAX = 8;                        // the category's tab shows 8 cards
  const EDIT_KEY = "hn_topic_edit_v1";  // sessionStorage: set by the news page's Sources button
  const esc = (s) => App.escapeHtml(String(s ?? ""));

  let current = "";   // the category being edited
  let shown = [];     // what it shows now, in order (saved or ours)
  let gen = 0;        // drops an older render that finishes late

  function save(list, message) {
    const topicSources = { ...(App.cfg.topicSources || {}) };
    if (list) topicSources[current] = list.map(({ name, rss, site, headlinesCount }) => ({ name, rss, site: site || "", headlinesCount: headlinesCount || 6 }));
    else delete topicSources[current];
    const saved = App.saveConfig({ ...App.cfg, topicSources });
    S.cfg.topicSources = saved.topicSources;  // keep the page's other settings as they are
    shown = list ? saved.topicSources[current] : shown;
    S.setStatus(message, "saved");
    render();
  }

  function add(entry) {
    if (shown.some((s) => s.rss === entry.rss)) return "That one is already in this category.";
    if (shown.length >= MAX) return `This tab shows up to ${MAX} outlets. Remove one first.`;
    save([...shown, { name: entry.name || "Source", rss: entry.rss, site: entry.site || "", headlinesCount: 6 }], `Added ${entry.name || "source"}`);
    return "";
  }

  async function browse(btn, topic) {
    const entries = await App.getTopicEntries(topic.id);
    window.NewsPicker?.open({
      scope: topic.id,
      topic: { title: topic.title, emoji: topic.emoji, entries },
      returnFocus: btn,
      isAdded: (rss) => shown.some((s) => s.rss === rss),
      add,
      remove: (rss) => save(shown.filter((s) => s.rss !== rss), "Removed"),
      addCustom: async (rss) => {
        const meta = (await S.lookupRssSourceMeta?.(rss)) || {};
        return add({ name: meta.name || "Source", rss, site: meta.site || "" });
      },
    });
  }

  function row(s, i) {
    let host = "";
    try { host = new URL(s.site || s.rss).hostname.replace(/^www\./, ""); } catch {}
    const el = document.createElement("div");
    el.className = "srcRow";
    el.innerHTML = `
      <img class="srcRowIcon" alt="" loading="lazy" src="${esc(App.faviconUrl(s.site || s.rss, 32))}">
      <div class="srcRowText">
        <div class="srcRowName">${esc(s.name || host || "Source")}</div>
        <div class="srcRowHost">${esc(host)}</div>
      </div>
      <div class="srcRowCount" role="group" aria-label="Headlines shown">
        <button type="button" class="srcRowBtn" data-count="-1" aria-label="Fewer headlines">−</button>
        <span class="srcRowCountNum">${s.headlinesCount || 6} headlines</span>
        <button type="button" class="srcRowBtn" data-count="1" aria-label="More headlines">+</button>
      </div>
      <div class="srcRowMove">
        <button type="button" class="srcRowBtn" data-move="-1" aria-label="Move up" ${i === 0 ? "disabled" : ""}>↑</button>
        <button type="button" class="srcRowBtn" data-move="1" aria-label="Move down" ${i === shown.length - 1 ? "disabled" : ""}>↓</button>
      </div>
      <button type="button" class="srcRowBtn srcRowRemove" aria-label="Remove ${esc(s.name || "source")}">✕</button>`;
    el.querySelectorAll("[data-count]").forEach((b) => b.addEventListener("click", () => {
      const n = Math.max(1, Math.min(20, (s.headlinesCount || 6) + Number(b.dataset.count)));
      if (n !== s.headlinesCount) save(shown.map((x, j) => (j === i ? { ...x, headlinesCount: n } : x)), `${s.name}: ${n} headlines`);
    }));
    el.querySelectorAll("[data-move]").forEach((b) => b.addEventListener("click", () => {
      const j = i + Number(b.dataset.move), next = [...shown];
      [next[i], next[j]] = [next[j], next[i]];
      save(next, "Reordered");
    }));
    el.querySelector(".srcRowRemove").addEventListener("click", () => save(shown.filter((_, j) => j !== i), `Removed ${s.name || "source"}`));
    return el;
  }

  async function render() {
    const box = document.getElementById("topicOutlets");
    if (!box) return;
    const my = ++gen;
    const enabled = await App.getEnabledTopics().catch(() => []);
    const asked = sessionStorage.getItem(EDIT_KEY);
    if (asked) { sessionStorage.removeItem(EDIT_KEY); current = asked; }
    if (!enabled.some((t) => t.id === current)) current = enabled[0]?.id || "";
    const topic = enabled.find((t) => t.id === current);
    const list = topic ? (await App.getTopicSources(current)).slice(0, MAX) : [];
    if (my !== gen) return;
    shown = list;

    document.querySelectorAll("#topicOrder [data-edit]").forEach((b) => {
      const on = b.dataset.edit === current;
      b.classList.toggle("isSel", on);
      b.setAttribute("aria-pressed", String(on));
    });
    if (!topic) { box.innerHTML = ""; return; }

    const own = Array.isArray(App.cfg.topicSources?.[current]);
    box.innerHTML = `
      <h3 class="topicOutletsTitle">${esc(topic.emoji)} ${esc(topic.title)}: outlets</h3>
      <div class="topicOutletsFollow">${own
        ? `You've changed this list, so it's yours. <button type="button" class="btn" data-reset>Reset to our picks</button>`
        : "Following our picks: outlets we add to this category later show up on their own."}</div>
      <div class="newsEditorToolbar"><button type="button" class="btn primary newsAddTriggerBtn" data-browse>Browse sources</button></div>
      <div class="srcList"></div>`;
    const listEl = box.querySelector(".srcList");
    if (!shown.length) listEl.innerHTML = `<div class="hint">No outlets in this category. Tap <strong>Browse sources</strong> to pick some.</div>`;
    shown.forEach((s, i) => listEl.appendChild(row(s, i)));
    box.querySelector("[data-reset]")?.addEventListener("click", () => save(null, `${topic.label}: back to our picks`));
    const browseBtn = box.querySelector("[data-browse]");
    browseBtn.addEventListener("click", () => browse(browseBtn, topic));
  }

  S.renderTopicSources = render;
  S.showTopicSources = (id) => { current = id; render(); };
})();
