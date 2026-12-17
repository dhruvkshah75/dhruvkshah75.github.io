// Plot: a portfolio drawn by a pen plotter on engineering paper. Every page
// is a sheet. Moving to another page feeds a fresh sheet through; then the
// pen draws its heading in single-stroke lettering, plots its drawing
// (hidden-line 3D, rendered with three.js), and switches to the blue pen to
// add callouts. Typeset text is already printed on the sheet.
import "@fontsource/cmu-serif";
import "@fontsource/cmu-serif/500-italic.css";
import "@fontsource/cmu-serif/700.css";
import "./style.css";
import { animate } from "animejs";
import { Vector3 } from "three";
import { person, about, work, projects, experience, contact, icons } from "../shared/content.js";
import { $, $$, reducedMotion, hasWebGL, clamp } from "../shared/env.js";
import { plotSVG, layout } from "./hershey.js";
import { createPlotter } from "./plotter.js";
import { DRAWINGS } from "./drawings.js";

const COLORS = { ink: "#1d2520", blue: "#2443b0" };
const NAV = [["about", "About"], ["work", "Projects"], ["experience", "Experience"], ["contact", "Contact"]];

// the sheets, in the order they feed through
const SHEETS = [
  { id: "top", title: person.role, drawing: "terrain" },
  { id: "about", title: "About", drawing: "gears" },
  { id: "work", title: "Projects" },
  ...projects.map((p) => ({ id: p.id, title: p.id, drawing: p.id, project: p, callouts: p.features.map(([t]) => t) })),
  { id: "experience", title: "Experience", drawing: "experience", callouts: experience.items.map((e) => e.kind) },
  { id: "contact", title: "Contact", drawing: "plane" },
];
const N = SHEETS.length;
const navOf = (id) => (projects.some((p) => p.id === id) ? "work" : id);

const chevron = (dir) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${dir < 0 ? "M10 3 5 8l5 5" : "M6 3l5 5-5 5"}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const plotted = (tag, text, font, cls = "") => `<${tag} class="plot ${cls}" data-font="${font}" aria-label="${text.replace(/"/g, "&quot;")}"></${tag}>`;
const links = (p) => `
  <div class="links">
    <a class="btn" href="${p.repo}" target="_blank" rel="noopener">${icons.github}<span>Source code</span></a>
    ${p.site ? `<a class="btn btn--line" href="${p.site}" target="_blank" rel="noopener">${icons.out}<span>Live site</span></a>` : ""}
  </div>`;

function body(s) {
  switch (s.id) {
    case "top": return `
      <div class="sheet__text">
        ${plotted("h1", `${person.first} ${person.last}`, "script", "plot--name")}
        <p class="t-role">${person.role}</p>
        <p class="t-lede">${person.lede}</p>
        <p class="t-sub">${person.sub}</p>
      </div>`;
    case "about": return `
      <div class="sheet__text">
        ${plotted("h2", about.title, "serif")}
        <p class="t-big">${about.big}</p>
        ${about.body.map((t) => `<p class="t-body">${t}</p>`).join("")}
        <h3 class="t-minor">Tech stack</h3>
        <table class="stack"><tbody>
          ${about.stack.map(([cat, items]) => `<tr><th scope="row">${cat}</th><td>${items.join(", ")}</td></tr>`).join("")}
        </tbody></table>
      </div>`;
    case "work": return `
      <div class="sheet__text sheet__text--wide">
        ${plotted("h2", work.title, "serif")}
        <p class="t-big">${work.sub}</p>
        <ol class="register">
          ${projects.map((p) => `
          <li><a href="#${p.id}" data-goto="${p.id}">
            <span class="register__no">${SHEETS.findIndex((x) => x.id === p.id) + 1}</span>
            <span class="register__name">${p.id}</span>
            <span class="register__lede">${p.lede}</span>
          </a></li>`).join("")}
        </ol>
      </div>`;
    case "experience": return `
      <div class="sheet__text">
        ${plotted("h2", experience.title, "serif")}
        <p class="t-big">${experience.sub}</p>
        <ol class="entries">
          ${experience.items.map((e) => `
          <li class="entry">
            <p class="entry__kind">${e.kind}</p>
            <h3 class="entry__title">${e.title}</h3>
            <p class="entry__org">${e.org}</p>
            <p class="entry__desc">${e.desc}</p>
          </li>`).join("")}
        </ol>
      </div>`;
    case "contact": return `
      <div class="sheet__text">
        ${plotted("h2", contact.title, "serif")}
        <p class="t-big">${contact.sub}</p>
        <a class="mail" href="mailto:${person.email}">${plotted("span", person.email, "script", "plot--mail")}</a>
        <div class="links">
          <a class="btn" href="mailto:${person.email}" data-fly>${icons.mail}<span>Email me</span></a>
          <a class="btn btn--line btn--icon" href="${person.github}" target="_blank" rel="noopener" aria-label="GitHub">${icons.github}</a>
          <a class="btn btn--line btn--icon" href="${person.linkedin}" target="_blank" rel="noopener" aria-label="LinkedIn">${icons.linkedin}</a>
        </div>
      </div>`;
    default: {
      const p = s.project;
      return `
      <div class="sheet__text">
        ${plotted("h2", p.id, "serif", "plot--project")}
        <p class="t-big">${p.lede}</p>
        <dl class="features">${p.features.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join("")}</dl>
        <dl class="meta">
          <div><dt>Built with</dt><dd>${p.stack.join(", ")}</dd></div>
          <div><dt>Topics</dt><dd>${p.tags.join(", ")}</dd></div>
        </dl>
        ${links(p)}
      </div>`;
    }
  }
}

