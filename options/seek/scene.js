// The Seek scene: one hard drive on a papercraft set. The camera stays
// put and the drive turns on a turntable between poses, so the lighting and
// reflections stay consistent the way a product shoot keeps its lights.
// The canvas is transparent: the page's backdrop (and the giant name) sits
// behind it, and a soft shadow projected on a wall lets the drive shadow fall on the type.
import * as THREE from "three";
import { buildDrive } from "./drive.js";
import { createSoftShadow } from "./softshadow.js";

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// a studio of softboxes, baked once into an environment map for reflections;
// the room takes the paper colours from the page, so the metal picks them up
function studio(renderer, tone) {
  const env = new THREE.Scene();
  // the room itself: bright overhead, falling to a dim floor, so mirrors
  // (the platters, the magnet plate) show a horizon instead of flat grey
  const dome = new THREE.Mesh(new THREE.SphereGeometry(60, 48, 24), new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true }));
  const pos = dome.geometry.attributes.position, cols = [];
  const top = new THREE.Color(0xf4f1ea).multiplyScalar(0.95), mid = new THREE.Color(0xd8dcd2).multiplyScalar(0.4), low = tone("--p4").multiplyScalar(0.12);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 60;
    if (y > 0) c.lerpColors(mid, top, Math.pow(y, 0.7)); else c.lerpColors(mid, low, Math.pow(-y, 0.5));
    cols.push(c.r, c.g, c.b);
  }
  dome.geometry.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
  env.add(dome);
  const box = (w, h, intensity, color, pos, look) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(...look);
    env.add(m);
  };
  box(18, 10, 3.0, 0xfff6ee, [-4, 12, 9], [0, 0, 0]);      // key softbox, above and in front
  box(22, 8, 1.1, 0xffffff, [2, -2, 16], [0, 0, 0]);        // white card beside the camera
  box(3, 18, 1.8, 0xe8eeff, [-14, 2, 2], [0, 0, 0]);        // strip on the left
  box(2.4, 16, 1.3, 0xdfe8ff, [13, 3, -6], [0, 0, 0]);      // rim strip behind right
  box(30, 4, 0.35, 0xffffff, [0, -9, -10], [0, 0, 0]);      // low bounce
  box(6, 6, 0.9, 0xfff0dd, [8, 8, 12], [0, 0, 0]);          // small kicker
  box(70, 40, 0.3, tone("--p2"), [0, 2, -26], [0, 0, 0]);    // the paper behind
  // black flags overhead, as a photographer sets over polished metal: the
  // platters and the magnet plate reflect them as crisp dark bands
  box(90, 7, 0.015, 0x000000, [0, 34, 4], [0, 0, 0]);
  box(90, 4, 0.015, 0x000000, [6, 30, -12], [0, 0, 0]);
  box(5, 60, 0.02, 0x000000, [-20, 26, 2], [0, 0, 0]);
  box(70, 50, 0.2, tone("--p4"), [0, -18, 4], [0, 0, 0]);    // and below
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(env, 0.02).texture;
  pm.dispose();
  return tex;
}

// one pose per section: position, rotation (radians, XYZ) and scale
const POSES = {
  desk: [
    { p: [7.4, -0.9, 0], r: [0.98, -0.62, 0.3], s: 0.96 },     // hero: closed, label up
    { p: [6.2, -0.6, 0], r: [0.92, 0.42, -0.16], s: 1.06 },    // about: lid off
    { p: [6.6, 1.2, 4], r: [Math.PI / 2, 0, 0], s: 1.0 },      // projects: platter face on
    { p: [6.0, -3.0, -2], r: [0.24, -0.74, 0.02], s: 0.74 },   // experience: exploded
    { p: [6.4, -0.8, 0], r: [0.3, -0.62, 0.04], s: 1.08 },     // contact: rear, connector
  ],
  phone: [
    { p: [0.6, 0.4, -6], r: [1.0, -0.6, 0.3], s: 0.86 },
    { p: [0, 5.2, -6], r: [0.95, 0.4, -0.16], s: 0.86 },
    { p: [0, 6.2, -6], r: [Math.PI / 2, 0, 0], s: 0.78 },
    { p: [0, 2.6, -8], r: [0.26, -0.74, 0.02], s: 0.56 },
    { p: [0, 5.0, -6], r: [0.3, -0.62, 0.04], s: 0.86 },
  ],
};

