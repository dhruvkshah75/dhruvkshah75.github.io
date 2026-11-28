// Builds the cabinet: shell (frame, panels, floor) plus five equipment
// modules, one per project. No project names appear on the hardware.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { U, FACE_W, PX, paintFace, mulberry } from "./rack-faces.js";

const BODY_W = 1.74, BODY_D = 1.1;
export const CAB_W = 2.25, CAB_D = 1.7;
const FRONT_Z = CAB_D / 2 - 0.12;        // faceplate centre
const FACE_T = 0.035;

// top to bottom, 20U of equipment
const LAYOUT = [
  { type: "fan", u: 1 },
  { type: "blank", u: 1 },
  { module: 0, devices: [{ type: "server2u", u: 2 }, { type: "server1u", u: 1 }] },
  { type: "brush", u: 1 },
  { module: 1, devices: [{ type: "patch", u: 1, cables: ["#3f8fd8"] }, { type: "switch", u: 1, cables: ["#3f8fd8", "#3f8fd8", "#e8742c"] }] },
  { type: "brush", u: 1 },
  { module: 2, devices: [{ type: "patch", u: 1, cables: ["#3f8fd8", "#3f8fd8", "#3f8fd8", "#e9edf0"] }, { type: "switch", u: 1, cables: ["#3f8fd8"] }] },
  { type: "blank", u: 1 },
  { module: 3, devices: [{ type: "storage3u", u: 3 }] },
  { type: "blank", u: 1 },
  { module: 4, devices: [{ type: "ring1u", u: 1 }, { type: "ring1u", u: 1 }] },
  { type: "empty", u: 2 },
];
const TOTAL_U = LAYOUT.reduce((s, l) => s + (l.u || l.devices.reduce((a, d) => a + d.u, 0)), 0);
const INNER_H = TOTAL_U * U;
const TOP = INNER_H / 2;

