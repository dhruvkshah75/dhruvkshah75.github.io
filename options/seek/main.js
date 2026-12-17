// Seek: a portfolio told by a hard drive. The page scrolls; the drive turns,
// opens, reads and comes apart in step with it.
//   hero        the closed drive in front of the name, its shadow on the type
//   about       the screws back out and the lid lifts away; the platter spins up
//   projects    each project is a track; the head seeks to it and reads it in
//   experience  the drive comes apart into an exploded view, with callouts
//   contact     back together, turned to its connector; "Email me" plugs it in
import "@fontsource-variable/archivo/wdth.css";
import "./style.css";
import { animate, stagger } from "animejs";
import { Vector3 } from "three";
import { person, about, work, projects, experience, contact, icons } from "../shared/content.js";
import { $, $$, reducedMotion, finePointer, clamp01, smooth, hasWebGL, trackPointer } from "../shared/env.js";
import { createScene } from "./scene.js";
import { armAngleFor, PARK_R, PLATTER, TRACKS as TRACK_R, W, L } from "./drive.js";

const NAV = [["about", "About"], ["work", "Projects"], ["experience", "Experience"], ["contact", "Contact"]];
const chars = (s) => [...s].map((c) => `<span class="ch">${c}</span>`).join("");
const words = (s) => s.split(" ").map((w) => `<span class="w"><span>${w}</span></span>`).join(" ");

// the platter's tracks, made large: one paper disc per track, edge to middle.
// Each disc carries its own drawing in fine cream line, so the lines sit on
// the paper and move with it: a hairline just inside the cut edge, track
// rings across its band, the sector ticks on the outermost disc, and on the
// innermost the dash-dot centre lines and each disc's radius, marked as the
// radius of its track on a real platter.
const DISCS = [128, 106, 86, 68, 50, 33];
const R = DISCS.map((d) => d / 2);
function discLines(i) {
  const r = R[i], inner = R[i + 1] ?? 0, s = 50 / r;
  const out = [`<circle r="${((r - 0.45) * s).toFixed(2)}" class="is-edge"/>`];
  const n = i === R.length - 1 ? 2 : 3;
  for (let j = 1; j <= n; j++) out.push(`<circle r="${((inner + ((r - inner) * j) / (n + 1)) * s).toFixed(2)}"/>`);
  if (i === 0) {
    const ticks = Array.from({ length: 120 }, (_, k) => {
      const index = k % 30 === 0;
      return `<line x1="0" y1="-49.2" x2="0" y2="${index ? -45.8 : -47.6}" transform="rotate(${k * 3})"${index ? ' class="is-index"' : ""}/>`;
    }).join("");
    out.push(`<g class="ticks">${ticks}</g>`);
  }
  if (i === R.length - 1) {
    const far = (R[0] + 4) * s;
    out.push(`<circle r="${(3 * s).toFixed(2)}" class="is-dash"/>`);
    out.push(`<path class="is-centre" d="M${-far} 0H${far}M0 ${-far}V${far}"/>`);
    // a radius dimension, angled down and away into the open paper below the
    // name: a tick at each disc's edge, labelled with its track's radius in mm
    const dx = -Math.cos(0.44), dy = Math.sin(0.44), px = -dy, py = dx;
    const P = (r) => [r * s * dx, r * s * dy];
    const [x0, y0] = P(R[R.length - 1]), [x1, y1] = P(R[0] + 2.5);
    out.push(`<path class="is-dim" d="M${x0.toFixed(2)} ${y0.toFixed(2)}L${x1.toFixed(2)} ${y1.toFixed(2)}"/>`);
    R.forEach((rr, k) => {
      const [x, y] = P(rr);
      out.push(`<path class="is-mark" d="M${(x - px * 2).toFixed(2)} ${(y - py * 2).toFixed(2)}L${(x + px * 2).toFixed(2)} ${(y + py * 2).toFixed(2)}"/>`);
      out.push(`<text x="${(x + 1.4).toFixed(2)}" y="${(y + 5.6).toFixed(2)}">R ${(TRACK_R[k] * 10).toFixed(1)}</text>`);
    });
  }
  return `<svg class="disc__lines" viewBox="-50 -50 100 100" aria-hidden="true">${out.join("")}</svg>`;
}
const paperDiscs = () => `<div class="discs">${DISCS.map((d, i) => `<i class="disc" style="--d:${d};--k:${i + 1};--c:var(--p${i + 1})">${discLines(i)}</i>`).join("")}</div>`;