export function createScene(canvas, { reducedMotion = false, label }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.35;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;

  const scene = new THREE.Scene();
  const css = getComputedStyle(document.documentElement);
  const tone = (name) => new THREE.Color(css.getPropertyValue(name).trim() || "#888888");
  scene.environment = studio(renderer, tone);
  scene.environmentIntensity = 1;
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 200);
  camera.position.set(0, 0, 44);

  // key light from the upper right; its shadow map only shades the drive
  // itself (the arm over the platter, the lid over the casting). It follows
  // the drive so the map stays tight around it.
  const KEY_DIR = new THREE.Vector3(17, 7, 21).normalize();
  const key = new THREE.DirectionalLight(0xfff1e2, 2.4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 80 });
  key.shadow.radius = 6;
  key.shadow.blurSamples = 12;
  key.shadow.bias = -0.0004;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xffe4d2, 1.1);
  rim.position.set(-16, 10, -12);
  scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xffffff, tone("--p2"), 0.4));

  // the drive's shadow on the paper, soft and in the deep green of the ink.
  // On the first screen the light is low on the right and the shadow falls
  // across the name; while you read, the light moves round toward the
  // camera and the shadow tucks in behind and below the drive, clear of the text.
  const soft = createSoftShadow(renderer, { color: tone("--ink"), wallZ: -12 });
  scene.add(soft.wall);
  const SHADOW_HERO = new THREE.Vector3(10, 5, 21).normalize();
  const SHADOW_READ = new THREE.Vector3(-1.5, 7.5, 21).normalize();
  const SHADOW_PHONE = new THREE.Vector3(0, 9, 21).normalize();
  const shadowDir = new THREE.Vector3();

  const drive = buildDrive({ label });
  const turntable = new THREE.Group();
  turntable.add(drive.group);
  scene.add(turntable);
  drive.group.traverse((o) => { if (o.isMesh && !o.userData.noShadow) { o.castShadow = true; o.receiveShadow = true; } });

  /* -------------------------------------------- framing */
  let phone = false;
  function resize() {
    const w = innerWidth, h = innerHeight;
    phone = w < 820 || w / h < 0.85;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, phone ? 1.6 : 1.8));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the drive the same size against the page on wide and narrow screens
    camera.position.z = phone ? 50 / Math.min(1, (w / h) / 0.62) : Math.max(40, 44 * Math.min(1.2, 1.6 / (w / h)));
    camera.updateProjectionMatrix();
  }
  resize();

  const state = {
    stage: 0,            // 0 hero … 4 contact, continuous
    intro: 0,            // 0 → 1 as the drive first drops in
    px: 0, py: 0,        // pointer, -1..1
    hover: 0,            // contact: the cable is plugged in while > 0
  };
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), e = new THREE.Euler();
  const cur = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1 }, tgt = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1 };
  let first = true;

  function poseAt(stage) {
    const list = phone ? POSES.phone : POSES.desk;
    const i = Math.min(list.length - 2, Math.max(0, Math.floor(stage)));
    const a = list[i], b = list[i + 1];
    const t = smooth(0, 1, stage - i);
    tgt.p.set(mix(a.p[0], b.p[0], t), mix(a.p[1], b.p[1], t), mix(a.p[2], b.p[2], t));
    qa.setFromEuler(e.set(...a.r)); qb.setFromEuler(e.set(...b.r));
    tgt.q.slerpQuaternions(qa, qb, t);
    tgt.s = mix(a.s, b.s, t);
  }

  const timer = new THREE.Timer();
  timer.connect(document);
  const pointerQ = new THREE.Quaternion();
  function frame() {
    timer.update();
    const dt = Math.min(timer.getDelta(), 1 / 20);
    const s = state.stage;
    poseAt(s);
    // the drive falls into place on load
    const drop = 1 - state.intro;
    tgt.p.y += drop * drop * 16;
    const k = first || reducedMotion ? 1 : 1 - Math.exp(-dt * 4.2);
    first = false;
    cur.p.lerp(tgt.p, k);
    cur.q.slerp(tgt.q, k);
    cur.s = mix(cur.s, tgt.s, k);
    turntable.position.copy(cur.p);
    pointerQ.setFromEuler(e.set(state.py * 0.06, state.px * 0.1 - drop * 1.4, 0));
    turntable.quaternion.copy(cur.q).premultiply(pointerQ);
    turntable.scale.setScalar(cur.s);

    // what the drive is doing in each section
    const d = drive.state;
    d.lid = smooth(0.18, 0.86, s) * (1 - smooth(2.25, 2.85, s)) ;
    d.explode = smooth(2.3, 2.95, s) * (1 - smooth(3.25, 3.85, s));
    // the lid comes back for contact and the exploded view; hide its flight otherwise
    const spinUp = smooth(0.6, 1.0, s) * (1 - smooth(3.3, 3.8, s));
    d.spin = reducedMotion ? spinUp * 1.2 : spinUp * 9.5;
    d.plug = mix(d.plug, state.hover, 1 - Math.exp(-dt * 9));
    // the shadow is the hero's; behind the reading sections it moves out of the way and lightens
    const away = smooth(0.15, 0.85, s);
    shadowDir.lerpVectors(phone ? SHADOW_PHONE : SHADOW_HERO, phone ? SHADOW_PHONE : SHADOW_READ, away).normalize();
    soft.opacity = mix(0.22, 0.26, away) * (0.35 + 0.65 * state.intro);
    d.led = d.plug > 0.97 ? Math.min(1, d.led + dt * 6) : Math.max(0, d.led - dt * 6);
    drive.update(dt);
    key.target.position.copy(turntable.position);
    key.position.copy(turntable.position).addScaledVector(KEY_DIR, 30);
    turntable.updateMatrixWorld();
    soft.update(scene, turntable.position, shadowDir);
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(frame);

  const v = new THREE.Vector3();
  return {
    state, drive, camera, renderer, resize, soft,
    get phone() { return phone; },
    snap() { first = true; },
    // a point in the drive's own space, as page pixels
    project(local, out = { x: 0, y: 0 }) {
      v.copy(local);
      drive.group.localToWorld(v);
      v.project(camera);
      out.x = (v.x * 0.5 + 0.5) * innerWidth;
      out.y = (-v.y * 0.5 + 0.5) * innerHeight;
      return out;
    },
  };
}