document.body.insertAdjacentHTML("afterbegin", `
<a class="skip" href="#about" data-goto="about">Skip to content</a>
<header class="bar">
  <a class="bar__home" href="#top" data-goto="top">${person.first} ${person.last}</a>
  <nav class="bar__nav" aria-label="Sections">
    ${NAV.map(([id, t]) => `<a href="#${id}" data-goto="${id}" data-nav="${id}">${t}</a>`).join("")}
  </nav>
</header>
<main class="deck">
  ${SHEETS.map((s, i) => `
  <section class="sheet sheet--${s.project ? "project" : s.id}" id="${s.id}" data-i="${i}" aria-roledescription="sheet" aria-label="${s.title}">
    <div class="sheet__frame" aria-hidden="true"></div>
    <div class="sheet__inner">
      ${body(s)}
      ${s.drawing ? `<div class="sheet__slot" aria-hidden="true"></div>` : ""}
      <footer class="tblock">
        <p class="tblock__title">${s.title}</p>
        <div class="tblock__sheet">
          <button class="tblock__btn" type="button" data-step="-1" aria-label="Previous sheet" ${i === 0 ? "disabled" : ""}>${chevron(-1)}</button>
          <span class="tblock__no">${i + 1}<span class="tblock__of"> / ${N}</span></span>
          <button class="tblock__btn" type="button" data-step="1" aria-label="Next sheet" ${i === N - 1 ? "disabled" : ""}>${chevron(1)}</button>
        </div>
      </footer>
      <svg class="ink" aria-hidden="true"></svg>
    </div>
    ${i === 0 ? `<button class="feed" type="button" data-step="1" aria-label="Next sheet">${chevron(1)}</button>` : ""}
  </section>`).join("")}
</main>
<canvas class="plotter" aria-hidden="true"></canvas>
<div class="nib is-up" aria-hidden="true"><i></i></div>
`);

const sheets = SHEETS.map((s, i) => {
  const el = $(`.sheet[data-i="${i}"]`);
  return { ...s, i, el, inner: $(".sheet__inner", el), slot: $(".sheet__slot", el), ink: $(".ink", el), plots: $$(".plot", el), drawn: false };
});

/* ------------------------------------------------------------ the plotter (three.js) */
let plotter = null;
if (hasWebGL()) {
  try {
    plotter = createPlotter($(".plotter"));
    sheets.forEach((s) => { if (s.drawing) s.d = DRAWINGS[s.drawing](COLORS); });
  } catch (err) {
    console.warn("Plotter disabled:", err);
    plotter = null;
  }
}
if (!plotter) { $(".plotter").remove(); document.body.classList.add("no-3d"); }