export function buildRack() {
  const rnd = mulberry(42);
  const root = new THREE.Group();
  const painters = [];
  const shell = [];      // { obj, dir, mats }
  const modules = [];
  const faceMats = [];   // { mat, module } for LED flicker

  const metal = new THREE.MeshStandardMaterial({ color: 0x15171a, metalness: 0.55, roughness: 0.55 });
  const metalDark = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, metalness: 0.4, roughness: 0.7 });
  const devMetal = new THREE.MeshStandardMaterial({ color: 0x15171a, metalness: 0.55, roughness: 0.55 });
  const chassis = new THREE.MeshStandardMaterial({ color: 0x2a2e33, metalness: 0.7, roughness: 0.4 });
  const greyChassis = new THREE.MeshStandardMaterial({ color: 0xb7bcc1, metalness: 0.5, roughness: 0.45 });
  const shellMats = [metal, metalDark];

  function face(type, nU, seed) {
    const cv = document.createElement("canvas"), gv = document.createElement("canvas");
    const info = paintFace(type, nU, seed, cv, gv);
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const emissiveMap = new THREE.CanvasTexture(gv); emissiveMap.colorSpace = THREE.SRGBColorSpace;
    painters.push(() => { paintFace(type, nU, seed, cv, gv); map.needsUpdate = true; emissiveMap.needsUpdate = true; });
    const mat = new THREE.MeshStandardMaterial({
      map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 1.4,
      metalness: type === "switch" ? 0.35 : 0.5, roughness: type === "switch" ? 0.5 : 0.55,
    });
    return { mat, info };
  }

  function device(type, nU, seed, cableColors, isShell = false) {
    const g = new THREE.Group();
    const h = nU * U;
    const { mat, info } = face(type, nU, seed);
    const side = type === "switch" ? greyChassis : (isShell ? metal : devMetal);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(FACE_W, h - 0.004, FACE_T), [side, side, side, side, mat, side]);
    plate.position.z = FRONT_Z;
    g.add(plate);
    if (type !== "empty") {
      const body = new THREE.Mesh(new THREE.BoxGeometry(BODY_W, h - 0.01, BODY_D), type === "switch" ? greyChassis : (isShell ? metalDark : chassis));
      body.position.z = FRONT_Z - FACE_T / 2 - BODY_D / 2;
      g.add(body);
    }
    if (cableColors && info.ports.length) g.add(cables(info, h, cableColors));
    return { g, mat };
  }

  // patch cables: out of the port, droop in an arc, sweep into the side channel
  function cables(info, h, colors) {
    const zf = FRONT_Z + FACE_T / 2;
    const byColor = new Map();
    const sideL = -FACE_W / 2 + 0.05, sideR = FACE_W / 2 - 0.05;
    info.ports.forEach(([px, py], i) => {
      const x = px / PX - FACE_W / 2, y = (info.h / 2 - py) / PX;
      const color = colors[i % colors.length];
      const sideX = x < 0 ? sideL : sideR;
      const dist = Math.abs(sideX - x);
      const droop = 0.05 + 0.15 * dist + rnd() * 0.04;
      const reach = 0.12 + rnd() * 0.06;
      const pts = [
        new THREE.Vector3(x, y, zf),
        new THREE.Vector3(x, y - 0.005, zf + 0.06),
        new THREE.Vector3(x + (sideX - x) * 0.2, y - droop * 0.75, zf + reach),
        new THREE.Vector3(x + (sideX - x) * 0.65, y - droop, zf + reach * 0.85),
        new THREE.Vector3(sideX, y - droop * 0.55, zf + 0.06),
        new THREE.Vector3(sideX + Math.sign(sideX) * 0.04, y - droop * 0.3, zf - 0.1),
      ];
      const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.5), 28, 0.0105, 6, false);
      const boot = new THREE.BoxGeometry(0.034, 0.028, 0.06);
      boot.translate(x, y, zf + 0.03);
      if (!byColor.has(color)) byColor.set(color, []);
      byColor.get(color).push(tube.toNonIndexed(), boot.toNonIndexed());
    });
    const grp = new THREE.Group();
    byColor.forEach((geos, color) => {
      // strip attributes so tube and box geometries merge cleanly
      geos.forEach((gg) => { gg.deleteAttribute("uv"); });
      const merged = mergeGeometries(geos);
      grp.add(new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.05 })));
    });
    return grp;
  }

  /* ---------------------------------------------- equipment */
  let y = TOP;
  let seed = 1;
  LAYOUT.forEach((slot) => {
    if (slot.module === undefined) {
      const h = slot.u * U;
      if (slot.type !== "empty") {
        const { g, mat } = device(slot.type, slot.u, seed++, null, true);
        g.position.y = y - h / 2;
        root.add(g);
        mat.transparent = true;
        shell.push({ obj: g, dir: new THREE.Vector3(rnd() - 0.5, 0, 1.4), mats: [mat] });
        faceMats.push({ mat, module: -1, ny: (TOP - (y - h / 2)) / INNER_H });
      }
      y -= h;
      return;
    }
    const mod = new THREE.Group();
    const mh = slot.devices.reduce((a, d) => a + d.u * U, 0);
    mod.position.y = y - mh / 2;
    let dy = mh / 2;
    slot.devices.forEach((d) => {
      const { g, mat } = device(d.type, d.u, seed++, d.cables);
      g.position.y = dy - (d.u * U) / 2;
      dy -= d.u * U;
      mod.add(g);
      faceMats.push({ mat, module: slot.module, ny: (TOP - (y - mh / 2 + g.position.y)) / INNER_H });
    });
    root.add(mod);
    modules[slot.module] = { g: mod, home: mod.position.clone(), height: mh };
    y -= mh;
  });

  /* ---------------------------------------------- cabinet shell */
  const H_TOP = 0.3, H_BOT = 0.14, PLINTH = 0.12;
  const cabTop = TOP + H_TOP, cabBot = -TOP - H_BOT;
  const cabH = cabTop - cabBot, cabMid = (cabTop + cabBot) / 2;
  const add = (geo, mat, pos, dir) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(pos);
    root.add(m);
    shell.push({ obj: m, dir, mats: Array.isArray(mat) ? mat : [mat] });
    return m;
  };
  // posts
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
    add(new THREE.BoxGeometry(0.07, cabH, 0.07), metal, new THREE.Vector3(sx * (CAB_W / 2 - 0.035), cabMid, sz * (CAB_D / 2 - 0.035)), new THREE.Vector3(sx * 1.6, 0, sz * 0.6));
  });
  // side and back panels
  add(new THREE.BoxGeometry(0.03, cabH - 0.02, CAB_D - 0.1), metal, new THREE.Vector3(-CAB_W / 2 + 0.02, cabMid, 0), new THREE.Vector3(-2.2, 0.1, 0));
  add(new THREE.BoxGeometry(0.03, cabH - 0.02, CAB_D - 0.1), metal, new THREE.Vector3(CAB_W / 2 - 0.02, cabMid, 0), new THREE.Vector3(2.2, 0.1, 0));
  add(new THREE.BoxGeometry(CAB_W - 0.1, cabH - 0.02, 0.03), metalDark, new THREE.Vector3(0, cabMid, -CAB_D / 2 + 0.02), new THREE.Vector3(0, 0, -2.4));

  // top with perforated front bezel and a yellow asset sticker
  const bezel = bezelTexture();
  const bezelMat = new THREE.MeshStandardMaterial({ map: bezel, metalness: 0.5, roughness: 0.6 });
  shellMats.push(bezelMat);
  add(new THREE.BoxGeometry(CAB_W, 0.04, CAB_D), metal, new THREE.Vector3(0, cabTop - 0.02, 0), new THREE.Vector3(0, 2.4, 0));
  add(new THREE.BoxGeometry(CAB_W - 0.14, H_TOP - 0.04, 0.04), [metal, metal, metal, metal, bezelMat, metal], new THREE.Vector3(0, TOP + (H_TOP - 0.04) / 2, CAB_D / 2 - 0.04), new THREE.Vector3(0, 2.4, 0.6));
  add(new THREE.BoxGeometry(CAB_W - 0.14, H_BOT, 0.04), metal, new THREE.Vector3(0, -TOP - H_BOT / 2, CAB_D / 2 - 0.04), new THREE.Vector3(0, -2.4, 0.6));

  // mounting rails with square holes
  const railTex = railTexture(INNER_H);
  const railMat = new THREE.MeshStandardMaterial({ map: railTex, metalness: 0.6, roughness: 0.5, alphaTest: 0.5 });
  shellMats.push(railMat);
  [-1, 1].forEach((s) => {
    add(new THREE.BoxGeometry(0.075, INNER_H, 0.02), [metal, metal, metal, metal, railMat, metal], new THREE.Vector3(s * (FACE_W / 2 - 0.04), 0, FRONT_Z - FACE_T / 2 - 0.012), new THREE.Vector3(s * 1.8, 0, 0.3));
  });

  // plinth and casters
  add(new THREE.BoxGeometry(CAB_W, PLINTH, CAB_D), metalDark, new THREE.Vector3(0, cabBot - PLINTH / 2, 0), new THREE.Vector3(0, -2.4, 0));
  const casterGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.05, 16);
  casterGeo.rotateZ(Math.PI / 2);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
    add(casterGeo, metalDark, new THREE.Vector3(sx * (CAB_W / 2 - 0.15), cabBot - PLINTH - 0.06, sz * (CAB_D / 2 - 0.15)), new THREE.Vector3(sx, -2.6, sz));
  });

  // raised data-centre floor
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTexture(), alphaMap: radialAlpha(), transparent: true, metalness: 0.3, roughness: 0.75, depthWrite: false });
  floorMat.map.repeat.set(7, 7);
  shellMats.push(floorMat);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(11, 11), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = cabBot - PLINTH - 0.11;
  root.add(floor);
  shell.push({ obj: floor, dir: new THREE.Vector3(0, -1.2, 0), mats: [] });

  shellMats.forEach((m) => { m.transparent = true; });
  shell.forEach((s) => { s.base = s.obj.position.clone(); });

  return { root, modules, shell, shellMats, faceMats, painters, height: cabH + PLINTH + 0.12 };
}

