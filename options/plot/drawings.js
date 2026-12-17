// The drawings the plotter makes, one per sheet. Each is an isometric
// hidden-line drawing built from simple solids, in the order a pen would
// draw it. Callouts name the features from the project's own notes.
import * as THREE from "three";
import { Sketch, Drawing, VIEW } from "./plotter.js";

const TAU = Math.PI * 2;

/* ------------------------------------------------------------------ title sheet: a landscape and a path across it
   "A curious mind. A path of my own." A wireframe surface, the classic
   plotter picture, breathing slowly, with a route walked across it in blue */
function terrain(colors) {
  const sk = new Sketch(colors);
  const N = 30, S = 12;
  const hills = [[-2.6, -1.6, 1.7, 5.2], [2.4, 1.2, 2.6, 4.6], [0.2, 3.4, 1.1, 3.2], [3.8, -3.0, 0.9, 2.6], [-4.0, 3.2, 0.7, 2.4]];
  const h = (x, z, t) => {
    let y = 0;
    hills.forEach(([hx, hz, a, s], i) => { y += a * (1 + 0.1 * Math.sin(t * 0.5 + i * 1.7)) * Math.exp(-((x - hx) ** 2 + (z - hz) ** 2) / s); });
    return y + 0.16 * Math.sin(0.8 * x + t * 0.35) * Math.cos(0.7 * z - t * 0.25);
  };
  const xs = (i) => -S / 2 + (S * i) / (N - 1);
  sk.part("ground");
  const plane = new THREE.PlaneGeometry(S, S, N - 1, N - 1);
  plane.rotateX(-Math.PI / 2);
  const mesh = sk.solid(plane, { hidden: true });
  mesh.frustumCulled = false;
  // rows first, then columns, the way a plotter fills a grid
  const P = (x, z) => [x, h(x, z, 0), z];
  for (let j = 0; j < N; j++) for (let i = 0; i < N - 1; i++) sk.seg(P(xs(i), xs(j)), P(xs(i + 1), xs(j)));
  for (let i = 0; i < N; i++) for (let j = 0; j < N - 1; j++) sk.seg(P(xs(i), xs(j)), P(xs(i), xs(j + 1)));
  // the route: from the near corner, winding up to the highest hill
  sk.part("route");
  const route = new THREE.CatmullRomCurve3([[-5.4, 5.2], [-3.4, 3.6], [-1.2, 4.1], [0.6, 2.2], [-0.4, 0.4], [1.0, -0.4], [2.4, 1.2]].map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const R = 90;
  const routePts = route.getPoints(R).map((p) => p.setY(h(p.x, p.z, 0) + 0.04));
  for (let i = 0; i < R; i++) sk.seg(routePts[i], routePts[i + 1], "blueDash");
  // a flag on the summit (it rides up and down with the hill)
  const y0 = h(2.4, 1.2, 0);
  sk.seg([2.4, y0, 1.2], [2.4, y0 + 1.0, 1.2], "blue");
  sk.line([[2.4, y0 + 1.0, 1.2], [2.95, y0 + 0.84, 1.2], [2.4, y0 + 0.66, 1.2]], { pen: "blue" });
  sk.finish();
  // the route is the point of the picture: a broader blue pen
  Object.assign(sk.parts[2].lines.blueDash.material, { linewidth: 2.7, dashSize: 0.3, gapSize: 0.17 });
  sk.parts[1].lines.ink.material.linewidth = 1.25;
  sk.parts[2].lines.blue.material.linewidth = 2.3;

  const ground = sk.parts[1], routeP = sk.parts[2];
  const pos = plane.attributes.position;
  let t = 0;
  const write = () => {
    for (let k = 0; k < pos.count; k++) pos.setY(k, h(pos.getX(k), pos.getZ(k), t));
    pos.needsUpdate = true;
    const arr = ground.lines.ink.geometry.attributes.instanceStart.data;
    let o = 0;
    for (const s of ground.segs) {
      arr.array[o + 1] = h(s.a.x, s.a.z, t); arr.array[o + 4] = h(s.b.x, s.b.z, t);
      o += 6;
    }
    arr.needsUpdate = true;
    const rd = routeP.lines.blueDash.geometry.attributes.instanceStart.data;
    o = 0;
    for (const s of routeP.segs.filter((s) => s.pen === "blueDash")) {
      rd.array[o + 1] = h(s.a.x, s.a.z, t) + 0.04; rd.array[o + 4] = h(s.b.x, s.b.z, t) + 0.04;
      o += 6;
    }
    rd.needsUpdate = true;
    routeP.lines.blue.position.y = h(2.4, 1.2, t) - y0;
  };
  write();
  return new Drawing(sk, { pad: 0.02, zoom: 1.08, update: (dt) => { t += dt; write(); } });
}

/* ------------------------------------------------------------------ about: two gears in mesh
   "I like to understand how things work" */
function gearShape(teeth, rTip, rRoot, bore, holes = 0) {
  const s = new THREE.Shape();
  const p = TAU / teeth;
  const pts = [];
  for (let i = 0; i < teeth; i++) {
    const a = i * p;
    const at = (f, r) => pts.push(new THREE.Vector2(Math.cos(a + f * p) * r, Math.sin(a + f * p) * r));
    at(0, rRoot); at(0.12, rRoot); at(0.22, rRoot);
    at(0.36, rTip); at(0.5, rTip); at(0.64, rTip);
    at(0.78, rRoot); at(0.88, rRoot);
  }
  s.setFromPoints(pts);
  const hole = new THREE.Path(); hole.absarc(0, 0, bore, 0, TAU, true); s.holes.push(hole);
  for (let i = 0; i < holes; i++) {
    const a = (i / holes) * TAU, r = (rRoot + bore) / 2;
    const h = new THREE.Path(); h.absarc(Math.cos(a) * r, Math.sin(a) * r, (rRoot - bore) * 0.24, 0, TAU, true); s.holes.push(h);
  }
  return s;
}
function gears(colors) {
  const sk = new Sketch(colors);
  sk.part("plate");
  sk.box(9.6, 0.3, 5.6, [0, -0.9, 0]);
  const make = (name, teeth, rTip, rRoot, bore, holes, x) => {
    const obj = sk.part(name);
    const g = new THREE.ExtrudeGeometry(gearShape(teeth, rTip, rRoot, bore, holes), { depth: 0.42, bevelEnabled: false, curveSegments: 20 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, -0.21, 0);
    sk.solid(g, { threshold: 30 });
    sk.cylinder(0.16, 1.3, [0, -0.1, 0]);
    obj.position.set(x, 0, 0);
    return obj;
  };
  // centres one pitch-radius sum apart, so the teeth mesh
  const big = make("big", 18, 2.45, 2.12, 0.42, 5, -1.84);
  const small = make("small", 11, 1.55, 1.22, 0.3, 0, 1.84);
  sk.finish();
  // a tooth of the big gear points at the small one, which shows it a gap;
  // once drawn they turn, in opposite directions at the ratio of their teeth
  const pb = TAU / 18;
  let a = 0;
  const pose = () => {
    big.rotation.y = -0.5 * pb + a;
    small.rotation.y = Math.PI - (a * 18) / 11;
  };
  pose();
  return new Drawing(sk, { pad: 0.04, update: (dt, d) => {
    if (d.progress >= 1) a += dt * 0.3;
    pose();
  } });
}

/* ------------------------------------------------------------------ taskflow: API → queue → workers (and the ones it scales out) */
function taskflow(colors) {
  const sk = new Sketch(colors);
  sk.part("api");
  sk.box(1.5, 1.1, 1.3, [-4.7, 0.55, 0]);
  sk.line([[-5.2, 0.75, 0.651], [-4.2, 0.75, 0.651]]); sk.line([[-5.2, 0.5, 0.651], [-4.5, 0.5, 0.651]]);
  sk.anchor("Dynamic execution", [-4.7, 1.1, -0.2]);
  sk.arrow([-3.9, 0.55, 0], [-3.05, 0.55, 0]);
  sk.part("queue");
  sk.box(4.7, 0.12, 1.15, [-0.65, 0.06, 0]);
  sk.box(4.7, 0.55, 0.08, [-0.65, 0.335, -0.535]);
  sk.box(0.08, 0.55, 1.15, [-2.96, 0.335, 0]);
  for (let i = 0; i < 5; i++) sk.box(0.62, 0.62, 0.62, [-2.4 + i * 0.86, 0.43, 0.02]);
  // the queue fans out to a row of workers; further down the row, the
  // workers autoscaling adds when the queue is deep (planned, so dashed)
  const row = [1.3, 0, -1.3, -2.6, -3.9];
  sk.part("fan");
  const WX = 4.6;
  row.slice(0, 3).forEach((z) => sk.arrow([1.85, 0.45, 0], [WX - 0.6, 0.55, z * 0.9]));
  sk.part("workers");
  row.slice(0, 3).forEach((z) => sk.cylinder(0.44, 1.3, [WX, 0.65, z]));
  // the elected leader carries a flag
  sk.seg([WX, 1.3, 0], [WX, 2.15, 0]);
  sk.line([[WX, 2.15, 0], [WX + 0.6, 1.97, 0], [WX, 1.79, 0]]);
  sk.anchor("Fault-tolerant HA", [WX + 0.3, 2.06, 0]);
  sk.part("scaled");
  row.slice(3).forEach((z) => {
    sk.arrow([1.85, 0.45, 0], [WX - 0.55, 0.55, z * 0.94], { pen: "dash" });
    sk.cylinder(0.44, 1.3, [WX, 0.65, z], { ghost: true });
  });
  sk.anchor("Event-driven autoscaling", [WX, 1.3, -3.9 + 0.44]);
  sk.finish();
  return new Drawing(sk, { pad: 0.05 });
}

/* ------------------------------------------------------------------ oxidrop: a Linux laptop serving files to a phone over Wi-Fi */
function oxidrop(colors) {
  const sk = new Sketch(colors);
  sk.part("laptop");
  sk.box(3.2, 0.16, 2.2, [-3.0, 0.08, 0]);
  sk.line([[-4.35, 0.161, -0.85], [-1.65, 0.161, -0.85], [-1.65, 0.161, 0.3], [-4.35, 0.161, 0.3]], { closed: true });
  sk.line([[-3.4, 0.161, 0.5], [-2.6, 0.161, 0.5], [-2.6, 0.161, 0.92], [-3.4, 0.161, 0.92]], { closed: true });
  const tilt = new THREE.Euler(-0.24, 0, 0);
  const hinge = new THREE.Vector3(-3.0, 0.16, -1.1);
  const at = (x, y, z) => new THREE.Vector3(x, y, z).applyEuler(tilt).add(hinge);
  sk.box(3.2, 2.1, 0.1, at(0, 1.05, 0).toArray(), { rotX: -0.24 });
  sk.line([at(-1.42, 0.22, 0.055), at(1.42, 0.22, 0.055), at(1.42, 1.92, 0.055), at(-1.42, 1.92, 0.055)], { closed: true });
  // Wi-Fi from the laptop
  const wifi = at(0, 2.45, 0);
  [0.28, 0.52, 0.76].forEach((r) => sk.circle(wifi, r, [0, 0, 1], { from: Math.PI * 0.28, to: Math.PI * 0.72, seg: 40 }));
  // the phone, propped up and facing us
  sk.part("phone");
  const PH = new THREE.Vector3(2.7, 0, -0.2), lean = new THREE.Euler(-0.22, 0.5, 0, "YXZ");
  const ph = (x, y, z = 0) => new THREE.Vector3(x, y, z).applyEuler(lean).add(PH);
  sk.box(1.0, 1.95, 0.1, ph(0, 1.0).toArray(), { rotX: -0.22, rotY: 0.5 });
  sk.line([ph(-0.4, 0.2, 0.052), ph(0.4, 0.2, 0.052), ph(0.4, 1.8, 0.052), ph(-0.4, 1.8, 0.052)], { closed: true });
  sk.seg(ph(-0.12, 0.11, 0.052), ph(0.12, 0.11, 0.052));
  sk.anchor("Mobile access", ph(0.4, 1.45, 0.052));
  // files arc over from the laptop to the phone
  sk.part("link");
  const curve = new THREE.CubicBezierCurve3(at(1.25, 2.05, 0.1), at(1.9, 3.9, 0.6), ph(-0.2, 3.6, 0.3), ph(0, 2.15, 0.1));
  const cp = curve.getPoints(44);
  for (let i = 0; i < 44; i++) sk.seg(cp[i], cp[i + 1], "dash");
  [0.3, 0.62].forEach((t, k) => {
    const p = curve.getPoint(t);
    const turn = new THREE.Euler(0, Math.PI / 4, k ? -0.2 : 0.16, "YXZ");
    const P = (x, y) => new THREE.Vector3(x, y, 0).applyEuler(turn).add(p);
    const w = 0.24, h = 0.31, f = 0.1;
    const g = new THREE.PlaneGeometry(w * 2, h * 2);
    g.rotateZ(turn.z); g.rotateY(turn.y); g.translate(p.x, p.y, p.z);
    sk.solid(g, { hidden: true });
    sk.line([P(-w, -h), P(w, -h), P(w, h - f), P(w - f, h), P(-w, h)], { closed: true });
    sk.line([P(w - f, h), P(w - f, h - f), P(w, h - f)]);
    [0.06, -0.06, -0.18].forEach((y, i) => sk.seg(P(-w + 0.08, y), P(i === 2 ? 0.02 : w - 0.08, y)));
  });
  sk.anchor("Local transfers", curve.getPoint(0.46));
  sk.finish();
  return new Drawing(sk, { pad: 0.06 });
}

/* ------------------------------------------------------------------ gamesync: an authoritative server; clients and links still planned (dashed) */
function gamesync(colors) {
  const sk = new Sketch(colors);
  sk.part("server");
  sk.box(1.5, 2.6, 1.5, [0, 1.3, 0]);
  [0.65, 1.25, 1.85].forEach((y) => sk.seg([-0.6, y, 0.751], [0.6, y, 0.751]));
  // its health endpoint answers: a heartbeat across the top
  sk.line([[-0.6, 2.601, 0], [-0.25, 2.601, 0], [-0.14, 2.601, -0.38], [0.02, 2.601, 0.38], [0.14, 2.601, -0.22], [0.24, 2.601, 0], [0.6, 2.601, 0]]);
  sk.anchor("Current build", [0.02, 2.62, 0.2]);
  // planned clients around it, each a screen turned towards the server
  const spots = [[3.7, 0], [0, 3.7], [-3.7, 0], [0, -3.7]];
  sk.part("clients");
  spots.forEach(([x, z]) => {
    sk.box(1.2, 0.8, 0.08, [x, 1.15, z], { rotY: x ? Math.PI / 2 : 0, ghost: true });
    sk.seg([x, 0.75, z], [x, 0.15, z], "dash");
    sk.box(0.5, 0.04, 0.34, [x, 0.02, z], { rotY: x ? Math.PI / 2 : 0, ghost: true });
  });
  sk.part("links");
  spots.forEach(([x, z]) => {
    const u = new THREE.Vector3(x, 0, z).normalize();
    sk.arrow(u.clone().multiplyScalar(3.25).setY(1.15), u.clone().multiplyScalar(0.98).setY(1.15), { pen: "dash", head: 0.3 });
  });
  sk.anchor("Planned architecture", [0, 1.55, 3.7]);
  sk.finish();
  return new Drawing(sk, { pad: 0.06 });
}

/* ------------------------------------------------------------------ groundtruth: a stored map, a sensor that disagrees, a belief graph */
function groundtruth(colors) {
  const sk = new Sketch(colors);
  sk.part("map");
  for (let i = 0; i <= 4; i++) {
    sk.seg([-4.6 + i, 0, -1.9], [-4.6 + i, 0, 1.9]);
    sk.seg([-4.6, 0, -1.9 + i * 0.95], [-0.6, 0, -1.9 + i * 0.95]);
  }
  sk.box(0.62, 0.9, 0.62, [-3.95, 0.45, -1.0]);
  sk.box(0.62, 1.3, 0.62, [-2.45, 0.65, 0.5]);
  sk.box(0.62, 0.6, 0.62, [-1.3, 0.3, -0.9]);
  sk.part("sensor");
  sk.box(0.5, 0.05, 0.5, [-0.95, 0.025, 1.45]);
  sk.seg([-0.95, 0.05, 1.45], [-0.95, 1.5, 1.45]);
  const cone = new THREE.ConeGeometry(0.26, 0.62, 6);
  cone.rotateZ(Math.PI / 2); cone.rotateY(-0.59); cone.translate(-0.95, 1.64, 1.45);
  sk.solid(cone, { threshold: 30 });
  [[-2.14, 1.3, 0.81], [-2.76, 1.3, 0.81], [-2.14, 0.02, 0.81]].forEach((p) => sk.seg([-1.21, 1.64, 1.28], p, "dash"));
  // what the map says is there and the sensor does not see
  sk.line([[-2.75, 1.75, 0.5], [-2.15, 2.25, 0.5]]); sk.line([[-2.75, 2.25, 0.5], [-2.15, 1.75, 0.5]]);
  sk.anchor("Conflicting evidence", [-2.15, 2.25, 0.5]);
  sk.part("graph");
  const nodes = [[1.0, 3.4, -1.6], [2.3, 4.1, -0.9], [2.6, 2.9, -2.1], [3.6, 3.6, -1.2], [1.8, 2.6, -0.4], [3.3, 2.5, -0.2]];
  const edges = [[0, 1], [0, 2], [1, 3], [2, 3], [0, 4], [4, 5], [3, 5], [1, 4]];
  edges.forEach(([a, b]) => sk.seg(nodes[a], nodes[b]));
  nodes.forEach((p) => { const o = new THREE.OctahedronGeometry(0.24); o.translate(...p); sk.solid(o, { threshold: 10 }); });
  // the revised belief, ringed, and the evidence that revised it
  sk.circle(nodes[4], 0.42, [1, 1, 1], { seg: 40 });
  sk.arrow([-1.9, 2.1, 0.5], [1.45, 2.6, -0.3], { pen: "dash", head: 0.3 });
  sk.anchor("Inspectable reasoning", nodes[1]);
  sk.finish();
  return new Drawing(sk, { pad: 0.05 });
}

/* ------------------------------------------------------------------ cfast: samples → compile → verdicts, against the clock */
function cfast(colors) {
  const sk = new Sketch(colors);
  sk.part("samples");
  for (let i = 0; i < 3; i++) {
    const x = -4.5 + i * 0.12, y = 0.03 + i * 0.24;
    sk.box(1.3, 0.05, 1.0, [x, y, -i * 0.06]);
  }
  [-0.25, 0, 0.25].forEach((dz) => sk.seg([-4.95 + 0.24, 0.536, dz - 0.12], [-4.3 + 0.24, 0.536, dz - 0.12]));
  sk.anchor("Sample import", [-4.3, 0.56, -0.3]);
  sk.arrow([-3.6, 0.45, 0], [-2.5, 0.45, 0]);
  sk.part("compiler");
  sk.box(1.7, 1.3, 1.3, [-1.55, 0.65, 0]);
  const z = 0.651;
  sk.line([[-1.95, 0.88, z], [-2.15, 0.65, z], [-1.95, 0.42, z]]);
  sk.seg([-1.68, 0.38, z], [-1.42, 0.92, z]);
  sk.line([[-1.15, 0.88, z], [-0.95, 0.65, z], [-1.15, 0.42, z]]);
  sk.part("runs");
  [-1.0, 0, 1.0].forEach((rz) => {
    sk.arrow([-0.55, 0.4, rz * 0.4], [0.55, 0.3, rz]);
    sk.box(0.7, 0.42, 0.52, [1.05, 0.21, rz]);
    sk.line([[1.62, 0.45, rz + 0.27], [1.78, 0.28, rz + 0.27], [2.1, 0.72, rz + 0.27]]);
  });
  sk.anchor("Test runs", [2.1, 0.72, 1.27]);
  sk.part("watch");
  sk.cylinder(0.66, 0.22, [3.55, 1.05, 0], { axis: [0, 0, 1], seg: 64 });
  sk.box(0.2, 0.22, 0.14, [3.55, 1.82, 0]);
  sk.arrow([3.55, 1.05, 0.12], [3.86, 1.38, 0.12], { head: 0.14, up: [0, 0, 1] });
  [0, 1, 2, 3].forEach((i) => {
    const a = (i / 4) * TAU;
    sk.seg([3.55 + Math.cos(a) * 0.5, 1.05 + Math.sin(a) * 0.5, 0.111], [3.55 + Math.cos(a) * 0.6, 1.05 + Math.sin(a) * 0.6, 0.111]);
  });
  sk.finish();
  return new Drawing(sk, { pad: 0.06 });
}

/* ------------------------------------------------------------------ latentzip: a photo through a neural codec and back
   The encoder narrows the photo down to a few rounded values (the latent,
   drawn as cubes), a learned entropy model prices them in bits, and the
   decoder widens them back out into the rebuilt photo. The .lz file the
   range coder will write is not built yet, so it is dashed. */
const PRINT = { w: 1.9, h: 2.5, t: 0.08 };
function print(sk, x) {
  const { w, h, t } = PRINT;
  sk.box(t, h, w, [x, 0, 0]);
  const U = w / 2 - 0.11, V = h / 2 - 0.11;
  // on the face that looks downstream: u to the right, v up, both -1..1
  const P = (u, v) => [x + t / 2, v * V, -u * U];
  sk.line([P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], { closed: true });
  sk.circle(P(0.42, 0.55), 0.17, [1, 0, 0], { seg: 36 });
  sk.line([P(-1, 0.05), P(-0.5, 0.4), P(-0.2, 0.17), P(0.14, 0.5), P(0.52, 0.1), P(1, 0.24)]);
  sk.line([P(-1, -0.28), P(-0.35, -0.08), P(0.2, -0.3), P(1, -0.12)]);
  [[-0.7, 0.1, -0.55], [-0.2, 0.6, -0.7], [-0.55, 0.35, -0.85]].forEach(([a, b, v]) => sk.seg(P(a, v), P(b, v)));
  return P;
}
function latentzip(colors) {
  const sk = new Sketch(colors);
  const X = [-2.55, -1.7, -0.85, 0, 0.85, 1.7, 2.55];
  const COUNT = [5, 4, 3, 2, 3, 4, 5];
  const R = 0.15, CUBE = 0.28, XP = 4.0;
  const layer = (k) => Array.from({ length: COUNT[k] }, (_, i) => new THREE.Vector3(X[k], ((COUNT[k] - 1) / 2 - i) * (k === 3 ? 0.46 : 0.46), 0));
  const L = X.map((_, k) => layer(k));
  // how far a line from a node's centre starts: the edge of its circle as
  // seen on paper, or where it leaves the cube
  const out = (k, d) => {
    if (k === 3) return (CUBE / 2) / Math.max(Math.abs(d.x), Math.abs(d.y), Math.abs(d.z));
    return R / Math.sqrt(Math.max(1e-6, 1 - d.dot(VIEW) ** 2));
  };
  const link = (a, ka, b, kb, pen = "ink") => {
    const d = b.clone().sub(a).normalize();
    sk.seg(a.clone().addScaledVector(d, ka == null ? 0 : out(ka, d)), b.clone().addScaledVector(d, kb == null ? 0 : -out(kb, d)), pen);
  };
  const node = (c) => {
    sk.circle(c, R, VIEW, { seg: 28 });
    const g = new THREE.CircleGeometry(R, 20);
    g.lookAt(VIEW); g.translate(c.x, c.y, c.z);
    sk.solid(g, { hidden: true });
  };
  const nodes = (k) => L[k].forEach((c) => (k === 3 ? sk.box(CUBE, CUBE, CUBE, c.toArray()) : node(c)));
  const dense = (k) => L[k].forEach((a) => L[k + 1].forEach((b) => link(a, k, b, k + 1)));

  // the photo goes in: its corners funnel into the first layer
  sk.part("photo");
  const P = print(sk, -XP);
  sk.part("encoder");
  const top = L[0][0], bottom = L[0][COUNT[0] - 1];
  [[1, top], [-1, bottom]].forEach(([v, n]) => link(new THREE.Vector3(...P(1, v)), null, n, 0, "dash"));
  for (let k = 0; k < 3; k++) { nodes(k); dense(k); }
  // the latent: a few values, rounded to whole numbers
  sk.part("latent");
  nodes(3);
  // the entropy model: a learned distribution prices each value in bits
  sk.part("model");
  // (a flat chart, turned to face the reader)
  const base = 1.14, bw = 0.17, bars = [0.09, 0.2, 0.42, 0.9, 0.42, 0.2, 0.09];
  const face = new THREE.Euler(0, Math.PI / 4, 0);
  const C = (x, y) => new THREE.Vector3(x, y, 0).applyEuler(face).add(new THREE.Vector3(0, base, 0));
  sk.arrow([0, 0.4, 0], [0, base - 0.05, 0], { head: 0.13, up: [1, 0, -1] });
  sk.seg(C(-0.74, 0), C(0.74, 0));
  bars.forEach((hgt, i) => {
    const x0 = (i - 3.5) * bw;
    sk.line([C(x0, 0), C(x0, hgt), C(x0 + bw, hgt), C(x0 + bw, 0)]);
  });
  const curve = [];
  for (let i = 0; i <= 40; i++) { const x = -0.7 + (1.4 * i) / 40; curve.push(C(x, 0.98 * Math.exp(-Math.abs(x) / 0.19))); }
  sk.line(curve, { pen: "dash" });
  const chart = new THREE.PlaneGeometry(1.5, 1.0);
  chart.rotateY(Math.PI / 4); chart.translate(0, base + 0.5, 0);
  sk.footprint(chart);
  sk.anchor("Learned compression", C(0, 0.98));
  // the file the range coder will write (not built yet)
  sk.part("file");
  sk.arrow([0, -0.4, 0], [0, -0.82, 0], { pen: "dash", head: 0.13, up: [0, 0, 1] });
  const turn = new THREE.Euler(0, Math.PI / 4, 0);
  const F = (x, y) => new THREE.Vector3(x, y, 0).applyEuler(turn).add(new THREE.Vector3(0, -1.34, 0));
  const fw = 0.36, fh = 0.46, fold = 0.13;
  const sheet = new THREE.PlaneGeometry(fw * 2, fh * 2);
  sheet.rotateY(Math.PI / 4); sheet.translate(0, -1.34, 0);
  sk.footprint(sheet);
  sk.line([F(-fw, -fh), F(fw, -fh), F(fw, fh - fold), F(fw - fold, fh), F(-fw, fh)], { pen: "dash", closed: true });
  sk.line([F(fw - fold, fh), F(fw - fold, fh - fold), F(fw, fh - fold)], { pen: "dash" });
  [0.12, -0.06, -0.24].forEach((y, i) => sk.seg(F(-fw + 0.1, y), F(i === 2 ? 0 : fw - 0.1, y), "dash"));
  sk.anchor("Next steps", F(-fw, 0.1));
  // and back out: the decoder widens to the rebuilt photo
  sk.part("decoder");
  for (let k = 3; k < 6; k++) { dense(k); nodes(k + 1); }
  sk.part("rebuilt");
  const top2 = L[6][0], bottom2 = L[6][COUNT[6] - 1];
  const B = (u, v) => new THREE.Vector3(XP - PRINT.t / 2, v * PRINT.h / 2, -u * PRINT.w / 2);
  [[1, top2], [-1, bottom2]].forEach(([v, n]) => link(n, 6, B(-1, v), null, "dash"));
  print(sk, XP);
  sk.anchor("Early results", [XP + PRINT.t / 2, PRINT.h / 2, -PRINT.w / 2]);
  sk.finish();
  return new Drawing(sk, { pad: 0.05 });
}

/* ------------------------------------------------------------------ experience: a database and an open book */
function experience(colors) {
  const sk = new Sketch(colors);
  sk.part("db");
  sk.cylinder(1.05, 1.9, [-2.3, 0.95, 0], { rings: [-0.17, 0.17], seg: 64 });
  sk.anchor("Work", [-2.3, 1.9, 0.6]);
  sk.part("query");
  sk.box(1.5, 0.05, 1.0, [0.1, 1.95, 0.7], { rotZ: 0.18 });
  sk.arrow([-0.5, 1.7, 0.6], [-1.15, 1.35, 0.35], { pen: "dash", head: 0.22 });
  sk.part("book");
  sk.box(1.55, 0.06, 2.1, [1.65, 0.16, 0.1], { rotZ: 0.2 });
  sk.box(1.55, 0.06, 2.1, [3.18, 0.16, 0.1], { rotZ: -0.2 });
  for (let i = 0; i < 4; i++) {
    const zz = -0.6 + i * 0.36;
    sk.seg([1.12, 0.22 - 0.02, zz], [2.12, 0.42 - 0.02, zz]);
    sk.seg([2.72, 0.42 - 0.02, zz], [3.7, 0.22 - 0.02, zz]);
  }
  sk.anchor("Education", [3.5, 0.32, -0.6]);
  sk.finish();
  return new Drawing(sk, { pad: 0.08 });
}

/* ------------------------------------------------------------------ contact: a paper plane, ready to go */
function plane(colors) {
  const sk = new Sketch(colors);
  sk.part("trail");
  const trail = new THREE.CatmullRomCurve3([[-6, -2.2, 2.6], [-4.4, -0.6, 1.6], [-2.8, -0.9, 0.6], [-1.4, 0.05, 0.1]].map((p) => new THREE.Vector3(...p)));
  const tp = trail.getPoints(40);
  for (let i = 0; i < 40; i++) sk.seg(tp[i], tp[i + 1], "dash");
  const obj = sk.part("plane");
  const nose = [2.1, 0, 0], tl = [-1.3, 0.12, -1.35], tr = [-1.3, 0.12, 1.35], tail = [-1.3, 0.1, 0], keel = [-1.3, -0.55, 0];
  const tri = (a, b, c) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...b, ...c], 3)); return g; };
  [tri(nose, tl, tail), tri(nose, tail, tr), tri(nose, tail, keel)].forEach((g) => sk.solid(g, { threshold: 1 }));
  sk.finish();
  let t = 0;
  const d = new Drawing(sk, { pad: 0.08, update: (dt, dr) => {
    t += dt;
    if (dr.fly == null) {
      obj.position.y = Math.sin(t * 1.3) * 0.12;
      obj.rotation.x = Math.sin(t * 0.9) * 0.06;
    } else {
      obj.position.set(dr.fly * 9, dr.fly * 4.5 + Math.sin(t * 1.3) * 0.12, -dr.fly * 3);
      obj.rotation.z = dr.fly * 0.5;
    }
  } });
  return d;
}

export const DRAWINGS = { terrain, gears, latentzip, taskflow, oxidrop, gamesync, groundtruth, cfast, experience, plane };
