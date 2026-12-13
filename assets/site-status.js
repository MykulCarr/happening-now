// Site-wide trouble notices: offline, our daily limit, our service down, or a
// problem we have posted in /status.json. Design and wording: the "When
// things go wrong" canvas, approved 2026-12-09 (docs in CLAUDE.md).
//
// It asks /v1/health only when one of our own /v1 calls has failed in a way
// our API never answers (a network error, or a page that is not our JSON),
// so a normal visit costs no extra request. Our API's own errors are JSON
// (a publisher that is down, say) and are left to the card that asked.
// The health answer tells the cases apart:
//   our JSON           -> all well (if a notice was up, reload for fresh data)
//   text with "1027"   -> Cloudflare's free daily limit; back at 00:00 UTC
//   anything else      -> our service is down; try again every minute
// Load right after common.js so it is watching before page scripts fetch.
(function () {
  const App = window.App;
  const API = new URL(App.API_ORIGIN || location.origin);
  const HEALTH_URL = `${App.API_ORIGIN}/v1/health`;
  const CLOSED_KEY = "hn_status_closed_v1"; // sessionStorage: closed for this visit

  const ICONS = {
    limit: '<svg class="hnAnim" viewBox="0 0 80 50" aria-hidden="true"><path d="M14 42A26 26 0 0 1 66 42" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="7" stroke-linecap="round"/><line class="hnNeedle" x1="40" y1="42" x2="40" y2="20" stroke="#f0a04b" stroke-width="4" stroke-linecap="round"/><circle cx="40" cy="42" r="4" fill="currentColor"/></svg>',
    down: '<svg class="hnAnim" viewBox="0 0 80 50" aria-hidden="true"><circle class="hnSpin" cx="27" cy="27" r="13" fill="none" stroke="currentColor" stroke-opacity=".6" stroke-width="7" stroke-dasharray="5 4"/><circle class="hnJam" cx="53" cy="27" r="13" fill="none" stroke="#f0a04b" stroke-width="7" stroke-dasharray="5 4"/></svg>',
    offline: '<svg class="hnAnim" viewBox="0 0 80 50" aria-hidden="true"><path d="M4 26H18" stroke="currentColor" stroke-width="3"/><g class="hnPlug"><rect x="16" y="16" width="16" height="20" rx="4" fill="currentColor"/><rect x="32" y="20" width="7" height="3" fill="currentColor"/><rect x="32" y="29" width="7" height="3" fill="currentColor"/></g><rect x="58" y="12" width="18" height="28" rx="5" fill="currentColor" fill-opacity=".4"/></svg>',
    notice: '<svg class="hnAnim" viewBox="0 0 80 50" aria-hidden="true"><path d="M22 44L30 8H38L46 44Z" fill="#f0a04b"/><path d="M26 26H42L44 33H24Z" fill="#fff"/><g class="hnTap"><rect x="56" y="18" width="5" height="24" rx="2" fill="currentColor"/><circle cx="58.5" cy="16" r="7" fill="currentColor"/></g></svg>',
    phone: '<svg class="hnAnim" viewBox="0 0 40 40" aria-hidden="true"><path class="hnRing" d="M11 5C8 5 5 8 6 12C8 21 19 32 28 34C32 35 35 32 35 29V25L28 22L24 26C19 24 16 21 14 16L18 12L15 5Z" fill="currentColor"/></svg>',
    tape: '<svg class="hnAnim" viewBox="0 0 80 24" aria-hidden="true"><circle class="hnSpin" cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="4 3"/><path class="hnTape" d="M22 12H80" stroke="#f0a04b" stroke-width="3" stroke-dasharray="8 8"/></svg>',
  };

  const OUR_TROUBLE = "Nothing saved from this source yet. It's back when we are (see the note above).";
  let problem = null;     // "offline" | "limit" | "down"
  let notice = null;      // { title, message, until }: posted from /admin, else /status.json
  let shown = null;       // what the bar shows now, so we know when it clears
  let retryAt = 0;
  let lastCheck = 0;
  let checking = false;
  let tick = 0;

  const nextUtcMidnight = () => { const d = new Date(); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1); };
  const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", timeZoneName: "short" });
  const dayAndTime = (ms) => new Date(ms).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  function left(ms) {
    const m = Math.max(0, Math.ceil(ms / 60000));
    return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
  }

  // [kind, bold headline, the rest]. The most basic problem wins.
  function current() {
    if (problem === "offline") return ["offline", "You're off the grid.", "Your device isn't connected. Anything saved earlier is still shown; we'll refresh the moment you're back."];
    if (problem === "limit") {
      const back = nextUtcMidnight();
      return ["limit", "We read the whole internet today.", `The Gnus runs on a free daily allowance, and you used every drop (thank you). Live news and prices return at ${clock(back)} (in ${left(back - Date.now())}). Weather still works, and anything saved earlier is still shown.`];
    }
    if (problem === "down") {
      const s = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
      return ["down", "The presses are jammed.", `Our news service isn't answering. We've been alerted and we're on it. Trying again in ${s}s.`];
    }
    if (notice) return ["notice", notice.title || "We know. We're fixing it.", `${notice.message}${notice.until ? ` Expected back ${dayAndTime(Date.parse(notice.until))}.` : ""}`];
    return null;
  }

  function render() {
    const now = current();
    let bar = document.getElementById("siteStatusBar");
    const closed = sessionStorage.getItem(CLOSED_KEY);
    if (!now || closed === now[0] + ":" + now[1]) { bar?.remove(); return; }
    if (!bar || bar.dataset.kind !== now[0]) {
      bar?.remove();
      bar = document.createElement("div");
      bar.id = "siteStatusBar";
      bar.dataset.kind = now[0];
      bar.className = `siteStatusBar ${now[0]}`;
      bar.setAttribute("role", "status");
      bar.innerHTML = `${ICONS[now[0]]}<div class="siteStatusText"></div><button type="button" class="siteStatusClose" aria-label="Close this notice">×</button>`;
      bar.querySelector("button").addEventListener("click", () => {
        sessionStorage.setItem(CLOSED_KEY, now[0] + ":" + now[1]);
        bar.remove();
      });
      const host = document.querySelector("main.container") || document.body;
      host.insertBefore(bar, host.firstChild);
    }
    bar.querySelector(".siteStatusText").innerHTML = `<b>${App.escapeHtml(now[1])}</b> ${App.escapeHtml(now[2])}`;
  }

  // One check at a time, and none more often than every 20 seconds.
  async function check() {
    if (checking || Date.now() - lastCheck < 20000) return;
    checking = true;
    lastCheck = Date.now();
    const before = problem;
    try {
      if (!navigator.onLine) { problem = "offline"; return; }
      const res = await realFetch(HEALTH_URL, { cache: "no-store" });
      const text = await res.text();
      if (res.ok && text.includes('"ok"')) problem = null;
      else problem = /\b1027\b/.test(text) ? "limit" : "down";
    } catch {
      problem = navigator.onLine ? "down" : "offline";
    } finally {
      checking = false;
      if (problem === "down") retryAt = Date.now() + 60000;
      if (problem === "limit") retryAt = nextUtcMidnight() + 30000;
      // A problem just cleared: the page is missing data, so start afresh.
      if (before && !problem) { location.reload(); return; }
      render();
      // Cards that blamed their publisher were wrong: the trouble is ours.
      if (problem) document.querySelectorAll(".sourceDown span").forEach((el) => { el.textContent = OUR_TROUBLE; });
    }
  }

  // Watch our own /v1 calls (only watch: the call itself is untouched).
  const realFetch = window.fetch.bind(window);
  const isOurs = (input) => {
    try {
      const url = new URL(typeof input === "string" ? input : input.url, location.href);
      return url.origin === API.origin && url.pathname.startsWith("/v1/") && url.pathname !== "/v1/health";
    } catch { return false; }
  };
  window.fetch = async function (input, init) {
    const ours = isOurs(input);
    try {
      const res = await realFetch(input, init);
      if (ours && !res.ok && !(res.headers.get("content-type") || "").includes("json")) check();
      return res;
    } catch (err) {
      if (ours && err?.name !== "AbortError") check();
      throw err;
    }
  };

  window.addEventListener("offline", () => { problem = "offline"; render(); });
  window.addEventListener("online", () => { lastCheck = 0; check(); });

  // Countdowns, and the retries behind them; rests while the page is hidden.
  setInterval(() => {
    if (document.hidden || !problem) return;
    if ((problem === "down" || problem === "limit") && Date.now() >= retryAt) { lastCheck = 0; check(); return; }
    if (++tick % 5 === 0 || problem === "down") render();
  }, 1000);

  // A posted problem: { "title": "...", "message": "...", "until": "<ISO time>" }.
  // Mike posts it from /admin (/v1/notice, the Worker's notice.mjs); the
  // static /status.json is the fallback, since it still loads on a limit
  // day when /v1 can't answer. Either hides itself once `until` has passed,
  // so a forgotten notice can't linger. Both go around the fetch watcher
  // above: neither should be what decides the site is down.
  const live = (s) => s?.message && (!s.until || Date.parse(s.until) > Date.now()) ? s : null;
  Promise.all([
    realFetch(`${App.API_ORIGIN || ""}/v1/notice`).then((r) => r.json()).then((j) => j?.notice).catch(() => null),
    realFetch("/status.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]).then(([posted, file]) => {
    notice = live(posted) || live(file);
    if (notice) render();
  });

  if (!navigator.onLine) { problem = "offline"; render(); } // scripts are deferred, so the page is there

  // For /admin's Examples view: the bar readers would see for `kind`, built
  // from the same wording, without changing what this page shows. A posted
  // notice uses `sample` ({ title, message, until }) for its text.
  function example(kind, sample) {
    const keep = [problem, notice, retryAt];
    problem = kind === "notice" ? null : kind;
    notice = kind === "notice" ? sample : null;
    retryAt = Date.now() + 42000;
    const [k, head, rest] = current();
    [problem, notice, retryAt] = keep;
    return `<div class="siteStatusBar ${k}">${ICONS[k]}<div class="siteStatusText"><b>${App.escapeHtml(head)}</b> ${App.escapeHtml(rest)}</div></div>`;
  }

  App.statusIcons = ICONS;
  // news.js asks this before blaming a publisher for an empty card.
  App.siteStatus = { problem: () => problem, ourTrouble: OUR_TROUBLE, example };
})();
