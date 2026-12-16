// Pen-plotter drawings in three.js. A Sketch collects solids and lines in
// the order a pen would draw them. Solids are drawn only into the depth
// buffer (no colour), so lines behind them are hidden while the paper's grid
// still shows through: classic hidden-line drawings. One transparent canvas
// renders every visible drawing into its sheet's slot, wherever the sheet is
// while it feeds through.
import * as THREE from "three";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";

export const VIEW = new THREE.Vector3(1, 0.82, 1).normalize();     // from the drawing towards the eye

const v3 = (p) => (p.isVector3 ? p.clone() : new THREE.Vector3(...p));

export class Sketch {
  constructor({ ink = "#1d2520", blue = "#2443b0", width = 1.6 } = {}) {
    this.root = new THREE.Group();
    this.parts = [];
    this.anchors = {};
    this.width = width;
    this.colors = { ink, blue };
    this.occluder = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 });
    this.part("base");
  }

  // a part is drawn completely before the next one starts, and can be moved as a whole
  part(name) {
    const obj = new THREE.Group();
    obj.name = name;
    this.root.add(obj);
    this.cur = { name, obj, segs: [] };
    this.parts.push(this.cur);
    return obj;
  }

  seg(a, b, pen = "ink") { this.cur.segs.push({ a: v3(a), b: v3(b), pen }); }
  line(points, { pen = "ink", closed = false } = {}) {
    const pts = points.map(v3);
    for (let i = 0; i < pts.length - 1; i++) this.seg(pts[i], pts[i + 1], pen);
    if (closed) this.seg(pts[pts.length - 1], pts[0], pen);
    return this;
  }
  // an occluding solid (geometry already placed) and its feature edges
  solid(geometry, { threshold = 24, pen = "ink", hidden = false } = {}) {
    const mesh = new THREE.Mesh(geometry, this.occluder);
    mesh.renderOrder = -1;
    this.cur.obj.add(mesh);
    if (!hidden) {
      const e = new THREE.EdgesGeometry(geometry, threshold).attributes.position;
      for (let i = 0; i < e.count; i += 2) this.seg([e.getX(i), e.getY(i), e.getZ(i)], [e.getX(i + 1), e.getY(i + 1), e.getZ(i + 1)], pen);
    }
    return mesh;
  }
  // only the edges, dashed, with nothing hidden behind them (planned or future parts)
  ghost(geometry, { threshold = 24, pen = "dash" } = {}) {
    this.footprint(geometry);
    const e = new THREE.EdgesGeometry(geometry, threshold).attributes.position;
    for (let i = 0; i < e.count; i += 2) this.seg([e.getX(i), e.getY(i), e.getZ(i)], [e.getX(i + 1), e.getY(i + 1), e.getZ(i + 1)], pen);
  }
  // area a part covers on paper without hiding anything (keeps labels off it)
  footprint(geometry) { (this.cur.footprints ||= []).push(geometry); }
  box(w, h, d, pos, { rotY = 0, rotX = 0, rotZ = 0, ghost = false, pen } = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.rotateX(rotX); g.rotateZ(rotZ); g.rotateY(rotY);
    g.translate(...pos);
    return ghost ? this.ghost(g, { pen: pen || "dash" }) : this.solid(g, { pen: pen || "ink" });
  }
  // a cylinder: two rims and the two outline lines a viewer actually sees
  cylinder(r, h, pos, { axis = [0, 1, 0], seg = 56, ghost = false, rings = [] } = {}) {
    const A = v3(axis).normalize();
    const c = v3(pos);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), A);
    const g = new THREE.CylinderGeometry(r, r, h, seg, 1);
    g.applyQuaternion(q); g.translate(c.x, c.y, c.z);
    if (ghost) this.footprint(g); else this.solid(g, { hidden: true });
    const pen = ghost ? "dash" : "ink";
    [-0.5, ...rings, 0.5].forEach((t) => this.circle(c.clone().addScaledVector(A, t * h), r, A, { pen, seg }));
    const vp = VIEW.clone().addScaledVector(A, -VIEW.dot(A)).normalize();
    const s = new THREE.Vector3().crossVectors(A, vp).multiplyScalar(r);
    [1, -1].forEach((k) => {
      const p = c.clone().addScaledVector(s, k);
      this.seg(p.clone().addScaledVector(A, -h / 2), p.clone().addScaledVector(A, h / 2), pen);
    });
  }
  circle(center, r, axis = [0, 1, 0], { pen = "ink", seg = 56, from = 0, to = Math.PI * 2 } = {}) {
    const A = v3(axis).normalize(), c = v3(center);
    const u = new THREE.Vector3(1, 0, 0);
    if (Math.abs(u.dot(A)) > 0.9) u.set(0, 0, 1);
    u.addScaledVector(A, -u.dot(A)).normalize();
    const w = new THREE.Vector3().crossVectors(A, u);
    const pts = [];
    const n = Math.max(6, Math.round(seg * (to - from) / (Math.PI * 2)));
    for (let i = 0; i <= n; i++) {
      const a = from + (to - from) * (i / n);
      pts.push(c.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r));
    }
    this.line(pts, { pen });
  }
  arrow(a, b, { pen = "ink", head = 0.28, up = [0, 1, 0] } = {}) {
    const A = v3(a), B = v3(b);
    this.seg(A, B, pen);
    const d = B.clone().sub(A).normalize();
    let n = new THREE.Vector3().crossVectors(d, v3(up));
    if (n.lengthSq() < 1e-4) n = new THREE.Vector3().crossVectors(d, new THREE.Vector3(1, 0, 0));
    n.normalize();
    const back = B.clone().addScaledVector(d, -head);
    this.seg(B, back.clone().addScaledVector(n, head * 0.5), pen);
    this.seg(B, back.clone().addScaledVector(n, -head * 0.5), pen);
  }
  anchor(name, p) { this.anchors[name] = { obj: this.cur.obj, local: v3(p) }; }

  // turn the collected segments into fat lines, one object per part and pen
  finish() {
    const mats = {
      ink: new LineMaterial({ color: this.colors.ink, linewidth: this.width, worldUnits: false }),
      dash: new LineMaterial({ color: this.colors.ink, linewidth: this.width * 0.85, dashed: true, dashSize: 0.16, gapSize: 0.11, worldUnits: false }),
      blue: new LineMaterial({ color: this.colors.blue, linewidth: this.width, worldUnits: false }),
      blueDash: new LineMaterial({ color: this.colors.blue, linewidth: this.width, dashed: true, dashSize: 0.2, gapSize: 0.14, worldUnits: false }),
    };
    this.materials = Object.values(mats);
    this.total = 0;
    for (const part of this.parts) {
      part.start = this.total;
      part.count = part.segs.length;
      this.total += part.count;
      part.lines = {};
      // prefix counts per pen, so revealing k segments of a part is a lookup
      part.prefix = {};
      for (const pen of Object.keys(mats)) part.prefix[pen] = new Uint32Array(part.count + 1);
      part.segs.forEach((s, i) => { for (const pen of Object.keys(mats)) part.prefix[pen][i + 1] = part.prefix[pen][i] + (s.pen === pen ? 1 : 0); });
      for (const pen of Object.keys(mats)) {
        const segs = part.segs.filter((s) => s.pen === pen);
        if (!segs.length) continue;
        const arr = new Float32Array(segs.length * 6);
        segs.forEach((s, i) => { arr.set([s.a.x, s.a.y, s.a.z, s.b.x, s.b.y, s.b.z], i * 6); });
        const g = new LineSegmentsGeometry();
        g.setPositions(arr);
        const l = new LineSegments2(g, mats[pen]);
        if (pen === "dash" || pen === "blueDash") l.computeLineDistances();
        l.frustumCulled = false;
        g.instanceCount = 0;
        part.obj.add(l);
        part.lines[pen] = l;
      }
    }
    return this;
  }

  // draw the first fraction p of everything, in pen order
  reveal(p) {
    const k = Math.floor(p * this.total + 1e-6);
    for (const part of this.parts) {
      const n = Math.max(0, Math.min(part.count, k - part.start));
      for (const [pen, l] of Object.entries(part.lines)) l.geometry.instanceCount = part.prefix[pen][n];
    }
    this.k = k;
  }

  // where the pen is: the end of the last segment drawn, in world space
  pen(out = new THREE.Vector3()) {
    const k = Math.max(0, (this.k || 0) - 1);
    for (const part of this.parts) {
      if (k < part.start + part.count && part.count) {
        const s = part.segs[k - part.start];
        this.penKind = s.pen;
        out.copy(s.b);
        part.obj.updateWorldMatrix(true, false);
        return out.applyMatrix4(part.obj.matrixWorld);
      }
    }
    return null;
  }
}

