// One set of printables per logo idea, in kit/<logo>/:
//   flyer (poster with QR + tear-offs), qr-cards (ten 3.5 x 2 in cards),
//   letter and posting-request (with a logo letterhead).
// Needs art/ from render-logos.js first.
const fs = require("fs");
const path = require("path");
const { Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, Header,
  AlignmentType, BorderStyle, TextDirection, VerticalAlign, HeightRule, ShadingType, LevelFormat } = require("docx");
const { IDS, NAMES } = require("./logos");
const QR = require("qrcode");
const jsQR = require("jsqr");
const { PNG } = require("pngjs");

const SITE = "thegnus.net";
// The credit line under the name, as on the About page and the logo card.
const CREDIT = "brought to you by an implausibility of gnus";
const TEAL = "0C3142", ORANGE = "C8641A", GREEN = "4ADE80", DKGREEN = "1E8F4E", GREY = "4A5D63", CREAM = "F5F1E6";
const FONT = "Arial";
const LETTER = { width: 12240, height: 15840 };

const run = (text, o = {}) => new TextRun({ text, font: FONT, ...o });
const para = (children, o = {}) => new Paragraph({ children, ...o });
const img = (file, px) => new ImageRun({ type: "png", data: fs.readFileSync(file), transformation: { width: px, height: px } });
const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const noBorders = { top: none, bottom: none, left: none, right: none };
const cell = (w, children, o = {}) => new TableCell({ width: { size: w, type: WidthType.DXA }, borders: noBorders, children, ...o });
const table = (widths, rows, o = {}) => new Table({ width: { size: widths.reduce((a, b) => a + b), type: WidthType.DXA }, columnWidths: widths,
  borders: { ...noBorders, insideHorizontal: none, insideVertical: none }, rows, ...o });
const shade = (fill) => ({ fill, type: ShadingType.CLEAR, color: "auto" });
// The logo lockup every document uses (Mike's pick, 2026-12-10): the logo tile,
// then THE GNUS! with the tagline under it; the tagline line ends with the
// address where one is wanted. The site's About page shows the same lockup
// without the address (.brandLockup in assets/styles.css).
const TAGLINE = "free news, weather and markets";
const lockup = (logo, { width, px, name, tag, withSite = true, tagline = TAGLINE, credit = false }) => table([px * 15 + 200, width - px * 15 - 200], [new TableRow({ children: [
  cell(px * 15 + 200, [para([img(logo, px)])], { verticalAlign: VerticalAlign.CENTER }),
  cell(width - px * 15 - 200, [
    para([run("THE GNUS!", { bold: true, size: name, color: DKGREEN })]),
    para([run(withSite ? `${tagline}  ·  ${SITE}` : tagline, { size: tag, color: GREY })]),
    ...(credit ? [para([run(CREDIT, { italics: true, size: tag - 2, color: GREY })])] : []),
  ], { verticalAlign: VerticalAlign.CENTER }),
] })]);
const save = async (dir, name, title, sections, extra = {}) => {
  const doc = new Document({ creator: "The Gnus", title, sections, ...extra });
  fs.writeFileSync(path.join(dir, name + ".docx"), await Packer.toBuffer(doc));
};