/* ------------------------------------------------------------ single-stroke lettering */
function setPlot(el, drawn) {
  const font = el.dataset.font;
  const cap = parseFloat(getComputedStyle(el).fontSize);
  const maxWidth = el.clientWidth || el.parentElement.clientWidth;
  const { svg, paths } = plotSVG(el.getAttribute("aria-label"), { font, cap, maxWidth, leading: font === "script" ? 1.5 : 1.42 });
  el.replaceChildren(svg);
  el._paths = paths;
  el._lens = paths.map((p) => p.getTotalLength());
  paths.forEach((p, k) => { const L = el._lens[k]; p.style.strokeDasharray = `${L} ${L}`; p.style.strokeDashoffset = drawn ? 0 : L; });
}

/* ------------------------------------------------------------ the pen */
const nibEl = $(".nib");
const nib = {
  x: innerWidth - 80, y: innerHeight - 80,
  set(x, y, down) {
    this.x = x; this.y = y;
    nibEl.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    nibEl.classList.toggle("is-up", !down);
  },
  blue(on) { nibEl.classList.toggle("is-blue", !!on); },
  // pen up, quick move to the next start point
  travel(x, y) {
    const d = Math.hypot(x - this.x, y - this.y);
    if (reducedMotion || d < 4) { this.set(x, y, false); return Promise.resolve(); }
    const from = { x: this.x, y: this.y };
    return new Promise((r) => animate(from, { x, y, duration: clamp(d / 2.6, 90, 420), ease: "inOutQuad", onUpdate: () => this.set(from.x, from.y, false), onComplete: r }));
  },
};
nib.set(nib.x, nib.y, false);
const screenOf = (path, len) => {
  const p = path.getPointAtLength(len), m = path.getScreenCTM();
  return { x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f };
};

// draw paths one after another at constant pen speed (px per second)
async function drawPaths(paths, lens, { speed = 1500, live }) {
  if (!paths.length) return;
  const start = screenOf(paths[0], 0);
  await nib.travel(start.x, start.y);
  if (!live()) return;
  const total = lens.reduce((a, b) => a + b, 0);
  const prog = { d: 0 };
  let idx = 0, acc = 0;
  await new Promise((resolve) => animate(prog, {
    d: [0, total], duration: (total / speed) * 1000, ease: "linear",
    onUpdate: () => {
      if (!live()) return;
      while (idx < paths.length - 1 && prog.d >= acc + lens[idx]) { paths[idx].style.strokeDashoffset = 0; acc += lens[idx]; idx++; }
      const within = Math.min(lens[idx], prog.d - acc);
      paths[idx].style.strokeDashoffset = lens[idx] - within;
      const s = screenOf(paths[idx], within);
      nib.set(s.x, s.y, true);
    },
    onComplete: () => { if (live()) paths.forEach((p) => { p.style.strokeDashoffset = 0; }); resolve(); },
  }));
}

// plot a three.js drawing: the pen follows the last line drawn
const W = new Vector3();
async function drawDrawing(d, { live }) {
  const n = d.sketch.total;
  const prog = { p: 0 };
  d.reveal(0);
  await new Promise((resolve) => animate(prog, {
    p: [0, 1], duration: clamp(n * 5, 1100, 2600), ease: "linear",
    onUpdate: () => {
      if (!live()) return;
      d.reveal(prog.p);
      const w = d.sketch.pen(W);
      const s = w && plotter.project(d, w);
      if (s) { nib.set(s.x, s.y, true); nib.blue(/blue/i.test(d.sketch.penKind)); }
    },
    onComplete: () => { if (live()) d.reveal(1); resolve(); },
  }));
  nib.blue(false);
}