/* ------------------------------------------------------------------ the renderer */
export function createPlotter(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  const live = new Map();           // drawing → its slot element
  const timer = new THREE.Timer();
  timer.connect(document);
  const v = new THREE.Vector3();

  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(innerWidth, innerHeight, false);
  }
  resize();
  addEventListener("resize", resize);

  function frame() {
    timer.update();
    const dt = Math.min(timer.getDelta(), 1 / 20);
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.setScissorTest(true);
    for (const [d, slot] of live) {
      const r = slot.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight) continue;
      d.rect = r;
      d.update?.(dt);
      d.fit(r.width / r.height);
      for (const m of d.sketch.materials) m.resolution.set(r.width, r.height);
      const y = innerHeight - r.bottom;
      renderer.setViewport(r.left, y, r.width, r.height);
      renderer.setScissor(r.left, y, r.width, r.height);
      renderer.render(d.scene, d.camera);
    }
  }
  renderer.setAnimationLoop(frame);

  return {
    renderer,
    show(d, slot) { live.set(d, slot); },
    hide(d) { live.delete(d); },
    // a world point of a drawing, in page pixels
    project(d, p, out = { x: 0, y: 0 }) {
      if (!d.rect) return null;
      v.copy(p).project(d.camera);
      out.x = d.rect.left + (v.x * 0.5 + 0.5) * d.rect.width;
      out.y = d.rect.top + (-v.y * 0.5 + 0.5) * d.rect.height;
      return out;
    },
  };
}

