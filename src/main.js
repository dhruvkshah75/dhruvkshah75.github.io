import { animate, createTimeline, createAnimatable, stagger, splitText, scrambleText, onScroll } from "animejs";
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
  rail: $$(".work__rail a"),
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
  p._status = $(".status", p);
});

let current = -1;
let panelToken = 0;
function showPanel(i) {
  if (i === current) return;
  const token = ++panelToken;
  const prev = els.panels[current];
  current = i;

  els.rail.forEach((a, k) => a.classList.toggle("is-active", k === i));
  els.work.classList.toggle("is-split", i >= 0);

  if (prev) {
    animate([prev._chars, prev._parts, prev._status].flat().filter(Boolean), {
      opacity: 0, y: -14, duration: reducedMotion ? 1 : 260, ease: "inQuad",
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
      animate([next._chars, next._parts, next._status].flat().filter(Boolean), { opacity: 1, y: 0, duration: 1 });
      return;
    }
    const tl = createTimeline({ defaults: { ease: "outExpo" } })
      .add(next._chars, { y: ["110%", "0%"], opacity: [0, 1], duration: 900, delay: stagger(28) }, 0)
      .add(next._parts, { y: [22, 0], opacity: [0, 1], duration: 800, delay: stagger(70) }, 120);
    if (next._status) tl.add(next._status, { opacity: [0, 1], x: [-10, 0], duration: 500 }, 240);
  }, delay);
}

// jump to a project from the rail
els.rail.forEach((a) => {
  a.addEventListener("click", (e) => {
    e.preventDefault();
    const i = Number(a.dataset.jump);
    const t = 0.2 + (i + 0.45) * (0.8 / 5);
    window.scrollTo({ top: m.work + t * m.workLen, behavior: reducedMotion ? "auto" : "smooth" });
  });
});

/* ------------------------------------------------------------ per-frame scroll sync */
let lastY = -1;
const progressBar = $(".nav__progress");
let workReveal = null;
function sync() {
  const y = window.scrollY;
  if (scene) scene.state.velocity *= 0.9;
  if (y !== lastY) {
    if (scene && lastY >= 0) scene.state.velocity = y - lastY;
    lastY = y;
    progressBar.style.transform = `scaleX(${y / Math.max(1, document.documentElement.scrollHeight - m.vh)})`;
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

/* ------------------------------------------------------------ page transitions
   Nav links close five slats (one per rack unit), jump, then open them. */
const slats = $$(".slats span");
let transitioning = false;
function goTo(hash) {
  const target = hash === "#top" ? document.body : $(hash);
  if (!target) return;
  const dest = hash === "#top" ? 0 : target.getBoundingClientRect().top + window.scrollY;
  if (reducedMotion) { window.scrollTo(0, dest); return; }
  if (transitioning) return;
  transitioning = true;
  const label = $(".shift__label");
  const names = { "#top": "Dhruv Shah", "#about": "About", "#work": "Projects", "#experience": "Experience", "#contact": "Contact" };
  label.textContent = names[hash] || "";
  scene?.pulse(dest > window.scrollY ? 1 : -1);
  createTimeline({ onComplete: () => { transitioning = false; } })
    .add(label, { opacity: [0, 1], innerHTML: scrambleText({ chars: "A-Za-z", from: "center" }), duration: 700 }, 260)
    .add(label, { opacity: 0, y: [0, -24], duration: 380, ease: "inQuad" }, 1250)
    .add(slats, { scaleX: [0, 1], duration: 520, ease: "inOutQuart", delay: stagger(60), transformOrigin: ["0% 50%", "0% 50%"] })
    .call(() => {
      window.scrollTo(0, dest);
      history.replaceState(null, "", hash === "#top" ? location.pathname : hash);
      const h = target.querySelector("h2, h1");
      if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
    })
    .add(slats, { scaleX: [1, 0], duration: 560, ease: "inOutQuart", delay: stagger(60, { from: "last" }), transformOrigin: ["100% 50%", "100% 50%"] }, "+=120");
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
  $$(".btn, .nav__links a, .contact__links a, .work__rail a, .contact__mail").forEach((el) => {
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
