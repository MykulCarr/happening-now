// Draws every logo to PNG (logo-<id>.png) and a QR code with that logo in
// the middle (qr-<id>.png), using headless Chrome, then reads each QR back
// with jsQR so a code that doesn't scan never reaches a flyer.
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const QR = require("qrcode");
const jsQR = require("jsqr");
const { PNG } = require("pngjs");
const { IDS, svg, inner } = require("./logos");

const URL = "https://happening-now.net";
const OUT = path.join(__dirname, "art");
const PX = 1024;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function qrSvg(id) {
  const q = await QR.toString(URL, { type: "svg", errorCorrectionLevel: "H", margin: 2, color: { dark: "#0C3142", light: "#FFFFFF" } });
  const n = Number(q.match(/viewBox="0 0 (\d+) \d+"/)[1]);
  const body = q.replace(/^.*?<svg[^>]*>/s, "").replace(/<\/svg>\s*$/, "");
  const s = n * 0.24, at = (n - s) / 2, pad = s * 0.1; // logo is 24% of the width, H level recovers 30%
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PX}" height="${PX}" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges">${body}` +
    `<rect x="${at - pad}" y="${at - pad}" width="${s + 2 * pad}" height="${s + 2 * pad}" rx="${s * 0.26}" fill="#FFFFFF"/>` +
    `<svg x="${at}" y="${at}" width="${s}" height="${s}" viewBox="0 0 120 120" shape-rendering="geometricPrecision">${inner(id)}</svg></svg>`;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const port = 9300 + Math.floor(Math.random() * 500);
  const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", `--remote-debugging-port=${port}`, "--no-first-run",
    `--user-data-dir=${fs.mkdtempSync(path.join(require("os").tmpdir(), "lg-"))}`, "about:blank"], { stdio: "ignore" });
  let target;
  for (let i = 0; i < 50 && !target; i++) { await sleep(200); try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"); } catch {} }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0; const pending = new Map();
  ws.addEventListener("message", (m) => { const d = JSON.parse(m.data); pending.get(d.id)?.(d); pending.delete(d.id); });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: PX, height: PX, deviceScaleFactor: 1, mobile: false });
  await send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });

  const shoot = async (markup, file) => {
    const html = path.join(OUT, "_page.html");
    fs.writeFileSync(html, `<!doctype html><html><head><style>html,body{margin:0;overflow:hidden;background:transparent}svg{display:block}</style></head><body>${markup}</body></html>`);
    await send("Page.navigate", { url: "file:///" + html.replace(/\\/g, "/") });
    await sleep(500);
    const shot = await send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: PX, height: PX, scale: 1 } });
    fs.writeFileSync(path.join(OUT, file), Buffer.from(shot.result.data, "base64"));
  };

  let bad = 0;
  for (const logo of IDS) {
    fs.writeFileSync(path.join(OUT, `logo-${logo}.svg`), svg(logo));
    await shoot(svg(logo, PX), `logo-${logo}.png`);
    await shoot(await qrSvg(logo), `qr-${logo}.png`);
    const png = PNG.sync.read(fs.readFileSync(path.join(OUT, `qr-${logo}.png`)));
    const read = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
    const ok = read?.data === URL;
    if (!ok) bad++;
    console.log(logo.padEnd(12), ok ? "QR scans: " + read.data : "QR DOES NOT SCAN");
  }
  fs.unlinkSync(path.join(OUT, "_page.html"));
  chrome.kill();
  process.exit(bad ? 1 : 0);
})();