/* ------------------------------------------------------------------ a drawing: a sketch, a camera, a fit */
export class Drawing {
  constructor(sketch, { pad = 0.08, update, zoom = 1 } = {}) {
    this.sketch = sketch;
    this.scene = new THREE.Scene();
    this.scene.add(sketch.root);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -100, 100);
    this.camera.position.copy(VIEW).multiplyScalar(40);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
    this.pad = pad;
    this.zoom = zoom;
    this.update = update ? (dt) => update(dt, this) : null;
    this.progress = 0;
    // bounds of everything, seen from the camera
    sketch.root.updateMatrixWorld(true);
    const box = new THREE.Box3(), w = new THREE.Vector3();
    sketch.parts.forEach((p) => p.segs.forEach((s) => {
      box.expandByPoint(w.copy(s.a).applyMatrix4(p.obj.matrixWorld));
      box.expandByPoint(w.copy(s.b).applyMatrix4(p.obj.matrixWorld));
    }));
    const inv = this.camera.matrixWorldInverse;
    const min = new THREE.Vector2(Infinity, Infinity), max = new THREE.Vector2(-Infinity, -Infinity);
    for (let i = 0; i < 8; i++) {
      const c = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(inv);
      min.min(c); max.max(c);
    }
    this.view = { cx: (min.x + max.x) / 2, cy: (min.y + max.y) / 2, w: max.x - min.x, h: max.y - min.y };
    this.aspect = 0;
  }
  fit(aspect) {
    if (aspect === this.aspect) return;
    this.aspect = aspect;
    const { cx, cy, w, h } = this.view;
    const p = 1 + this.pad * 2;
    let hw = (w * p) / 2, hh = (h * p) / 2;
    if (hw / hh > aspect) hh = hw / aspect; else hw = hh * aspect;
    hw /= this.zoom; hh /= this.zoom;
    Object.assign(this.camera, { left: cx - hw, right: cx + hw, top: cy + hh, bottom: cy - hh });
    this.camera.updateProjectionMatrix();
  }
  reveal(p) { this.progress = p; this.sketch.reveal(p); }
}
