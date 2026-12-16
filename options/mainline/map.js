// Mainline, the map. The portfolio as a transit map at night, laid on the
// ground. The main line runs from the origin (the name) to the terminus
// (contact). Each project is a line that leaves main and merges back into it
// at its own station, the way a feature branch merges into main; the project
// still in development has not merged yet, and the rest of its line is under
// construction. A train, HEAD, rides main as the page scrolls.
//
// Map units: x east, y north. The world puts them on the ground at (x, 0, -y).
import * as THREE from "three";

export const COLOR = {
  main: "#efe7da",
  taskflow: "#f2663f",
  oxidrop: "#f5b941",
  gamesync: "#3cc0e8",
  groundtruth: "#5fcf86",
  cfast: "#b48ef0",
};
const NIGHT = "#0b1424";
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(t, 0, 1));      // pull away, run, brake
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const W3 = (x, y, h = 0) => new THREE.Vector3(x, h, -y);

/* ------------------------------------------------------------------ the route */
// A polyline with rounded corners, sampled densely and measured along its length.
export class Path {
  constructor(points, { radius = 1.3, step = 0.1 } = {}) {
    const P = points.map(([x, y]) => new THREE.Vector2(x, y));
    const out = [P[0].clone()];
    const straight = (a, b) => {
      const n = Math.max(1, Math.ceil(a.distanceTo(b) / step));
      for (let i = 1; i <= n; i++) out.push(a.clone().lerp(b, i / n));
    };
    let cur = P[0].clone();
    for (let i = 1; i < P.length; i++) {
      const c = P[i];
      if (i === P.length - 1) { straight(cur, c); break; }
      const a = c.clone().sub(P[i - 1]).normalize(), b = P[i + 1].clone().sub(c).normalize();
      const turn = Math.acos(clamp(a.dot(b), -1, 1));
      if (turn < 1e-3) { straight(cur, c); cur = c.clone(); continue; }
      const t = Math.min(radius * Math.tan(turn / 2), c.distanceTo(P[i - 1]) / 2, c.distanceTo(P[i + 1]) / 2);
      const q0 = c.clone().addScaledVector(a, -t), q1 = c.clone().addScaledVector(b, t);
      straight(cur, q0);
      for (let k = 1; k <= 12; k++) {
        const u = k / 12, v = 1 - u;
        out.push(new THREE.Vector2(v * v * q0.x + 2 * v * u * c.x + u * u * q1.x, v * v * q0.y + 2 * v * u * c.y + u * u * q1.y));
      }
      cur = q1;
    }
    this.pts = out;
    this.len = [0];
    for (let i = 1; i < out.length; i++) this.len.push(this.len[i - 1] + out[i].distanceTo(out[i - 1]));
    this.length = this.len[this.len.length - 1];
  }
  at(s, p = new THREE.Vector2(), d = new THREE.Vector2()) {
    s = clamp(s, 0, this.length);
    let lo = 0, hi = this.len.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.len[m] <= s) lo = m; else hi = m; }
    const t = (s - this.len[lo]) / (this.len[hi] - this.len[lo] || 1);
    p.copy(this.pts[lo]).lerp(this.pts[hi], t);
    d.copy(this.pts[hi]).sub(this.pts[lo]).normalize();
    return p;
  }
  nearest(x, y) {
    let best = 0, bd = Infinity;
    this.pts.forEach((q, i) => { const dd = (q.x - x) ** 2 + (q.y - y) ** 2; if (dd < bd) { bd = dd; best = i; } });
    return this.len[best];
  }
  slice(s0, s1) {
    const pts = [this.at(s0)];
    this.pts.forEach((q, i) => { if (this.len[i] > s0 && this.len[i] < s1) pts.push(q.clone()); });
    pts.push(this.at(s1));
    return pts;
  }
}

/**
 * The map, worked out from the content: stations, lines and, for every stop
 * of the page, where the camera looks. Branch lines run LANE units east of
 * main, their stations (the project's features) 2.1 units apart.
 */
