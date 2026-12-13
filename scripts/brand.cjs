// Draws the profile README art in the marotherwise style: 1-bit windows,
// Readex Pro set as outlines, pixel marks and the desk wallpapers.
// Run: node scripts/brand.cjs            (everything, into .github/assets/*-dark.svg and *-light.svg)
//      node scripts/brand.cjs activity   (only the contribution graph; the daily workflow runs this)

const fs = require("fs");
const path = require("path");
const fontkit = require("fontkit");

const root = path.join(__dirname, "..");
const out = path.join(root, ".github/assets");
const latin = fontkit.openSync(path.join(__dirname, "fonts/readex-pro-latin.ttf"));
const arabic = fontkit.openSync(path.join(__dirname, "fonts/readex-pro-arabic.ttf"));
const marks = require("./marks.json");
const art = (f) => fs.readFileSync(path.join(__dirname, "art", f)).toString("base64");

const themes = {
  dark: { levels: ["#232623", "#454a43", "#8b9288", "#e2e8de", "#d63422"], panel: "#141614", ink: "#e2e8de", dim: "#8b9288", line: "#e2e8de", shadow: "#2c302b", red: "#d63422", wall: "night" },
  light: { levels: ["#c9cfc5", "#9ba196", "#5c625a", "#101210", "#d63422"], panel: "#e2e8de", ink: "#101210", dim: "#5c625a", line: "#101210", shadow: "#101210", red: "#d63422", wall: "day" },
};

// ---------- text as outlines ----------

const fonts = {};
function face(text, weight) {
  const isArabic = /[؀-ۿ]/.test(text);
  const key = (isArabic ? "ar" : "la") + weight;
  return (fonts[key] ??= (isArabic ? arabic : latin).getVariation({ wght: weight }));
}

function measure(text, size, weight = 400) {
  const f = face(text, weight);
  return (f.layout(text).advanceWidth * size) / f.unitsPerEm;
}

function text(str, x, y, { size = 20, weight = 400, fill, anchor = "start", spacing = 0 } = {}) {
  const f = face(str, weight);
  const run = f.layout(str);
  const k = size / f.unitsPerEm;
  const width = run.advanceWidth * k + spacing * (run.glyphs.length - 1);
  let cx = anchor === "middle" ? x - width / 2 : anchor === "end" ? x - width : x;
  const parts = [];
  run.glyphs.forEach((g, i) => {
    const p = run.positions[i];
    const d = g.path.toSVG();
    if (d) parts.push(`<path transform="translate(${r(cx + p.xOffset * k)} ${r(y - p.yOffset * k)}) scale(${r(k, 5)} ${r(-k, 5)})" d="${d}"/>`);
    cx += p.xAdvance * k + spacing;
  });
  return `<g fill="${fill}">${parts.join("")}</g>`;
}