const panel = (p, i) => `
  <article class="panel" id="p-${p.id}" data-i="${i}" aria-labelledby="p-${p.id}-name">
    <h3 class="panel__name" id="p-${p.id}-name">${p.id}</h3>
    <p class="panel__lede" data-read>${p.lede}</p>
    <dl class="panel__features" data-read>${p.features.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join("")}</dl>
    <div class="panel__meta" data-read>
      <ul class="panel__stack" aria-label="Built with">${p.stack.map((s) => `<li>${s}</li>`).join("")}</ul>
      <ul class="panel__tags" aria-label="Topics">${p.tags.map((s) => `<li>${s}</li>`).join("")}</ul>
    </div>
    <div class="panel__links" data-read>
      <a class="btn" href="${p.repo}" target="_blank" rel="noopener">${icons.github}<span>Source code</span></a>
      ${p.site ? `<a class="btn btn--line" href="${p.site}" target="_blank" rel="noopener">${icons.out}<span>Live site</span></a>` : ""}
    </div>
  </article>`;

document.body.insertAdjacentHTML("afterbegin", `
<a class="skip" href="#about">Skip to content</a>
<div class="studio" aria-hidden="true">${paperDiscs()}</div>
<canvas id="scene" aria-hidden="true"></canvas>

<header class="bar">
  <a class="bar__home" href="#top" data-link>${person.first} ${person.last}</a>
  <nav class="bar__nav" aria-label="Sections">
    ${NAV.map(([id, t]) => `<a href="#${id}" data-link data-section="${id}">${t}</a>`).join("")}
  </nav>
</header>

<main>
  <section class="hero" id="top">
    <h1 class="giant" aria-label="${person.first} ${person.last}">
      <span class="giant__line" aria-hidden="true">${chars(person.first)}</span>
      <span class="giant__line" aria-hidden="true">${chars(person.last)}</span>
    </h1>
    <div class="hero__copy">
      <p class="hero__role">${person.role}</p>
      <p class="hero__lede">${person.lede}</p>
      <p class="hero__sub">${person.sub}</p>
    </div>
  </section>

  <section class="about" id="about">
    <div class="col">
      <h2 class="h2" data-lift aria-label="${about.title}">${words(about.title)}</h2>
      <p class="about__big" data-read>${about.big}</p>
      <div class="about__body">${about.body.map((t) => `<p data-read>${t}</p>`).join("")}</div>
      <h3 class="spec__title" data-read>Tech stack</h3>
      <dl class="spec">
        ${about.stack.map(([cat, items]) => `
        <div class="spec__row" data-read>
          <dt>${cat}</dt>
          <dd><ul>${items.map((s) => `<li>${s}</li>`).join("")}</ul></dd>
        </div>`).join("")}
      </dl>
    </div>
  </section>

  <section class="work" id="work">
    <div class="work__pin">
      <div class="work__intro">
        <h2 class="h2" data-lift aria-label="${work.title}">${words(work.title)}</h2>
        <p class="work__sub" data-read>${work.sub}</p>
      </div>
      <div class="panels">${projects.map(panel).join("")}</div>
    </div>
  </section>

  <section class="experience" id="experience">
    <div class="col">
      <h2 class="h2" data-lift aria-label="${experience.title}">${words(experience.title)}</h2>
      <p class="lede" data-read>${experience.sub}</p>
      <ol class="callouts">
        ${experience.items.map((e, i) => `
        <li class="callout" data-i="${i}">
          <p class="callout__kind" data-read>${e.kind}</p>
          <h3 class="callout__title" data-read>${e.title}</h3>
          <p class="callout__org" data-read>${e.org}</p>
          <p class="callout__desc" data-read>${e.desc}</p>
        </li>`).join("")}
      </ol>
    </div>
  </section>

  <section class="contact" id="contact">
    <div class="col">
      <h2 class="h2" data-lift aria-label="${contact.title}">${words(contact.title)}</h2>
      <p class="lede" data-read>${contact.sub}</p>
      <a class="mail" href="mailto:${person.email}" data-plug data-read>${person.email}</a>
      <div class="contact__actions" data-read>
        <a class="btn" href="mailto:${person.email}" data-plug>${icons.mail}<span>Email me</span></a>
        <a class="icon-btn" href="${person.github}" target="_blank" rel="noopener" aria-label="GitHub">${icons.github}</a>
        <a class="icon-btn" href="${person.linkedin}" target="_blank" rel="noopener" aria-label="LinkedIn">${icons.linkedin}</a>
      </div>
    </div>
  </section>
</main>

<div class="overlay">
  <svg class="leaders" aria-hidden="true"><g class="leaders__tracks"></g><g class="leaders__callouts"></g></svg>
  <div class="tracks" role="group" aria-label="Jump to a project">
    ${projects.map((p, i) => `<button class="track" type="button" data-goto="${i}"><span class="track__no">${String(i + 1).padStart(2, "0")}</span><span>${p.id}</span></button>`).join("")}
  </div>
</div>
<div class="sweep" aria-hidden="true"><i class="sweep__arm"></i></div>
`);