export function buildRoute(projects, places = []) {
  const MX = 2.2, LANE = 2.6, GAP = 2.1;
  const stations = [], lines = [], stops = [];
  const station = (o) => { stations.push(o); return o; };

  station({ name: "Dhruv Shah", x: 0, y: 0, kind: "end", line: "main", side: "l", stop: 0 });
  stops.push({ x: 0, y: 0, view: { x: 1.6, y: -5.0, d: 40, yaw: -0.2 } });
  station({ name: "About", x: 0, y: -5, kind: "stop", line: "main", side: "l", stop: 1 });
  stops.push({ x: 0, y: -5, view: { x: 1.6, y: -7.4, d: 34, yaw: 0.16 } });
  station({ name: "Projects", x: MX, y: -11, kind: "stop", line: "main", side: "l", stop: 2 });
  stops.push({ x: MX, y: -11, view: { x: MX + 1.6, y: -17, d: 44, yaw: -0.1 } });

  let y = -12.6;
  projects.forEach((p, i) => {
    const X = MX + LANE, feats = p.features.map(([t]) => t), yaw = i % 2 ? 0.12 : -0.12;
    if (p.id === "gamesync") {
      // in development: it leaves main and is built partway; the rest is planned
      station({ name: p.id, x: MX, y, kind: "stop", line: p.id, side: "l", stop: 3 + i, project: true });
      const built = y - LANE - 1.7, end = y - LANE - 5.4;
      lines.push({ id: p.id, from: [MX, y], points: [[MX, y], [X, y - LANE], [X, built]] });
      lines.push({ id: p.id, points: [[X, built], [X, end]], dashed: true });
      station({ name: feats[0], x: X, y: y - LANE - 0.9, kind: "tick", line: p.id, side: "r" });
      station({ name: feats[1], x: X, y: y - LANE - 4.0, kind: "tick", line: p.id, side: "r", planned: true });
      stops.push({ x: MX, y, view: { x: MX + 1.8, y: y - 4.0, d: 33, yaw } });
      y = end - 2.8;
    } else {
      const first = y - LANE - 1.0, last = first - (feats.length - 1) * GAP, merge = last - 1.0 - LANE;
      lines.push({ id: p.id, from: [MX, y], points: [[MX, y], [X, y - LANE], [X, last - 1.0], [MX, merge]] });
      feats.forEach((t, k) => station({ name: t, x: X, y: first - k * GAP, kind: "tick", line: p.id, side: "r" }));
      station({ name: p.id, x: MX, y: merge, kind: "stop", line: p.id, side: "l", stop: 3 + i, project: true });
      stops.push({ x: MX, y: merge, view: { x: MX + 1.8, y: (y + merge) / 2 - 0.4, d: 21 + (y - merge) * 1.25, yaw } });
      y = merge - 3.2;
    }
  });

  // main jogs back west for the last two stations
  const yE = y - 3.6, yC = yE - 6;
  station({ name: "Experience", x: 0, y: yE, kind: "stop", line: "main", side: "l", stop: 8 });
  stops.push({ x: 0, y: yE, view: { x: 1.4, y: yE - 2.2, d: 33, yaw: -0.14 } });
  // where that experience was gained: stations on the way to the end of the line
  places.forEach((name, k) => station({ name, x: 0, y: yE - 2 - k * 2, kind: "tick", line: "main", side: "r" }));
  station({ name: "Contact", x: 0, y: yC, kind: "end", line: "main", side: "l", stop: 9 });
  // the end of the line: the camera pulls back over the whole map
  stops.push({ x: 0, y: yC, view: { x: 2.2, y: yC / 2 - 2, d: 150, yaw: -0.5, pitch: 1.3 } });
  lines.unshift({ id: "main", points: [[0, 0], [0, -6.2], [MX, -8.4], [MX, y + 0.4], [0, y - 1.8], [0, yC]] });
  return { stations, lines, stops };
}

