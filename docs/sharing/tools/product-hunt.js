// Product Hunt art: a 240 x 240 thumbnail and 1270 x 760 gallery images
// (a cover card, then real screenshots of the live site), written to
// ../product-hunt/. Run: node product-hunt.js   (needs Chrome installed)
// Analytics hosts are blocked so these visits are never counted.
const fs = require("fs");
const path = require("path");
const os = require("os");
const { spawn } = require("child_process");
const { svg } = require("./logos");

const SITE = "https://thegnus.net";
const OUT = path.join(__dirname, "..", "product-hunt");
const W = 1270, H = 760;
// A neutral, well-known place for the weather shots (downtown Chicago, not
// anyone's home), saved the way a reader typing a ZIP would save it.
const ZIP = "60601";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const COVER = `<!doctype html><html><head><style>
html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden}
body{display:flex;align-items:center;justify-content:center;gap:64px;
  background:linear-gradient(135deg,#0C3142 0%,#123F55 100%);font-family:"Segoe UI",Arial,sans-serif;color:#F5F1E6}
svg{border-radius:56px;box-shadow:0 18px 50px rgba(0,0,0,.35)}
h1{margin:0;font-size:84px;letter-spacing:1px;color:#4ADE80;font-weight:800}
p{margin:14px 0 0;font-size:36px;color:#E2E8F0}
.url{margin-top:34px;font-size:30px;color:#FBBF24}
.by{margin-top:10px;font-size:24px;font-style:italic;color:#E8DCC4}
</style></head><body>${svg("gnu", 300)}
<div><h1>THE GNUS!</h1><p>Free news, weather and markets</p><p>on one calm page. No account, no ads.</p>
<p class="url">thegnus.net</p><p class="by">brought to you by an implausibility of gnus</p></div></body></html>`;

const SHOTS = [
  ["gallery-2-news.png", "/"],
  ["gallery-3-weather.png", "/weather"],
  ["gallery-4-markets.png", "/markets"],
  ["gallery-5-today.png", "/widget?w=all"],
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const port = 9300 + Math.floor(Math.random() * 500);
  const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", `--remote-debugging-port=${port}`, "--no-first-run",
    `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "ph-"))}`, "about:blank"], { stdio: "ignore" });
  let target;
  for (let i = 0; i < 50 && !target; i++) { await sleep(200); try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"); } catch {} }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0; const pending = new Map();
  ws.addEventListener("message", (m) => { const d = JSON.parse(m.data); pending.get(d.id)?.(d); pending.delete(d.id); });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const shot = async (file, size) => {
    const s = await send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: size[0], height: size[1], scale: 1 } });
    fs.writeFileSync(path.join(OUT, file), Buffer.from(s.result.data, "base64"));
    console.log("wrote", file);
  };
  const show = async (url, size, wait) => {
    await send("Emulation.setDeviceMetricsOverride", { width: size[0], height: size[1], deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url });
    await sleep(wait);
  };

  await send("Page.enable");
  await send("Network.enable");
  await send("Network.setBlockedURLs", { urls: ["*googletagmanager.com*", "*google-analytics.com*", "*analytics.happening-now.net*", "*analytics.thegnus.net*", "*cloudflareinsights.com*"] });
  await send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } }); // transparent tile corners

  // Thumbnail and cover are drawn from local HTML.
  const tmp = path.join(OUT, "_page.html");
  fs.writeFileSync(tmp, `<!doctype html><style>html,body{margin:0}svg{display:block}</style>${svg("gnu", 240)}`);
  await show("file:///" + tmp.replace(/\\/g, "/"), [240, 240], 500);
  await shot("thumbnail-240.png", [240, 240]);
  fs.writeFileSync(tmp, COVER);
  await show("file:///" + tmp.replace(/\\/g, "/"), [W, H], 500);
  await shot("gallery-1-cover.png", [W, H]);
  fs.unlinkSync(tmp);

  // The live site with only a ZIP set (everything else is the default a new
  // visitor gets). A saved config also skips the first-visit welcome box.
  await show(SITE + "/about", [W, H], 3000);
  await send("Runtime.evaluate", { expression: `localStorage.setItem("jas_cfg_v3", JSON.stringify({ zipCode: "${ZIP}" }))` });
  for (const [file, p] of SHOTS) {
    await show(SITE + p, [W, H], 9000);
    await shot(file, [W, H]);
  }
  chrome.kill();
  process.exit(0);
})();