/* ------------------------------------------------------------ scene */
let scene = null;
if (hasWebGL()) {
  try {
    scene = createScene($("#scene"), {
      reducedMotion,
      label: { name: `${person.first} ${person.last}`, role: person.role, lede: person.lede, sub: person.sub, handle: person.github.split("/").pop(), mail: person.email },
    });
  } catch (err) {
    console.warn("3D scene disabled:", err);
  }
}
if (!scene) { $("#scene").remove(); document.body.classList.add("no-3d"); }
if (import.meta.env.DEV) window.__seek = scene;
// the label is painted in Archivo: repaint once the font is in
document.fonts?.load('800 80px "Archivo Variable"').then(() => {
  const t = scene?.drive.labelTexture;
  if (t) { t.userData.draw(t.userData.canvas.getContext("2d"), t.userData.canvas.width, t.userData.canvas.height); t.needsUpdate = true; }
}).catch(() => {});

/* ------------------------------------------------------------ scroll model
   stage runs 0 → 4 across hero, about, projects, experience and contact,
   and holds at 2 while the projects section is pinned */
let m = null;
const phoneQuery = matchMedia("(max-width: 820px)");
function measure() {
  const vh = innerHeight;
  const top = (el) => (typeof el === "string" ? document.getElementById(el) : el).getBoundingClientRect().top + scrollY;
  const workEl = $("#work");
  m = {
    vh, phone: phoneQuery.matches,
    about: top("about"), work: top("work"), workLen: Math.max(1, workEl.offsetHeight - vh), exp: top("experience"), contact: top("contact"),
    panels: $$(".panel").map(top),
  };
}
const INTRO = 0.1, SPAN = (1 - INTRO) / projects.length;
function read(y) {
  const { vh } = m;
  let stage = clamp01(y / Math.max(1, m.about * 0.85));
  stage += clamp01((y - (m.work - vh * 0.95)) / (vh * 0.95));
  stage += clamp01((y - (m.work + m.workLen + vh * 0.05)) / (vh * 0.75));
  stage += clamp01((y - (m.contact - vh * 0.95)) / (vh * 0.8));
  const wp = clamp01((y - m.work) / m.workLen);
  const pinned = y >= m.work - vh * 0.3 && y < m.work + m.workLen + vh * 0.2;
  let project = pinned && wp >= INTRO ? Math.min(projects.length - 1, Math.floor((wp - INTRO) / SPAN)) : -1;
  // on phones the projects are a list: the one crossing the middle of the screen is current
  if (m.phone) project = pinned ? m.panels.reduce((acc, t, i) => (t < y + vh * 0.6 ? i : acc), -1) : -1;
  const probe = y + vh * 0.45;
  const active = probe >= m.contact ? "contact" : probe >= m.exp ? "experience" : probe >= m.work ? "work" : probe >= m.about ? "about" : "top";
  return { stage, wp, project, pinned, active };
}
const projectY = (i) => (m.phone ? m.panels[i] - m.vh * 0.2 : m.work + m.workLen * (INTRO + SPAN * (i + 0.5)));

