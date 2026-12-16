// Mainline: the portfolio as a ride on a transit line at night. Scrolling
// moves the train, HEAD, from stop to stop; each stop has a board with what
// there is to read there. The strip map along the top is the navigation, like
// the one over a train's doors: pick a stop and the train runs there express.
import "@fontsource-variable/overpass";
import "./style.css";
import { animate, stagger } from "animejs";
import { person, about, work, projects, experience, contact, icons } from "../../src/content.js";
import { $, $$, reducedMotion, hasWebGL, clamp, damp, trackPointer, finePointer } from "../shared/env.js";
import { COLOR, buildRoute, createMap } from "./map.js";

const STOPS = [
  { id: "top", name: `${person.first} ${person.last}`, line: "main" },
  { id: "about", name: "About", line: "main" },
  { id: "work", name: "Projects", line: "main" },
  ...projects.map((p) => ({ id: p.id, name: p.id, line: p.id, project: p })),
  { id: "experience", name: "Experience", line: "main" },
  { id: "contact", name: "Contact", line: "main" },
];
const N = STOPS.length;
const indexOf = (id) => STOPS.findIndex((s) => s.id === id);

/* ------------------------------------------------------------ boards */
const words = (text) => text.split(" ").map((w) => `<span class="w"><span>${w}</span></span>`).join(" ");
const rideIcon = `<svg viewBox="0 0 30 12" aria-hidden="true"><path d="M1 6h19"/><circle cx="24" cy="6" r="4.4"/></svg>`;
const onward = (i) => (i < N - 1
  ? `<a class="ride" href="#${STOPS[i + 1].id}" data-go="${i + 1}">${rideIcon}<span>Next stop: ${STOPS[i + 1].name}</span></a>`
  : `<a class="ride" href="#top" data-go="0">${rideIcon}<span>Ride back to the start</span></a>`);

function board(s, i) {
  switch (s.id) {
    case "top": return `
      <h1 class="b-name">${words(`${person.first} ${person.last}`)}</h1>
      <p class="b-role">${person.role}</p>
      <p class="b-lede">${person.lede}</p>
      <p class="b-sub">${person.sub}</p>`;
    case "about": return `
      <h2 class="b-title">${words(about.title)}</h2>
      <p class="b-big">${about.big}</p>
      ${about.body.map((t) => `<p class="b-body">${t}</p>`).join("")}
      <h3 class="b-minor">Tech stack</h3>
      <dl class="stack">${about.stack.map(([c, items]) => `<div><dt>${c}</dt><dd>${items.join(", ")}</dd></div>`).join("")}</dl>`;
    case "work": return `
      <h2 class="b-title">${words(work.title)}</h2>
      <p class="b-big">${work.sub}</p>
      <ol class="lines">
        ${projects.map((p) => `
        <li><a href="#${p.id}" data-go="${indexOf(p.id)}" style="--c: ${COLOR[p.id]}">
          <i aria-hidden="true"></i><b>${p.id}</b><span>${p.lede}</span>
        </a></li>`).join("")}
      </ol>`;
    case "experience": return `
      <h2 class="b-title">${words(experience.title)}</h2>
      <p class="b-big">${experience.sub}</p>
      <ol class="entries">
        ${experience.items.map((e) => `
        <li class="entry">
          <p class="entry__kind">${e.kind}</p>
          <h3 class="entry__title">${e.title}</h3>
          <p class="entry__org">${e.org}</p>
          <p class="entry__desc">${e.desc}</p>
        </li>`).join("")}
      </ol>`;
    case "contact": return `
      <h2 class="b-title">${words(contact.title)}</h2>
      <p class="b-big">${contact.sub}</p>
      <a class="mail" href="mailto:${person.email}">${person.email}</a>
      <div class="links">
        <a class="btn" href="mailto:${person.email}">${icons.mail}<span>Email me</span></a>
        <a class="btn btn--ghost btn--icon" href="${person.github}" target="_blank" rel="noopener" aria-label="GitHub">${icons.github}</a>
        <a class="btn btn--ghost btn--icon" href="${person.linkedin}" target="_blank" rel="noopener" aria-label="LinkedIn">${icons.linkedin}</a>
      </div>`;
    default: {
      const p = s.project;
      return `
      <h2 class="b-title b-title--project">${words(p.id)}</h2>
      <p class="b-big">${p.lede}</p>
      <dl class="features">${p.features.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join("")}</dl>
      <dl class="meta">
        <div><dt>Built with</dt><dd>${p.stack.join(", ")}</dd></div>
        <div><dt>Topics</dt><dd>${p.tags.join(", ")}</dd></div>
      </dl>
      <div class="links">
        <a class="btn" href="${p.repo}" target="_blank" rel="noopener">${icons.github}<span>Source code</span></a>
        ${p.site ? `<a class="btn btn--ghost" href="${p.site}" target="_blank" rel="noopener">${icons.out}<span>Live site</span></a>` : ""}
      </div>`;
    }
  }
}

