// Makes the site's app icons from one logo: node make-icons.js bluebird <repo>/assets/icons
// icon.svg / icon-192 / icon-512 keep the rounded tile on transparent corners;
// apple-touch-icon and the maskable ones are full-bleed teal (iOS paints
// transparency black, and Android crops maskable icons to its own shape,
// keeping only the middle 80%).
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { inner } = require("./logos");

const [id, outDir] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tile = (px) => `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 120 120">${inner(id)}</svg>`;
const bleed = (px, scale) => `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 120 120"><rect width="120" height="120" fill="#0C3142"/><g transform="translate(${60 - 60 * scale} ${60 - 60 * scale}) scale(${scale})">${inner(id)}</g></svg>`;

(async () => {
  const port = 9300 + Math.floor(Math.random() * 500);
  const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", `--remote-debugging-port=${port}`, "--no-first-run",
    `--user-data-dir=${fs.mkdtempSync(path.join(require("os").tmpdir(), "ic-"))}`, "about:blank"], { stdio: "ignore" });
  let target;
  for (let i = 0; i < 50 && !target; i++) { await sleep(200); try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"); } catch {} }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let n = 0; const pending = new Map();
  ws.addEventListener("message", (m) => { const d = JSON.parse(m.data); pending.get(d.id)?.(d); pending.delete(d.id); });
  const send = (method, params = {}) => new Promise((r) => { const i = ++n; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Page.enable");
  await send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
  const shoot = async (markup, px, file) => {
    await send("Emulation.setDeviceMetricsOverride", { width: px, height: px, deviceScaleFactor: 1, mobile: false });
    const html = path.join(__dirname, "_icon.html");
    fs.writeFileSync(html, `<!doctype html><html><head><style>html,body{margin:0;overflow:hidden;background:transparent}svg{display:block}</style></head><body>${markup}</body></html>`);
    await send("Page.navigate", { url: "file:///" + html.replace(/\\/g, "/") });
    await sleep(400);
    const shot = await send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: px, height: px, scale: 1 } });
    fs.writeFileSync(path.join(outDir, file), Buffer.from(shot.result.data, "base64"));
    console.log("wrote", file);
  };
  await shoot(tile(192), 192, "icon-192.png");
  await shoot(tile(512), 512, "icon-512.png");
  await shoot(bleed(180, 0.9), 180, "apple-touch-icon.png");
  await shoot(bleed(192, 0.64), 192, "icon-maskable-192.png");
  await shoot(bleed(512, 0.64), 512, "icon-maskable-512.png");
  fs.writeFileSync(path.join(outDir, "icon.svg"), tile(120).replace('width="120" height="120" ', 'role="img" aria-label="Happening Now logo" '));
  fs.writeFileSync(path.join(outDir, "icon-maskable.svg"), bleed(120, 0.64).replace('width="120" height="120" ', ""));
  console.log("wrote icon.svg, icon-maskable.svg");
  fs.unlinkSync(path.join(__dirname, "_icon.html"));
  chrome.kill();
  process.exit(0);
})();