/* ------------------------------------------------------------ reveals
   headings lift into view (the lid coming off); everything else is "read"
   in by a bar that sweeps across it, the way the head reads a track */
const lifted = new WeakSet();
function lift(h2) {
  if (!h2 || lifted.has(h2)) return;
  lifted.add(h2);
  if (reducedMotion) return;
  animate($$(".w > span", h2), { y: ["105%", "0%"], duration: 900, ease: "outExpo", delay: stagger(55) });
}
function readIn(els, { delay = 0, gap = 90, duration = 620 } = {}) {
  els = [els].flat().filter(Boolean);
  if (reducedMotion) { els.forEach((el) => el.style.setProperty("--read", "1")); return; }
  els.forEach((el, i) => {
    el.style.setProperty("--read", "0");
    animate(el, { "--read": [0, 1], duration, delay: delay + i * gap, ease: "inOutQuad", onBegin: () => el.classList.add("is-reading"), onComplete: () => el.classList.remove("is-reading") });
  });
}
if (!reducedMotion) {
  $$("[data-lift] .w > span").forEach((s) => { s.style.transform = "translateY(105%)"; });
  $$("[data-read]").forEach((el) => el.style.setProperty("--read", "0"));
}
function onView(el, play, margin = "0px 0px -22% 0px") {
  const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); play(); } }, { rootMargin: margin });
  io.observe(el);
}
// about and contact: heading first, then the lines under it in order
[["#about", ".about__big, .about__body p"], ["#experience", ".experience .lede"], ["#contact", ".contact .lede, .mail, .contact__actions"]].forEach(([sec, rest]) => {
  const h = $(`${sec} .h2`);
  onView(h, () => { lift(h); readIn($$(rest), { delay: 380, gap: 90 }); });
});
// the tech stack further down reads in row by row as it arrives
$$(".spec__title, .spec__row").forEach((row) => onView(row, () => readIn(row), "0px 0px -10% 0px"));

/* ------------------------------------------------------------ projects */
const panels = $$(".panel");
const trackBtns = $$(".track");
let current = -2, panelToken = 0;
function showProject(i) {
  if (i === current) return;
  if (m.phone) {
    // every panel is on the page; each reads in the first time it is reached
    current = i;
    const p = panels[i];
    if (p && !p.dataset.seen) { p.dataset.seen = "1"; readIn($$("[data-read]", p), { delay: 200, gap: 80 }); }
    return;
  }
  const prev = panels[current];
  const tk = ++panelToken;
  const from = current;
  current = i;
  trackBtns.forEach((b, j) => b.classList.toggle("is-active", j === i));
  // the intro gives way to the first track
  const intro = $(".work__intro");
  if (i >= 0 && from < 0) animate(intro, { opacity: [1, 0], y: [0, -24], duration: reducedMotion ? 1 : 420, ease: "inQuad" });
  if (i < 0 && from >= 0) animate(intro, { opacity: [0, 1], y: [-24, 0], duration: reducedMotion ? 1 : 520, ease: "outExpo" });
  if (prev) {
    animate(prev, { opacity: 0, duration: reducedMotion ? 1 : 200, ease: "inQuad", onComplete: () => { if (panels[current] !== prev) prev.classList.remove("is-active"); } });
  }
  const next = panels[i];
  if (!next) return;
  // wait for the head to settle on the track before reading
  setTimeout(() => {
    if (tk !== panelToken) return;
    next.classList.add("is-active");
    animate(next, { opacity: [0, 1], duration: reducedMotion ? 1 : 160 });
    const name = $(".panel__name", next);
    if (reducedMotion) { readIn($$("[data-read]", next)); return; }
    animate(name, { opacity: [0, 1], "--track": ["0.4em", "0em"], duration: 700, ease: "outExpo" });
    readIn($$("[data-read]", next), { delay: 120, gap: 80, duration: 560 });
  }, prev || from < 0 ? 260 : 0);
}
trackBtns.forEach((b) => b.addEventListener("click", () => scrollTo({ top: projectY(+b.dataset.goto), behavior: reducedMotion ? "instant" : "smooth" })));