// ---------- Flyer: dark banner, pitch + big QR, tear-off tabs ----------
function flyer(logo, qr, tabQr) {
  const M = 720, CONTENT = LETTER.width - 2 * M;
  const banner = table([2400, CONTENT - 2400], [new TableRow({ children: [
    cell(2400, [para([img(logo, 140)], { alignment: AlignmentType.CENTER })], { shading: shade(TEAL), verticalAlign: VerticalAlign.CENTER, margins: { top: 200, bottom: 200, left: 200 } }),
    cell(CONTENT - 2400, [
      para([run("THE GNUS!", { bold: true, size: 76, color: GREEN })], { spacing: { after: 60 } }),
      para([run("News, weather and markets on one calm page.", { bold: true, size: 32, color: "FFFFFF" })]),
      para([run(CREDIT, { italics: true, size: 22, color: "E8DCC4" })], { spacing: { before: 60 } }),
    ], { shading: shade(TEAL), verticalAlign: VerticalAlign.CENTER, margins: { right: 240 } }),
  ] })]);
  const strip = table([CONTENT], [new TableRow({ children: [cell(CONTENT, [
    para([run("FREE  ·  NO ADS  ·  NO SIGN-UP  ·  NO PAYWALLS", { bold: true, size: 28, color: "FFFFFF" })], { alignment: AlignmentType.CENTER }),
  ], { shading: shade(ORANGE), margins: { top: 90, bottom: 90 } })] })]);

  const point = (b, rest) => para([run("●  ", { color: ORANGE, size: 26 }), run(b, { bold: true, size: 28, color: TEAL }), run(rest, { size: 26, color: GREY })], { spacing: { after: 170 }, indent: { left: 360, hanging: 360 } });
  const LEFT = 6200, RIGHT = CONTENT - LEFT;
  const body = table([LEFT, RIGHT], [new TableRow({ children: [
    cell(LEFT, [
      point("Headlines", " from newsrooms that are free to read: local, your state, national and world."),
      point("Weather", " for where you are: now, hour by hour, the week ahead, and alerts."),
      point("Markets", " at a glance, plus your own watchlist of stocks and funds."),
      point("Build your own", " lineup: news and weather for your own town, the sources you read and the markets you watch."),
      point("Private by design.", " No account, no cookies of its own. Your settings stay on your device."),
    ], { margins: { top: 360 } }),
    cell(RIGHT, [
      para([img(qr, 255)], { alignment: AlignmentType.CENTER, spacing: { before: 120 } }),
      para([run("Point your phone's camera here", { size: 22, bold: true, color: TEAL })], { alignment: AlignmentType.CENTER }),
    ], { verticalAlign: VerticalAlign.CENTER }),
  ] })]);

  // Each tab carries its own QR code (plain, no logo, so it still scans at
  // under an inch) above the address, so a torn-off tab works from a pocket.
  const TABS = 8, TAB_W = Math.floor(CONTENT / TABS);
  const dashed = { style: BorderStyle.DASHED, size: 6, color: "7A8A90" };
  const tabCell = (children, o) => new TableCell({ width: { size: TAB_W, type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER,
    margins: { left: 40, right: 40 }, children, ...o });
  const tabs = new Table({ width: { size: TAB_W * TABS, type: WidthType.DXA }, columnWidths: Array(TABS).fill(TAB_W), rows: [
    new TableRow({ height: { value: 1250, rule: HeightRule.EXACT }, children: Array.from({ length: TABS }, () => tabCell(
      [para([img(tabQr, 80)], { alignment: AlignmentType.CENTER })], { borders: { top: dashed, bottom: none, left: dashed, right: dashed } })) }),
    new TableRow({ height: { value: 2800, rule: HeightRule.EXACT }, children: Array.from({ length: TABS }, () => tabCell(
      [para([run(SITE, { bold: true, size: 24, color: TEAL })], { alignment: AlignmentType.CENTER }), para([run("news · weather · markets", { size: 16, color: GREY })], { alignment: AlignmentType.CENTER })],
      { textDirection: TextDirection.BOTTOM_TO_TOP_LEFT_TO_RIGHT, borders: { top: none, bottom: none, left: dashed, right: dashed } })) }),
  ] });

  return [{ properties: { page: { size: LETTER, margin: { top: M, bottom: M, left: M, right: M } } }, children: [
    banner, strip, body,
    para([run("Open it in your phone's browser and choose ", { size: 22, color: GREY }), run("Add to Home screen", { size: 22, bold: true, color: TEAL }), run(" to use it like an app. Android users can also get a free home-screen widget at thegnus.net/android.", { size: 22, color: GREY })], { spacing: { before: 200, after: 120 } }),
    para([run(SITE, { bold: true, size: 48, color: DKGREEN })], { alignment: AlignmentType.CENTER, spacing: { after: 80 } }),
    para([run("Made by [YOUR NAME], [YOUR ROLE / DEPARTMENT]. Just something I built and wanted to share.", { size: 18, italics: true, color: GREY })], { alignment: AlignmentType.CENTER, spacing: { after: 200 } }),
    para([run("✂  Take one", { size: 18, color: GREY })], { spacing: { after: 40 } }),
    tabs,
  ] }];
}

// ---------- QR cards: ten business cards (3.5 x 2 in), cut on the dashes ----------
function cards(logo, qr) {
  const CW = 5040, CH = 2880; // 3.5 x 2 in
  const dash = { style: BorderStyle.DASHED, size: 4, color: "9AA5AA" };
  const card = () => new TableCell({ width: { size: CW, type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER, borders: { top: dash, bottom: dash, left: dash, right: dash },
    margins: { left: 140, right: 140 }, children: [table([2060, CW - 280 - 2060], [new TableRow({ children: [
      cell(2060, [para([img(qr, 128)], { alignment: AlignmentType.CENTER })], { verticalAlign: VerticalAlign.CENTER }),
      cell(CW - 280 - 2060, [
        lockup(logo, { width: CW - 280 - 2060, px: 30, name: 19, tag: 14, withSite: false, tagline: "news, weather and markets" }) /* "Free." is two lines down */,
        para([run("All on one calm page.", { size: 18, color: TEAL, bold: true })], { spacing: { before: 100, after: 60 } }),
        para([run("Free. No ads. No sign-up.", { size: 16, color: GREY })], { spacing: { after: 60 } }),
        para([run(SITE, { bold: true, size: 20, color: TEAL })]),
      ], { verticalAlign: VerticalAlign.CENTER }),
    ] })])] });
  const rows = Array.from({ length: 5 }, () => new TableRow({ height: { value: CH, rule: HeightRule.EXACT }, cantSplit: true, children: [card(), card()] }));
  const grid = new Table({ width: { size: CW * 2, type: WidthType.DXA }, columnWidths: [CW, CW], alignment: AlignmentType.CENTER, rows });
  return [{ properties: { page: { size: LETTER, margin: { top: 560, bottom: 400, left: 1080, right: 1080 } } }, children: [grid, para([run("", { size: 2 })], { spacing: { after: 0, line: 20 } })] }];
}

// ---------- Letters, with a logo letterhead ----------
const runsOf = (text) => text.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((t) => t.startsWith("**") ? run(t.slice(2, -2), { bold: true, size: 22 }) : run(t, { size: 22 }));
const P = (text, after = 140) => para(runsOf(text), { spacing: { after, line: 288 } });
const B = (text) => para(runsOf(text), { numbering: { reference: "dots", level: 0 }, spacing: { after: 140, line: 288 } });
const numbering = { config: [{ reference: "dots", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } }] }] };
const letterhead = (logo) => new Header({ children: [
  lockup(logo, { width: 9360, px: 52, name: 30, tag: 18, credit: true }),
  para([], { border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: ORANGE, space: 4 } }, spacing: { after: 0 } }),
] });
const letterSection = (logo, children) => [{ properties: { page: { size: LETTER, margin: { top: 1900, bottom: 1300, left: 1440, right: 1440, header: 600 } } }, headers: { default: letterhead(logo) }, children }];