/* ---------------------------------------------- small textures */
function canvasTex(w, h, draw, srgb = true) {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  draw(cv.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function bezelTexture() {
  return canvasTex(1024, 128, (c, w, h) => {
    c.fillStyle = "#15171a"; c.fillRect(0, 0, w, h);
    for (let k = 0; k < 5; k++) {
      const x0 = 70 + k * 185;
      if (k === 2) continue;
      c.fillStyle = "#050607";
      for (let i = 0; i < 12; i++) c.fillRect(x0 + i * 11, 40, 6, 46);
    }
    c.fillStyle = "#f5d547"; c.fillRect(w / 2 - 60, 46, 120, 26);
    c.fillStyle = "rgba(0,0,0,.5)"; c.fillRect(w / 2 - 50, 54, 70, 3); c.fillRect(w / 2 - 50, 62, 90, 3);
  });
}

function railTexture(innerH) {
  const t = canvasTex(32, 1024, (c, w, h) => {
    c.fillStyle = "#2a2d31"; c.fillRect(0, 0, w, h);
    const per = h / Math.round(innerH / 0.16 * 3);
    c.fillStyle = "#000";
    for (let y = per / 2; y < h; y += per) c.fillRect(w / 2 - 5, y - 5, 10, 10);
  });
  return t;
}

function floorTexture() {
  const t = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = "#17201d"; c.fillRect(0, 0, w, h);
    c.strokeStyle = "#0a110f"; c.lineWidth = 6; c.strokeRect(0, 0, w, h);
    c.strokeStyle = "#26332e"; c.lineWidth = 2; c.strokeRect(5, 5, w - 10, h - 10);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function radialAlpha() {
  return canvasTex(256, 256, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "#fff"); g.addColorStop(0.35, "#888"); g.addColorStop(1, "#000");
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  }, false);
}