/* ------------------------------------------------------------------ geometry */
// a raised strip along a path: top and both walls, built segment by segment
// in path order, so drawing the first k*18 vertices draws the first k segments
function ribbon(pts, w, h) {
  const n = pts.length, hw = w / 2;
  const pos = new Float32Array((n - 1) * 54), nor = new Float32Array((n - 1) * 54);
  const L = [], R = [], N = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b.x - a.x, dy = b.y - a.y;
    const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    N.push([-dy, dx]);
    L.push([pts[i].x - dy * hw, pts[i].y + dx * hw]);
    R.push([pts[i].x + dy * hw, pts[i].y - dx * hw]);
  }
  let o = 0;
  const put = (p, hh, nx, ny, nz) => { pos[o] = p[0]; pos[o + 1] = hh; pos[o + 2] = -p[1]; nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz; o += 3; };
  for (let i = 0; i < n - 1; i++) {
    put(L[i], h, 0, 1, 0); put(R[i], h, 0, 1, 0); put(L[i + 1], h, 0, 1, 0);
    put(R[i], h, 0, 1, 0); put(R[i + 1], h, 0, 1, 0); put(L[i + 1], h, 0, 1, 0);
    const lx = N[i][0], lz = -N[i][1];
    put(L[i], 0, lx, 0, lz); put(L[i], h, lx, 0, lz); put(L[i + 1], 0, lx, 0, lz);
    put(L[i], h, lx, 0, lz); put(L[i + 1], h, lx, 0, lz); put(L[i + 1], 0, lx, 0, lz);
    put(R[i], 0, -lx, 0, -lz); put(R[i + 1], 0, -lx, 0, -lz); put(R[i], h, -lx, 0, -lz);
    put(R[i], h, -lx, 0, -lz); put(R[i + 1], 0, -lx, 0, -lz); put(R[i + 1], h, -lx, 0, -lz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.userData.segments = n - 1;
  return g;
}
function merge(geos) {
  const count = geos.reduce((s, g) => s + g.attributes.position.count, 0);
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3);
  let o = 0;
  geos.forEach((g) => { pos.set(g.attributes.position.array, o); nor.set(g.attributes.normal.array, o); o += g.attributes.position.array.length; });
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.userData.segments = count / 18;
  return out;
}
// the ground: night blue with a faint dot every unit
function dots(renderer) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d");
  x.fillStyle = "#b9c2d3"; x.fillRect(0, 0, 64, 64);
  x.fillStyle = "#ffffff"; x.beginPath(); x.arc(32, 32, 2.6, 0, Math.PI * 2); x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

