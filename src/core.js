// Environment flags, small maths helpers, the scroll model the scene is
// driven by, in-page navigation wrapped in a transition, and one-shot reveals.

export const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));

export const SECTION_NAMES = { top: "Home", about: "About", work: "Projects", experience: "Experience", contact: "Contact" };

/* ---------------------------------------------------------------- projects
   The projects section is pinned; `work` runs 0 → 1 while it is pinned and
   each project owns an equal window of it. */
export const WORK = { start: 0.12, end: 0.97, count: 5 };
export const workSpan = () => (WORK.end - WORK.start) / WORK.count;
export function projectAt(work) {
  if (work < WORK.start - 0.03) return -1;
  return Math.min(WORK.count - 1, Math.max(0, Math.floor((work - WORK.start) / workSpan())));
}
// 0 → 1 → 0 envelope of project i, overlapping its neighbours slightly
export function projectEnvelope(i, work) {
  const span = workSpan();
  const a = WORK.start + i * span, b = a + span;
  const rise = smooth(a - 0.05, a + 0.03, work);
  const fall = i === WORK.count - 1 ? 1 : 1 - smooth(b - 0.03, b + 0.04, work);
  return rise * fall;
}

/* ---------------------------------------------------------------- scroll
   stage runs 0 → 4 across hero, about, projects, experience and contact.
   It holds at exactly 2 while the projects section is pinned. */
export function createScrollModel() {
  const get = (id) => document.getElementById(id);
  let m = null;
  function measure() {
    const vh = window.innerHeight;
    const top = (el) => el.getBoundingClientRect().top + window.scrollY;
    const work = get("work");
    m = { vh, about: top(get("about")), work: top(work), workLen: Math.max(1, work.offsetHeight - vh), exp: top(get("experience")), contact: top(get("contact")) };
  }
  function read(y = window.scrollY) {
    const { vh } = m;
    let stage = clamp01(y / Math.max(1, m.about * 0.95));
    stage += clamp01((y - (m.work - vh)) / vh);
    stage += clamp01((y - (m.work + m.workLen)) / vh);
    stage += clamp01((y - (m.contact - vh)) / vh);
    const work = clamp01((y - m.work) / m.workLen);
    const probe = y + vh * 0.45;
    let active = "top";
    if (probe >= m.contact) active = "contact";
    else if (probe >= m.exp) active = "experience";
    else if (probe >= m.work) active = "work";
    else if (probe >= m.about) active = "about";
    const pinned = y >= m.work - vh * 0.35 && y < m.work + m.workLen + vh * 0.25;
    return { y, stage, work, active, project: pinned && stage < 2.6 ? projectAt(work) : -1 };
  }
  // scroll position that centres project i in its window
  const projectY = (i) => m.work + m.workLen * (WORK.start + workSpan() * (i + 0.45));
  measure();
  return { measure, read, projectY, get m() { return m; } };
}

/* ---------------------------------------------------------------- navigation
   Links marked data-link scroll within the page. The theme's `fx` covers
   the screen, the page jumps underneath, then `fx` uncovers it. */
export function bindLinks(fx, { onJump } = {}) {
  let busy = false;
  const targetY = (hash) => {
    if (hash === "#top") return 0;
    const t = document.querySelector(hash);
    return t ? t.getBoundingClientRect().top + window.scrollY : null;
  };
  async function goTo(hash, opts = {}) {
    if (busy) return;
    const y = opts.y ?? targetY(hash);
    if (y == null) return;
    const label = opts.label ?? SECTION_NAMES[hash.slice(1)] ?? "";
    const down = y >= window.scrollY;
    const jump = () => {
      window.scrollTo({ top: y, behavior: "instant" });
      history.replaceState(null, "", hash === "#top" ? location.pathname : hash);
      const h = hash === "#top" ? document.querySelector("h1") : document.querySelector(`${hash} h2`);
      if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
      onJump?.(hash, y);
    };
    if (reducedMotion || !fx) { jump(); return; }
    busy = true;
    try {
      await fx.cover({ label, down, from: opts.from, hash });
      jump();
      await fx.uncover({ label, down, from: opts.from, hash });
    } finally {
      busy = false;
    }
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[data-link]");
    if (!a) return;
    const hash = a.getAttribute("href");
    if (!hash?.startsWith("#")) return;
    e.preventDefault();
    const r = a.getBoundingClientRect();
    goTo(hash, { from: { x: r.left + r.width / 2, y: r.top + r.height / 2 } });
  });
  return { goTo, get busy() { return busy; } };
}

/* ---------------------------------------------------------------- reveals */
export function onReveal(el, play, { threshold = 0.15, margin = "0px 0px -8% 0px" } = {}) {
  if (!el) return;
  if (reducedMotion) return;
  const io = new IntersectionObserver((entries) => {
    if (entries.some((en) => en.isIntersecting)) { io.disconnect(); play(); }
  }, { threshold, rootMargin: margin });
  io.observe(el);
}

/* ---------------------------------------------------------------- pointer */
export function trackPointer() {
  const p = { x: window.innerWidth / 2, y: window.innerHeight / 2, nx: 0, ny: 0, active: false };
  window.addEventListener("pointermove", (e) => {
    p.x = e.clientX; p.y = e.clientY;
    p.nx = (e.clientX / window.innerWidth) * 2 - 1;
    p.ny = (e.clientY / window.innerHeight) * 2 - 1;
    p.active = e.pointerType === "mouse";
  }, { passive: true });
  return p;
}

// a grain + vignette pass shared by the scenes, applied after tone mapping
export const GrainShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.035 }, uVignette: { value: 0.35 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime, uGrain, uVignette;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float n = hash(vUv * vec2(1931.0, 1373.0) + fract(uTime) * 61.0) - 0.5;
      c.rgb += n * uGrain;
      vec2 d = vUv - 0.5;
      c.rgb *= 1.0 - uVignette * smoothstep(0.25, 0.85, dot(d, d) * 1.9);
      gl_FragColor = c;
    }`,
};