/* ------------------------------------------------------------ navigation: the arm sweeps the screen
   a wedge pivoting from the bottom-right corner swings across, the page
   moves underneath, and the wedge carries on swinging off the other side */
const sweep = $(".sweep");
let busy = false;
async function goTo(hash) {
  if (busy) return;
  const target = hash === "#top" ? 0 : $(hash)?.getBoundingClientRect().top + scrollY;
  if (target == null || Number.isNaN(target)) return;
  const y = hash === "#work" ? m.work + m.workLen * 0.02 : target;
  const jump = () => {
    scrollTo({ top: y, behavior: "instant" });
    history.replaceState(null, "", hash === "#top" ? location.pathname : hash);
    const h = hash === "#top" ? $("h1") : $(`${hash} h2`);
    h?.setAttribute("tabindex", "-1");
    h?.focus({ preventScroll: true });
    // the drive is already in its new pose when the sweep swings away
    if (scene) { scene.state.stage = read(scrollY).stage; scene.snap(); }
  };
  if (reducedMotion) { jump(); return; }
  busy = true;
  sweep.style.setProperty("--from", "268deg");
  sweep.style.setProperty("--a", "0deg");
  sweep.classList.add("is-on");
  await new Promise((r) => animate(sweep, { "--a": ["0deg", "92deg"], duration: 560, ease: "inOutCubic", onComplete: r }));
  jump();
  await new Promise((r) => setTimeout(r, 90));
  // and swings back the way it came, like a seek out and home again
  await new Promise((r) => animate(sweep, { "--a": ["92deg", "0deg"], duration: 640, ease: "inOutCubic", onComplete: r }));
  sweep.classList.remove("is-on");
  busy = false;
}
document.addEventListener("click", (e) => {
  const a = e.target.closest("a[data-link]");
  if (!a) return;
  e.preventDefault();
  goTo(a.getAttribute("href"));
});

/* ------------------------------------------------------------ contact: the cable */
const plugs = $$("[data-plug]");
let hovering = false;
plugs.forEach((el) => {
  el.addEventListener("pointerenter", () => { hovering = true; });
  el.addEventListener("pointerleave", () => { hovering = false; });
  el.addEventListener("focus", () => { hovering = true; });
  el.addEventListener("blur", () => { hovering = false; });
});

/* ------------------------------------------------------------ overlay: track labels and callout leaders */
const svg = $(".leaders");
const trackG = $(".leaders__tracks"), calloutG = $(".leaders__callouts");
const tracksEl = $(".tracks");
trackG.innerHTML = TRACK_R.map(() => `<path/><circle r="3"/>`).join("");
calloutG.innerHTML = experience.items.map(() => `<path pathLength="1"/><circle r="3.5"/>`).join("");
const trackPaths = $$("path", trackG), trackDots = $$("circle", trackG);
const calloutPaths = $$("path", calloutG), calloutDots = $$("circle", calloutG);
const callouts = $$(".callout");
const P = { x: 0, y: 0 }, Q = { x: 0, y: 0 };
const calloutDrawn = experience.items.map(() => false);