/* ------------------------------------------------------------------ the scene */
export function createMap(canvas, labelLayer, route, { reduced = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setClearColor(NIGHT);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(NIGHT, 14, 40);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 240);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: "#16243d", roughness: 0.96, map: dots(renderer) }));
  ground.material.map.repeat.set(400, 400);
  ground.material.map.offset.set(0.5, 0.5);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, 60);
  ground.receiveShadow = true;
  scene.add(ground);

  const river = new Path([[-60, -2], [-18, -5.5], [-6, -9.5], [8, -7.6], [22, -12], [60, -9]], { radius: 9, step: 0.5 });
  const water = new THREE.Mesh(ribbon(river.pts, 3.4, 0.004), new THREE.MeshStandardMaterial({ color: "#1a2d4d", roughness: 0.35, metalness: 0.1 }));
  water.receiveShadow = true;
  scene.add(water);

  scene.add(new THREE.HemisphereLight("#8fa6cf", "#0b1424", 1.1));
  const moon = new THREE.DirectionalLight("#e6edff", 2.1);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 90 });
  moon.shadow.radius = 5;
  moon.shadow.bias = -0.0006;
  moon.shadow.normalBias = 0.02;
  scene.add(moon, moon.target);

  /* ---------------- lines */
  const mats = {};
  const mat = (id) => (mats[id] ||= new THREE.MeshStandardMaterial({ color: COLOR[id], roughness: 0.48, emissive: COLOR[id], emissiveIntensity: id === "main" ? 0.12 : 0.22 }));
  const main = new Path(route.lines[0].points);
  const lines = route.lines.map((l, i) => {
    const path = i === 0 ? main : new Path(l.points, { radius: 1.1 });
    const w = i === 0 ? 0.36 : 0.3, h = i === 0 ? 0.13 : 0.1;
    let geo;
    if (l.dashed) {
      const pieces = [];
      for (let s = 0.2; s < path.length - 0.1; s += 0.6) pieces.push(ribbon(path.slice(s, Math.min(path.length, s + 0.34)), w, h));
      geo = merge(pieces);
    } else geo = ribbon(path.pts, w, h);
    const mesh = new THREE.Mesh(geo, mat(l.id));
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    // a branch starts drawing when main reaches its junction; a planned piece
    // when the piece of line before it is finished
    const startOn = i === 0 ? 0 : l.from ? main.nearest(...l.from) : null;
    return { mesh, path, geo, startOn, continues: i > 0 && !l.from ? i - 1 : null, id: l.id, dashed: !!l.dashed };
  });
  // a continuing piece (the planned part of a line) starts where the piece before it ends
  lines.forEach((l) => { if (l.continues != null) l.startOn = lines[l.continues].startOn + lines[l.continues].path.length; });

  /* ---------------- stations */
  const white = new THREE.MeshStandardMaterial({ color: "#f6f1e8", roughness: 0.4, emissive: "#fff3dc", emissiveIntensity: 0.08 });
  const rim = new THREE.MeshStandardMaterial({ color: "#0d1830", roughness: 0.6 });
  const stations = route.stations.map((st) => {
    const g = new THREE.Group();
    g.position.copy(W3(st.x, st.y));
    let disc = null;
    if (st.kind === "tick") {
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.14), mat(st.line));
      tick.position.set(0.3, 0.05, 0);
      if (st.planned) { tick.material = mat(st.line).clone(); tick.material.transparent = true; tick.material.opacity = 0.55; }
      tick.castShadow = true;
      g.add(tick);
    } else {
      const r = st.kind === "end" ? 0.46 : 0.33;
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.12, r + 0.12, 0.17, 48), st.line === "main" ? rim : mat(st.line));
      ring.position.y = 0.085;
      disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.2, 48), white.clone());
      disc.position.y = 0.1;
      ring.castShadow = disc.castShadow = true;
      g.add(ring, disc);
    }
    scene.add(g);
    // how far along the drawing reaches this station
    const line = st.kind === "tick" ? lines.find((l) => l.id === st.line && !!st.planned === l.dashed) : lines[0];
    const along = line.startOn + line.path.nearest(st.x, st.y);
    return { st, g, disc, along };
  });

  /* ---------------- the train */
  const train = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: "#1b2b47", roughness: 0.28, metalness: 0.35 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.1, 8, 24), shell);
  body.rotation.z = Math.PI / 2;
  body.position.y = 0.5;
  body.scale.set(1, 1, 0.92);
  const glass = new THREE.MeshStandardMaterial({ color: "#ffe2a6", emissive: "#ffcf7a", emissiveIntensity: 1.4, roughness: 0.3 });
  const windows = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.12, 0.575), glass);
  windows.position.y = 0.58;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 0.2), new THREE.MeshStandardMaterial({ color: "#efe7da", roughness: 0.5 }));
  roof.position.y = 0.81;
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), new THREE.MeshBasicMaterial({ color: "#fff6dc" }));
  lamp.position.set(0.86, 0.5, 0);
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), new THREE.MeshBasicMaterial({ color: "#ff5a4a" }));
  tail.position.set(-0.86, 0.5, 0);
  body.castShadow = true;
  const head = new THREE.PointLight("#ffd497", 16, 9, 1.4);
  head.position.set(1.9, 0.7, 0);
  train.add(body, windows, roof, lamp, tail, head);
  train.scale.setScalar(0.78);
  scene.add(train);

  // where the current stop is: a ring that breathes on the ground
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.84, 64), new THREE.MeshBasicMaterial({ color: "#fff2d8", transparent: true, opacity: 0.0, depthWrite: false }));
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.02;
  scene.add(halo);

  /* ---------------- labels: DOM, placed where the stations project */
  const labels = stations.map((s) => {
    const el = document.createElement("span");
    el.className = `ml ml--${s.st.kind}${s.st.project ? " ml--project" : ""}${s.st.planned ? " ml--planned" : ""}`;
    el.textContent = s.st.name;
    if (s.st.line !== "main") el.style.setProperty("--c", COLOR[s.st.line]);
    labelLayer.appendChild(el);
    const off = s.st.kind === "tick" ? 0.62 : s.st.kind === "end" ? -0.78 : -0.6;
    return { el, s, p: W3(s.st.x + off, s.st.y, 0.2), side: s.st.kind === "tick" ? "r" : "l", shown: -1 };
  });
  const headTag = document.createElement("span");
  headTag.className = "ml ml--train";
  headTag.textContent = "HEAD";
  labelLayer.appendChild(headTag);

  /* ---------------- state */
  const stopS = route.stops.map((s) => main.nearest(s.x, s.y));
  const st = {
    progress: 0,            // stop index, fractional while riding
    draw: reduced ? 1e9 : 0, // how far along the map is drawn
    power: reduced ? 1 : 0,   // the train lights
    px: 0, py: 0,           // pointer, -1..1
    lift: 0,
    phone: false,
  };
  const total = Math.max(...lines.map((l) => l.startOn + l.path.length)) + 2;

  let W = 1, H = 1;
  function resize() {
    W = innerWidth; H = innerHeight;
    st.phone = W <= 820;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.fov = st.phone ? 40 : 30;
    // keep what the camera looks at clear of the text: right of it on wide screens, above it on phones
    if (st.phone) camera.setViewOffset(W, H, 0, H * 0.25, W, H);
    else camera.setViewOffset(W, H, -W * 0.17, H * 0.02, W, H);
    camera.updateProjectionMatrix();
  }
  resize();
  addEventListener("resize", resize);

  /* ---------------- per frame */
  const timer = new THREE.Timer();
  timer.connect(document);
  const P = new THREE.Vector2(), D = new THREE.Vector2(), V = new THREE.Vector3(), T = new THREE.Vector3();
  const view = { x: 0, y: 0, d: 14, yaw: 0 };
  let lastP = 0, t = 0;

  function frame() {
    timer.update();
    const dt = Math.min(timer.getDelta(), 1 / 20);
    t += dt;
    const n = route.stops.length;
    const p = clamp(st.progress, 0, n - 1);
    const k = Math.min(n - 2, Math.floor(p)), f = ease(p - k);

    // camera: between the two stops' views, pulled back when riding fast
    const a = route.stops[k].view, b = route.stops[k + 1].view;
    const speed = Math.abs(p - lastP) / Math.max(dt, 1e-3);
    lastP = p;
    st.lift += (clamp(speed * 0.16, 0, 0.55) - st.lift) * (1 - Math.exp(-(speed > 0.05 ? 4 : 2) * dt));
    view.x = lerp(a.x, b.x, f); view.y = lerp(a.y, b.y, f);
    view.d = lerp(a.d, b.d, f) * (1 + st.lift) * (st.phone ? 1.12 : 1);
    view.yaw = lerp(a.yaw, b.yaw, f) + st.px * 0.05;
    const pitch = lerp(a.pitch ?? 1.04, b.pitch ?? 1.04, f) + st.py * 0.03 + st.lift * 0.12;
    T.copy(W3(view.x, view.y));
    const flat = Math.cos(pitch) * view.d;
    camera.position.set(T.x + Math.sin(view.yaw) * flat, Math.sin(pitch) * view.d, T.z + Math.cos(view.yaw) * flat);
    camera.lookAt(T);
    scene.fog.near = view.d * 1.25;
    scene.fog.far = view.d * 2.6;
    moon.position.copy(T).add(V.set(-14, 30, -10));
    moon.target.position.copy(T);

    // the train, along main
    const s = lerp(stopS[k], stopS[k + 1], f);
    main.at(s, P, D);
    train.position.copy(W3(P.x, P.y));
    train.rotation.y = Math.atan2(D.y, D.x);
    head.intensity = 16 * st.power;
    glass.emissiveIntensity = 1.4 * st.power;
    lamp.visible = tail.visible = st.power > 0.3;

    // drawing in
    for (const l of lines) {
      const segs = l.geo.userData.segments;
      const m = l.dashed ? Math.floor(segs * clamp((st.draw - l.startOn) / l.path.length, 0, 1) / 3) * 3 : Math.floor(segs * clamp((st.draw - l.startOn) / l.path.length, 0, 1));
      l.geo.setDrawRange(0, m * 18);
    }
    const near = Math.round(p);
    for (const x of stations) {
      const shown = smooth(x.along - 0.4, x.along + 0.6, st.draw);
      x.g.scale.setScalar(Math.max(0.001, shown < 1 ? shown * (1 + 0.25 * Math.sin(shown * Math.PI)) : 1));
      if (x.disc) x.disc.material.emissiveIntensity = 0.08 + 0.5 * (x.st.stop === near ? 1 - Math.min(1, Math.abs(p - near) * 4) : 0);
    }
    const cs = route.stops[near];
    halo.position.x = cs.x; halo.position.z = -cs.y;
    const settled = 1 - Math.min(1, Math.abs(p - near) * 5);
    halo.material.opacity = settled * (0.28 + 0.14 * Math.sin(t * 2.4)) * st.power;
    halo.scale.setScalar(1 + 0.06 * Math.sin(t * 2.4));

    renderer.render(scene, camera);

    // labels
    const fogN = view.d * 1.45, fogF = view.d * 2.7;
    for (const L of labels) {
      const shown = smooth(L.s.along, L.s.along + 0.9, st.draw);
      V.copy(L.p).project(camera);
      const off = V.z > 1 || V.x < -1.2 || V.x > 1.2 || V.y < -1.2 || V.y > 1.2;
      const dist = camera.position.distanceTo(L.p);
      // small names drop out when the camera pulls back over the whole map
      const small = L.side === "r" ? 1 - smooth(52, 80, view.d) : 1;
      const o = off ? 0 : shown * small * (1 - smooth(fogN, fogF, dist));
      if (o < 0.01) { if (L.shown !== 0) { L.el.style.opacity = "0"; L.shown = 0; } continue; }
      const x = (V.x * 0.5 + 0.5) * W, y = (-V.y * 0.5 + 0.5) * H;
      const sc = clamp(view.d / dist, 0.6, 1.25);
      L.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${sc.toFixed(3)}) translate(${L.side === "l" ? "-100%" : "0"}, -50%)`;
      L.el.style.opacity = o.toFixed(3);
      L.shown = o;
      L.el.classList.toggle("is-here", L.s.st.stop === near && settled > 0.5);
    }
    // HEAD rides alongside the train, on the side away from the station names
    V.copy(train.position).setY(0.5).project(camera);
    headTag.style.transform = `translate3d(${((V.x * 0.5 + 0.5) * W + 16).toFixed(1)}px, ${((-V.y * 0.5 + 0.5) * H).toFixed(1)}px, 0) translate(0, -50%)`;
    headTag.style.opacity = (st.power * (1 - smooth(60, 90, view.d))).toFixed(2);
  }
  renderer.setAnimationLoop(frame);

  return { state: st, total, stops: route.stops, renderer };
}