// Both letters offer a custom news package: Mike picks and keeps current a
// set of sources for one unit, department or area. Today that is done by
// hand (on a screen he sets up); docs/news-packages-plan.md is how it would
// grow. Keep the offer to what that plan's phase 0 can actually deliver.
const letter = () => [
  P("[DATE]"), P("[THEIR NAME]"), P("[THEIR OFFICE, e.g. Marketing & Communications, IT / Digital Signage, or a department office]"), P("[UNIVERSITY NAME]", 360),
  P("Dear [THEIR NAME],"),
  P("I'm [YOUR NAME], [YOUR ROLE] in [YOUR DEPARTMENT]. In my own time I built **The Gnus** (thegnus.net), a free web page that shows the news, the local weather and the markets in one place. It has no ads, no sign-up, and sets no cookies of its own. Its headlines come only from newsrooms that are free to read, so a student following a story for class never runs into a paywall."),
  P("I'm writing to ask whether it could be useful on campus in any of these ways:"),
  B("**On lobby, library or break-room screens.** Its Today view (thegnus.net/widget?w=all) fits the weather, top headlines and the markets on a single screen and refreshes itself every few minutes. The location is set once on the screen's computer, so it shows the weather for campus."),
  B("**A news package for a department, residence hall or student group.** I can put together a set of sources chosen with them (science and health for a lab building, business and markets for a business school, local and state news for public policy) and set it up on their screen. I'll keep it current and add or remove sources when they ask, as long as each one meets the site's rules: free to read, from a real newsroom, and reliably updated."),
  B("**A short mention in [THE STAFF NEWSLETTER / STUDENT ANNOUNCEMENTS],** for anyone who would like a calm, ad-free place to check the news. Everyone can pick their own sources, their own town's weather and the markets they follow. It installs on a phone like an app, and Android users can add a free home-screen widget."),
  P("It costs nothing, collects nothing about students or staff, and I'm not asking the university to endorse it: it's a personal project, and I'm glad to follow whatever guidelines apply to posting or sharing it. I'd also welcome feedback from students and faculty."),
  P("Thank you for considering it. I'm happy to show it to you in person or answer any questions at [YOUR PHONE OR WORK EMAIL].", 360),
  P("Sincerely,", 600), P("[YOUR NAME]"), P("[YOUR ROLE], [YOUR DEPARTMENT]"),
];
const postingRequest = () => [
  P("[DATE]"), P("[THEIR NAME]"), P("[THEIR OFFICE, e.g. Volunteer Services, Communications, Facilities, Student Life]"), P("[HOSPITAL OR UNIVERSITY NAME]", 360),
  P("Dear [THEIR NAME],"),
  P("I'm [YOUR NAME], [YOUR ROLE] in [YOUR DEPARTMENT]. I'd like to ask permission to post a one-page flyer on the public bulletin boards you look after. A copy is enclosed."),
  P("The flyer is for **The Gnus** (thegnus.net), a free web page I built in my own time. It puts the news, the local weather and the markets on one calm page. It is a personal project, not a business:"),
  B("**Nothing to buy, no ads, no sign-up.** It sets no cookies of its own and asks for no personal details. Visits are counted anonymously."),
  B("**Headlines only from newsrooms that are free to read**, so nobody hits a paywall. A waiting room is a good place for a page that is easy to read and doesn't push anything."),
  B("**Nothing for patients, visitors or staff to install.** It opens in any phone's web browser from the QR code, and each person can pick their own news sources, their town's weather and the markets they follow."),
  P("I'm glad to follow your posting rules: approved boards only, your approval stamp or initials, a take-down date, and I will remove the flyers myself when it passes. If you'd prefer a smaller size or different wording, I'll change it."),
  P("If it's welcome, I can also offer more. I can put together a **news package for a particular unit or area**: a set of sources picked with that team (health and science for a clinic, local news and weather for a waiting room) shown on a screen there. I'll keep it current and add or remove sources on request, as long as each one meets the site's rules: free to read, from a real newsroom, and reliably updated."),
  P("I'm not asking [ORGANIZATION] to endorse it. Thank you for considering it. You can reach me at [YOUR PHONE OR WORK EMAIL], and I'm happy to show it to you in person.", 360),
  P("Sincerely,", 600), P("[YOUR NAME]"), P("[YOUR ROLE], [YOUR DEPARTMENT]"),
  para([run("Enclosure: The Gnus flyer", { italics: true, color: GREY, size: 20 })]),
];