/* ------------------------------------------------------------ callouts: blue pen, leader lines to the drawing */
const NS = "http://www.w3.org/2000/svg";
const CELL = 6;
// what the drawing covers on the page, as a coarse grid of cells: every
// line, every face of a solid, and the outline of planned (dashed) parts
function coverage(d) {
  const cols = Math.ceil(innerWidth / CELL) + 1, rows = Math.ceil(innerHeight / CELL) + 1;
  const g = new Uint8Array(cols * rows);
  const set = (x, y) => { const i = Math.floor(x / CELL), j = Math.floor(y / CELL); if (i >= 0 && j >= 0 && i < cols && j < rows) g[j * cols + i] = 1; };
  const at = (i, j) => (i >= 0 && j >= 0 && i < cols && j < rows ? g[j * cols + i] : 0);
  const A = new Vector3(), B = new Vector3(), pa = { x: 0, y: 0 }, pb = { x: 0, y: 0 };
  const line = (ax, ay, bx, by) => {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (CELL / 2)));
    for (let k = 0; k <= n; k++) set(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n);
  };
  const fill = (geo, mw) => {
    const pos = geo.attributes.position, idx = geo.index;
    const P = [];
    for (let k = 0; k < pos.count; k++) P.push(plotter.project(d, A.fromBufferAttribute(pos, k).applyMatrix4(mw), { x: 0, y: 0 }));
    const n = idx ? idx.count : pos.count;
    for (let t = 0; t + 2 < n; t += 3) {
      const a = P[idx ? idx.getX(t) : t], b = P[idx ? idx.getX(t + 1) : t + 1], c = P[idx ? idx.getX(t + 2) : t + 2];
      const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      if (Math.abs(area) < 1) continue;
      const i0 = Math.floor(Math.min(a.x, b.x, c.x) / CELL), i1 = Math.floor(Math.max(a.x, b.x, c.x) / CELL);
      const j0 = Math.floor(Math.min(a.y, b.y, c.y) / CELL), j1 = Math.floor(Math.max(a.y, b.y, c.y) / CELL);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) * CELL, y = (j + 0.5) * CELL;
        const w0 = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
        const w1 = (c.x - b.x) * (y - b.y) - (c.y - b.y) * (x - b.x);
        const w2 = (a.x - c.x) * (y - c.y) - (a.y - c.y) * (x - c.x);
        if ((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0)) set(x, y);
      }
    }
  };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const part of d.sketch.parts) {
    part.obj.updateWorldMatrix(true, true);
    const m = part.obj.matrixWorld;
    for (const sg of part.segs) {
      plotter.project(d, A.copy(sg.a).applyMatrix4(m), pa);
      plotter.project(d, B.copy(sg.b).applyMatrix4(m), pb);
      line(pa.x, pa.y, pb.x, pb.y);
      minX = Math.min(minX, pa.x, pb.x); maxX = Math.max(maxX, pa.x, pb.x);
      minY = Math.min(minY, pa.y, pb.y); maxY = Math.max(maxY, pa.y, pb.y);
    }
    part.obj.traverse((o) => { if (o.isMesh && !o.isLineSegments2) fill(o.geometry, o.matrixWorld); });
    (part.footprints || []).forEach((geo) => fill(geo, m));
  }
  return {
    centre: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 },
    rect(r) {
      let n = 0;
      for (let j = Math.floor(r.t / CELL); j <= Math.floor((r.t + r.h) / CELL); j++)
        for (let i = Math.floor(r.l / CELL); i <= Math.floor((r.l + r.w) / CELL); i++) n += at(i, j);
      return n;
    },
    seg(ax, ay, bx, by) {
      let n = 0;
      const k = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / CELL));
      for (let s = 0; s <= k; s++) n += at(Math.floor((ax + ((bx - ax) * s) / k) / CELL), Math.floor((ay + ((by - ay) * s) / k) / CELL));
      return n;
    },
  };
}
const overlaps = (a, b, m = 0) => a.l < b.l + b.w + m && b.l < a.l + a.w + m && a.t < b.t + b.h + m && b.t < a.t + a.h + m;
const within = (r, a) => r.l >= a.l && r.t >= a.t && r.l + r.w <= a.r && r.t + r.h <= a.b;
const cross = (p, q) => {   // do two segments [x1,y1,x2,y2] cross?
  const d = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const A = [p[0], p[1]], B = [p[2], p[3]], C = [q[0], q[1]], D = [q[2], q[3]];
  return d(A, B, C) * d(A, B, D) < 0 && d(C, D, A) * d(C, D, B) < 0;
};
const hitsRect = (sg, r) => {
  for (let k = 0; k <= 12; k++) {
    const x = sg[0] + ((sg[2] - sg[0]) * k) / 12, y = sg[1] + ((sg[3] - sg[1]) * k) / 12;
    if (x > r.l && x < r.l + r.w && y > r.t && y < r.t + r.h) return true;
  }
  return false;
};

