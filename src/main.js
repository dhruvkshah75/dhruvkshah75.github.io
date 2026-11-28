// A mechanical keyboard under a desk lamp. Headings
// are typed out on the 3D board as you reach them, the nav is a row of
// hotkeys (A P E C, and 1–5 for projects), anything you type is pressed on
// the board, and section jumps fill the screen with a wave of keycaps that
// type out where you are going.
import "./style.css";
import { animate, createTimeline, stagger, scrambleText } from "animejs";
import { person, about, work, projects, experience, contact, icons } from "./content.js";
import { $, $$, reducedMotion, finePointer, createScrollModel, bindLinks, onReveal, trackPointer, smooth } from "./core.js";
import { createScene } from "./scene.js";
import { keyFor } from "./keyboard.js";

const NAV = [["about", "About", "A"], ["work", "Projects", "P"], ["experience", "Experience", "E"], ["contact", "Contact", "C"]];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const typeTarget = (text) => `<span class="tw__ghost" aria-hidden="true">${text}</span><span class="tw__live" aria-hidden="true"></span>`;

function card(p, i) {
  const spec = p.features.length
    ? `<dl class="card__spec">${p.features.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join("")}</dl>`
    : "";
  return `
  <article class="card${p.features.length ? "" : " card--short"}" id="p-${p.id}" data-i="${i}">
    <div class="card__main">
      <h3 class="card__name tw" aria-label="${p.id}">${typeTarget(p.id)}</h3>
      <p class="card__lede">${p.lede}</p>
      <div class="card__links">
        <a class="btn" href="${p.repo}" target="_blank" rel="noopener">${icons.github}<span>Source code</span></a>
        ${p.site ? `<a class="btn btn--line" href="${p.site}" target="_blank" rel="noopener">${icons.out}<span>Live site</span></a>` : ""}
      </div>
    </div>
    <div class="card__side">
      ${spec}
      <ul class="card__stack" aria-label="Built with">${p.stack.map((s) => `<li class="kc kc--word kc--mod">${s}</li>`).join("")}</ul>
      <ul class="card__tags" aria-label="Topics">${p.tags.map((s) => `<li>${s}</li>`).join("")}</ul>
    </div>
  </article>`;
}