document.body.insertAdjacentHTML("afterbegin", `
<a class="skip" href="#about" data-go="1">Skip to content</a>
<canvas class="map" aria-hidden="true"></canvas>
<div class="labels" aria-hidden="true"></div>
<div class="scrim" aria-hidden="true"></div>
<header class="strip">
  <nav aria-label="Stops">
    <ol class="strip__stops">
      ${STOPS.map((s, i) => `
      <li class="strip__stop${s.project ? " is-line" : ""}" style="--c: ${COLOR[s.line]}">
        <a href="#${s.id}" data-go="${i}"><i class="strip__dot" aria-hidden="true"></i><span class="strip__name">${s.name}</span></a>
      </li>`).join("")}
    </ol>
  </nav>
  <span class="strip__train" aria-hidden="true"></span>
  <p class="strip__now" aria-hidden="true"><b></b><span></span></p>
</header>
<main>
  ${STOPS.map((s, i) => `
  <section class="stop stop--${s.project ? "project" : s.id}" id="${s.id}" data-stop="${i}" style="--c: ${COLOR[s.line]}" aria-label="${s.name}">
    <div class="board">
      <i class="board__band" aria-hidden="true"></i>
      ${board(s, i)}
      ${onward(i)}
    </div>
  </section>`).join("")}
</main>
`);

const sections = $$(".stop");
const boards = sections.map((s) => $(".board", s));
const stripItems = $$(".strip__stop");
const trainMark = $(".strip__train");
const now = $(".strip__now");

/* ------------------------------------------------------------ the map */
let map = null;
if (hasWebGL()) {
  try {
    // the places behind the Experience stop: where the work was, where the study is
    const places = experience.items.map((e) => (e.kind === "Work" ? e.org : e.title));
    map = createMap($(".map"), $(".labels"), buildRoute(projects, places), { reduced: reducedMotion });
  } catch (err) {
    console.warn("Map disabled:", err);
    map = null;
  }
}
if (!map) { $(".map").remove(); document.documentElement.classList.add("no-3d"); }

/* ------------------------------------------------------------ scroll → ride */
// The train dwells at a stop while its board is read, and rides to the next
// one while the next board's top crosses the screen, from 78% to 18% of the
// way down.
let tops = [], H = innerHeight, dots = [];
function measure() {
  H = innerHeight;
  tops = sections.map((s) => s.getBoundingClientRect().top + scrollY);
  const r0 = $(".strip").getBoundingClientRect();
  dots = stripItems.map((li) => { const r = $(".strip__dot", li).getBoundingClientRect(); return r.left + r.width / 2 - r0.left; });
}
function progressAt(y) {
  for (let k = 0; k < N - 1; k++) {
    const a = tops[k + 1] - 0.78 * H, b = tops[k + 1] - 0.18 * H;
    if (y < a) return k;
    if (y < b) return k + (y - a) / (b - a);
  }
  return N - 1;
}

let progress = 0, shown = -1;
const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);
function setStop(i) {
  shown = i;
  stripItems.forEach((li, k) => {
    li.classList.toggle("is-current", k === i);
    li.classList.toggle("is-past", k < i);
    const a = $("a", li);
    if (k === i) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current");
  });
  $("b", now).textContent = STOPS[i].name;
  $("span", now).textContent = i < N - 1 ? `Next: ${STOPS[i + 1].name}` : "Terminus";
  if (!express) history.replaceState(null, "", i === 0 ? location.pathname : `#${STOPS[i].id}`);
}

/* ------------------------------------------------------------ arrivals */
const arrived = new Set();
const animated = !reducedMotion;
if (animated) boards.forEach((b) => b.classList.add("is-waiting"));
function arrive(i) {
  if (arrived.has(i)) return;
  arrived.add(i);
  const b = boards[i];
  if (!animated) return;
  const band = $(".board__band", b), heads = $$(".w > span", b);
  const parts = [...b.children].filter((el) => !el.matches(".board__band, h1, h2"));
  // hold the hidden state inline while the class that set it comes off
  band.style.transform = "scaleY(0)";
  heads.forEach((e) => { e.style.transform = "translateY(108%)"; });
  parts.forEach((e) => { e.style.opacity = "0"; });
  b.classList.remove("is-waiting");
  animate(band, { scaleY: [0, 1], duration: 900, ease: "outExpo" });
  animate(heads, { y: ["108%", "0%"], duration: 1000, delay: stagger(55), ease: "outExpo" });
  animate(parts, { opacity: [0, 1], y: [22, 0], duration: 800, delay: stagger(70, { start: 180 }), ease: "outCubic" });
}