// a label for each anchor: tried at many angles and distances around it, the
// one kept stays off the drawing, the other labels and their leaders
function arrange(items, cov, area, blocked, cap) {
  const placed = [];
  const lh = cap + 8;
  for (const it of items) {
    const { p } = it, lw = it.lay.width;
    const away = Math.hypot(p.x - cov.centre.x, p.y - cov.centre.y);
    let best = null;
    for (let a = 0; a < 24; a++) {
      const th = (a / 24) * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
      for (const r of [30, 48, 70, 96, 128, 166]) {
        const ex = p.x + c * r, ey = p.y + sn * r;
        for (const side of Math.abs(c) < 0.2 ? [1, -1] : [Math.sign(c)]) {
          const rect = { l: side > 0 ? ex + 2 : ex - lw - 6, t: ey - lh, w: lw + 4, h: lh + 3 };
          const shelf = ex + side * (lw + 8);
          const leader = [p.x + c * 8, p.y + sn * 8, ex, ey];
          let score = r * 0.45;
          if (!within(rect, area)) score += 1e5;
          for (const b of blocked) if (overlaps(rect, b, 4)) score += 1e5;
          score += cov.rect(rect) * 60;
          score += cov.seg(ex, ey, shelf, ey) * 30;
          score += cov.seg(...leader) * 3;
          if (Math.abs(sn) < 0.28) score += 70;                 // a flat leader runs into its shelf
          score += Math.max(0, away - Math.hypot(ex - cov.centre.x, ey - cov.centre.y)) * 0.7;   // labels go outwards
          for (const q of placed) {
            if (overlaps(rect, q.rect, 8)) score += 1e5;
            if (cross(leader, q.leader) || cross(leader, q.shelfSeg)) score += 4000;
            if (hitsRect(leader, q.rect) || hitsRect(q.leader, rect)) score += 4000;
          }
          if (!best || score < best.score) best = { score, ex, ey, side, rect, shelf, leader, shelfSeg: [ex, ey, shelf, ey] };
        }
      }
    }
    placed.push({ ...it, ...best });
  }
  return placed;
}

function buildCallouts(s, drawn) {
  s.ink.replaceChildren();
  s.callPaths = [];
  if (!s.d || !s.callouts || !plotter) return;
  const slot = s.slot.getBoundingClientRect();
  if (slot.width < 40) return;
  const ir = s.inner.getBoundingClientRect();
  const ox = ir.left, oy = ir.top - s.inner.scrollTop;          // page → ink coordinates
  s.d.rect = slot;
  s.d.fit(slot.width / slot.height);
  s.d.camera.updateMatrixWorld();
  const cov = coverage(s.d);
  const narrow = innerWidth <= 760;
  const cap = narrow ? 9.5 : 11;
  const bar = $(".bar").getBoundingClientRect();
  const area = narrow
    ? { l: ir.left + 4, r: ir.right - 4, t: slot.top + 2, b: slot.bottom + 4 }
    : { l: slot.left - 14, r: ir.right - 16, t: Math.max(slot.top - 30, bar.bottom + 8), b: Math.min(slot.bottom + 30, ir.bottom - 14) };
  const tb = $(".tblock", s.el).getBoundingClientRect();
  const blocked = narrow ? [] : [{ l: tb.left - 12, t: tb.top - 12, w: tb.width + 24, h: tb.height + 24 }];
  const items = s.callouts.map((name) => {
    const a = s.d.sketch.anchors[name];
    if (!a) return null;
    a.obj.updateWorldMatrix(true, false);
    const p = plotter.project(s.d, a.local.clone().applyMatrix4(a.obj.matrixWorld));
    return { name, p: { x: p.x, y: p.y }, lay: layout(name, { font: "sans", cap }) };
  }).filter(Boolean);
  const f = (v) => v.toFixed(1);
  for (const c of arrange(items, cov, area, blocked, cap)) {
    const g = document.createElementNS(NS, "g");
    const ax = c.p.x - ox, ay = c.p.y - oy;
    const mk = (d) => { const e = document.createElementNS(NS, "path"); e.setAttribute("d", d); g.appendChild(e); return e; };
    // a small ring on the feature, the leader, and a shelf the note sits on
    const dot = mk(`M${f(ax + 2.6)},${f(ay)} a2.6,2.6 0 1,0 -5.2,0 a2.6,2.6 0 1,0 5.2,0`);
    const leader = mk(`M${f(c.leader[0] - ox)},${f(c.leader[1] - oy)} L${f(c.ex - ox)},${f(c.ey - oy)} L${f(c.shelf - ox)},${f(c.ey - oy)}`);
    const label = document.createElementNS(NS, "g");
    const lx = c.side > 0 ? c.ex + 5 : c.ex - 5 - c.lay.width;
    label.setAttribute("transform", `translate(${f(lx - ox)},${f(c.ey - 5 - cap * 1.25 - oy)})`);
    const glyphs = c.lay.glyphs.map((gl) => { const e = document.createElementNS(NS, "path"); e.setAttribute("d", gl.d); label.appendChild(e); return e; });
    g.appendChild(label);
    s.ink.appendChild(g);
    [dot, leader, ...glyphs].forEach((e) => {
      const L = e.getTotalLength();
      e.style.strokeDasharray = `${L} ${L}`;
      e.style.strokeDashoffset = drawn ? 0 : L;
      s.callPaths.push({ e, L });
    });
  }
}

