// The six logo ideas as standalone SVG (120 x 120, dark rounded tile).
// Same drawings as the "Happening Now logo ideas" canvas.
const TILE = '<rect width="120" height="120" rx="26" fill="#0C3142"/>';
const PAPER = (x, y, rot, cx, cy) => `<g transform="rotate(${rot} ${cx} ${cy})"><rect x="${x}" y="${y}" width="26" height="30" rx="2" fill="#F5F1E6" stroke="#0C3142" stroke-width="1.5"/><rect x="${x + 4}" y="${y + 4}" width="18" height="4" fill="#0C3142"/><rect x="${x + 4}" y="${y + 11}" width="18" height="2" fill="#94A3B8"/><rect x="${x + 4}" y="${y + 16}" width="18" height="2" fill="#94A3B8"/><rect x="${x + 4}" y="${y + 21}" width="12" height="2" fill="#94A3B8"/></g>`;

const songbird = (c, cardinal) => `
<path d="M16 102 Q60 95 106 102" stroke="#8B5E3C" stroke-width="5" stroke-linecap="round" fill="none"/>
<path d="M56 90 L54 100 M64 90 L64 100" stroke="#6B4F3A" stroke-width="2.5" stroke-linecap="round"/>
<path d="M40 80 L14 94 L20 101 L46 89 Z" fill="${c.wing}"/>
<ellipse cx="58" cy="72" rx="28" ry="21" transform="rotate(-18 58 72)" fill="${c.body}"/>
<ellipse cx="68" cy="72" rx="16" ry="15" fill="${c.breast}"/>
<ellipse cx="62" cy="84" rx="12" ry="7" fill="${c.belly}"/>
<path d="M34 66 Q50 55 66 68 Q56 85 36 82 Z" fill="${c.wing}"/>
${cardinal ? `<path d="M66 36 L60 16 L81 31 Z" fill="${c.body}"/>` : ""}
<circle cx="76" cy="46" r="16" fill="${c.body}"/>
${cardinal ? '<path d="M81 37 L95 45 L94 56 L81 58 Q75 49 81 37 Z" fill="#1F1A17"/>' : ""}
<path d="M90 43 L103 49 L90 54 Z" fill="${c.beak}"${c.beakLine ? ` stroke="${c.beakLine}" stroke-width="1.6" stroke-linejoin="round"` : ""}/>
<circle cx="81" cy="43" r="2.8" fill="#111111"/><circle cx="82" cy="42" r="0.9" fill="#FFFFFF"/>
${PAPER(83, 62, 10, 96, 77)}`;

const art = {
  sunrise: `<circle cx="78" cy="48" r="20" fill="#FBBF24"/><path d="M22 52 H84 A6 6 0 0 1 90 58 V94 A6 6 0 0 1 84 100 H28 A6 6 0 0 1 22 94 Z" fill="#F5F1E6"/><rect x="30" y="60" width="44" height="7" rx="2" fill="#0C3142"/><rect x="30" y="73" width="22" height="3" rx="1.5" fill="#94A3B8"/><rect x="30" y="79" width="22" height="3" rx="1.5" fill="#94A3B8"/><rect x="30" y="85" width="22" height="3" rx="1.5" fill="#94A3B8"/><path d="M58 90 L65 82 L71 86 L81 74" stroke="#16A34A" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  "on-air": `<circle cx="60" cy="60" r="22" fill="none" stroke="#F87171" stroke-width="3" opacity=".45"/><circle cx="60" cy="60" r="14" fill="#EF4444"/><path d="M36 38 A32 32 0 0 0 36 82 M84 38 A32 32 0 0 1 84 82" stroke="#4ADE80" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M26 28 A46 46 0 0 0 26 92 M94 28 A46 46 0 0 1 94 92" stroke="#4ADE80" stroke-width="5" fill="none" stroke-linecap="round" opacity=".55"/>`,
  scoop: `<path d="M50 92 L46 106 M70 92 L74 106" stroke="#F5F1E6" stroke-width="4" stroke-linecap="round"/><path d="M38 62 L24 70 M82 62 L96 54" stroke="#F5F1E6" stroke-width="4" stroke-linecap="round"/><rect x="36" y="34" width="48" height="60" rx="7" fill="#F5F1E6"/><rect x="43" y="76" width="34" height="3" rx="1.5" fill="#94A3B8"/><rect x="43" y="82" width="26" height="3" rx="1.5" fill="#94A3B8"/><circle cx="51" cy="54" r="4.5" fill="#0C3142"/><circle cx="69" cy="54" r="4.5" fill="#0C3142"/><circle cx="52.5" cy="52.5" r="1.4" fill="#fff"/><circle cx="70.5" cy="52.5" r="1.4" fill="#fff"/><circle cx="45" cy="63" r="3.5" fill="#FCA5A5"/><circle cx="75" cy="63" r="3.5" fill="#FCA5A5"/><path d="M53 63 Q60 70 67 63" stroke="#0C3142" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M38 36 Q40 14 60 13 Q80 14 82 36 Z" fill="#FACC15"/><ellipse cx="60" cy="36" rx="34" ry="7" fill="#EAB308"/>`,
  cardinal: songbird({ body: "#D7262E", wing: "#A9151C", breast: "#E2373D", belly: "#D7262E", beak: "#F28C38" }, true),
  bluebird: songbird({ body: "#2F6FD6", wing: "#1E4FA8", breast: "#E07B39", belly: "#F8FAFC", beak: "#2B2B2B", beakLine: "#F5F1E6" }, false),
  hummingbird: `<ellipse cx="54" cy="42" rx="10" ry="26" transform="rotate(-30 54 42)" fill="#A7F3D0" opacity="0.55"/><path d="M36 74 L14 90 L25 91 L19 101 L44 80 Z" fill="#0F5E3A"/><ellipse cx="54" cy="66" rx="24" ry="12" transform="rotate(-28 54 66)" fill="#1E9E5A"/><ellipse cx="60" cy="71" rx="12" ry="6" transform="rotate(-28 60 71)" fill="#E9F5EC"/><circle cx="72" cy="50" r="11" fill="#1E9E5A"/><path d="M65 56 Q74 67 83 56 Q76 52 65 56 Z" fill="#E11D48"/><circle cx="75" cy="48" r="2.3" fill="#111111"/><circle cx="75.8" cy="47.2" r="0.8" fill="#FFFFFF"/><path d="M82 48 L111 55 L82 52 Z" fill="#2B2B2B" stroke="#F5F1E6" stroke-width="1.4" stroke-linejoin="round"/><ellipse cx="48" cy="52" rx="8" ry="22" transform="rotate(-52 48 52)" fill="#6EE7B7" opacity="0.75"/>${PAPER(89, 61, -6, 102, 76)}`,
};

const NAMES = { sunrise: "Front-page sunrise", "on-air": "On air", scoop: "Scoop", cardinal: "Cardinal", bluebird: "Eastern bluebird", hummingbird: "Hummingbird" };

// inner = the drawing alone, for nesting inside another SVG (the QR code).
const inner = (id) => TILE + art[id];
const svg = (id, size = 120) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 120 120">${inner(id)}</svg>`;

module.exports = { IDS: Object.keys(art), NAMES, svg, inner };
