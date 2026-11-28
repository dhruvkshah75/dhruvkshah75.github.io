// Scroll choreography for the cabinet: it stands in the hero, the door swings,
// equipment slides out on its rails, the shell comes apart, and each module
// comes forward to carry one project. At the end it all goes back together.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { buildRack } from "./rack.js";
import { mulberry } from "./rack-faces.js";

const N = 5;
const BG = new THREE.Color("#0d1513");

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const UP = new THREE.Vector3(0, 1, 0);

export function createScene(canvas, { reducedMotion = false } = {}) {
  const rnd = mulberry(7);
  const range = (a, b) => a + (b - a) * rnd();

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(BG, 9, 17);

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
  camera.position.set(0, 0, 9);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;

  // data hall lighting: cool overhead key, blue aisle rim, soft fill
  scene.add(new THREE.HemisphereLight(0xeef3ef, 0x0a1310, 0.5));
  const key = new THREE.DirectionalLight(0xfffcf6, 2.2);
  key.position.set(-3, 6, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xc9d6cf, 1.2);
  rim.position.set(5, 2, -5);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xdfe6ee, 0.45);
  fill.position.set(4, -2, 6);
  scene.add(fill);

  // dust in the light
  const dustCount = 500;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = range(-12, 12);
    dustPos[i * 3 + 1] = range(-8, 8);
    dustPos[i * 3 + 2] = range(-10, 4);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xe8d6c0, size: 0.02, transparent: true, opacity: 0.28, depthWrite: false }));
  scene.add(dust);

  const built = buildRack();
  const rack = new THREE.Group();
  rack.add(built.root);
  scene.add(rack);

  const modules = built.modules.map((m, i) => {
    const ang = (i / N) * Math.PI * 2 + 0.9;
    return {
      ...m,
      scatter: new THREE.Vector3(Math.cos(ang) * 3.2, Math.sin(ang) * 1.8, range(-3.2, -2.2)),
      scatterRot: new THREE.Vector3(range(-0.4, 0.4), range(-0.9, 0.9), range(-0.3, 0.3)),
      wob: range(0.25, 0.45),
      phase: range(0, Math.PI * 2),
      cur: { pos: m.home.clone(), rot: new THREE.Vector3(), scale: 1, focus: 0 },
    };
  });

  // post
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.38, 0.4, 0.93);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  /* -------------------------------------------- layout presets
     stage 0 hero, 1 about, 2 projects, 3 experience, 4 contact */
  let mobile = false;
  const poses = {
    desktop: [
      { p: [2.45, -0.05, 0], r: [0.08, -0.5, 0], s: 0.92 },
      { p: [3.2, -0.2, -1.6], r: [0.12, -1.0, 0], s: 0.9 },
      { p: [0.9, -0.1, 0], r: [0.05, -0.22, 0], s: 0.88 },
      { p: [2.7, 0, -1.4], r: [0.08, -0.5, 0], s: 0.9 },
      { p: [2.55, -0.05, 0], r: [0.08, -0.55, 0], s: 0.88 },
    ],
    mobile: [
      { p: [0.15, 1.45, -2.6], r: [0.1, -0.45, 0], s: 0.62 },
      { p: [0.9, 0.6, -5.5], r: [0.15, -0.9, 0], s: 0.62 },
      { p: [0, -0.9, -2.2], r: [0.05, -0.25, 0], s: 0.55 },
      { p: [1.9, 0.3, -5], r: [0.1, -0.6, 0], s: 0.7 },
      { p: [1.85, -0.5, -4.6], r: [0.1, -0.7, 0], s: 0.6 },
    ],
  };
  const focusPose = {
    desktop: { p: new THREE.Vector3(-1.9, 0.0, 1.4), s: 1.15 },
    mobile: { p: new THREE.Vector3(0, 1.55, 1.6), s: 0.72 },
  };

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    mobile = w / h < 0.85 || w < 760;
    const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();

  /* -------------------------------------------- state */
  // intro: 0..1 install sequence; velocity: scroll speed for tilt
  const state = { stage: 0, work: 0, intro: 0, velocity: 0, pointerX: 0, pointerY: 0 };
  // per-section camera moves (stage 0..4): position offset and look target
  const camStages = [
    { p: [0, 0, 9], l: [0, 0, 0] },
    { p: [-0.9, 0.5, 9.8], l: [0.4, 0, 0] },
    { p: [0, -0.15, 8.7], l: [0, 0, 0] },
    { p: [0.8, -0.4, 9.6], l: [0.3, 0.1, 0] },
    { p: [0, 0.1, 9.1], l: [0, 0, 0] },
  ];
  const camBase = new THREE.Vector3(0, 0, 9);
  const camLook = new THREE.Vector3();
  const camLookCur = new THREE.Vector3();
  let tilt = 0;
  let spin = 0, spinVel = 0, flash = 0;
  const rackCur = { p: new THREE.Vector3(...poses.desktop[0].p), r: new THREE.Vector3(...poses.desktop[0].r), s: 0.001 };
  const tmpV = new THREE.Vector3();
  const tmpV2 = new THREE.Vector3();
  const timer = new THREE.Timer();
  timer.connect(document);
  let elapsed = 0;
  let shellOpacity = 0;

  function poseAt(stage) {
    const list = mobile ? poses.mobile : poses.desktop;
    const i = Math.min(list.length - 2, Math.floor(stage));
    const f = smooth(0, 1, stage - i);
    const a = list[i], b = list[i + 1];
    return {
      p: [0, 1, 2].map((k) => mix(a.p[k], b.p[k], f)),
      r: [0, 1, 2].map((k) => mix(a.r[k], b.r[k], f)),
      s: mix(a.s, b.s, f),
    };
  }

  const W0 = 0.2, WSPAN = (1 - W0) / N;
  function choreography() {
    const { stage, work: t } = state;
    let pull = 0, split = 0;
    const focus = new Array(N).fill(0);
    if (stage >= 2 && stage < 3) {
      pull = smooth(0.02, 0.11, t);   // equipment slides out on its rails
      split = smooth(0.1, 0.2, t);    // shell comes apart
      const leave = 1 - smooth(2.05, 2.6, stage);
      for (let i = 0; i < N; i++) {
        const a = W0 + i * WSPAN, b = a + WSPAN;
        const rise = i === 0 ? smooth(0.15, 0.22, t) : smooth(a - 0.01, a + 0.05, t);
        const fall = i === N - 1 ? 1 : 1 - smooth(b - 0.05, b + 0.01, t);
        focus[i] = rise * fall * leave;
      }
    } else if (stage >= 3) {
      const back = smooth(3.15, 3.95, stage);
      pull = 1 - back;
      split = 1 - back;
    }
    return { pull, split, focus };
  }

  function activeProject() {
    if (state.stage < 2 || state.stage >= 3) return -1;
    const t = state.work;
    if (t < 0.17) return -1;
    return Math.min(N - 1, Math.max(0, Math.floor((t - W0) / WSPAN)));
  }

  function frame() {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    elapsed += dt;
    const time = reducedMotion ? 0 : elapsed;
    const k = 1 - Math.exp(-dt * (reducedMotion ? 30 : 5));

    // whole cabinet
    const pose = poseAt(state.stage);
    const sway = Math.sin(time * 0.3) * 0.06;
    tmpV.set(pose.p[0], pose.p[1] + Math.sin(time * 0.5) * 0.03, pose.p[2]);
    rackCur.p.lerp(tmpV, k);
    tmpV.set(pose.r[0] + state.pointerY * 0.05, pose.r[1] + sway + state.pointerX * 0.1, pose.r[2]);
    rackCur.r.lerp(tmpV, k);
    rackCur.s = mix(rackCur.s, pose.s * (0.85 + 0.15 * state.intro), k);
    // scroll speed leans the cabinet; a pulse (page jump) gives it a spring spin
    tilt = mix(tilt, reducedMotion ? 0 : Math.max(-0.22, Math.min(0.22, state.velocity * 0.004)), 1 - Math.exp(-dt * 4));
    spinVel += (-spin * 26 - spinVel * 5.5) * dt;
    spin += spinVel * dt;
    flash *= Math.exp(-dt * 2.5);
    rack.position.copy(rackCur.p);
    rack.rotation.set(rackCur.r.x + tilt, rackCur.r.y + spin, rackCur.r.z);
    rack.scale.setScalar(Math.max(rackCur.s, 0.0001));
    rack.updateMatrixWorld();

    const { pull, split, focus } = choreography();
    const fp = mobile ? focusPose.mobile : focusPose.desktop;
    const focusSum = focus.reduce((a, b) => a + b, 0);

    // shell: fades in during the intro, then the panels fly apart and fade
    shellOpacity = mix(shellOpacity, (1 - split) * smooth(0, 0.45, state.intro), k);
    built.shellMats.forEach((m) => { m.opacity = shellOpacity; });
    built.faceMats.forEach((f) => { if (f.module < 0) f.mat.opacity = shellOpacity; });
    built.shell.forEach((s) => {
      s.obj.visible = shellOpacity > 0.02;
      s.obj.position.copy(s.base).addScaledVector(s.dir, (1 - shellOpacity) * 1.4);
    });

    modules.forEach((u, i) => {
      // home -> pulled out on rails (staggered)
      tmpV.copy(u.home);
      // intro: each module slides into the rack on its rails, top first
      const inst = smooth(0.15 + i * 0.1, 0.55 + i * 0.1, state.intro);
      tmpV.z += (1 - inst) * 2.4;
      tmpV.x += (1 - inst) * (i % 2 ? 0.6 : -0.6);
      tmpV.z += pull * (0.35 + i * 0.06);
      tmpV.y += pull * (i - 2) * 0.06;
      let rx = 0, ry = 0, rz = 0;
      // pulled -> scattered, gently bobbing
      // free modules drift on a slow carousel around the empty cabinet
      tmpV2.copy(u.scatter).applyAxisAngle(UP, time * 0.08);
      tmpV2.y += Math.sin(time * 0.5 + u.phase) * 0.12;
      tmpV.lerp(tmpV2, split);
      rx = mix(rx, u.scatterRot.x, split);
      ry = mix(ry, u.scatterRot.y + Math.sin(time * u.wob + u.phase) * 0.5, split);
      rz = mix(rz, u.scatterRot.z, split);
      let s = 1;
      // others step back into the fog while one module is in focus
      if (focusSum > 0 && focus[i] < 0.5) {
        const away = focusSum * (1 - focus[i]);
        tmpV.z -= 4.2 * away;
        tmpV.x -= (mobile ? 0 : 4.2) * away;
        if (mobile) tmpV.y += 2.4 * away;
        s = mix(1, 0.75, focusSum);
      }
      const f = focus[i];
      if (f > 0) {
        tmpV2.copy(fp.p);
        rack.worldToLocal(tmpV2);
        tmpV2.y += Math.sin(time * 0.8) * 0.04;
        tmpV.lerp(tmpV2, f);
        const inv = 1 / Math.max(rack.scale.x, 0.0001);
        rx = mix(rx, 0.22 - rack.rotation.x + state.pointerY * 0.08, f);
        ry = mix(ry, (mobile ? 0.12 : 0.38) - rack.rotation.y + Math.sin(time * 0.45) * 0.1 + state.pointerX * 0.18, f);
        rz = mix(rz, -rack.rotation.z, f);
        s = mix(s, fp.s * inv, f);
      }

      u.cur.pos.lerp(tmpV, k);
      u.cur.rot.x = mix(u.cur.rot.x, rx, k);
      u.cur.rot.y = mix(u.cur.rot.y, ry, k);
      u.cur.rot.z = mix(u.cur.rot.z, rz, k);
      u.cur.scale = mix(u.cur.scale, s, k);
      u.cur.focus = mix(u.cur.focus, f, k);
      u.g.position.copy(u.cur.pos);
      u.g.rotation.set(u.cur.rot.x, u.cur.rot.y, u.cur.rot.z);
      u.g.scale.setScalar(u.cur.scale * (0.6 + 0.4 * inst));
    });

    // LEDs: activity flicker, brighter on the module in focus
    // a power-on sweep runs top to bottom after the intro and on reassembly
    const boot = state.stage >= 3 ? smooth(3.55, 4, state.stage) : smooth(0.5, 1, state.intro);
    built.faceMats.forEach((f, j) => {
      const flick = reducedMotion ? 1 : 0.8 + 0.2 * Math.sign(Math.sin(time * (2.1 + (j % 5) * 0.73) + j));
      const fo = f.module >= 0 ? modules[f.module].cur.focus : 0;
      const dim = focusSum > 0.3 && f.module >= 0 ? mix(0.45, 1, fo) : 1;
      const on = split > 0.5 ? 1 : clamp01((boot * 1.25 - f.ny) * 6);
      f.mat.emissiveIntensity = (1.1 + 0.8 * fo + flash * 1.5) * flick * dim * (0.12 + 0.88 * on);
    });

    dust.rotation.y = time * 0.01 + state.stage * 0.1;
    dust.position.y = state.stage * 0.5 + state.work * 1.2;

    {
      const i = Math.min(3, Math.floor(state.stage));
      const f = smooth(0, 1, state.stage - i);
      const a = camStages[i], b = camStages[i + 1];
      const ck = 1 - Math.exp(-dt * 3);
      camBase.set(mix(a.p[0], b.p[0], f), mix(a.p[1], b.p[1], f), mix(a.p[2], b.p[2], f));
      camLook.set(mix(a.l[0], b.l[0], f), mix(a.l[1], b.l[1], f), mix(a.l[2], b.l[2], f));
      if (mobile) { camBase.x *= 0.3; camLook.x *= 0.3; }
      camera.position.x = mix(camera.position.x, camBase.x + state.pointerX * 0.25, ck);
      camera.position.y = mix(camera.position.y, camBase.y - state.pointerY * 0.18, ck);
      camera.position.z = mix(camera.position.z, camBase.z - flash * 0.6, ck);
      camLookCur.lerp(camLook, ck);
      camera.lookAt(camLookCur);
    }
    bloom.strength = 0.38 + flash * 0.5;

    composer.render(dt);
  }
  renderer.setAnimationLoop(frame);

  return {
    state,
    resize,
    activeProject,
    get mobile() { return mobile; },
    refreshTextures() { built.painters.forEach((p) => p()); },
    // called by page transitions: the cabinet spins on a spring and LEDs flare
    pulse(dir = 1) { if (reducedMotion) return; spinVel += 7 * dir; flash = 1; },
  };
}