/* ------------------------------------------------------------ plotting a sheet */
let token = 0;
async function plot(s) {
  const my = ++token;
  const live = () => my === token;
  s.plots.forEach((el) => setPlot(el, false));
  if (s.d) s.d.reveal(0);
  buildCallouts(s, false);
  if (reducedMotion) { finish(s); return; }
  nibEl.classList.add("is-on");
  for (const el of s.plots) {
    await drawPaths(el._paths, el._lens, { speed: el.dataset.font === "script" ? 2600 : 1700, live });
    if (!live()) return;
  }
  if (s.d && plotter) {
    s.d.reveal(0);
    await drawDrawing(s.d, { live });
    if (!live()) return;
  }
  if (s.callPaths?.length) {
    nib.blue(true);
    await drawPaths(s.callPaths.map((c) => c.e), s.callPaths.map((c) => c.L), { speed: 1300, live });
    nib.blue(false);
    if (!live()) return;
  }
  s.drawn = true;
  // park the pen by the title block
  const tb = $(".tblock", s.el).getBoundingClientRect();
  await nib.travel(tb.left - 18, tb.top - 18);
  if (live()) nibEl.classList.remove("is-on");
}
// everything on a sheet, drawn at once
function finish(s) {
  s.plots.forEach((el) => setPlot(el, true));
  s.d?.reveal(1);
  buildCallouts(s, true);
  s.drawn = true;
}

/* ------------------------------------------------------------ feeding sheets */
let cur = 0, busy = false, lastNav = 0;
function setCurrent(i) {
  cur = i;
  const s = sheets[i];
  const nav = navOf(s.id);
  $$("[data-nav]").forEach((a) => a.classList.toggle("is-active", a.dataset.nav === nav));
  history.replaceState(null, "", s.id === "top" ? location.pathname : `#${s.id}`);
  document.title = s.id === "top" ? `${person.first} ${person.last}, software developer` : `${s.title} · ${person.first} ${person.last}`;
}
async function go(i, { focus = false } = {}) {
  if (busy || i === cur || i < 0 || i >= N) return;
  busy = true;
  lastNav = performance.now();
  token++;                                  // stops any plotting on the sheet leaving
  const from = sheets[cur], to = sheets[i];
  const dir = i > cur ? 1 : -1;
  to.el.classList.add("is-on");
  to.inner.scrollTop = 0;
  to.plots.forEach((el) => setPlot(el, false));
  to.ink.replaceChildren();
  if (to.d) { to.d.reveal(0); plotter?.show(to.d, to.slot); }
  if (reducedMotion) {
    from.el.classList.remove("is-on");
  } else {
    nibEl.classList.add("is-up");
    await new Promise((r) => {
      animate(from.el, { y: ["0%", `${-100 * dir}%`], duration: 860, ease: "inOutCubic" });
      animate(to.el, { y: [`${100 * dir}%`, "0%"], duration: 860, ease: "inOutCubic", onComplete: r });
    });
    from.el.classList.remove("is-on");
    from.el.style.transform = "";
  }
  if (from.d) plotter?.hide(from.d);
  setCurrent(i);
  busy = false;
  if (focus) { const h = $("h1, h2", to.el); h?.setAttribute("tabindex", "-1"); h?.focus({ preventScroll: true }); }
  plot(to);
}
const byId = (id) => sheets.findIndex((s) => s.id === id);

