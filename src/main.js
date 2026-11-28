import { animate, createTimeline, createAnimatable, stagger, splitText, scrambleText, onScroll, svg } from "animejs";
import { createScene } from "./scene.js";

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/* ------------------------------------------------------------ 3D */
let scene = null;
try {
  scene = createScene($("#scene"), { reducedMotion });
} catch (err) {
  // WebGL unavailable: the page still reads fine without the rack
  console.warn("WebGL scene disabled:", err);
  $("#scene").remove();
}
// faceplate labels are drawn to canvas, so repaint once the face has loaded
document.fonts?.load('600 13px "Archivo"').then(() => scene?.refreshTextures()).catch(() => {});

/* ------------------------------------------------------------ scroll metrics */
const els = {
  nav: $(".nav"),
  about: $("#about"),
  work: $("#work"),
  workIntro: $(".work__intro"),
  experience: $("#experience"),
  contact: $("#contact"),
  panels: $$(".panel"),
  navLinks: $$(".nav__links a"),
};
let m = {};
function measure() {
  const vh = window.innerHeight;
  const top = (el) => el.getBoundingClientRect().top + window.scrollY;
  m = {
    vh,
    about: top(els.about),
    work: top(els.work),
    workLen: els.work.offsetHeight - vh,
    exp: top(els.experience),
    contact: top(els.contact),
  };
}

function stageFor(y) {
  const { vh } = m;
  let s = clamp01(y / (m.about * 0.95));
  s += clamp01((y - (m.work - vh)) / vh);
  s += clamp01((y - (m.work + m.workLen)) / vh);
  s += clamp01((y - (m.contact - vh)) / vh);
  return s;
}

/* ------------------------------------------------------------ panels */
els.panels.forEach((p) => {
  const name = $(".panel__name", p);
  const text = name.firstChild;
  const span = document.createElement("span");
  span.className = "nm";
  span.textContent = text.textContent.trim();
  name.replaceChild(span, text);
  p._chars = splitText(span, { chars: { wrap: "clip" } }).chars;
  p._parts = [...p.children].filter((c) => !c.classList.contains("panel__name"));
});

