// Settings: the side menu and which section shows (2026-12-09; it replaced
// five tabs of collapsible sections). The menu is built from the page
// itself: each .settingsTabContent is a group (data-tab, data-label) and
// each section header's data-nav is its menu label, so a new section only
// needs those two attributes.
//
// One section shows at a time. On a phone the menu is a screen of its own
// and a section opens in its place, with a back button. The open section is
// remembered in sessionStorage, so it lasts for the visit and a later visit
// starts fresh (desktop: the first section; phone: the menu).
//
// Loaded just before settings.js. Standalone: it never touches cfg.
(() => {
  "use strict";
  const layout = document.getElementById("settingsLayout");
  const navList = document.getElementById("settingsNavList");
  const findInput = document.getElementById("settingsFind");
  const backBtn = document.getElementById("settingsBack");
  if(!(layout && navList)) return;

  const STORE_KEY = "hn_settings_section_v1";
  const GROUP_ORDER = ["news", "weather", "stocks", "general", "system"];
  const phone = window.matchMedia("(max-width: 760px)");

  const groups = GROUP_ORDER
    .map((tab) => document.querySelector(`.settingsTabContent[data-tab="${tab}"]`))
    .filter(Boolean)
    .map((panel) => ({
      tab: panel.dataset.tab,
      label: panel.dataset.label,
      panel,
      sections: [...panel.querySelectorAll(".collapsibleSection")].map((el) => {
        const head = el.querySelector(".collapsibleHeader");
        return { el, name: head?.dataset.section, label: head?.dataset.nav || head?.textContent.trim() };
      }).filter((s) => s.name),
    }));
  const allSections = groups.flatMap((g) => g.sections.map((s) => ({ ...s, group: g })));
  const find = (name) => allSections.find((s) => s.name === name);
  // Some sections stay hidden until their feature is available here
  // (the phone widget, sync): style="display:none" set in the markup or by
  // their own script. The menu leaves those out.
  const available = (s) => s.el.style.display !== "none";

  let current = null;

  navList.innerHTML = groups.map((g) => `
    <div class="settingsNavGroup" data-group="${g.tab}">
      <button type="button" class="settingsNavGroupBtn" data-group-btn="${g.tab}" data-analytics-tab="${g.tab}">${g.label}</button>
      <div class="settingsNavItems">
        ${g.sections.map((s) => `<button type="button" class="settingsNavItem" data-goto="${s.name}" data-analytics-tab="${g.tab}"></button>`).join("")}
      </div>
    </div>`).join("");
  // Labels go in as text, not HTML.
  allSections.forEach((s) => { navList.querySelector(`[data-goto="${s.name}"]`).textContent = s.label; });

  // A section whose status panel carries data-badge (the three sync
  // sections) shows that one word beside its menu entry, so their states
  // can be seen together. The panels' own scripts keep it current.
  function paintBadges(){
    allSections.forEach((s) => {
      const panel = s.el.querySelector("[data-badge]");
      const item = navList.querySelector(`[data-goto="${s.name}"]`);
      let badge = item.querySelector(".navBadge");
      if(!panel){ badge?.remove(); return; }
      if(!badge){ badge = document.createElement("span"); badge.className = "navBadge"; item.appendChild(badge); }
      // Only on a real change: the observer below must not hear its own writes.
      if(badge.textContent !== panel.dataset.badge){ badge.textContent = panel.dataset.badge; badge.title = panel.dataset.badge; }
      const tone = panel.dataset.tone || "muted";
      if(badge.dataset.tone !== tone) badge.dataset.tone = tone;
    });
  }
  paintBadges();
  // Watch the sections, not the menu, so painting a badge never re-triggers it.
  const watch = new MutationObserver(paintBadges);
  allSections.forEach((s) => watch.observe(s.el, { subtree: true, attributes: true, attributeFilter: ["data-badge", "data-tone"] }));

  function refreshAvailability(){
    if(layout.classList.contains("isSearching")) return; // the search owns the menu while it is in use
    allSections.forEach((s) => { navList.querySelector(`[data-goto="${s.name}"]`).hidden = !available(s); });
  }

  function show(name, { focus = false, remember = true } = {}){
    const target = find(name);
    if(!target || !available(target)) return;
    current = target;
    groups.forEach((g) => g.panel.classList.toggle("active", g === target.group));
    allSections.forEach((s) => s.el.classList.toggle("isCurrent", s === target));
    navList.querySelectorAll(".settingsNavGroup").forEach((el) => el.classList.toggle("isOpen", el.dataset.group === target.group.tab));
    navList.querySelectorAll(".settingsNavItem").forEach((el) => {
      if(el.dataset.goto === name) el.setAttribute("aria-current", "page"); else el.removeAttribute("aria-current");
    });
    layout.dataset.view = "section";
    if(remember){
      try{ sessionStorage.setItem(STORE_KEY, name); }catch{ /* private mode: just don't remember */ }
    }
    // The address keeps the group (#news, #stocks...): those are the links
    // other pages already use.
    if(location.hash !== `#${target.group.tab}`) history.replaceState(null, "", `#${target.group.tab}`);
    if(focus){
      const head = target.el.querySelector(".collapsibleHeader");
      head?.setAttribute("tabindex", "-1");
      head?.focus({ preventScroll: true });
    }
    if(phone.matches) window.scrollTo(0, 0);
  }

  function showMenu(){
    layout.dataset.view = "menu";
    window.scrollTo(0, 0);
    navList.querySelector('[aria-current="page"]')?.focus();
  }

  navList.addEventListener("click", (e) => {
    const item = e.target.closest("[data-goto]");
    const group = e.target.closest("[data-group-btn]");
    if(item) show(item.dataset.goto, { focus: phone.matches });
    else if(group){
      const first = groups.find((g) => g.tab === group.dataset.groupBtn)?.sections.find(available);
      if(first) show(first.name, { focus: phone.matches });
    }
  });
  backBtn?.addEventListener("click", showMenu);

  // "Find a setting": keep the menu entries whose label or section text
  // contains every word typed; Enter opens the first one left.
  findInput?.addEventListener("input", () => {
    const words = findInput.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    layout.classList.toggle("isSearching", words.length > 0);
    allSections.forEach((s) => {
      const text = `${s.label} ${s.group.label} ${s.el.textContent}`.toLowerCase();
      const hit = available(s) && words.every((w) => text.includes(w));
      navList.querySelector(`[data-goto="${s.name}"]`).hidden = !hit;
    });
    groups.forEach((g) => {
      const el = navList.querySelector(`[data-group="${g.tab}"]`);
      el.hidden = words.length > 0 && !el.querySelector(".settingsNavItem:not([hidden])");
    });
    if(!words.length){ refreshAvailability(); groups.forEach((g) => { navList.querySelector(`[data-group="${g.tab}"]`).hidden = false; }); }
  });
  findInput?.addEventListener("keydown", (e) => {
    if(e.key !== "Enter") return;
    e.preventDefault();
    const first = navList.querySelector(".settingsNavItem:not([hidden])");
    if(first) show(first.dataset.goto, { focus: true });
  });

  // A hidden section that becomes available (its script found the feature)
  // appears in the menu.
  new MutationObserver(refreshAvailability)
    .observe(layout, { attributes: true, attributeFilter: ["style"], subtree: true });
  refreshAvailability();

  // #news opens a group's first section; #<section name> (a
  // data-section value) opens that section, which is how the news page's
  // Sources button lands on the right list.
  function fromHash(){
    const tab = location.hash.replace(/^#/, "").toLowerCase();
    const section = find(tab);
    if(section && available(section)){ show(section.name); return true; }
    const g = groups.find((x) => x.tab === tab);
    if(!g || g === current?.group) return false;
    const first = g.sections.find(available);
    if(first) show(first.name);
    return !!first;
  }
  window.addEventListener("hashchange", fromHash);

  // Where to start. A transfer or sync link (lifted out of the address by
  // the first script in settings.html) opens the section whose messages it
  // produces; then #group from another page; then this visit's last
  // section; else the first section, or the menu on a phone.
  const linkSection = window.__hnImport ? "import-export" : (window.__hnSync ? "cloud-sync" : "");
  let remembered = "";
  try{ remembered = sessionStorage.getItem(STORE_KEY) || ""; }catch{ /* ignore */ }
  const hashTab = location.hash.replace(/^#/, "").toLowerCase();
  const last = find(remembered);
  if(linkSection) show(linkSection);
  else if(find(hashTab) && fromHash()){ /* a link to one section */ }
  else if(last && available(last) && (!hashTab || last.group.tab === hashTab)) show(last.name);
  else if(!fromHash()){
    show(allSections.find(available).name, { remember: false });
    if(phone.matches) layout.dataset.view = "menu";
  }
})();