document.body.insertAdjacentHTML("afterbegin", `
<a class="skip" href="#about">Skip to content</a>
<canvas id="scene" aria-hidden="true"></canvas>
<div class="shade" aria-hidden="true"></div>

<header class="bar">
  <a class="bar__home" href="#top" data-link>Dhruv Shah</a>
  <nav class="bar__nav" aria-label="Sections">
    ${NAV.map(([id, t, k]) => `<a href="#${id}" data-link data-section="${id}" aria-keyshortcuts="${k}"><kbd class="kc">${k}</kbd><span>${t}</span></a>`).join("")}
  </nav>
</header>

<main>
  <section class="hero" id="top">
    <h1 class="hero__name" aria-label="${person.first} ${person.last}"><span class="hero__typed" aria-hidden="true"></span><span class="caret" aria-hidden="true"></span></h1>
    <p class="hero__role">${person.role}</p>
    <p class="hero__lede">${person.lede}</p>
    <p class="hero__sub">${person.sub}</p>
    <p class="hero__hint"><span class="hero__hint-keys" aria-hidden="true"><kbd class="kc kc--sm">A</kbd><kbd class="kc kc--sm">P</kbd><kbd class="kc kc--sm">E</kbd><kbd class="kc kc--sm">C</kbd></span>jump to a section, or just start typing</p>
  </section>

  <section class="about" id="about">
    <div class="wrap about__grid">
      <h2 class="h2 tw" data-type aria-label="${about.title}">${typeTarget(about.title)}</h2>
      <p class="about__big" data-rise>${about.big}</p>
      <div class="about__body" data-rise>${about.body.map((t) => `<p>${t}</p>`).join("")}</div>
    </div>
    <div class="wrap">
      <h3 class="stack__title" data-rise>Tech stack</h3>
      <div class="stack">
        ${about.stack.map(([cat, items]) => `
        <div class="stack__row" data-keys>
          <p class="stack__cat">${cat}</p>
          <ul class="stack__keys">${items.map((s) => `<li><span class="kc kc--word" data-letter="${s[0]}">${s}</span></li>`).join("")}</ul>
        </div>`).join("")}
      </div>
    </div>
  </section>

  <section class="work" id="work">
    <div class="work__pin">
      <div class="work__intro">
        <h2 class="h2 tw" data-type aria-label="${work.title}">${typeTarget(work.title)}</h2>
        <p data-rise>${work.sub}</p>
      </div>
      <div class="screen">
        <div class="screen__keys" role="group" aria-label="Jump to a project">
          ${projects.map((p, i) => `<button class="kc kc--num" type="button" data-goto="${i}" aria-label="${p.id}" aria-keyshortcuts="${i + 1}">${i + 1}</button>`).join("")}
        </div>
        <div class="cards">${projects.map(card).join("")}</div>
      </div>
    </div>
  </section>

  <section class="experience" id="experience">
    <div class="wrap">
      <h2 class="h2 tw" data-type aria-label="${experience.title}">${typeTarget(experience.title)}</h2>
      <p class="lede" data-rise>${experience.sub}</p>
      <ol class="log">
        ${experience.items.map((e) => `
        <li class="log__item" data-rise>
          <span class="kc kc--word ${e.kind === "Work" ? "kc--accent" : "kc--mod"}">${e.kind}</span>
          <h3 class="log__title">${e.title}</h3>
          <p class="log__org">${e.org}</p>
          <p class="log__desc">${e.desc}</p>
        </li>`).join("")}
      </ol>
    </div>
  </section>

  <section class="contact" id="contact">
    <div class="wrap">
      <h2 class="h2 contact__title tw" data-type aria-label="${contact.title}">${typeTarget(contact.title)}</h2>
      <p class="lede" data-rise>${contact.sub}</p>
      <a class="contact__mail" href="mailto:${person.email}" data-rise>${person.email}</a>
      <div class="contact__keys" data-rise>
        <a class="kc kc--enter" href="mailto:${person.email}"><span>Email me</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 5v7a3 3 0 0 1-3 3H6m0 0 4-4m-4 4 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
        <a class="kc kc--mod kc--icon" href="${person.github}" target="_blank" rel="noopener" aria-label="GitHub">${icons.github}</a>
        <a class="kc kc--mod kc--icon" href="${person.linkedin}" target="_blank" rel="noopener" aria-label="LinkedIn">${icons.linkedin}</a>
      </div>
    </div>
  </section>
</main>

<p class="echo" aria-hidden="true"></p>
<div class="fx" aria-hidden="true"></div>
`);

/* ------------------------------------------------------------ scene */
let scene = null;
try {
  scene = createScene($("#scene"), { reducedMotion });
} catch (err) {
  console.warn("WebGL scene disabled:", err);
  $("#scene").remove();
}
// legends are painted in Recursive: repaint once it has loaded
document.fonts?.load('650 30px "Recursive"').then(() => scene?.repaint()).catch(() => {});

/* ------------------------------------------------------------ typing
   every character typed on the page presses its key on the board,
   with Shift held for capitals and a human, uneven rhythm */
let shiftHolds = 0;
async function typeInto(el, text, { cps = 16, keys = true, live = () => true } = {}) {
  el.textContent = "";
  for (const ch of text) {
    if (!live()) return false;
    const k = keys && scene ? keyFor(ch) : null;
    if (k?.shift) { shiftHolds++; scene.kb.press("ShiftLeft"); }
    if (k) scene.kb.press(k.code, 75);
    el.textContent += ch;
    const gap = (1000 / cps) * (0.6 + Math.random() * 0.8) + (ch === " " ? 40 : 0);
    await sleep(gap);
    if (k?.shift && --shiftHolds <= 0) { shiftHolds = 0; scene.kb.release("ShiftLeft"); }
  }
  return true;
}

/* ------------------------------------------------------------ decoding
   text resolves from random hex digits into the real word, left to right,
   and each letter's key is pressed on the board as it lands */
