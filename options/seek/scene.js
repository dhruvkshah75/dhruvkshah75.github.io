// The Seek scene: one hard drive in a dark photo studio. The camera stays
// put and the drive turns on a turntable between poses, so the lighting and
// reflections stay consistent the way a product shoot keeps its lights.
// The canvas is transparent: the page's backdrop (and the giant name) sits
// behind it, and a shadow-only wall lets the drive shadow fall on the type.
import * as THREE from "three";
import { buildDrive } from "./drive.js";

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// a studio of softboxes, baked once into an environment map for reflections
function studio(renderer) {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x050506);
  const box = (w, h, intensity, color, pos, look) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(...look);
    env.add(m);
  };
  box(16, 9, 2.6, 0xfff3e6, [-4, 12, 9], [0, 0, 0]);       // key softbox, above and in front
  box(3, 18, 1.8, 0xe8eeff, [-14, 2, 2], [0, 0, 0]);        // strip on the left
  box(2.4, 16, 1.3, 0xdfe8ff, [13, 3, -6], [0, 0, 0]);      // rim strip behind right
  box(30, 4, 0.35, 0xffffff, [0, -9, -10], [0, 0, 0]);      // low bounce
  box(6, 6, 0.9, 0xfff0dd, [8, 8, 12], [0, 0, 0]);          // small kicker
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
  scene.environment = studio(renderer);
  scene.environmentIntensity = 1;
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 200);
  camera.position.set(0, 0, 44);

  // key light from the right casts the drive's shadow back and to the left,
  // onto the wall and across the name
  const key = new THREE.DirectionalLight(0xfff1e2, 2.4);
  key.position.set(17, 7, 21);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -24, right: 24, top: 20, bottom: -20, near: 4, far: 80 });
  key.shadow.radius = 16;
  key.shadow.blurSamples = 20;
  key.shadow.bias = -0.0006;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xd9e4ff, 1.1);
  rim.position.set(-16, 10, -12);
  scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xe9eef5, 0x0d0e10, 0.25));

  const wall = new THREE.Mesh(new THREE.PlaneGeometry(400, 300), new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.55 }));
  wall.position.z = -12;
  wall.receiveShadow = true;
  scene.add(wall);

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
    // the shadow is the hero's; behind the reading sections it backs off
    wall.material.opacity = mix(0.5, 0.2, smooth(0.2, 0.9, s));
    d.led = d.plug > 0.97 ? Math.min(1, d.led + dt * 6) : Math.max(0, d.led - dt * 6);
    drive.update(dt);
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(frame);

  const v = new THREE.Vector3();
  return {
    state, drive, camera, renderer, resize,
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