document.addEventListener("click", (e) => {
  const g = e.target.closest("[data-goto]");
  if (g) { e.preventDefault(); go(byId(g.dataset.goto), { focus: true }); return; }
  const st = e.target.closest("[data-step]");
  if (st) go(cur + +st.dataset.step, { focus: e.detail === 0 });
});

// wheel: one sheet per gesture; trackpad momentum after a feed is ignored
let acc = 0, lastWheel = 0, locked = false;
const canScroll = (el, dy) => (dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 2 : el.scrollTop > 2);
addEventListener("wheel", (e) => {
  const now = performance.now();
  const gap = now - lastWheel;
  lastWheel = now;
  if (canScroll(sheets[cur].inner, e.deltaY)) { acc = 0; return; }
  e.preventDefault();
  if (busy) { locked = true; return; }
  if (locked) { if (gap < 260) return; locked = false; }
  if (gap > 220) acc = 0;
  acc += e.deltaY;
  if (Math.abs(acc) > 46) { const dir = Math.sign(acc); acc = 0; locked = true; go(cur + dir); }
}, { passive: false });

addEventListener("keydown", (e) => {
  if (e.target.closest?.("input, textarea") || e.metaKey || e.ctrlKey || e.altKey) return;
  const next = ["ArrowDown", "ArrowRight", "PageDown"].includes(e.key) || (e.key === " " && !e.shiftKey);
  const prev = ["ArrowUp", "ArrowLeft", "PageUp"].includes(e.key) || (e.key === " " && e.shiftKey);
  const inner = sheets[cur].inner;
  if ((e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === " ") && canScroll(inner, next ? 1 : -1)) return;
  if (next || prev) { e.preventDefault(); go(cur + (next ? 1 : -1)); }
  else if (e.key === "Home") go(0);
  else if (e.key === "End") go(N - 1);
});

let ty = null;
addEventListener("touchstart", (e) => { ty = e.touches[0].clientY; }, { passive: true });
addEventListener("touchend", (e) => {
  if (ty == null) return;
  const dy = ty - e.changedTouches[0].clientY;
  ty = null;
  if (Math.abs(dy) < 60) return;
  if (canScroll(sheets[cur].inner, dy)) return;
  go(cur + (dy > 0 ? 1 : -1));
});

/* ------------------------------------------------------------ contact: the plane takes off with your message */
$("[data-fly]")?.addEventListener("click", () => {
  const d = sheets[byId("contact")].d;
  if (!d || reducedMotion) return;
  d.fly = 0;
  animate(d, { fly: [0, 1], duration: 1400, ease: "inQuad", onComplete: () => { setTimeout(() => { d.fly = null; }, 900); } });
});

/* ------------------------------------------------------------ boot */
let resizeT = 0;
addEventListener("resize", () => {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => { token++; const s = sheets[cur]; finish(s); nibEl.classList.remove("is-on"); }, 180);
});
const start = Math.max(0, byId(location.hash.slice(1)));
sheets[start].el.classList.add("is-on");
setCurrent(start);
if (sheets[start].d) plotter?.show(sheets[start].d, sheets[start].slot);
// first frame needs the slot measured before the pen projects onto it
requestAnimationFrame(() => requestAnimationFrame(() => plot(sheets[start])));