// The tear-off QR: plain and medium error correction, so its squares stay
// big enough to scan at 0.8 in. Read back before use, like the logo codes.
async function makeTabQr() {
  const file = path.join(__dirname, "art", "qr-tab.png");
  await QR.toFile(file, "https://" + SITE, { errorCorrectionLevel: "M", margin: 1, width: 600, color: { dark: "#0C3142", light: "#FFFFFF" } });
  const png = PNG.sync.read(fs.readFileSync(file));
  if (jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data !== "https://" + SITE) throw new Error("tear-off QR does not scan");
  return file;
}

(async () => {
  const tabQr = await makeTabQr();
  for (const id of (process.argv[2] ? [process.argv[2]] : IDS)) {
    const dir = path.join(__dirname, "kit", id);
    fs.mkdirSync(dir, { recursive: true });
    const logo = path.join(__dirname, "art", `logo-${id}.png`), qr = path.join(__dirname, "art", `qr-${id}.png`);
    const tag = `${NAMES[id]} logo`;
    await save(dir, `flyer-${id}`, `The Gnus flyer (${tag})`, flyer(logo, qr, tabQr));
    await save(dir, `qr-cards-${id}`, `The Gnus QR cards (${tag})`, cards(logo, qr));
    await save(dir, `letter-${id}`, `Letter about The Gnus (${tag})`, letterSection(logo, letter()), { numbering });
    await save(dir, `posting-request-${id}`, `Posting request (${tag})`, letterSection(logo, postingRequest()), { numbering });
    fs.copyFileSync(logo, path.join(dir, `logo-${id}.png`));
    fs.copyFileSync(path.join(__dirname, "art", `logo-${id}.svg`), path.join(dir, `logo-${id}.svg`));
    fs.copyFileSync(qr, path.join(dir, `qr-${id}.png`));
    console.log("wrote kit/" + id);
  }
})();