function updateOverlay(r) {
  if (!scene) return;
  const vw = innerWidth;
  svg.setAttribute("viewBox", `0 0 ${vw} ${innerHeight}`);
  // tracks: visible while the platter faces the camera
  const tv = r.pinned ? smooth(1.82, 2, r.stage) * (1 - smooth(2, 2.2, r.stage)) : 0;
  tracksEl.style.opacity = tv.toFixed(3);
  tracksEl.style.visibility = tv > 0.02 ? "visible" : "hidden";
  trackG.style.opacity = tv.toFixed(3);
  if (tv > 0.02) {
    const phone = scene.phone;
    const edge = scene.project(vec(PLATTER.x + PLATTER.r * Math.cos(-0.18), 0.22, PLATTER.z + PLATTER.r * Math.sin(-0.18)), Q);
    const cx = edge.x + (phone ? 0 : 54);
    const centre = scene.project(vec(PLATTER.x, 0.22, PLATTER.z), { x: 0, y: 0 });
    TRACK_R.forEach((rad, i) => {
      const a = -0.18;
      const p = scene.project(vec(PLATTER.x + rad * Math.cos(a), 0.22, PLATTER.z + rad * Math.sin(a)), P);
      const ly = centre.y + (i - (TRACK_R.length - 1) / 2) * 36;
      const btn = trackBtns[i];
      if (!phone) {
        btn.style.transform = `translate(${cx}px, ${ly}px) translateY(-50%)`;
        trackPaths[i].setAttribute("d", `M${p.x.toFixed(1)},${p.y.toFixed(1)} L${(cx - 26).toFixed(1)},${ly.toFixed(1)} H${(cx - 6).toFixed(1)}`);
        trackDots[i].setAttribute("cx", p.x.toFixed(1));
        trackDots[i].setAttribute("cy", p.y.toFixed(1));
      } else {
        btn.style.transform = "";
        trackPaths[i].setAttribute("d", "");
      }
      trackPaths[i].classList.toggle("is-active", i === r.project);
      trackDots[i].classList.toggle("is-active", i === r.project);
    });
  }
  // experience callouts: lines from each entry to its part of the exploded drive
  const ex = scene.drive.state.explode;
  // work points at the head (where data is read and written), education at the base casting
  const anchors = [scene.drive.headLocal(vec(0, 0, 0)), vec(-W / 2 + 0.35, 0.9, L / 2 - 0.6)];
  callouts.forEach((c, i) => {
    const rect = c.getBoundingClientRect();
    const on = ex > 0.96 && rect.bottom > 60 && rect.top < innerHeight - 40;
    if (on && !calloutDrawn[i]) {
      calloutDrawn[i] = true;
      if (!reducedMotion) {
        animate(calloutPaths[i], { strokeDashoffset: [1, 0], duration: 700, ease: "inOutQuad" });
        animate(calloutDots[i], { r: [0, 3.5], duration: 400, delay: 600, ease: "outBack(3)" });
        readIn($$("p, h3", c), { delay: 160, gap: 70, duration: 520 });
      } else readIn($$("p, h3", c));
    }
    calloutPaths[i].style.opacity = calloutDots[i].style.opacity = on ? "1" : "0";
    if (!on) return;
    const p = scene.project(anchors[i], P);
    const x0 = rect.right + 18, y0 = rect.top + 14;
    calloutPaths[i].setAttribute("d", `M${x0.toFixed(1)},${y0.toFixed(1)} H${(x0 + 28).toFixed(1)} L${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    calloutDots[i].setAttribute("cx", p.x.toFixed(1));
    calloutDots[i].setAttribute("cy", p.y.toFixed(1));
  });
}
function vec(x, y, z) { return new Vector3(x, y, z); }

/* ------------------------------------------------------------ the paper set
   the stack of discs fans out a little as the lid comes off, closes up
   while the platter faces you, spreads wide when the drive comes apart,
   and settles for contact. On a project, its disc lifts off the stack. */
const discsEl = $(".discs"), discEls = $$(".disc");
const FAN = [0, 0.32, 0, 1, 0.16];
let lastFan = -1, lastLift = -2, lastAway = -1;
function paper(r) {
  const s = Math.min(4, Math.max(0, r.stage));
  const i = Math.min(3, Math.floor(s));
  const fan = reducedMotion ? 0 : FAN[i] + (FAN[i + 1] - FAN[i]) * smooth(0, 1, s - i);
  if (Math.abs(fan - lastFan) > 0.002) { lastFan = fan; discsEl.style.setProperty("--fan", fan.toFixed(3)); }
  // the radius marks belong to the first screen; while you read, the linework steps back
  const away = smooth(0.1, 0.6, s);
  if (Math.abs(away - lastAway) > 0.002) {
    lastAway = away;
    discsEl.style.setProperty("--marks", (1 - away).toFixed(3));
    discsEl.style.setProperty("--lines", (1 - away * 0.35).toFixed(3));
  }
  const lift = r.pinned && !m.phone ? r.project : -1;
  if (lift !== lastLift) { lastLift = lift; discEls.forEach((d, j) => d.classList.toggle("is-lifted", j === lift)); }
}

/* ------------------------------------------------------------ scroll loop */
const navLinks = $$(".bar__nav a");
let lastY = -1, lastActive = "", idleSeek = 0;
const pointer = finePointer && !reducedMotion ? trackPointer() : null;
function tick(now) {
  const y = scrollY;
  const r = read(y);
  if (scene) {
    scene.state.stage = r.stage;
    if (pointer) {
      scene.state.px += (pointer.nx - scene.state.px) * 0.04;
      scene.state.py += (pointer.ny - scene.state.py) * 0.04;
    }
    // contact: plug in while the address or button is hovered (touch: on arrival)
    const atContact = r.stage > 3.92;
    scene.state.hover = atContact && (hovering || !finePointer) ? 1 : 0;
    // where the head should be: parked, idling over the platter, or on a project's track
    const d = scene.drive.state;
    const s = r.stage;
    d.tracks = r.pinned ? smooth(1.8, 2, s) * (1 - smooth(2.05, 2.3, s)) : 0;
    d.track = r.project;
    if (s > 0.9 && s < 1.7 && !reducedMotion) {
      // with the lid off the drive does a little idle work
      if (now > idleSeek) { idleSeek = now + 900 + Math.random() * 1400; d.armTarget = armAngleFor(2.2 + Math.random() * 2.2); }
    } else if (r.pinned && s >= 1.95 && s <= 2.2 && (r.project >= 0 || !m.phone)) {
      d.armTarget = armAngleFor(r.project >= 0 ? TRACK_R[r.project] : PARK_R);
    } else if (s > 2.2 && s <= 3.6) {
      d.armTarget = armAngleFor(3.3);
    } else {
      d.armTarget = armAngleFor(PARK_R);
    }
  }
  if (r.pinned || current !== -2) showProject(r.pinned ? r.project : -1);
  updateOverlay(r);
  paper(r);
  if (y !== lastY) {
    lastY = y;
    document.body.classList.toggle("is-scrolled", y > 40);
    // the projects heading lifts in once its screen has docked
    if (liftWork && y >= m.work - m.vh * 0.1) { liftWork = false; lift($(".work .h2")); readIn($(".work__sub"), { delay: 380 }); }
  }
  if (r.active !== lastActive) {
    lastActive = r.active;
    navLinks.forEach((a) => a.classList.toggle("is-active", a.dataset.section === r.active));
  }
  requestAnimationFrame(tick);
}
let liftWork = true;

/* ------------------------------------------------------------ intro: the name spins up, the drive drops in */
function intro() {
  const chs = $$(".giant .ch");
  const rest = $$(".hero__copy > *");
  const bar = $$(".bar > *");
  if (reducedMotion) { if (scene) scene.state.intro = 1; return; }
  chs.forEach((c) => { c.style.opacity = "0"; });
  rest.forEach((c) => { c.style.opacity = "0"; });
  bar.forEach((c) => { c.style.opacity = "0"; });
  // the type opens out from condensed and light to wide and heavy, like a platter coming up to speed
  animate(chs, { "--wdth": [62, 125], "--wght": [250, 820], opacity: [0, 1], duration: 1500, ease: "outExpo", delay: stagger(60, { start: 120 }) });
  if (scene) animate(scene.state, { intro: [0, 1], duration: 1900, delay: 380, ease: "outQuart" });
  animate(bar, { opacity: [0, 1], duration: 800, delay: stagger(70, { start: 900 }), ease: "outQuad" });
  animate(rest, { opacity: [0, 1], duration: 900, delay: stagger(120, { start: 1100 }), ease: "outQuad" });
}

/* ------------------------------------------------------------ boot */
function onResize() { measure(); scene?.resize(); lastY = -1; }
addEventListener("resize", onResize);
addEventListener("load", onResize);
document.fonts?.ready.then(onResize);
measure();
if (location.hash && $(location.hash)) setTimeout(() => goTo(location.hash), 60);
requestAnimationFrame(tick);
intro();