function decodeInto(el, text, { duration = 900, keys = true, live = () => true } = {}) {
  return new Promise((resolve) => {
    animate(el, {
      innerHTML: scrambleText({ text, chars: "0-9a-f", from: "left", cursor: "▍" }),
      duration, ease: "linear",
      onComplete: () => { if (live()) el.textContent = text; resolve(); },
    });
    if (!keys || !scene) return;
    [...text].forEach((ch, i) => {
      const k = keyFor(ch);
      if (k && ch !== " ") setTimeout(() => { if (live()) scene.kb.press(k.code, 70); }, 120 + (i / text.length) * duration * 0.85);
    });
  });
}

/* ------------------------------------------------------------ keycap wave transition */
const fxEl = $(".fx");
let waveCaps = [];
function waveGrid(from) {
  const size = window.innerWidth < 700 ? 70 : 96;
  const cols = Math.ceil(window.innerWidth / size), rows = Math.ceil(window.innerHeight / size);
  const fx0 = from ? Math.min(cols - 1, Math.floor(from.x / size)) : Math.floor(cols / 2);
  const fy0 = from ? Math.min(rows - 1, Math.floor(from.y / size)) : Math.floor(rows / 2);
  return { size, cols, rows, origin: fy0 * cols + fx0 };
}
const fx = {
  cover({ label, from }) {
    const { size, cols, rows, origin } = waveGrid(from);
    const word = label.toLowerCase();
    const midRow = Math.floor(rows / 2);
    const start = Math.max(0, Math.floor((cols - word.length) / 2));
    let html = `<div class="wave" style="--size:${size}px;--cols:${cols}"><span class="wave__bg"></span>`;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const li = r === midRow ? c - start : -1;
        const letter = li >= 0 && li < word.length ? word[li] : "";
        html += `<i class="wk${letter ? " wk--word" : ""}${letter && li === 0 ? " wk--first" : ""}" data-l="${letter === " " ? "" : letter}"><b></b></i>`;
      }
    }
    fxEl.innerHTML = html + "</div>";
    waveCaps = $$(".wk", fxEl);
    const wordCaps = waveCaps.filter((w) => w.classList.contains("wk--word"));
    scene?.pulse();
    return new Promise((resolve) => {
      createTimeline({ onComplete: resolve })
        .add($(".wave__bg", fxEl), { opacity: [0, 1], duration: 320, ease: "outQuad" }, 80)
        .add(waveCaps, { y: [-70, 0], scale: [1.25, 1], opacity: [0, 1], duration: 420, ease: "outBack(1.5)", delay: stagger(22, { grid: [cols, rows], from: origin }) }, 0)
        .call(() => {
          // type the destination across the middle row
          wordCaps.forEach((w, i) => setTimeout(() => {
            const b = w.firstChild;
            b.textContent = w.dataset.l;
            w.classList.add("is-down");
            setTimeout(() => w.classList.remove("is-down"), 70);
            const k = keyFor(w.dataset.l);
            if (k) scene?.kb.press(k.code, 70);
          }, i * 55));
        }, 520)
        .add({ duration: word.length * 55 + 240 }, 520);
    });
  },
  uncover({ from }) {
    const { cols, rows } = waveGrid(from);
    return new Promise((resolve) => {
      createTimeline({ onComplete: () => { fxEl.innerHTML = ""; resolve(); } })
        .add(waveCaps, { y: [0, 90], opacity: [1, 0], rotate: () => (Math.random() - 0.5) * 24, duration: 460, ease: "inBack(1.4)", delay: stagger(16, { grid: [cols, rows], from: "center" }) }, 0)
        .add($(".wave__bg", fxEl), { opacity: [1, 0], duration: 420, ease: "inQuad" }, 260);
    });
  },
  reset() { fxEl.innerHTML = ""; },
};
const nav = bindLinks(fx, { onJump: () => scene?.snap() });

/* ------------------------------------------------------------ hero name
   typed in Recursive's monospace, then relaxed into the sans; afterwards the
   letters near the pointer turn back into code */