function wrap(str, width, size, weight) {
  const lines = [];
  let line = "";
  for (const word of str.split(" ")) {
    const next = line ? line + " " + word : word;
    if (line && measure(next, size, weight) > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

const r = (n, p = 2) => +n.toFixed(p);

// ---------- pixels ----------

function pixels(rows, x, y, scale, ink, red) {
  const out = [];
  rows.forEach((row, j) => {
    let i = 0;
    while (i < row.length) {
      const c = row[i];
      if (c === "." || c === " ") { i++; continue; }
      let n = 1;
      while (row[i + n] === c) n++;
      out.push(`<rect x="${x + i * scale}" y="${y + j * scale}" width="${n * scale}" height="${scale}" fill="${c === "r" ? red : ink}"/>`);
      i += n;
    }
  });
  return out.join("");
}

// The @ from favicon.svg, as rows.
const at = (() => {
  const svg = fs.readFileSync(path.join(__dirname, "art/favicon.svg"), "utf8");
  const grid = Array.from({ length: 20 }, () => Array(19).fill("."));
  for (const [, x, y, w] of svg.matchAll(/M(\d+) (\d+)h(\d+)v1/g))
    for (let i = 0; i < +w; i++) grid[+y][+x + i] = "r";
  return grid.map((row) => row.join(""));
})();

// ---------- chrome ----------

function frame(t, w, h, inner) {
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${inner}</svg>\n`;
}

// A desktop window from the CRT: hard shadow, striped title bar, close box.
function windowBox(t, x, y, w, h, title, icon) {
  const bar = 44, b = 3, s = 8;
  const label = title ? measure(title, 18, 600) : 0;
  const iconW = icon ? 28 + 10 : 0;
  const boxW = label + iconW + 28;
  const mid = x + w / 2;
  const stripes = [];
  for (let k = 0; k < 4; k++) {
    const sy = y + 13 + k * 5;
    stripes.push(`<rect x="${x + 14}" y="${sy}" width="${w - 28 - 40}" height="2" fill="${t.line}"/>`);
  }
  return [
    `<rect x="${x + s}" y="${y + s}" width="${w}" height="${h}" fill="${t.shadow}"/>`,
    `<rect x="${x + b / 2}" y="${y + b / 2}" width="${w - b}" height="${h - b}" fill="${t.panel}" stroke="${t.line}" stroke-width="${b}"/>`,
    stripes.join(""),
    `<rect x="${mid - boxW / 2}" y="${y + 6}" width="${boxW}" height="${bar - 12}" fill="${t.panel}"/>`,
    icon ? pixels(marks[icon], mid - boxW / 2 + 14, y + 12, 2, t.ink, t.red) : "",
    title ? text(title, mid - boxW / 2 + 14 + iconW, y + 29, { size: 18, weight: 600, fill: t.ink }) : "",
    `<rect x="${x + w - 44}" y="${y + 9}" width="${30}" height="${26}" fill="${t.panel}" stroke="${t.line}" stroke-width="2"/>`,
    `<path d="M${x + w - 36} ${y + 15}l14 14M${x + w - 22} ${y + 15}l-14 14" stroke="${t.red}" stroke-width="3" shape-rendering="auto"/>`,
    `<rect x="${x}" y="${y + bar}" width="${w - 0}" height="${b}" fill="${t.line}"/>`,
  ].join("");
}

function chip(t, x, y, label, { size = 17, fill, color, border } = {}) {
  const w = measure(label, size, 600) + 30;
  return {
    w,
    svg: `<rect x="${x + 1}" y="${y + 1}" width="${w - 2}" height="36" fill="${fill ?? t.panel}" stroke="${border ?? t.line}" stroke-width="2"/>` +
      text(label, x + 15, y + 24, { size, weight: 600, fill: color ?? t.ink }),
  };
}

// Readex Pro has no arrows, so these are drawn on the pixel grid.
function caret(x, y, k, fill) {
  return [[0, 0, 5], [1, 1, 3], [2, 2, 1]].map(([dx, dy, n]) => `<rect x="${r(x + dx * k)}" y="${r(y + dy * k)}" width="${r(n * k)}" height="${r(k)}" fill="${fill}"/>`).join("");
}

function arrow(x, y, k, fill) {
  const cells = [[2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [6, 1], [6, 2], [6, 3], [6, 4]];
  for (let i = 0; i < 6; i++) { cells.push([5 - i, 1 + i]); if (i < 5) cells.push([4 - i, 1 + i]); }
  return cells.map(([dx, dy]) => `<rect x="${r(x + dx * k)}" y="${r(y + dy * k)}" width="${r(k)}" height="${r(k)}" fill="${fill}"/>`).join("");
}

// ---------- pieces ----------

const site = "marotherwise.com";

function hero(t) {
  const W = 1200, H = 470;
  const x = 0, y = 0, w = W - 10, h = H - 10;
  const wall = art(`wallpaper-${t.wall}.png`);
  const top = y + 47;
  // Menu bar from the CRT desktop.
  const menu = [
    pixels(at, x + 20, top + 9, 1.5, t.ink, t.red).replace(/fill="[^"]*"/g, `fill="${t.red}"`),
    text("marotherwise", x + 54, top + 30, { size: 19, weight: 700, fill: t.ink }),
    caret(x + 60 + measure("marotherwise", 19, 700), top + 21, 2, t.ink),
    `<rect x="${x + 204}" y="${top + 12}" width="2" height="22" fill="${t.line}"/>`,
    text("Desktop", x + 220, top + 30, { size: 19, weight: 500, fill: t.ink }),
    text("العربية", x + w - 150, top + 30, { size: 19, weight: 600, fill: t.ink, anchor: "end" }),
    `<rect x="${x + w - 132}" y="${top + 12}" width="2" height="22" fill="${t.line}"/>`,
    text("12:00", x + w - 24, top + 30, { size: 19, weight: 600, fill: t.ink, anchor: "end" }),
    `<rect x="${x}" y="${top + 44}" width="${w}" height="3" fill="${t.line}"/>`,
  ].join("");
  const body = top + 47;
  const left = x + 44;
  const pic = { x: x + w - 44 - 360, y: body + 34, w: 360, h: 270 };
  let size = 92;
  while (left + 112 + measure("marotherwise", size, 700) > pic.x - 36) size -= 2;
  return frame(t, W, H, [
    windowBox(t, x, y, w, h, site),
    menu,
    pixels(at, left, body + 62, 5, t.red, t.red),
    text("marotherwise", left + 104, body + 128, { size, weight: 700, fill: t.ink, spacing: -1 }),
    text("Omar Alhami", left, body + 210, { size: 30, weight: 600, fill: t.ink }),
    text("building things, thinking otherwise.", left, body + 252, { size: 26, weight: 500, fill: t.red }),
    text("أبني أشياء، وأفكّر على نحو آخر", left, body + 296, { size: 24, weight: 500, fill: t.dim }),
    `<rect x="${pic.x - 1.5}" y="${pic.y - 1.5}" width="${pic.w + 3}" height="${pic.h + 3}" fill="none" stroke="${t.line}" stroke-width="3"/>`,
    `<image x="${pic.x}" y="${pic.y}" width="${pic.w}" height="${pic.h}" style="image-rendering:pixelated" href="data:image/png;base64,${wall}"/>`,
  ].join(""));
}

function heading(t, en, ar) {
  const W = 1200, H = 64;
  const lw = measure(en, 22, 700) + measure("   ·   ", 22, 500) + measure(ar, 22, 600) + 40;
  const stripes = [];
  for (let k = 0; k < 4; k++) stripes.push(`<rect x="0" y="${22 + k * 6}" width="${W}" height="2" fill="${t.line}"/>`);
  const x0 = (W - lw) / 2 + 20;
  const enW = measure(en, 22, 700), dotW = measure("   ·   ", 22, 500);
  return frame(t, W, H, [
    stripes.join(""),
    `<rect x="${(W - lw) / 2}" y="8" width="${lw}" height="48" fill="${t.panel}" stroke="${t.line}" stroke-width="3"/>`,
    text(en, x0, 41, { size: 22, weight: 700, fill: t.ink }),
    text("·", x0 + enW + dotW / 2, 41, { size: 22, weight: 700, fill: t.red, anchor: "middle" }),
    text(ar, x0 + enW + dotW, 41, { size: 22, weight: 600, fill: t.ink }),
  ].join(""));
}

function spotlight(t) {
  const W = 1200, H = 540;
  const w = W - 10, h = H - 10;
  const desk = art("desk.jpg");
  const img = { x: 28, y: 72, w: 560, h: 420 };
  const tx = img.x + img.w + 44, tw = w - tx - 36;
  const lines = wrap("Scroll to sit down and the computer boots. Everything on the desk does something: the lamp, the coffee, the floppy with my files on it. In English and Arabic.", tw, 20, 400);
  let chips = "", cx = tx;
  for (const label of ["three.js", "WebGL", "EN / AR"]) {
    const c = chip(t, cx, 360, label, { size: 16 });
    chips += c.svg;
    cx += c.w + 10;
  }
  const open = "open marotherwise.com";
  const ow = measure(open, 19, 700) + 66;
  return frame(t, W, H, [
    windowBox(t, 0, 0, w, h, "the desk"),
    `<rect x="${img.x - 1.5}" y="${img.y - 1.5}" width="${img.w + 3}" height="${img.h + 3}" fill="none" stroke="${t.line}" stroke-width="3"/>`,
    `<image x="${img.x}" y="${img.y}" width="${img.w}" height="${img.h}" preserveAspectRatio="xMidYMid slice" href="data:image/jpeg;base64,${desk}"/>`,
    text("my portfolio,", tx, 128, { size: 40, weight: 700, fill: t.ink }),
    text("but it's my desk.", tx, 176, { size: 40, weight: 700, fill: t.red }),
    lines.map((l, i) => text(l, tx, 232 + i * 30, { size: 20, weight: 400, fill: t.dim })).join(""),
    chips,
    `<rect x="${tx + 6}" y="${420 + 6}" width="${ow}" height="50" fill="${t.shadow}"/>`,
    `<rect x="${tx}" y="420" width="${ow}" height="50" fill="${t.red}"/>`,
    text(open, tx + 20, 452, { size: 19, weight: 700, fill: "#e2e8de" }),
    arrow(tx + ow - 38, 436, 2.5, "#e2e8de"),
  ].join(""));
}

const projects = [
  { id: "sharp", icon: "sharp", name: "Sharp", tags: "Windows · Notes", text: "Write in Markdown and see it take shape as you type. Notes save locally.", link: "GitHub" },
  { id: "lmzh", icon: "lmzh", name: "LMZH", tags: "Windows · Local AI", text: "Check which AI models fit your PC, then chat with them offline.", link: "GitHub" },
  { id: "prayertray", icon: "prayer", name: "PrayerTray", tags: "Windhawk · Windows", text: "See the next prayer beside the clock. Click for today’s prayer times.", link: "GitHub" },
  { id: "highlighter", icon: "marker", name: "Highlighter Plus", tags: "Chrome · Extension", text: "Mark text on a page in five colors. Your highlights stay in your browser.", link: "Chrome Web Store" },
  { id: "readme", icon: "readme", name: "README Generator", tags: "Web · GitHub", text: "Pick a template, edit your GitHub profile and preview the Markdown.", link: "Open" },
  { id: "more", icon: "github", name: "Everything else", tags: "GitHub · Repositories", text: "Small tools, experiments and things that work a little otherwise.", link: "All repositories" },
];

function card(t, p) {
  const W = 590, H = 270;
  const w = W - 10, h = H - 10;
  const lines = wrap(p.text, w - 60, 19, 400).slice(0, 2);
  return frame(t, W, H, [
    windowBox(t, 0, 0, w, h, p.name, p.icon),
    pixels(marks[p.icon], 28, 72, 4, t.ink, t.red),
    text(p.name, 98, 104, { size: 32, weight: 700, fill: t.ink }),
    text(p.tags, 98, 132, { size: 16, weight: 500, fill: t.dim }),
    lines.map((l, i) => text(l, 30, 178 + i * 28, { size: 19, weight: 400, fill: t.ink })).join(""),
    text(p.link, 30, h - 22, { size: 17, weight: 700, fill: t.red }),
    arrow(30 + measure(p.link, 17, 700) + 10, h - 35, 2, t.red),
  ].join(""));
}

function toolkit(t) {
  const W = 1200, H = 146;
  const w = W - 10, h = H - 10;
  const tools = ["TypeScript", "JavaScript", "React", "Node.js", "three.js", "HTML", "CSS", "Python", "C#", "C++", "Discord"];
  let x = 30, y = 72, svg = "";
  for (const label of tools) {
    const c = chip(t, x, y, label, { size: 18 });
    if (x + c.w > w - 30) { x = 30; y += 52; }
    const c2 = chip(t, x, y, label, { size: 18 });
    svg += `<rect x="${x + 4}" y="${y + 4}" width="${c2.w}" height="36" fill="${t.shadow}"/>` + c2.svg;
    x += c2.w + 14;
  }
  return frame(t, W, H, [windowBox(t, 0, 0, w, h, "toolkit"), svg].join(""));
}

function footer(t) {
  const W = 1200, H = 150;
  const w = W - 10, h = H - 10;
  const items = [
    ["github", "@marotherwise"],
    ["x", "@marotherwise"],
    ["instagram", "@marotherwise"],
    ["bluesky", "@marotherwise.bsky.social"],
  ];
  const widths = items.map(([, h]) => 28 + 12 + measure(h, 18, 600));
  const total = widths.reduce((a, b) => a + b, 0) + 44 * (items.length - 1);
  let x = (w - total) / 2;
  let svg = "";
  items.forEach(([icon, handle], i) => {
    svg += pixels(marks[icon], x, 70, 2, t.ink, t.red) + text(handle, x + 40, 90, { size: 18, weight: 600, fill: t.ink });
    x += widths[i] + 44;
  });
  return frame(t, W, H, [
    windowBox(t, 0, 0, w, h, "hi@marotherwise.com"),
    svg,
    text("building things, thinking otherwise.", w / 2, 124, { size: 15, weight: 500, fill: t.dim, anchor: "middle" }),
  ].join(""));
}

// ---------- activity ----------

const USER = "marotherwise";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

async function contributions() {
  const res = await fetch(`https://github.com/users/${USER}/contributions`, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error("contributions: HTTP " + res.status);
  const html = await res.text();
  const cells = {};
  for (const [tag] of html.matchAll(/<td[^>]*ContributionCalendar-day[^>]*>/g)) {
    const d = tag.match(/data-date="([\d-]+)"/), lvl = tag.match(/data-level="(\d)"/), id = tag.match(/id="([^"]+)"/);
    if (d && lvl && id) cells[id[1]] = { date: new Date(d[1] + "T00:00:00Z"), level: +lvl[1], count: 0 };
  }
  for (const [, id, tip] of html.matchAll(/<tool-tip[^>]*for="([^"]+)"[^>]*>([^<]*)<\/tool-tip>/g)) {
    const m = tip.match(/([\d,]+) contribution/);
    if (cells[id] && m) cells[id].count = +m[1].replace(/,/g, "");
  }
  const days = Object.values(cells).sort((a, b) => a.date - b.date);
  if (!days.length) throw new Error("contributions: no days found");
  return days;
}

function activity(t, days) {
  const W = 1200, H = 330;
  const w = W - 10, h = H - 10;
  const cell = 16, gap = 4, left = 74, top = 112;
  const offset = days[0].date.getUTCDay();
  const weeks = Math.ceil((days.length + offset) / 7);
  const total = days.reduce((n, d) => n + d.count, 0);
  const active = days.filter((d) => d.count).length;
  let streak = 0, best = 0;
  for (const d of days) best = Math.max(best, (streak = d.count ? streak + 1 : 0));

  const parts = [];
  let lastMonth = -1;
  days.forEach((d, i) => {
    const col = Math.floor((i + offset) / 7), row = (i + offset) % 7;
    const x = left + col * (cell + gap), y = top + row * (cell + gap);
    parts.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="${t.levels[d.level]}"/>`);
    if (row === 0 && d.date.getUTCMonth() !== lastMonth && col < weeks - 2) {
      lastMonth = d.date.getUTCMonth();
      parts.push(text(MONTHS[lastMonth], x, top - 12, { size: 14, weight: 500, fill: t.dim }));
    }
  });
  for (const [row, name] of [[1, "Mon"], [3, "Wed"], [5, "Fri"]])
    parts.push(text(name, left - 14, top + row * (cell + gap) + 13, { size: 13, weight: 500, fill: t.dim, anchor: "end" }));

  const stats = `${total.toLocaleString("en-US")} contributions   ·   ${active} active days   ·   ${best} day best streak`;
  const lx = left + weeks * (cell + gap) - 5 * (cell + gap) - 50;
  const legend = [text("less", lx - 10, h - 25, { size: 13, weight: 500, fill: t.dim, anchor: "end" })];
  t.levels.forEach((c, i) => legend.push(`<rect x="${lx + i * (cell + gap)}" y="${h - 38}" width="${cell}" height="${cell}" fill="${c}"/>`));
  legend.push(text("more", lx + 5 * (cell + gap) + 6, h - 25, { size: 13, weight: 500, fill: t.dim }));
  const updated = days[days.length - 1].date;
  return frame(t, W, H, [
    windowBox(t, 0, 0, w, h, "contributions"),
    text(stats, left, 80, { size: 18, weight: 600, fill: t.ink }),
    parts.join(""),
    text(`updated ${MONTHS[updated.getUTCMonth()]} ${updated.getUTCDate()}, ${updated.getUTCFullYear()}`, left, h - 25, { size: 13, weight: 500, fill: t.dim }),
    legend.join(""),
  ].join(""));
}

// ---------- write ----------

fs.mkdirSync(out, { recursive: true });
const files = {
  hero,
  "title-now": (t) => heading(t, "Now", "الآن"),
  "title-work": (t) => heading(t, "Work", "أعمالي"),
  "title-toolkit": (t) => heading(t, "Toolkit", "أدواتي"),
  "title-activity": (t) => heading(t, "Activity", "نشاطي"),
  spotlight,
  toolkit,
  footer,
  ...Object.fromEntries(projects.map((p) => ["card-" + p.id, (t) => card(t, p)])),
};
function write(name, draw) {
  for (const [mode, t] of Object.entries(themes)) {
    const svg = draw(t);
    fs.writeFileSync(path.join(out, `${name}-${mode}.svg`), svg);
    console.log(`${name}-${mode}.svg`, (svg.length / 1024).toFixed(1) + " KB");
  }
}

(async () => {
  if (process.argv[2] !== "activity") for (const [name, draw] of Object.entries(files)) write(name, draw);
  const days = await contributions();
  write("activity", (t) => activity(t, days));
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