/* ------------------------------------------------------------ express rides */
let express = null;
function rideTo(i, { focus = false } = {}) {
  i = clamp(i, 0, N - 1);
  const target = i === 0 ? 0 : tops[i];
  express?.cancel();
  const done = () => {
    express = null;
    document.documentElement.classList.remove("is-express");
    sections.forEach((s) => s.classList.remove("is-dest"));
    setStop(i);
    if (focus) { const h = $("h1, h2", sections[i]); h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
  };
  const from = scrollY, hops = Math.abs(progressAt(from) - i);
  if (reducedMotion || Math.abs(target - from) < 4) { scrollTo({ top: target, behavior: "instant" }); done(); return; }
  document.documentElement.classList.add("is-express");
  sections[i].classList.add("is-dest");
  const o = { y: from };
  express = animate(o, {
    y: target, duration: clamp(520 + hops * 230, 700, 2300), ease: "inOutCubic",
    onUpdate: () => scrollTo({ top: o.y, behavior: "instant" }),
    onComplete: done,
  });
}
// a hand on the wheel or the screen takes over from an express ride
const stopExpress = () => { if (express) { express.cancel(); express = null; document.documentElement.classList.remove("is-express"); sections.forEach((s) => s.classList.remove("is-dest")); } };
addEventListener("wheel", stopExpress, { passive: true });
addEventListener("touchstart", stopExpress, { passive: true });
addEventListener("keydown", (e) => { if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", " ", "Home", "End"].includes(e.key)) stopExpress(); });

document.addEventListener("click", (e) => {
  const a = e.target.closest("[data-go]");
  if (!a) return;
  e.preventDefault();
  rideTo(+a.dataset.go, { focus: e.detail === 0 || a.classList.contains("skip") });
});

/* ------------------------------------------------------------ every frame */
const pointer = trackPointer();
let last = performance.now();
function tick(t) {
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  const target = progressAt(scrollY);
  progress = express || reducedMotion ? target : damp(progress, target, 9, dt);
  if (Math.abs(progress - target) < 1e-4) progress = target;
  const near = Math.round(progress);
  if (near !== shown) setStop(near);
  if (Math.abs(progress - near) < 0.06 && !express) arrive(near);
  if (map) {
    map.state.progress = progress;
    if (finePointer) { map.state.px = damp(map.state.px, pointer.nx, 3, dt); map.state.py = damp(map.state.py, pointer.ny, 3, dt); }
  }
  // the train on the strip map
  const k = Math.min(N - 2, Math.floor(progress)), f = ease(progress - k);
  if (dots.length) trainMark.style.transform = `translate3d(${(dots[k] + (dots[k + 1] - dots[k]) * f).toFixed(1)}px, 0, 0)`;
  document.documentElement.classList.toggle("is-scrolled", scrollY > 8);
  requestAnimationFrame(tick);
}

/* ------------------------------------------------------------ boot */
addEventListener("resize", () => { measure(); progress = progressAt(scrollY); });
addEventListener("load", measure);
document.fonts?.ready.then(measure);
measure();
const startAt = Math.max(0, indexOf(location.hash.slice(1)));
if (startAt > 0) scrollTo({ top: tops[startAt], behavior: "instant" });
progress = progressAt(scrollY);
setStop(Math.round(progress));
requestAnimationFrame((t) => { last = t; tick(t); });

// the opening: the map draws itself out from the first station, the train's
// lights come on, the strip map fills in, and the first board is read out
if (map && animated) {
  animate(map.state, { draw: [0, map.total], duration: 3200, ease: "inQuad" });
  animate(map.state, { power: [0, 1], duration: 1000, delay: 650, ease: "outQuad" });
}
if (animated) {
  animate(".strip__stops", { "--line": [0, 1], duration: 1400, ease: "inOutQuart" });
  animate(".strip__dot", { scale: [0, 1], duration: 600, delay: stagger(70, { start: 300 }), ease: "outBack(2)" });
  animate(".strip__train", { opacity: [0, 1], duration: 600, delay: 900 });
  setTimeout(() => arrive(Math.round(progress)), 420);
} else {
  arrive(Math.round(progress));
}
