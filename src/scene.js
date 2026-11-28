// Theme B scene: a keyboard on a felt desk mat at night, under a warm desk
// lamp with a cool spill from a monitor behind it. Keys travel on springs;
// typing (the page's or the visitor's) presses them.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { buildKeyboard } from "./keyboard.js";
import { GrainShader, smooth, mix } from "./core.js";

const NIGHT = new THREE.Color("#0b0908");

function canvasTex(w, h, draw, srgb = true) {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  draw(cv.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// felt with a stitched border
function matTexture() {
  return canvasTex(1024, 448, (c, w, h) => {
    c.fillStyle = "#1f1d1c"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i++) {
      const v = Math.random();
      c.fillStyle = v > 0.5 ? `rgba(255,240,225,${Math.random() * 0.05})` : `rgba(0,0,0,${Math.random() * 0.12})`;
      c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1);
    }
    c.strokeStyle = "rgba(120,112,104,.2)"; c.lineWidth = 2; c.setLineDash([7, 6]);
    c.beginPath(); c.roundRect(14, 14, w - 28, h - 28, 26); c.stroke();
  });
}
// dark walnut with long grain
function woodTexture() {
  const t = canvasTex(512, 1024, (c, w, h) => {
    c.fillStyle = "#1b120d"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 180; i++) {
      const x = Math.random() * w, a = 0.03 + Math.random() * 0.07;
      c.strokeStyle = Math.random() > 0.5 ? `rgba(90,58,36,${a})` : `rgba(0,0,0,${a * 1.6})`;
      c.lineWidth = 1 + Math.random() * 3;
      c.beginPath(); c.moveTo(x, 0);
      for (let y = 0; y <= h; y += 64) c.lineTo(x + Math.sin(y * 0.01 + i) * 6, y);
      c.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 2);
  return t;
}

export function createScene(canvas, { reducedMotion = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setClearColor(NIGHT, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  RectAreaLightUniformsLib.init();

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(NIGHT, 0.022);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 200);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0;

  // desk and mat
  const desk = new THREE.Mesh(new THREE.PlaneGeometry(160, 110), new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.58, metalness: 0 }));
  desk.rotation.x = -Math.PI / 2;
  desk.position.y = -1.16;
  desk.receiveShadow = true;
  scene.add(desk);
  const matShape = new THREE.Shape();
  matShape.moveTo(-15, -6.5); matShape.lineTo(15, -6.5); matShape.quadraticCurveTo(16, -6.5, 16, -5.5); matShape.lineTo(16, 5.5);
  matShape.quadraticCurveTo(16, 6.5, 15, 6.5); matShape.lineTo(-15, 6.5); matShape.quadraticCurveTo(-16, 6.5, -16, 5.5);
  matShape.lineTo(-16, -5.5); matShape.quadraticCurveTo(-16, -6.5, -15, -6.5);
  const matGeo = new THREE.ShapeGeometry(matShape, 8);
  // map UVs over the shape's bounds
  const p = matGeo.attributes.position, uvs = [];
  for (let i = 0; i < p.count; i++) uvs.push((p.getX(i) + 16) / 32, (p.getY(i) + 6.5) / 13);
  matGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  const mat = new THREE.Mesh(matGeo, new THREE.MeshStandardMaterial({ map: matTexture(), roughness: 0.96, metalness: 0 }));
  mat.rotation.x = -Math.PI / 2;
  mat.position.set(0, -1.135, 0.6);
  mat.receiveShadow = true;
  scene.add(mat);

  const kb = buildKeyboard();
  const board = new THREE.Group();
  kb.group.rotation.x = 0.065;              // typing angle from the rear feet
  kb.group.position.y = -0.12;
  board.add(kb.group);
  scene.add(board);

  // lights: warm lamp from the back-left, a cool monitor spill from behind
  const lamp = new THREE.SpotLight(0xffc98f, 0, 0, 0.6, 0.8, 1.6);
  lamp.position.set(-10, 17, -4);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  lamp.shadow.camera.near = 8;
  lamp.shadow.camera.far = 45;
  lamp.shadow.bias = -0.0004;
  lamp.shadow.normalBias = 0.03;
  scene.add(lamp);
  scene.add(lamp.target);
  const monitor = new THREE.RectAreaLight(0xb4c4ff, 0, 20, 7);
  monitor.position.set(0, 5.5, -13);
  monitor.lookAt(0, 0, 0);
  scene.add(monitor);
  const hemi = new THREE.HemisphereLight(0xffe7cf, 0x0b0908, 0);
  scene.add(hemi);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new OutputPass());
  const grain = new ShaderPass(GrainShader);
  grain.uniforms.uGrain.value = 0.045;
  grain.uniforms.uVignette.value = 0.55;
  composer.addPass(grain);

  /* -------------------------------------------- framing per stage */
  let mobile = false;
  const deskF = [
    { kb: [0, 0, 0], ry: 0, cam: [0, 19, 25.5], look: [0, 4.4, 0] },
    { kb: [10.1, 0, -4.2], ry: -0.86, cam: [1.5, 14, 19.5], look: [2, 2.8, 0] },
    // `ease` delays a move within its scroll window (the board waits for the tech stack to leave)
    { kb: [0, 0, 3.2], ry: 0, cam: [0, 26, 11], look: [0, 0.5, -3.4], ease: [0.45, 1] },
    { kb: [10.2, 0, -3.2], ry: -0.74, cam: [0, 13, 19], look: [1.2, 2.6, 0] },
    { kb: [4, 0, -1], ry: -0.9, cam: [13, 11, 14], look: [2, 0.2, 0.8] },
  ];
  const phoneF = [
    { kb: [0, 0, 0], ry: 0, cam: [0, 30, 40], look: [0, 7, -2] },
    { kb: [1.5, 0, -3], ry: -0.4, cam: [0, 26, 30], look: [0, 1.5, -2] },
    { kb: [0, 0, 0], ry: 0, cam: [0, 40, 13], look: [0, 0, -7.5] },
    { kb: [2, 0, -4], ry: -0.6, cam: [0, 24, 30], look: [0, 2, -3] },
    { kb: [3, 0, 0], ry: -0.1, cam: [10, 14, 17], look: [4.8, -1.8, 0.6] },
  ];

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    mobile = w < 760 || w / h < 0.8;
    const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();

  const state = { stage: 0, work: 0, lamp: 0, velocity: 0, pointerX: 0, pointerY: 0 };
  const cur = { kb: new THREE.Vector3(), ry: 0, cam: new THREE.Vector3(), look: new THREE.Vector3() };
  const tgt = { kb: new THREE.Vector3(), cam: new THREE.Vector3(), look: new THREE.Vector3() };
  let first = true, bump = 0;
  const timer = new THREE.Timer();
  timer.connect(document);
  let elapsed = 0;

  function framing(stage) {
    const list = mobile ? phoneF : deskF;
    const i = Math.min(list.length - 2, Math.floor(stage));
    const a = list[i], b = list[i + 1];
    const f = smooth(b.ease?.[0] ?? 0, b.ease?.[1] ?? 1, stage - i);
    tgt.kb.set(mix(a.kb[0], b.kb[0], f), mix(a.kb[1], b.kb[1], f), mix(a.kb[2], b.kb[2], f));
    tgt.cam.set(mix(a.cam[0], b.cam[0], f), mix(a.cam[1], b.cam[1], f), mix(a.cam[2], b.cam[2], f));
    tgt.look.set(mix(a.look[0], b.look[0], f), mix(a.look[1], b.look[1], f), mix(a.look[2], b.look[2], f));
    return mix(a.ry, b.ry, f);
  }

  function frame() {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    elapsed += dt;
    const k = first ? 1 : 1 - Math.exp(-dt * (reducedMotion ? 40 : 3.2));
    first = false;

    const ry = framing(state.stage);
    cur.kb.lerp(tgt.kb, k);
    cur.ry = mix(cur.ry, ry, k);
    board.position.copy(cur.kb);
    bump *= Math.exp(-dt * 5);
    board.position.y += bump * 0.25;
    board.rotation.y = cur.ry + state.pointerX * 0.035;
    kb.update(dt);

    // lamp: off → on during the intro, the pool follows the board
    const on = state.lamp;
    lamp.intensity = 2600 * on;
    monitor.intensity = 2.2 * smooth(0.3, 1, on);
    hemi.intensity = 0.18 * on;
    scene.environmentIntensity = 0.22 * on;
    lamp.target.position.set(cur.kb.x, -1, cur.kb.z);

    cur.cam.lerp(tgt.cam, k * 0.9);
    cur.look.lerp(tgt.look, k * 0.9);
    camera.position.set(cur.cam.x + state.pointerX * 0.5, cur.cam.y - state.pointerY * 0.35, cur.cam.z);
    camera.lookAt(cur.look);

    grain.uniforms.uTime.value = reducedMotion ? 0 : elapsed;
    composer.render(dt);
  }
  renderer.setAnimationLoop(frame);

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const capMeshes = kb.keys.map((k) => k.mesh);
  const tmp = new THREE.Vector3();
  return {
    state, kb, resize,
    frames: { desk: deskF, phone: phoneF },
    get mobile() { return mobile; },
    repaint() { kb.repaint(); },
    snap() { first = true; },
    // the whole board hops a touch when a section jump lands
    pulse() { if (!reducedMotion) bump = 1; },
    pick(x, y) {
      ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(capMeshes, false)[0];
      return hit ? hit.object.userData.code : null;
    },
    // where a key sits on screen
    screenOf(code) {
      const k = kb.byCode.get(code);
      if (!k) return null;
      k.mesh.getWorldPosition(tmp);
      tmp.project(camera);
      return { x: (tmp.x * 0.5 + 0.5) * window.innerWidth, y: (-tmp.y * 0.5 + 0.5) * window.innerHeight };
    },
  };
}