const heroName = $(".hero__name");
const heroTyped = $(".hero__typed");
function splitHero() {
  const text = `${person.first} ${person.last}`;
  heroTyped.innerHTML = [...text].map((c) => `<span class="ch">${c === " " ? "&nbsp;" : c}</span>`).join("");
  const chars = $$(".ch", heroTyped);
  if (!finePointer || reducedMotion) return;
  const p = trackPointer();
  const st = chars.map(() => ({ mono: 0, casl: 0 }));
  let over = false;
  heroName.addEventListener("pointerenter", () => { over = true; });
  heroName.addEventListener("pointerleave", () => { over = false; });
  const loop = () => {
    if (window.scrollY < window.innerHeight) {
      chars.forEach((c, i) => {
        const r = c.getBoundingClientRect();
        const d = Math.hypot(p.x - (r.left + r.width / 2), p.y - (r.top + r.height / 2));
        const f = over ? Math.max(0, 1 - d / 220) ** 1.4 : 0;
        const s = st[i];
        const nm = s.mono + (f - s.mono) * 0.14, nc = s.casl + (f - s.casl) * 0.1;
        if (Math.abs(nm - s.mono) > 0.002 || Math.abs(nc - s.casl) > 0.002) {
          s.mono = nm; s.casl = nc;
          c.style.fontVariationSettings = `"MONO" ${nm.toFixed(3)}, "CASL" ${nc.toFixed(3)}`;
        }
      });
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

/* ------------------------------------------------------------ projects */
const cards = $$(".card");
const numKeys = $$(".screen__keys .kc");
let current = -1, cardToken = 0;
function showProject(i) {
  if (i === current) return;
  const tk = ++cardToken;
  const prev = cards[current];
  current = i;
  numKeys.forEach((k, j) => k.classList.toggle("is-down", j === i));
  if (prev) {
    animate(prev, {
      opacity: 0, y: -14, duration: reducedMotion ? 1 : 240, ease: "inQuad",
      onComplete: () => { if (prev !== cards[current]) prev.classList.remove("is-active"); },
    });
  }
  const next = cards[i];
  if (!next) return;
  if (scene && !reducedMotion) scene.kb.press(`Digit${i + 1}`, 110);
  setTimeout(async () => {
    if (tk !== cardToken) return;
    next.classList.add("is-active");
    const live = $(".tw__live", next);
    const parts = [$(".card__lede", next), $(".card__links", next), ...$(".card__side", next).children];
    if (reducedMotion) { live.textContent = projects[i].id; animate(next, { opacity: 1, y: 0, duration: 1 }); return; }
    parts.forEach((el) => { el.style.opacity = "0"; });
    animate(next, { opacity: [0, 1], y: [16, 0], duration: 500, ease: "outExpo" });
    // each line arrives like a carriage return while the name decodes
    animate(parts, { opacity: [0, 1], y: [18, 0], duration: 620, ease: "outExpo", delay: stagger(70, { start: 260 }) });
    await decodeInto(live, projects[i].id, { duration: 760, live: () => tk === cardToken });
  }, prev ? 160 : 0);
}
numKeys.forEach((k) => k.addEventListener("click", () => jumpToProject(+k.dataset.goto)));
function jumpToProject(i) {
  window.scrollTo({ top: model.projectY(i), behavior: "instant" });
}

/* ------------------------------------------------------------ section exits
   lines lift away and soften as they reach the top of the screen. Positions
   come from layout (offsetTop ignores the translate we apply), measured on
   resize, so nothing is read back from the DOM while scrolling */
const flow = reducedMotion ? [] : $$(".hero > *, .about .h2, .about__big, .about__body, .stack__title, .stack__row, .experience .h2, .experience .lede, .log__item")
  .map((el) => { el.setAttribute("data-flow", ""); return { el, doc: 0, h: 0, out: -1, hero: el.parentElement.classList.contains("hero") ? [...el.parentElement.children].indexOf(el) : -1 }; });
const blurOut = finePointer;
function docTop(el) { let t = 0; for (let n = el; n; n = n.offsetParent) t += n.offsetTop; return t; }
function measureFlow() { flow.forEach((f) => { f.doc = docTop(f.el); f.h = f.el.offsetHeight; }); }
function setOut(el, out, prev) {
  if (Math.abs(out - prev) < 0.002 && out !== 0 && out !== 1) return prev;
  el.style.setProperty("--out", out.toFixed(3));
  el.style.filter = blurOut && out > 0.004 ? `blur(${(out * 6).toFixed(2)}px)` : "";
  return out;
}
function updateFlow(y, vh) {
  for (const f of flow) {
    const rest = f.doc + Math.min(f.h * 0.35, 120);
    const p = rest - y;
    // first-screen lines leave from where they rest, one after another;
    // the rest start to go just under the top bar
    const line = f.hero >= 0 ? rest - 1 - f.hero * vh * 0.05 : Math.min(vh * 0.18, rest - 1);
    const out = 1 - smooth(line - vh * 0.28, line, p);
    if (out !== f.out) f.out = setOut(f.el, out, f.out);
  }
}

/* ------------------------------------------------------------ scroll loop */
const model = createScrollModel();
const workIntro = $(".work__intro");
const screenEl = $(".screen");
const navLinks = $$(".bar__nav a");
let lastY = -1, lastActive = null, lastSweep = 0, screenOut = -1, workIntroPlay = null;
function tick() {
  const y = window.scrollY;
  if (y !== lastY) {
    const down = y > lastY;
    lastY = y;
    const r = model.read(y);
    const { vh } = model.m;
    updateFlow(y, vh);
    // the projects heading waits until its screen has docked
    if (workIntroPlay && y >= model.m.work - vh * 0.12) { workIntroPlay(); workIntroPlay = null; }
    if (scene) { scene.state.stage = r.stage; scene.state.work = r.work; }
    const out = smooth(0.05, 0.11, r.work);
    workIntro.style.opacity = String(1 - out);
    workIntro.style.transform = `translateY(${-out * 30}px)`;
    workIntro.style.visibility = out >= 1 ? "hidden" : "visible";
    // the number keys rise in as the intro leaves
    const inn = smooth(0.07, 0.13, r.work);
    // and lift away once the pin lets go, as the experience section comes up
    const gone = reducedMotion ? 0 : smooth(vh * 0.02, vh * 0.42, y - (model.m.work + model.m.workLen));
    screenEl.style.opacity = String(inn * (1 - gone));
    screenEl.style.transform = `translate(-50%, ${(1 - inn) * 24 - gone * 40}px)`;
    if (gone !== screenOut) { screenOut = gone; screenEl.style.filter = blurOut && gone > 0.004 ? `blur(${(gone * 6).toFixed(2)}px)` : ""; }
    screenEl.style.visibility = inn <= 0 || gone >= 1 ? "hidden" : "visible";
    showProject(r.project);
    document.body.classList.toggle("is-scrolled", y > 60);
    if (r.active !== lastActive) {
      // between sections a ripple of keypresses runs across the board
      const now = performance.now();
      if (lastActive !== null && scene && !reducedMotion && !nav.busy && now - lastSweep > 900) { lastSweep = now; scene.kb.sweep(down ? 1 : -1); }
      lastActive = r.active;
      navLinks.forEach((a) => { const on = a.dataset.section === r.active; a.classList.toggle("is-active", on); $(".kc", a).classList.toggle("is-down", on); });
    }
  }
  requestAnimationFrame(tick);
}

/* ------------------------------------------------------------ the visitor's keyboard
   physical keys press the board; A P E C jump to sections, 1–5 to projects,
   and typing a project's name opens it */
const echo = $(".echo");
let buffer = "", echoTimer = 0, hotTimer = 0;
function showEcho() {
  echo.textContent = buffer;
  echo.classList.toggle("is-on", buffer.length > 0);
  clearTimeout(echoTimer);
  echoTimer = setTimeout(() => { buffer = ""; echo.classList.remove("is-on"); }, 1600);
  const hit = projects.findIndex((p) => p.id === buffer.toLowerCase());
  if (hit >= 0) { buffer = ""; setTimeout(() => jumpToProject(hit), 250); }
}
function backspace() {
  clearTimeout(hotTimer);
  buffer = buffer.slice(0, -1);
  showEcho();
}
window.addEventListener("keydown", (e) => {
  if (e.target.closest?.("input, textarea, [contenteditable]")) return;
  scene?.kb.press(e.code);
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  // backspace rubs out the last character, and repeats while held
  if (e.key === "Backspace") { if (buffer) { e.preventDefault(); backspace(); } return; }
  if (e.repeat) return;
  if (e.key.length === 1 && /[\w .'-]/.test(e.key)) {
    const wasEmpty = buffer.length === 0;
    buffer = (buffer + e.key).slice(-24);
    showEcho();
    clearTimeout(hotTimer);
    const key = e.key.toLowerCase();
    // a lone letter or digit is a shortcut; keep typing and it is just text
    if (wasEmpty) {
      const sec = NAV.find((n) => n[2].toLowerCase() === key);
      const digit = /^[1-5]$/.test(key) ? +key - 1 : -1;
      if (sec || digit >= 0) {
        hotTimer = setTimeout(() => {
          if (buffer.toLowerCase() !== key) return;
          buffer = ""; echo.classList.remove("is-on");
          if (sec) nav.goTo(`#${sec[0]}`);
          else jumpToProject(digit);
        }, 380);
      }
    }
  }
});
window.addEventListener("keyup", (e) => scene?.kb.release(e.code));
window.addEventListener("blur", () => scene?.kb.keys.forEach((k) => { k.hold = 0; }));
// clicking a key on the board presses it
if (scene) {
  window.addEventListener("pointerdown", (e) => {
    if (e.target.closest("a, button, .card, .kc, p, h1, h2, h3, dl, li")) return;
    const code = scene.pick(e.clientX, e.clientY);
    if (!code) return;
    scene.kb.press(code, 130);
    const k = scene.kb.byCode.get(code);
    if (code === "Backspace") { if (buffer) backspace(); }
    else if (k && k.legend.length === 1) { buffer = (buffer + k.legend.toLowerCase()).slice(-24); showEcho(); }
  });
}

/* ------------------------------------------------------------ pointer → scene */
if (scene && finePointer && !reducedMotion) {
  const p = trackPointer();
  const follow = () => {
    scene.state.pointerX += (p.nx - scene.state.pointerX) * 0.05;
    scene.state.pointerY += (p.ny - scene.state.pointerY) * 0.05;
    requestAnimationFrame(follow);
  };
  follow();
}

/* ------------------------------------------------------------ section entrances
   a section's heading waits until it is well up the screen, decodes, and only
   then do the lines under it print in, one after another; lines further down
   still wait for the heading, then arrive as they are reached */
const sections = new Map();
function sectionOf(el) {
  const sec = el.closest("section");
  if (!sections.has(sec)) {
    let open;
    const ready = new Promise((r) => { open = r; });
    sections.set(sec, { ready, open, last: 0 });
  }
  return sections.get(sec);
}
function queueIn(el, run) {
  const s = sectionOf(el);
  s.ready.then(() => {
    const now = performance.now();
    const at = Math.max(now, s.last + 110);
    s.last = at;
    setTimeout(run, at - now);
  });
}
$$("[data-type]").forEach((el) => {
  const live = $(".tw__live", el);
  const text = el.getAttribute("aria-label");
  const s = sectionOf(el);
  if (reducedMotion) { live.textContent = text; s.open(); return; }
  const duration = Math.min(1000, 420 + text.length * 18);
  // the lines underneath follow close behind the heading, not after it
  // the projects line waits for its heading to resolve; elsewhere it follows close behind
  const after = el.closest(".work") ? 1 : 0.3;
  const play = () => {
    const done = decodeInto(live, text, { duration });
    const open = () => { s.last = performance.now() - 110; s.open(); };
    if (after >= 1) done.then(() => setTimeout(open, 120));
    else setTimeout(open, duration * after);
  };
  if (el.closest(".work")) workIntroPlay = play;
  else onReveal(el, play, { threshold: 0, margin: "0px 0px -18% 0px" });
});
// the address decodes as it comes into view
{
  const mail = $(".contact__mail");
  if (!reducedMotion) {
    mail.removeAttribute("data-rise");
    mail.style.opacity = "0";
    onReveal(mail, () => queueIn(mail, () => { mail.style.opacity = "1"; decodeInto(mail, person.email, { duration: 1300, keys: false }); }));
  }
}
$$("[data-rise]").forEach((el) => {
  if (reducedMotion) return;
  el.style.setProperty("--in", "0");
  onReveal(el, () => queueIn(el, () => animate(el, { "--in": [0, 1], duration: 800, ease: "outExpo" })));
});
// stack rows: the keys drop into place, each pressing its first letter on the board
$$("[data-keys]").forEach((row, r) => {
  const keys = $$(".kc", row);
  if (reducedMotion) return;
  keys.forEach((k) => { k.style.opacity = "0"; });
  onReveal(row, () => queueIn(row, () => {
    animate(keys, { opacity: [0, 1], y: [-26, 0], scale: [1.15, 1], duration: 520, ease: "outBack(1.8)", delay: stagger(60) });
    keys.forEach((k, i) => setTimeout(() => { const c = keyFor(k.dataset.letter.toLowerCase()); if (c) scene?.kb.press(c.code, 80); }, i * 60 + 260));
  }), { threshold: 0.6 });
});
// hovering any keycap on the page presses it, and its letter on the board;
// the active section's hotkey and the current project's number stay down
const stayDown = (k) => !!k.closest(".bar__nav a.is-active") || (k.classList.contains("kc--num") && +k.dataset.goto === current);
$$(".kc").forEach((k) => {
  k.addEventListener("pointerenter", () => {
    k.classList.add("is-down");
    const ch = (k.dataset.letter || k.textContent.trim()[0] || "").toLowerCase();
    const c = keyFor(ch);
    if (c) scene?.kb.press(c.code);
  });
  k.addEventListener("pointerleave", () => {
    k.classList.toggle("is-down", stayDown(k));
    const ch = (k.dataset.letter || k.textContent.trim()[0] || "").toLowerCase();
    const c = keyFor(ch);
    if (c) scene?.kb.release(c.code);
  });
});
const enter = $(".kc--enter");
enter.addEventListener("pointerdown", () => scene?.kb.press("Enter"));
enter.addEventListener("pointerup", () => scene?.kb.release("Enter"));
enter.addEventListener("pointerleave", () => scene?.kb.release("Enter"));

/* ------------------------------------------------------------ intro
   the lamp comes on, the name is typed on the board in monospace and then
   relaxes into the proportional face */
async function intro() {
  const rest = $$(".hero__role, .hero__lede, .hero__sub, .hero__hint");
  const barKeys = $$(".bar .kc, .bar__home");
  if (reducedMotion) {
    if (scene) scene.state.lamp = 1;
    heroName.style.setProperty("--mono", "0");
    splitHero();
    return;
  }
  rest.forEach((el) => { el.style.setProperty("--in", "0"); });
  barKeys.forEach((el) => { el.style.opacity = "0"; });
  heroName.style.setProperty("--mono", "1");
  heroName.classList.add("is-typing");
  if (scene) animate(scene.state, { lamp: [0, 1], duration: 1100, delay: 150, ease: "outQuad" });
  animate(barKeys, { opacity: [0, 1], y: [-30, 0], duration: 600, ease: "outBack(1.6)", delay: stagger(70, { start: 500 }) });
  await sleep(900);
  await typeInto(heroTyped, `${person.first} ${person.last}`, { cps: 9 });
  await sleep(250);
  animate(heroName, { "--mono": [1, 0], duration: 900, ease: "inOutQuad" });
  heroName.classList.remove("is-typing");
  splitHero();
  animate(rest, { "--in": [0, 1], duration: 900, ease: "outExpo", delay: stagger(110, { start: 250 }) });
}

/* ------------------------------------------------------------ boot */
function onResize() { model.measure(); measureFlow(); scene?.resize(); lastY = -1; }
window.addEventListener("resize", onResize);
window.addEventListener("load", onResize);
document.fonts?.ready.then(onResize);
measureFlow();
requestAnimationFrame(tick);
intro();