let current = -1;
let panelToken = 0;
function showPanel(i) {
  if (i === current) return;
  const token = ++panelToken;
  const prev = els.panels[current];
  current = i;


  if (prev) {
    animate(prev, {
      opacity: 0, y: -18, scale: 0.97, filter: ["blur(0px)", "blur(6px)"], duration: reducedMotion ? 1 : 300, ease: "inQuad",
      onComplete: () => { if (prev !== els.panels[current]) prev.classList.remove("is-active"); },
    });
  }
  const next = els.panels[i];
  if (!next) return;
  const delay = prev ? 200 : 0;
  setTimeout(() => {
    if (token !== panelToken) return;
    next.classList.add("is-active");
    if (reducedMotion) {
      animate(next, { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", duration: 1 });
      next.style.setProperty("--edge", "1");
      return;
    }
    // the panel slides in from the rack's side, then its contents settle in order
    createTimeline({ defaults: { ease: "outExpo" } })
      .add(next, { opacity: [0, 1], x: [-60, 0], y: [0, 0], scale: [0.96, 1], filter: ["blur(8px)", "blur(0px)"], duration: 900 }, 0)
      .add(next, { "--edge": [0, 1], duration: 1100, ease: "outQuart" }, 200)
      .add(next._chars, { y: ["110%", "0%"], opacity: [0, 1], duration: 900, delay: stagger(26) }, 120)
      .add(next._parts, { y: [18, 0], opacity: [0, 1], duration: 800, delay: stagger(60) }, 200);
  }, delay);
}


/* ------------------------------------------------------------ per-frame scroll sync */
let lastY = -1;
let workReveal = null;
let lastActive = null;
function sync() {
  const y = window.scrollY;
  if (scene) scene.state.velocity *= 0.9;
  if (y !== lastY) {
    if (scene && lastY >= 0) scene.state.velocity = y - lastY;
    lastY = y;
    const stage = stageFor(y);
    const work = clamp01((y - m.work) / m.workLen);
    if (scene) {
      scene.state.stage = stage;
      scene.state.work = work;
    }

    // work intro gives way as the rack splits
    const inWork = y >= m.work - m.vh * 0.5 && y < m.work + m.workLen + m.vh * 0.2;
    const introOut = smooth(0.1, 0.17, work);
    els.workIntro.style.opacity = String(1 - introOut);
    els.workIntro.style.transform = `translateY(${-introOut * 30}px)`;
    els.workIntro.style.visibility = introOut >= 1 ? "hidden" : "visible";

    if (workReveal && y >= m.work - m.vh * 0.4) { workReveal(); workReveal = null; }

    let idx = -1;
    if (inWork && work >= 0.17 && stage < 2.5) idx = Math.min(4, Math.max(0, Math.floor((work - 0.2) / 0.16)));
    showPanel(idx);

    // nav state
    els.nav.classList.toggle("is-solid", y > 40);
    document.body.classList.toggle("is-scrolled", y > 60);
    let active = "top";
    const probe = y + m.vh * 0.45;
    if (probe >= m.contact) active = "contact";
    else if (probe >= m.exp) active = "experience";
    else if (probe >= m.work) active = "work";
    else if (probe >= m.about) active = "about";
    els.navLinks.forEach((a) => a.classList.toggle("is-active", a.dataset.section === active));
    if (active !== lastActive) { if (lastActive) firePulses(); lastActive = active; }
  }
  requestAnimationFrame(sync);
}

/* ------------------------------------------------------------ pointer */
if (!reducedMotion && window.matchMedia("(pointer: fine)").matches) {
  window.addEventListener("pointermove", (e) => {
    if (!scene) return;
    scene.state.pointerX = (e.clientX / window.innerWidth) * 2 - 1;
    scene.state.pointerY = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });
}

/* ------------------------------------------------------------ board traces
   Moving to a new section sends a signal along the copper traces. */
const pulses = $$(".traces__pulses circle");
const tracePaths = $$(".traces__lines path");
let pulsing = false;
function firePulses() {
  if (reducedMotion || pulsing || !pulses.length) return;
  pulsing = true;
  pulses.forEach((dot, i) => {
    const path = svg.createMotionPath(tracePaths[i]);
    animate(dot, {
      ...path,
      opacity: [{ to: 1, duration: 200 }, { to: 1, duration: 1000 }, { to: 0, duration: 300 }],
      duration: 1500, delay: i * 90, ease: "inOutSine",
      onComplete: i === pulses.length - 1 ? () => { pulsing = false; } : undefined,
    });
  });
}

/* ------------------------------------------------------------ page transitions
   Nav links: the page eases back, a sheet rises over it carrying the
   destination name, the page jumps, and the sheet carries on upward. */
const sheet = $(".sheet");
const sheetLabel = $(".sheet__label");
const mainEl = $("main");
let transitioning = false;
function goTo(hash) {
  const target = hash === "#top" ? document.body : $(hash);
  if (!target) return;
  const dest = hash === "#top" ? 0 : target.getBoundingClientRect().top + window.scrollY;
  if (reducedMotion) { window.scrollTo(0, dest); return; }
  if (transitioning) return;
  transitioning = true;
  const names = { "#top": "Home", "#about": "About", "#work": "Projects", "#experience": "Experience", "#contact": "Contact" };
  sheetLabel.textContent = names[hash] || "";
  const down = dest >= window.scrollY;
  scene?.pulse(down ? 1 : -1);
  const from = down ? "101%" : "-101%";
  const to = down ? "-101%" : "101%";
  const origin = () => { mainEl.style.transformOrigin = `50% ${window.scrollY + window.innerHeight / 2}px`; };
  origin();
  createTimeline({ onComplete: () => { transitioning = false; mainEl.style.transform = ""; mainEl.style.filter = ""; } })
    .add(mainEl, { scale: [1, 0.97], opacity: [1, 0.4], filter: ["blur(0px)", "blur(4px)"], duration: 500, ease: "inQuad" }, 0)
    .add(sheet, { translateY: [from, "0%"], duration: 650, ease: "inOutQuart" }, 120)
    .add(sheetLabel, { opacity: [0, 1], y: [down ? 16 : -16, 0], duration: 450, ease: "outQuart" }, 520)
    .call(() => {
      window.scrollTo(0, dest);
      origin();
      history.replaceState(null, "", hash === "#top" ? location.pathname : hash);
      const h = target.querySelector("h2, h1");
      if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
    }, 800)
    .add(mainEl, { scale: [1.02, 1], opacity: [0.4, 1], filter: ["blur(4px)", "blur(0px)"], duration: 800, ease: "outQuart" }, 1000)
    .add(sheetLabel, { opacity: 0, duration: 250, ease: "inQuad" }, 950)
    .add(sheet, { translateY: ["0%", to], duration: 700, ease: "inOutQuart" }, 1000);
}
$$("[data-link]").forEach((a) => {
  a.addEventListener("click", (e) => {
    const hash = a.getAttribute("href");
    if (!hash?.startsWith("#")) return;
    e.preventDefault();
    goTo(hash);
  });
});

/* ------------------------------------------------------------ section reveals */
function revealOnEnter(el, play) {
  if (reducedMotion) return;
  onScroll({ target: el, enter: "bottom top", repeat: false, onEnter: play });
}

$$("[data-reveal]").forEach((el) => {
  const { words } = splitText(el, { words: { wrap: "clip" } });
  if (reducedMotion) return;
  words.forEach((w) => { w.style.transform = "translateY(105%)"; });
  const play = () => animate(words, { y: ["105%", "0%"], duration: 1100, ease: "outExpo", delay: stagger(55) });
  // headings inside the sticky stage never move in document flow, so the
  // scroll sync triggers them instead of a scroll observer
  if (el.closest(".work")) workReveal = play;
  else revealOnEnter(el, play);
});

$$("[data-reveal-soft]").forEach((el) => {
  if (reducedMotion) return;
  el.style.opacity = "0";
  revealOnEnter(el, () => animate(el, { opacity: [0, 1], y: [24, 0], filter: ["blur(8px)", "blur(0px)"], duration: 1100, delay: 250, ease: "outQuart" }));
});

$$("[data-stack]").forEach((el) => {
  const rows = $$(".stack__row", el);
  const items = $$("dd span", el);
  if (reducedMotion) return;
  rows.forEach((r) => { r.style.borderBottomColor = "transparent"; });
  items.forEach((s) => { s.style.opacity = "0"; });
  revealOnEnter(el, () => {
    createTimeline()
      .add(rows, { borderBottomColor: ["rgba(33,64,76,0)", "rgba(33,64,76,1)"], duration: 700, delay: stagger(90) }, 0)
      .add(items, { opacity: [0, 1], y: [12, 0], duration: 600, ease: "outQuart", delay: stagger(35) }, 100);
  });
});

// experience trace line draws with scroll
const trace = $(".trace");
if (trace) {
  if (reducedMotion) trace.style.setProperty("--trace", "1");
  else {
    animate(trace, {
      "--trace": [0, 1],
      ease: "linear",
      autoplay: onScroll({ target: trace, enter: "bottom top", leave: "center bottom", sync: 0.6 }),
    });
  }
}
$$("[data-trace]").forEach((el) => {
  if (reducedMotion) return;
  el.style.opacity = "0";
  revealOnEnter(el, () => animate(el, { opacity: [0, 1], x: [-18, 0], duration: 900, ease: "outQuart" }));
});

/* ------------------------------------------------------------ hero intro
   The one orchestrated moment: the rack powers up and the name decodes. */
function intro() {
  const lines = $$(".hero__line");
  if (reducedMotion) {
    if (scene) scene.state.intro = 1;
    return;
  }
  const role = $(".hero__role");
  const copy = $$(".hero__copy p");
  [role, ...copy].forEach((el) => el && (el.style.opacity = "0"));

  const tl = createTimeline({ defaults: { ease: "outExpo" } });
  if (scene) tl.add(scene.state, { intro: [0, 1], duration: 2600, ease: "inOutSine" }, 0);
  lines.forEach((line, i) => {
    tl.add(line, {
      innerHTML: scrambleText({ chars: "A-Za-z", from: "left", cursor: true }),
      duration: 1100,
    }, 150 + i * 260);
  });
  tl.add(role, { opacity: [0, 1], x: [-16, 0], duration: 900 }, 650)
    .add(copy, { opacity: [0, 1], y: [18, 0], duration: 1000, delay: stagger(120) }, 900);
}

/* ------------------------------------------------------------ boot */
function onResize() {
  measure();
  scene?.resize();
  lastY = -1;
}
window.addEventListener("resize", onResize);
window.addEventListener("load", onResize);
measure();
requestAnimationFrame(sync);
intro();

/* ------------------------------------------------------------ magnetic controls
   Buttons and links lean toward the pointer and spring back. */
if (!reducedMotion && window.matchMedia("(pointer: fine)").matches) {
  $$(".btn, .nav__links a, .contact__links a, .contact__mail").forEach((el) => {
    const a = createAnimatable(el, { x: 450, y: 450, ease: "out(3)" });
    const pull = el.classList.contains("contact__mail") ? 0.12 : 0.3;
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      a.x((e.clientX - r.left - r.width / 2) * pull);
      a.y((e.clientY - r.top - r.height / 2) * pull);
    });
    el.addEventListener("pointerleave", () => { a.x(0); a.y(0); });
  });
}

/* ------------------------------------------------------------ contact: the address decodes in */
const mail = $(".contact__mail");
if (mail && !reducedMotion) {
  revealOnEnter(mail, () => animate(mail, { innerHTML: scrambleText({ chars: "a-z0-9@.", from: "left", cursor: true }), duration: 1400 }));
  $$(".contact__links li").forEach((li) => { li.style.opacity = "0"; });
  revealOnEnter($(".contact__links"), () => animate(".contact__links li", { opacity: [0, 1], y: [16, 0], delay: stagger(120, { start: 500 }), duration: 900, ease: "outQuart" }));
}
