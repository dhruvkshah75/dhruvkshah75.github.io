// A 3.5-inch hard disk drive, modelled in code at real proportions
// (1 unit = 10 mm) from photographs of real drives: a black e-coated
// casting with bright machined screw seats and side mounting holes; two
// mirror platters on the spindle under a stamped clamp; the head stack
// (pivot cartridge, stacked arms, railed load beams with their traces,
// sliders) driven by a copper voice coil under a nickel magnet plate; the
// tan parking ramp, the white recirculation filter, the amber flex cable
// and its bracket; a stamped steel lid with a printed label, foil seal,
// breather hole and warranty sticker; and underneath, a populated circuit
// board with separate SATA data and power connectors.
// Every part can be moved apart for an exploded view.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export const W = 10.16, L = 14.7;                       // footprint
export const PLATTER = { x: 0, z: -2.3, r: 4.75 };      // centre and radius
export const PIVOT = { x: 2.6, z: 4.5 };                // actuator pivot
export const ARM = 6.2;                                 // pivot → head
export const TRACKS = [4.3, 3.85, 3.4, 2.95, 2.5, 2.05]; // one track per project, outermost first
const WELL = 4.92;                                      // radius of the platter well
export const Y = { pcb: -1.32, floor: -1.15, cavity: -0.55, rim: 1.15, platter: 0.15, platter2: -0.25, arm: 0.3 };

// where each part sits when the drive is taken apart, along the drive's own up axis
export const EXPLODE = { pcb: -2.9, base: 0, platter: 2.5, hub: 3.3, arm: 4.5, magnet: 5.9, lid: 7.9, screws: 9.0 };

// lid screw positions on the rim of the base
const LID_SCREWS = [[-4.72, -6.95], [4.72, -6.95], [-4.72, 6.98], [4.84, 7.04], [-4.84, 1.7], [4.86, 1.2]];
// threaded mounting holes along each side, as on any 3.5-inch drive
const SIDE_HOLES = [-4.5, -0.34, 5.66];

/* ------------------------------------------------------------------ small helpers */
function rng(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const F = (wght, px) => `${wght} ${px}px "Archivo Variable", "Archivo", ui-sans-serif, system-ui, sans-serif`;

/* ------------------------------------------------------------------ textures */
function canvasTexture(w, h, draw, { srgb = true, repeat = false } = {}) {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  draw(cv.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.userData.canvas = cv;
  t.userData.draw = draw;
  return t;
}
// map a texture once across a shape whose planar uvs run from (x0, y0) to (x1, y1)
function spanUV(t, x0, y0, x1, y1) {
  t.repeat.set(1 / (x1 - x0), 1 / (y1 - y0));
  t.offset.set(-x0 / (x1 - x0), -y0 / (y1 - y0));
  return t;
}

// e-coat and bead-blasted metal: fine noise used as a roughness map
function grain(lo = 150, hi = 220) {
  return canvasTexture(256, 256, (c, w, h) => {
    const img = c.createImageData(w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = lo + Math.random() * (hi - lo);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    c.putImageData(img, 0, 0);
  }, { srgb: false, repeat: true });
}

// a near-perfect mirror with a few faint smudges, so you can see it turn
function platterRoughness() {
  return canvasTexture(512, 64, (c, w, h) => {
    c.fillStyle = "rgb(10,10,10)"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 7; i++) {
      const x = Math.random() * w, y = Math.random() * h, len = 30 + Math.random() * 90;
      const g = c.createLinearGradient(x, 0, x + len, 0);
      const a = 0.04 + Math.random() * 0.05;
      g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, `rgba(255,255,255,${a})`); g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g; c.fillRect(x, y, len, 2 + Math.random() * 5);
    }
  }, { srgb: false, repeat: true });
}

// amber polyimide with copper traces showing through
function kaptonTexture() {
  return canvasTexture(512, 64, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#d99a3a"); g.addColorStop(1, "#b9761f");
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 10; i++) {
      c.fillStyle = "rgba(124,62,16,.7)"; c.fillRect(0, 7 + i * 5.2, w, 2);
      c.fillStyle = "rgba(255,214,150,.25)"; c.fillRect(0, 6 + i * 5.2, w, 1);
    }
  });
}

// the head of a Torx screw: a six-lobed recess in a bright steel pan head
function torxTexture() {
  return canvasTexture(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(w * 0.38, h * 0.34, 4, w / 2, h / 2, w / 2);
    g.addColorStop(0, "#f2f4f6"); g.addColorStop(0.7, "#b8bdc3"); g.addColorStop(1, "#7d838a");
    c.fillStyle = g; c.beginPath(); c.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2); c.fill();
    const lobes = (r0, amp) => {
      c.beginPath();
      for (let i = 0; i <= 96; i++) {
        const a = (i / 96) * Math.PI * 2, r = r0 + amp * Math.cos(a * 6);
        const x = w / 2 + Math.cos(a) * r, y = h / 2 + Math.sin(a) * r;
        if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
    };
    c.fillStyle = "#5d636a"; lobes(27, 7); c.fill();          // the recess wall catching light
    c.fillStyle = "#16181a"; lobes(23, 6); c.fill();          // and its dark floor
  });
}

// a chip's package: black epoxy with faint laser-etched markings
function chipTexture(lines, dot = true) {
  return canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = "#1b1c1e"; c.fillRect(0, 0, w, h);
    c.fillStyle = "rgba(200,204,208,.5)";
    lines.forEach((t, i) => { c.font = F(600, 30); c.fillText(t, 26, 92 + i * 44); });
    if (dot) { c.beginPath(); c.arc(30, 30, 9, 0, Math.PI * 2); c.fillStyle = "rgba(255,255,255,.18)"; c.fill(); }
  });
}

// the controller board: dark green solder mask, copper pours, traces, vias,
// silkscreen outlines and reference marks, gold test pads
function pcbTexture() {
  const r = rng(7);
  return canvasTexture(1024, 944, (c, w, h) => {
    c.fillStyle = "#123a2c"; c.fillRect(0, 0, w, h);
    // copper pours under the mask
    c.fillStyle = "rgba(48,104,76,.45)";
    [[40, 40, 300, 380], [600, 520, 380, 380], [380, 80, 220, 160]].forEach(([x, y, a, b]) => c.fillRect(x, y, a, b));
    // traces: runs with 45-degree turns
    c.lineCap = "round"; c.lineJoin = "round";
    for (let i = 0; i < 70; i++) {
      c.strokeStyle = `rgba(70,140,104,${0.45 + r() * 0.3})`; c.lineWidth = r() > 0.8 ? 5 : 2.5;
      let x = r() * w, y = r() * h;
      c.beginPath(); c.moveTo(x, y);
      for (let s = 0; s < 3; s++) {
        const len = 30 + r() * 140, dir = Math.floor(r() * 8) * (Math.PI / 4);
        x += Math.cos(dir) * len; y += Math.sin(dir) * len;
        c.lineTo(x, y);
      }
      c.stroke();
      // a via at the end
      c.fillStyle = "#b99a4e"; c.beginPath(); c.arc(x, y, 5, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#0d211a"; c.beginPath(); c.arc(x, y, 2.2, 0, Math.PI * 2); c.fill();
    }
    // silkscreen: component outlines and reference marks
    c.strokeStyle = "rgba(236,240,232,.75)"; c.lineWidth = 2; c.fillStyle = "rgba(236,240,232,.8)"; c.font = F(600, 18);
    for (let i = 0; i < 46; i++) {
      const x = r() * (w - 80) + 20, y = r() * (h - 60) + 20, a = 18 + r() * 40, b = 10 + r() * 22;
      c.strokeRect(x, y, a, b);
      c.fillText(`${["R", "C", "U", "L", "Q", "D"][Math.floor(r() * 6)]}${Math.floor(r() * 400)}`, x, y - 5);
    }
    // gold test pads in a row, and mounting holes with plated rings
    for (let i = 0; i < 14; i++) { c.fillStyle = "#d1ad57"; c.beginPath(); c.arc(90 + i * 34, h - 64, 9, 0, Math.PI * 2); c.fill(); }
    [[40, 40], [w - 40, 40], [40, h - 30], [w - 40, h - 30]].forEach(([x, y]) => {
      c.fillStyle = "#d1ad57"; c.beginPath(); c.arc(x, y, 22, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#08130f"; c.beginPath(); c.arc(x, y, 12, 0, Math.PI * 2); c.fill();
    });
    // a white serial sticker
    c.fillStyle = "#eef0ee"; c.fillRect(640, 120, 300, 110);
    c.fillStyle = "#1b1c1e";
    let x = 656;
    for (let i = 0; i < 46; i++) { const u = 1 + Math.floor(r() * 3); if (i % 2 === 0) c.fillRect(x, 134, u * 2.6, 56); x += u * 2.6; }
    c.font = F(600, 16); c.fillText("2026 0412 DS", 656, 214);
  });
}

// a 1D barcode drawn from a string, in the style of Code 128
function barcode(c, text, x, y, wMax, hgt) {
  const units = [];
  [...text].forEach((ch) => { const n = ch.charCodeAt(0); units.push(1 + (n % 3), 1 + ((n >> 2) % 3), 1 + ((n >> 4) % 3), 1 + ((n >> 1) % 2)); });
  units.unshift(2, 1, 1, 2); units.push(2, 3, 1, 1, 2);
  const total = units.reduce((a, b) => a + b, 0), u = wMax / total;
  let px = x;
  units.forEach((n, i) => { if (i % 2 === 0) c.fillRect(px, y, n * u, hgt); px += n * u; });
}
// a 2D data matrix: solid L finder, dotted timing edges, a hashed interior
function matrix(c, text, x, y, size, n = 18) {
  const m = size / n;
  let hsh = 2166136261;
  for (const ch of text) { hsh ^= ch.charCodeAt(0); hsh = Math.imul(hsh, 16777619); }
  const r = rng(hsh);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const on = i === 0 || j === n - 1 || (j === 0 && i % 2 === 0) || (i === n - 1 && j % 2 === 1) || (i > 0 && j < n - 1 && i < n - 1 && j > 0 && r() > 0.52);
    if (on) c.fillRect(x + i * m, y + j * m, m + 0.4, m + 0.4);
  }
}
function wrap(c, text, x, y, max, lh) {
  let line = "";
  for (const word of text.split(" ")) {
    const test = line ? `${line} ${word}` : word;
    if (c.measureText(test).width > max && line) { c.fillText(line, x, y); line = word; y += lh; }
    else line = test;
  }
  if (line) c.fillText(line, x, y);
  return y;
}
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }

// the label on the lid: laid out like a drive's, printed with the site's own words
export function labelTexture(lines) {
  return canvasTexture(1024, 1180, (c, w, h) => {
    const ink = "#15181b", soft = "#4b5158", green = "#2b5a43", stock = "#f3f3ef";
    c.fillStyle = stock; c.fillRect(0, 0, w, h);
    const sheen = c.createLinearGradient(0, 0, w, h);
    sheen.addColorStop(0, "rgba(255,255,255,.4)"); sheen.addColorStop(0.55, "rgba(255,255,255,0)"); sheen.addColorStop(1, "rgba(0,0,0,.05)");
    c.fillStyle = sheen; c.fillRect(0, 0, w, h);
    c.textBaseline = "alphabetic";
    const M = 58;
    // header: the mark, the name and the line it belongs to
    c.fillStyle = green; rr(c, M, 56, 156, 156, 18); c.fill();
    c.fillStyle = stock; c.font = F(800, 92); c.fillText("ds", M + 22, 170);
    c.fillStyle = ink; c.font = F(800, 96); c.letterSpacing = "1px"; c.fillText(lines.name, M + 190, 140); c.letterSpacing = "0px";
    c.fillStyle = soft; c.font = F(560, 40); c.fillText(lines.role, M + 194, 196);
    c.fillStyle = ink; c.fillRect(M, 250, w - M * 2, 6);
    // where a drive states its capacity, the lede
    c.font = F(760, 52); c.fillText(lines.lede, M, 330);
    c.fillStyle = soft; c.font = F(480, 32);
    wrap(c, lines.sub, M, 384, w - M * 2, 42);
    // a ruled grid of codes, as on every drive label
    const g0 = 448, g1 = 664, g2 = 880;
    c.strokeStyle = "rgba(21,24,27,.55)"; c.lineWidth = 2;
    c.strokeRect(M, g0, w - M * 2, g2 - g0);
    c.beginPath(); c.moveTo(M, g1); c.lineTo(w - M - 250, g1); c.moveTo(w - M - 250, g0); c.lineTo(w - M - 250, g2); c.stroke();
    c.fillStyle = soft; c.font = F(600, 26);
    c.fillText("GitHub", M + 22, g0 + 40); c.fillText("Email", M + 22, g1 + 40);
    c.fillStyle = ink;
    barcode(c, lines.handle, M + 22, g0 + 56, 560, 98);
    barcode(c, lines.mail, M + 22, g1 + 56, 560, 98);
    c.font = F(560, 28);
    c.fillText(lines.handle, M + 22, g0 + 192);
    c.fillText(lines.mail, M + 22, g1 + 192);
    matrix(c, lines.handle + lines.mail, w - M - 214, g0 + 30, 178);
    c.fillStyle = soft; c.font = F(560, 22);
    c.fillText(lines.handle, w - M - 214, g0 + 240);
    // symbols, then the fine print
    const iy = 912;
    c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = 5;
    c.beginPath(); c.arc(M + 40, iy + 40, 34, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(M + 40, iy + 40, 9, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(M + 132, iy + 76); c.lineTo(M + 172, iy + 6); c.lineTo(M + 212, iy + 76); c.closePath(); c.stroke();
    c.font = F(800, 46); c.fillText("!", M + 164, iy + 68);
    // a glass: handle with care
    c.beginPath(); c.moveTo(M + 250, iy + 4); c.lineTo(M + 300, iy + 4); c.quadraticCurveTo(M + 300, iy + 50, M + 275, iy + 52); c.quadraticCurveTo(M + 250, iy + 50, M + 250, iy + 4); c.stroke();
    c.beginPath(); c.moveTo(M + 275, iy + 52); c.lineTo(M + 275, iy + 78); c.moveTo(M + 258, iy + 80); c.lineTo(M + 292, iy + 80); c.stroke();
    c.fillStyle = soft; c.font = F(520, 25);
    c.fillText("Handle with care. Electrostatic sensitive device.", M + 340, iy + 26);
    c.fillText("Do not cover the breather hole.", M + 340, iy + 60);
    c.fillText("Opening the drive voids the warranty.", M + 340, iy + 94);
    c.fillStyle = green; c.fillRect(0, h - 44, w, 44);
  });
}

// "do not cover this hole", printed on the bare lid by the breather
function breatherDecal() {
  return canvasTexture(512, 96, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = "rgba(24,26,28,.82)"; c.font = F(700, 38);
    c.fillText("Do not cover this hole", 8, 62);
  });
}
// a small round warranty seal over one of the lid screws
function sealTexture() {
  return canvasTexture(256, 256, (c, w, h) => {
    const g = c.createRadialGradient(w * 0.4, h * 0.35, 10, w / 2, h / 2, w / 2);
    g.addColorStop(0, "#f4f5f6"); g.addColorStop(1, "#aeb3b8");
    c.fillStyle = g; c.beginPath(); c.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#2a2d30"; c.font = F(700, 26); c.textAlign = "center";
    c.fillText("Warranty", w / 2, h / 2 - 8); c.fillText("void if", w / 2, h / 2 + 24); c.fillText("removed", w / 2, h / 2 + 56);
  });
}
// the code pressed into the magnet plate, as a roughness map
function stampedCode(text) {
  return canvasTexture(512, 256, (c, w, h) => {
    c.fillStyle = "rgb(26,26,26)"; c.fillRect(0, 0, w, h);
    c.fillStyle = "rgb(120,120,120)"; c.font = F(700, 64); c.textAlign = "center";
    c.fillText(text, w / 2, h / 2 + 22);
  }, { srgb: false });
}

/* ------------------------------------------------------------------ geometry helpers */
// shapes are drawn in the drive's x/z plane; extrusion goes up the y axis
const pt = (x, z) => new THREE.Vector2(x, -z);
function roundRect(path, x0, z0, x1, z1, r) {
  path.moveTo(x0 + r, -z0);
  path.lineTo(x1 - r, -z0); path.quadraticCurveTo(x1, -z0, x1, -z0 - r);
  path.lineTo(x1, -z1 + r); path.quadraticCurveTo(x1, -z1, x1 - r, -z1);
  path.lineTo(x0 + r, -z1); path.quadraticCurveTo(x0, -z1, x0, -z1 + r);
  path.lineTo(x0, -z0 - r); path.quadraticCurveTo(x0, -z0, x0 + r, -z0);
  return path;
}
function circle(path, x, z, r, ccw = false) { path.absarc(x, -z, r, 0, Math.PI * 2, ccw); return path; }
function extrude(shape, y0, depth, bevel = 0, curveSegments = 12) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, depth - bevel * 2), curveSegments,
    bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0 + bevel, 0);
  return g;
}
function lathe(points, segments = 128) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}
function mesh(geo, mat, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast; m.receiveShadow = receive;
  return m;
}
// a flat disc or ring lying face up
function flat(r0, r1, mat, x, y, z, seg = 32) {
  const g = r0 > 0 ? new THREE.RingGeometry(r0, r1, seg) : new THREE.CircleGeometry(r1, seg);
  g.rotateX(-Math.PI / 2);
  const m = mesh(g, mat, { cast: false });
  m.position.set(x, y, z);
  return m;
}
// a thin strip standing on edge between two points in the x/z plane
function rail(a, b, y, h, t, mat) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const m = mesh(new THREE.BoxGeometry(len, h, t), mat);
  m.position.set((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2);
  m.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
  return m;
}

/* ------------------------------------------------------------------ actuator geometry
   the arm angle (in the x/z plane, from +x towards +z) that puts the head on radius r */
const D = Math.hypot(PLATTER.x - PIVOT.x, PLATTER.z - PIVOT.z);
const TO_CENTRE = Math.atan2(PLATTER.z - PIVOT.z, PLATTER.x - PIVOT.x);
export function armAngleFor(r) {
  const cos = (D * D + ARM * ARM - r * r) / (2 * D * ARM);
  return TO_CENTRE - Math.acos(Math.min(1, Math.max(-1, cos)));
}
export const PARK_R = 4.9;

/* ------------------------------------------------------------------ the drive */
export function buildDrive({ label }) {
  const group = new THREE.Group();
  const parts = {};
  const part = (name) => { const g = new THREE.Group(); g.name = name; group.add(g); parts[name] = g; return g; };

  /* ---------------- materials, after the photographs */
  const ecoat = new THREE.MeshPhysicalMaterial({ color: 0x1b1d20, metalness: 0.15, roughness: 0.5, roughnessMap: grain(170, 230), clearcoat: 0.25, clearcoatRoughness: 0.5 });
  ecoat.roughnessMap.repeat.set(3, 3);
  const ecoatDeep = new THREE.MeshPhysicalMaterial({ color: 0x121315, metalness: 0.1, roughness: 0.6 });
  const machined = new THREE.MeshPhysicalMaterial({ color: 0xaeb3b8, metalness: 1, roughness: 0.34, anisotropy: 0.6, anisotropyRotation: Math.PI / 2 });
  const lidSteel = new THREE.MeshPhysicalMaterial({ color: 0xc9ccd0, metalness: 1, roughness: 0.3, roughnessMap: grain(190, 240), anisotropy: 0.35 });
  lidSteel.roughnessMap.repeat.set(6, 6);
  const foil = new THREE.MeshPhysicalMaterial({ color: 0xa9adb2, metalness: 0.9, roughness: 0.42, roughnessMap: grain(140, 255) });
  const mirror = new THREE.MeshPhysicalMaterial({ color: 0xe9ebee, metalness: 1, roughness: 1, roughnessMap: platterRoughness() });
  const polished = new THREE.MeshPhysicalMaterial({ color: 0xdcdfe2, metalness: 1, roughness: 0.14, anisotropy: 0.7, anisotropyRotation: Math.PI / 2 });
  const stamped = new THREE.MeshPhysicalMaterial({ color: 0xcfd2d5, metalness: 1, roughness: 0.24 });
  const stainless = new THREE.MeshPhysicalMaterial({ color: 0xd6d9dc, metalness: 1, roughness: 0.18 });
  const armAlu = new THREE.MeshPhysicalMaterial({ color: 0xbfc3c7, metalness: 1, roughness: 0.3, anisotropy: 0.4 });
  const screwHead = new THREE.MeshPhysicalMaterial({ map: torxTexture(), metalness: 0.95, roughness: 0.3 });
  const screwSide = new THREE.MeshPhysicalMaterial({ color: 0xb4b9be, metalness: 1, roughness: 0.28 });
  const copper = new THREE.MeshPhysicalMaterial({ color: 0xc27a45, metalness: 1, roughness: 0.34 });
  const traceMat = new THREE.MeshPhysicalMaterial({ color: 0xc98e45, metalness: 0.8, roughness: 0.35 });
  const magnetMat = new THREE.MeshPhysicalMaterial({ color: 0x3a3c40, metalness: 0.6, roughness: 0.45 });
  const blackPlastic = new THREE.MeshPhysicalMaterial({ color: 0x17181a, metalness: 0, roughness: 0.5 });
  const whitePlastic = new THREE.MeshPhysicalMaterial({ color: 0xecebe7, metalness: 0, roughness: 0.42 });
  const tanPlastic = new THREE.MeshPhysicalMaterial({ color: 0xc89a66, metalness: 0, roughness: 0.48, clearcoat: 0.2 });
  const felt = new THREE.MeshPhysicalMaterial({ color: 0xf3f1ec, metalness: 0, roughness: 0.96 });
  const rubber = new THREE.MeshPhysicalMaterial({ color: 0x0e0f10, metalness: 0, roughness: 0.85 });
  const kapton = new THREE.MeshPhysicalMaterial({ map: kaptonTexture(), metalness: 0.15, roughness: 0.3, side: THREE.DoubleSide, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  const gold = new THREE.MeshPhysicalMaterial({ color: 0xdcb257, metalness: 1, roughness: 0.22 });
  const hole = new THREE.MeshBasicMaterial({ color: 0x07080a });
  // printed and stuck-on things: drawn over the steel they sit on, never through it
  const ONTOP = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 };
  const holeOnTop = new THREE.MeshBasicMaterial({ color: 0x07080a, ...ONTOP });
  const machinedOnTop = machined.clone(); Object.assign(machinedOnTop, ONTOP);
  const slotDark = new THREE.MeshPhysicalMaterial({ color: 0x0c0c0d, roughness: 0.9 });

  // a Torx screw: a pan head with a chamfered edge and the recess on top
  const capGeo = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
  function screw(r, h = 0.08) {
    const s = new THREE.Group();
    s.add(mesh(lathe([[0, 0], [r, 0], [r, h * 0.55], [r * 0.86, h], [0, h]], 32), screwSide));
    const cap = mesh(capGeo, screwHead, { cast: false });
    cap.scale.setScalar(r * 0.86); cap.position.y = h + 0.001;
    s.add(cap);
    return s;
  }

  /* ---------------- base: black e-coated casting */
  const base = part("base");
  const bayL = -1.3, bayR = 4.62, bayBack = 6.75;
  {
    const outer = roundRect(new THREE.Shape(), -W / 2, -L / 2, W / 2, L / 2, 0.42);
    base.add(mesh(extrude(outer, Y.floor, Y.cavity - Y.floor + 0.02, 0.05), ecoat));

    // the walls around the platter well and the actuator bay
    const wall = roundRect(new THREE.Shape(), -W / 2, -L / 2, W / 2, L / 2, 0.42);
    const zA = PLATTER.z + Math.sqrt(WELL * WELL - (bayR - PLATTER.x) ** 2);
    const zB = PLATTER.z + Math.sqrt(WELL * WELL - (bayL - PLATTER.x) ** 2);
    const aA = Math.atan2(zA - PLATTER.z, bayR - PLATTER.x);
    const aB = Math.atan2(zB - PLATTER.z, bayL - PLATTER.x) - Math.PI * 2;
    const cavity = new THREE.Path();
    const pts = [];
    for (let i = 0; i <= 96; i++) {
      const a = aA + (aB - aA) * (i / 96);
      pts.push(pt(PLATTER.x + Math.cos(a) * WELL, PLATTER.z + Math.sin(a) * WELL));
    }
    pts.push(pt(bayL, bayBack - 0.3), pt(bayL + 0.3, bayBack), pt(bayR - 0.3, bayBack), pt(bayR, bayBack - 0.3));
    cavity.setFromPoints(pts);
    wall.holes.push(cavity);
    base.add(mesh(extrude(wall, Y.cavity, Y.rim - Y.cavity, 0.05, 24), ecoat));

    // threaded holes for the lid screws, each in a bright machined seat
    LID_SCREWS.forEach(([x, z]) => {
      base.add(flat(0.12, 0.22, machined, x, Y.rim + 0.003, z, 28));
      base.add(flat(0, 0.12, hole, x, Y.rim + 0.004, z, 20));
    });
    // mounting holes in the sides, also machined bright
    SIDE_HOLES.forEach((z) => [-1, 1].forEach((side) => {
      const ring = mesh(new THREE.RingGeometry(0.15, 0.25, 28), machined, { cast: false });
      const dark = mesh(new THREE.CircleGeometry(0.15, 20), hole, { cast: false });
      [ring, dark].forEach((m, k) => {
        m.rotation.y = side * Math.PI / 2;
        m.position.set(side * (W / 2 + 0.003 + k * 0.001), Y.pcb + 0.64, z);
        base.add(m);
      });
    }));
    // the well floor, the spindle motor's stator and a boss for the pivot
    base.add(mesh(lathe([[WELL - 0.05, Y.cavity + 0.025], [1.4, Y.cavity + 0.025]], 96), ecoatDeep, { cast: false }));
    base.add(mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.32, 48).translate(PLATTER.x, Y.cavity + 0.16, PLATTER.z), ecoatDeep));
    base.add(mesh(new THREE.CylinderGeometry(0.78, 0.86, 0.22, 40).translate(PIVOT.x, Y.cavity + 0.11, PIVOT.z), ecoat));
    // stiffening ribs across the bay floor
    [[bayL + 0.4, 5.9, 2.3, 0.4], [3.6, 2.4, 0.16, 2.2]].forEach(([x, z, w, d]) => base.add(mesh(new THREE.BoxGeometry(w, 0.16, d).translate(x + w / 2, Y.cavity + 0.08, z), ecoat)));

    // the parking ramp: tan plastic at the platter's edge, its fingers reaching over both platters
    const parkA = armAngleFor(PARK_R);
    const hx = PIVOT.x + Math.cos(parkA) * ARM, hz = PIVOT.z + Math.sin(parkA) * ARM;
    const rampA = Math.atan2(hz - PLATTER.z, hx - PLATTER.x);
    const ramp = new THREE.Group();
    ramp.add(mesh(new RoundedBoxGeometry(0.62, 1.15, 0.7, 2, 0.05).translate(0.25, -0.12, 0), tanPlastic));
    [Y.platter + 0.12, Y.platter2 + 0.12, Y.platter - 0.1].forEach((y) => {
      const finger = mesh(new THREE.BoxGeometry(0.55, 0.05, 0.24), tanPlastic);
      finger.position.set(-0.22, y, 0.04);
      finger.rotation.z = -0.12;
      ramp.add(finger);
    });
    ramp.position.set(PLATTER.x + Math.cos(rampA) * 5.05, Y.platter, PLATTER.z + Math.sin(rampA) * 5.05);
    ramp.rotation.y = -rampA;
    base.add(ramp);

    // the recirculation filter: white felt in a black frame, set into the wall at the front left
    const fA0 = Math.PI * 1.08, fA1 = Math.PI * 1.32;
    const sector = (r0, r1, a0, a1) => {
      const s = new THREE.Shape(), n = 24;
      for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * (i / n); const p = pt(PLATTER.x + Math.cos(a) * r1, PLATTER.z + Math.sin(a) * r1); if (i === 0) s.moveTo(p.x, p.y); else s.lineTo(p.x, p.y); }
      for (let i = n; i >= 0; i--) { const a = a0 + (a1 - a0) * (i / n); const p = pt(PLATTER.x + Math.cos(a) * r0, PLATTER.z + Math.sin(a) * r0); s.lineTo(p.x, p.y); }
      return s;
    };
    base.add(mesh(extrude(sector(4.83, 5.05, fA0, fA1), Y.cavity, 1.3, 0.02, 4), blackPlastic));
    base.add(mesh(extrude(sector(4.8, 5.0, fA0 + 0.025, fA1 - 0.025), Y.cavity + 0.12, 1.06, 0.02, 4), felt));

    // the flex cable from the head stack to its bracket by the rear wall, standing on edge
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(PIVOT.x - 0.62, 0, PIVOT.z + 0.4),
      new THREE.Vector3(PIVOT.x - 1.3, 0, PIVOT.z + 1.25),
      new THREE.Vector3(PIVOT.x - 2.5, 0, PIVOT.z + 1.55),
      new THREE.Vector3(-0.55, 0, bayBack - 0.5),
    ]);
    const n = 48, posA = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const p = curve.getPoint(i / n);
      posA.push(p.x, Y.cavity + 0.14, p.z, p.x, Y.cavity + 0.66, p.z);
      uv.push(i / n, 0, i / n, 1);
      if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute("position", new THREE.Float32BufferAttribute(posA, 3));
    fg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    fg.setIndex(idx); fg.computeVertexNormals();
    base.add(mesh(fg, kapton));
    // its bracket: black plastic with a small barcode sticker, screwed down
    const bracket = new THREE.Group();
    bracket.add(mesh(new RoundedBoxGeometry(1.5, 0.75, 0.55, 2, 0.05), blackPlastic));
    const sticker = mesh(new THREE.PlaneGeometry(1.1, 0.28), new THREE.MeshPhysicalMaterial({ map: canvasTexture(256, 64, (c, w, h) => { c.fillStyle = "#f1f1ee"; c.fillRect(0, 0, w, h); c.fillStyle = "#1a1b1d"; barcode(c, "DS2026HSA", 10, 8, w - 20, h - 16); }), roughness: 0.5 }), { cast: false });
    sticker.rotation.x = -Math.PI / 2; sticker.position.set(-0.05, 0.38, 0);
    bracket.add(sticker);
    const bScrew = screw(0.13, 0.06); bScrew.position.set(0.55, 0.375, 0); bracket.add(bScrew);
    bracket.position.set(-0.75, Y.cavity + 0.4, bayBack - 0.35);
    base.add(bracket);
    // the latch that holds the arm when parked: white plastic by the magnet
    const latch = mesh(new RoundedBoxGeometry(0.28, 0.6, 0.5, 2, 0.06), whitePlastic);
    latch.position.set(PIVOT.x + 1.7, Y.cavity + 0.3, PIVOT.z - 1.0);
    base.add(latch);
  }

  /* ---------------- platters: two mirrors on the spindle with a spacer between */
  const platter = part("platter");
  {
    const R = PLATTER.r;
    [Y.platter, Y.platter2].forEach((yc) => {
      const y0 = yc - 0.064, y1 = yc + 0.064;
      platter.add(mesh(lathe([[R - 0.03, y1], [1.3, y1]], 360), mirror));
      platter.add(mesh(lathe([[1.3, y0], [R - 0.03, y0]], 180), mirror));
      platter.add(mesh(lathe([[R - 0.03, y0], [R, y0 + 0.03], [R, y1 - 0.03], [R - 0.03, y1]], 180), stainless));
    });
    platter.add(mesh(lathe([[1.32, Y.platter2 + 0.064], [1.36, Y.platter2 + 0.08], [1.36, Y.platter - 0.08], [1.32, Y.platter - 0.064]], 64), polished));
    platter.position.set(PLATTER.x, 0, PLATTER.z);
  }

  /* ---------------- hub: the stamped clamp, ringed with holes, and the spindle screw */
  const hub = part("hub");
  {
    const y = Y.platter + 0.064;
    // the hub top under the clamp
    hub.add(mesh(lathe([[0, y + 0.06], [1.12, y + 0.06], [1.16, y + 0.03], [1.16, y]], 64), ecoatDeep));
    const clamp = new THREE.Shape();
    circle(clamp, 0, 0, 1.45);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2, big = i % 2 === 0;
      const h = new THREE.Path();
      circle(h, Math.cos(a) * 0.98, Math.sin(a) * 0.98, big ? 0.135 : 0.085, true);
      clamp.holes.push(h);
    }
    const ch = new THREE.Path(); circle(ch, 0, 0, 0.2, true); clamp.holes.push(ch);
    hub.add(mesh(extrude(clamp, y + 0.06, 0.07, 0.02, 32), stamped));
    // the raised ring the clamp is pressed with
    hub.add(mesh(lathe([[0.2, y + 0.13], [0.4, y + 0.19], [0.62, y + 0.19], [0.74, y + 0.13]], 64), stamped));
    const s = screw(0.2, 0.07); s.position.y = y + 0.13; hub.add(s);
    hub.position.set(PLATTER.x, 0, PLATTER.z);
  }

  /* ---------------- head stack: pivot cartridge, stacked arms, load beams, sliders, coil */
  const arm = part("arm");
  const armPivot = new THREE.Group();          // rotates about the pivot
  arm.add(armPivot);
  arm.position.set(PIVOT.x, Y.arm, PIVOT.z);
  {
    // the E-block body around the bearing cartridge, and the cartridge's top
    armPivot.add(mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.12, 48).translate(0, -0.42, 0), armAlu));
    armPivot.add(mesh(lathe([[0.62, 0.14], [0.46, 0.14], [0.44, 0.17], [0.3, 0.17], [0.28, 0.2], [0, 0.2]], 48), polished));
    armPivot.add(flat(0.14, 0.22, machined, 0, 0.202, 0));
    const pv = screw(0.13, 0.05); pv.position.y = 0.2; armPivot.add(pv);

    // an arm plate with its lightening holes; local +x points to the head
    const armShape = (holes) => {
      const s = new THREE.Shape();
      s.moveTo(0.25, -0.6);
      s.lineTo(4.35, -0.21); s.quadraticCurveTo(4.62, 0, 4.35, 0.21);
      s.lineTo(0.25, 0.6); s.absarc(0, 0, 0.62, Math.PI * 0.36, -Math.PI * 0.36, false);
      if (holes) {
        const h0 = new THREE.Path(); h0.absarc(1.15, 0, 0.26, 0, Math.PI * 2, true);
        const h1 = new THREE.Path(); h1.moveTo(1.75, -0.3); h1.lineTo(3.2, -0.15); h1.lineTo(1.75, 0.22); h1.closePath();
        const h2 = new THREE.Path(); h2.moveTo(3.45, -0.12); h2.lineTo(4.0, -0.07); h2.lineTo(3.45, 0.08); h2.closePath();
        s.holes.push(h0, h1, h2);
      }
      return s;
    };
    const plateGeo = (holes) => {
      const g = new THREE.ExtrudeGeometry(armShape(holes), { depth: 0.06, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 16 });
      g.rotateX(-Math.PI / 2);
      return g;
    };
    // the load beam: stainless, tapering to the head, with two tooling holes
    const beam = new THREE.Shape();
    beam.moveTo(4.02, -0.2); beam.lineTo(6.05, -0.06); beam.quadraticCurveTo(6.2, 0, 6.05, 0.06); beam.lineTo(4.02, 0.2); beam.closePath();
    [[4.7, 0.05], [5.35, 0.035]].forEach(([x, r]) => { const h = new THREE.Path(); h.absarc(x, 0, r, 0, Math.PI * 2, true); beam.holes.push(h); });
    const beamGeo = new THREE.ExtrudeGeometry(beam, { depth: 0.012, bevelEnabled: false, curveSegments: 12 });
    beamGeo.rotateX(-Math.PI / 2);
    const plateA = plateGeo(true), plateB = plateGeo(false);
    const sliderMat = new THREE.MeshPhysicalMaterial({ color: 0x3b3029, metalness: 0.4, roughness: 0.3 });

    // three arms: above the top platter, between the two, and below the lower one
    [[0, true, 1], [-0.4, false, -1], [-0.8, false, -1]].forEach(([dy, top, face]) => {
      const level = new THREE.Group();
      level.position.y = dy;
      const plate = mesh(top ? plateA : plateB, armAlu);
      plate.position.y = -0.05;
      level.add(plate);
      const lb = mesh(beamGeo, stainless);
      lb.position.y = -0.075;
      level.add(lb);
      // the swaged base plate where the beam meets the arm
      level.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 24).translate(4.22, -0.04, 0), stainless));
      // the slider: a speck of ceramic at the very tip, flying on the platter
      const slider = mesh(new THREE.BoxGeometry(0.14, 0.04, 0.11), sliderMat);
      slider.position.set(ARM, -0.075 - face * 0.03, 0);
      level.add(slider);
      if (top) {
        // rails bent up along the beam's edges, and the lift tab that rides the ramp
        level.add(rail([4.35, -0.18], [5.85, -0.08], -0.045, 0.05, 0.012, stainless));
        level.add(rail([4.35, 0.18], [5.85, 0.08], -0.045, 0.05, 0.012, stainless));
        level.add(rail([6.05, 0], [6.38, 0], -0.06, 0.012, 0.05, stainless));
        // the traces from the head, along the beam and down the side of the arm
        level.add(rail([0.65, 0.5], [4.1, 0.25], 0.0, 0.012, 0.035, traceMat));
        level.add(rail([4.1, 0.25], [5.95, 0.07], -0.06, 0.012, 0.03, traceMat));
      }
      armPivot.add(level);
    });
    // the preamp on its strip of flex, on the side of the E-block
    const flexPad = mesh(new THREE.BoxGeometry(0.95, 0.85, 0.03), kapton);
    flexPad.position.set(-0.35, -0.42, 0.66); armPivot.add(flexPad);
    const pre = mesh(new THREE.BoxGeometry(0.42, 0.3, 0.05), new THREE.MeshPhysicalMaterial({ map: chipTexture(["P8", "2"], true), roughness: 0.45 }));
    pre.position.set(-0.3, -0.38, 0.69); armPivot.add(pre);

    // voice coil: a fan of copper windings behind the pivot, in its black overmold
    const coil = new THREE.Shape();
    coil.moveTo(-0.5, -0.5); coil.lineTo(-1.62, -0.82); coil.quadraticCurveTo(-1.78, 0, -1.62, 0.82); coil.lineTo(-0.5, 0.5); coil.closePath();
    const coilHole = new THREE.Path();
    coilHole.moveTo(-0.74, -0.3); coilHole.lineTo(-1.42, -0.52); coilHole.quadraticCurveTo(-1.52, 0, -1.42, 0.52); coilHole.lineTo(-0.74, 0.3); coilHole.closePath();
    coil.holes.push(coilHole);
    const coilG = new THREE.ExtrudeGeometry(coil, { depth: 0.24, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.03, bevelSegments: 3 });
    coilG.rotateX(-Math.PI / 2); coilG.translate(0, -0.17, 0);
    armPivot.add(mesh(coilG, copper));
    armPivot.add(mesh(new RoundedBoxGeometry(0.42, 0.3, 1.1, 2, 0.05).translate(-0.5, -0.05, 0), blackPlastic));
  }

  /* ---------------- the magnet assembly over the coil: a nickel top plate with its code */
  const magnet = part("magnet");
  {
    const a0 = 0.02, a1 = 1.36, r0 = 0.84, r1 = 2.1, cap = 0.26;
    const sh = new THREE.Shape();
    const P = (a, r) => pt(PIVOT.x + Math.cos(a) * r, PIVOT.z + Math.sin(a) * r);
    const n = 32;
    for (let i = 0; i <= n; i++) { const p = P(a0 + (a1 - a0) * (i / n), r1); if (i === 0) sh.moveTo(p.x, p.y); else sh.lineTo(p.x, p.y); }
    // a rounded end, then back along the inner edge
    const e1 = P(a1, (r0 + r1) / 2);
    sh.absarc(e1.x, e1.y, (r1 - r0) / 2, -a1, -a1 + Math.PI, false);
    for (let i = n; i >= 0; i--) { const p = P(a0 + (a1 - a0) * (i / n), r0); sh.lineTo(p.x, p.y); }
    // the mounting tab at the other end
    const e0 = P(a0, (r0 + r1) / 2);
    sh.absarc(e0.x, e0.y, (r1 - r0) / 2 + cap * 0.2, -a0 + Math.PI, -a0 + Math.PI * 2, false);
    const geo = extrude(sh, Y.arm + 0.21, 0.12, 0.035, 8);
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const code = spanUV(stampedCode("0712 DS"), bb.min.x, -bb.max.z, bb.max.x, -bb.min.z);
    const nickel = new THREE.MeshPhysicalMaterial({ color: 0xd9d8d4, metalness: 1, roughness: 1, roughnessMap: code, clearcoat: 0.4, clearcoatRoughness: 0.08 });
    magnet.add(mesh(geo, nickel));
    // the magnet itself under the plate, and the lower plate on the floor
    magnet.add(mesh(extrude(sh, Y.arm + 0.12, 0.09, 0.02, 8), magnetMat));
    magnet.add(mesh(extrude(sh, Y.cavity + 0.02, 0.12, 0.03, 8), nickel));
    // posts at each end, and the screw through the tab
    [[a0, r1 - 0.25], [a1, (r0 + r1) / 2]].forEach(([a, r]) => {
      magnet.add(mesh(new THREE.CylinderGeometry(0.13, 0.13, Y.arm + 0.12 - Y.cavity, 16).translate(PIVOT.x + Math.cos(a) * r, (Y.arm + 0.12 + Y.cavity) / 2, PIVOT.z + Math.sin(a) * r), ecoatDeep));
    });
    const tab = P(a0, (r0 + r1) / 2);
    const ms = screw(0.17, 0.07); ms.position.set(tab.x, Y.arm + 0.33, -tab.y); magnet.add(ms);
  }

  /* ---------------- lid: stamped stainless, the label, its seals and markings */
  const lid = part("lid");
  {
    const plate = roundRect(new THREE.Shape(), -W / 2, -L / 2, W / 2, L / 2, 0.42);
    LID_SCREWS.forEach(([x, z]) => { const h = new THREE.Path(); circle(h, x, z, 0.24, true); plate.holes.push(h); });
    lid.add(mesh(extrude(plate, Y.rim, 0.08, 0.025, 16), lidSteel));
    // the pressed panel that stiffens the lid
    const panel = roundRect(new THREE.Shape(), -W / 2 + 0.6, -L / 2 + 0.65, W / 2 - 0.6, L / 2 - 0.65, 0.7);
    lid.add(mesh(extrude(panel, Y.rim + 0.08, 0.035, 0.018, 16), lidSteel));
    // the screw seats are pressed down into the casting
    LID_SCREWS.forEach(([x, z]) => lid.add(flat(0, 0.25, lidSteel, x, Y.rim + 0.035, z, 28)));
    // the pivot screw in its own pressed dimple
    lid.add(mesh(new THREE.TorusGeometry(0.42, 0.03, 8, 40).rotateX(Math.PI / 2).translate(PIVOT.x, Y.rim + 0.115, PIVOT.z), lidSteel));
    const pv = screw(0.2, 0.06); pv.position.set(PIVOT.x, Y.rim + 0.115, PIVOT.z); lid.add(pv);

    const tex = labelTexture(label);
    const labelMat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.5, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.35, ...ONTOP });
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 8.3), labelMat);
    lab.rotation.x = -Math.PI / 2;
    lab.position.set(0, Y.rim + 0.128, -2.05);
    lab.receiveShadow = true;
    lid.add(lab);
    lid.userData.label = tex;

    // the breather hole and its warning, on the bare steel
    lid.add(flat(0, 0.07, holeOnTop, -3.55, Y.rim + 0.13, 4.55, 16));
    lid.add(flat(0.07, 0.13, machinedOnTop, -3.55, Y.rim + 0.129, 4.55, 20));
    const decal = mesh(new THREE.PlaneGeometry(2.7, 0.5), new THREE.MeshBasicMaterial({ map: breatherDecal(), transparent: true, depthWrite: false, ...ONTOP }), { cast: false });
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(-1.98, Y.rim + 0.13, 4.6);
    lid.add(decal);
    // the warranty seal over the screw that hides under it
    const seal = mesh(new THREE.CircleGeometry(0.36, 40), new THREE.MeshPhysicalMaterial({ map: sealTexture(), metalness: 0.6, roughness: 0.35, ...ONTOP }), { cast: false });
    seal.rotation.x = -Math.PI / 2;
    seal.position.set(0.4, Y.rim + 0.13, 6.1);
    lid.add(seal);

    // foil tape sealing the seam between lid and casting, all the way round
    const tapeOuter = roundRect(new THREE.Shape(), -W / 2 - 0.012, -L / 2 - 0.012, W / 2 + 0.012, L / 2 + 0.012, 0.432);
    const tapeInner = roundRect(new THREE.Path(), -W / 2 + 0.004, -L / 2 + 0.004, W / 2 - 0.004, L / 2 - 0.004, 0.416);
    tapeOuter.holes.push(tapeInner);
    lid.add(mesh(extrude(tapeOuter, Y.rim - 0.2, 0.3, 0, 16), foil));
    // and the gasket under the lid, seen only when it comes off
    const gOuter = roundRect(new THREE.Shape(), -W / 2 + 0.12, -L / 2 + 0.12, W / 2 - 0.12, L / 2 - 0.12, 0.36);
    gOuter.holes.push(roundRect(new THREE.Path(), -W / 2 + 0.3, -L / 2 + 0.3, W / 2 - 0.3, L / 2 - 0.3, 0.24));
    lid.add(mesh(extrude(gOuter, Y.rim - 0.035, 0.035, 0, 12), rubber, { cast: false }));
  }

  /* ---------------- lid screws, one group each so they can unscrew */
  const screws = part("screws");
  const lidScrews = [];
  LID_SCREWS.forEach(([x, z]) => {
    const s = screw(0.2, 0.08);
    s.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 12).translate(0, -0.25, 0), screwSide));
    s.position.set(x, Y.rim + 0.035, z);
    s.rotation.y = Math.random() * Math.PI;
    s.userData.rest = s.position.clone();
    s.userData.spin = s.rotation.y;
    screws.add(s);
    lidScrews.push(s);
  });

  /* ---------------- the controller board and the SATA connectors at the back */
  const pcb = part("pcb");
  const port = new THREE.Vector3();
  let led;
  {
    const bx0 = -W / 2 + 0.25, bx1 = W / 2 - 0.25, bz0 = -1.6, bz1 = L / 2 - 0.05;
    const board = roundRect(new THREE.Shape(), bx0, bz0, bx1, bz1, 0.25);
    // a cut-out around the spindle motor's underside
    const cut = new THREE.Path(); circle(cut, PLATTER.x, PLATTER.z, 1.5, true);
    board.holes.push(cut);
    const pcbTex = spanUV(pcbTexture(), bx0, -bz1, bx1, -bz0);
    const pcbMat = new THREE.MeshPhysicalMaterial({ map: pcbTex, metalness: 0.1, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 });
    pcb.add(mesh(extrude(board, Y.pcb, 0.12, 0.01, 24), pcbMat));
    const top = Y.pcb + 0.12;
    // the chips, on the side that faces the casting
    const chip = (w, d, h, x, z, marks) => {
      const m = mesh(new RoundedBoxGeometry(w, h, d, 1, 0.015), [blackPlastic, blackPlastic, new THREE.MeshPhysicalMaterial({ map: chipTexture(marks), roughness: 0.5 }), blackPlastic, blackPlastic, blackPlastic]);
      m.position.set(x, top + h / 2, z);
      pcb.add(m);
      return m;
    };
    chip(1.5, 1.5, 0.12, -1.7, 2.5, ["DS 7200", "S0C-26", "2612 GOA"]);       // the controller
    chip(1.25, 0.62, 0.1, 0.6, 2.2, ["8M16", "D-26"]);                         // cache memory
    chip(1.0, 1.0, 0.1, 2.5, 4.0, ["SPM-3", "4410"]);                          // motor driver
    chip(0.5, 0.42, 0.08, -0.2, 4.4, ["F25"]);                                 // firmware flash
    chip(0.7, 0.5, 0.1, -3.4, 5.4, ["Q7"]);                                    // regulators
    chip(0.7, 0.5, 0.1, -3.4, 4.5, ["Q8"]);
    // inductors: grey blocks by the regulators
    [[-2.4, 5.6], [-2.4, 4.6]].forEach(([x, z]) => pcb.add(mesh(new RoundedBoxGeometry(0.62, 0.26, 0.62, 2, 0.06).translate(x, top + 0.13, z), magnetMat)));
    // a crowd of passives around them
    const r = rng(11);
    const caps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.05, 0.055), new THREE.MeshPhysicalMaterial({ color: 0xa88a62, roughness: 0.5 }), 90);
    const res = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.035, 0.05), new THREE.MeshPhysicalMaterial({ color: 0x1d1e20, roughness: 0.45 }), 70);
    const tmp = new THREE.Object3D();
    [[caps, 90], [res, 70]].forEach(([im, count]) => {
      for (let i = 0; i < count; i++) {
        const cx = [-1.7, 0.6, 2.5, -3.0, 0.0][i % 5], cz = [2.5, 2.2, 4.0, 5.0, 5.6][i % 5];
        tmp.position.set(cx + (r() - 0.5) * 2.6, top + 0.03, cz + (r() - 0.5) * 2.2);
        tmp.rotation.y = r() > 0.5 ? 0 : Math.PI / 2;
        tmp.updateMatrix();
        im.setMatrixAt(i, tmp.matrix);
      }
      im.castShadow = false; im.receiveShadow = true;
      pcb.add(im);
    });

    // the connectors hang below the board at the back: SATA data (7 contacts)
    // and power (15), each in its own L-keyed shell, then the jumper pins
    const shell = (w, x) => {
      const g = new THREE.Group();
      g.add(mesh(new THREE.BoxGeometry(w, 0.56, 0.75), blackPlastic));
      const slot = mesh(new THREE.BoxGeometry(w - 0.16, 0.34, 0.06), slotDark);
      slot.position.set(0, 0.02, 0.36); g.add(slot);
      const tongue = mesh(new THREE.BoxGeometry(w - 0.3, 0.08, 0.55), blackPlastic);
      tongue.position.set(0, -0.05, 0.12); g.add(tongue);
      const contacts = mesh(new THREE.BoxGeometry(w - 0.4, 0.012, 0.42), gold);
      contacts.position.set(0, -0.004, 0.16); g.add(contacts);
      // the L key at one end
      const key = mesh(new THREE.BoxGeometry(0.1, 0.2, 0.06), slotDark);
      key.position.set(-w / 2 + 0.14, -0.12, 0.36); g.add(key);
      g.position.set(x, 0, 0);
      return g;
    };
    const conn = new THREE.Group();
    conn.add(shell(1.1, -1.95), shell(2.3, 0.0));
    // jumper block: two rows of gold pins in a black base
    const jb = mesh(new THREE.BoxGeometry(0.85, 0.2, 0.42), blackPlastic);
    jb.position.set(1.85, -0.12, 0.05); conn.add(jb);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      const pin = mesh(new THREE.BoxGeometry(0.05, 0.05, 0.36), gold);
      pin.position.set(1.55 + i * 0.2, -0.06 + j * 0.0 - 0.08 + j * 0.16, 0.25); conn.add(pin);
    }
    conn.position.set(-0.7, Y.pcb - 0.3, L / 2 - 0.22);
    pcb.add(conn);
    port.set(-0.7 - 1.95, Y.pcb - 0.3 + 0.02, L / 2 + 0.2);
    led = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.1), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x8dffb0, emissiveIntensity: 0 }));
    led.position.set(3.3, Y.pcb - 0.04, L / 2 - 0.3);
    pcb.add(led);
  }

  /* ---------------- the cable that plugs into the data port (contact section): a red SATA lead */
  const cable = part("cable");
  {
    const red = new THREE.MeshPhysicalMaterial({ color: 0xb3352c, roughness: 0.45, metalness: 0, clearcoat: 0.25 });
    const plug = mesh(new RoundedBoxGeometry(1.25, 0.5, 1.1, 2, 0.06), red);
    plug.position.set(0, 0, 0.55);
    const grip = mesh(new RoundedBoxGeometry(1.32, 0.56, 0.32, 2, 0.08), red);
    grip.position.set(0, 0, 1.0);
    // a flat ribbon that leaves the plug and droops away under its own weight
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 1.1), new THREE.Vector3(0, -0.05, 2.6), new THREE.Vector3(0, -0.9, 4.6),
      new THREE.Vector3(0, -3.2, 6.2), new THREE.Vector3(0, -7.5, 7.1), new THREE.Vector3(0, -14, 7.4),
    ]);
    const n = 80, pos = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const p = path.getPoint(i / n);
      pos.push(-0.42, p.y, p.z, 0.42, p.y, p.z);
      if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    rg.setIndex(idx); rg.computeVertexNormals();
    const ribbon = mesh(rg, new THREE.MeshPhysicalMaterial({ color: 0xb3352c, roughness: 0.5, side: THREE.DoubleSide }));
    cable.add(plug, grip, ribbon);
    cable.userData.port = port;
  }

  /* ---------------- the tracks, one per project, drawn as hairlines just above the platter (they don't spin) */
  const trackRings = new THREE.Group();
  trackRings.position.set(PLATTER.x, Y.platter + 0.075, PLATTER.z);
  group.add(trackRings);
  const ringMats = TRACKS.map((r) => {
    const mat = new THREE.MeshBasicMaterial({ color: 0xf7f4e6, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.014, r + 0.014, 256), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.userData.noShadow = true;
    trackRings.add(ring);
    return mat;
  });
  const active = new THREE.Color(0x13271a), cream = new THREE.Color(0xf7f4e6);

  // exploded-view rest positions
  Object.values(parts).forEach((p) => { p.userData.base = p.position.clone(); });

  /* ------------------------------------------------------------------ state */
  const state = { spin: 0, angle: 0, armAngle: armAngleFor(PARK_R), armTarget: armAngleFor(PARK_R), armVel: 0, explode: 0, lid: 0, plug: 0, led: 0, tracks: 0, track: -1 };
  armPivot.rotation.y = -state.armAngle;

  return {
    group, parts, lidScrews, state, led,
    get labelTexture() { return lid.userData.label; },
    // where the head is, in the drive's own space (for callouts)
    headLocal(out = new THREE.Vector3()) {
      const a = state.armAngle;
      return out.set(PIVOT.x + Math.cos(a) * ARM, Y.arm + EXPLODE.arm * state.explode, PIVOT.z + Math.sin(a) * ARM);
    },
    update(dt) {
      // platters
      state.angle += state.spin * dt;
      platter.rotation.y = -state.angle;
      hub.rotation.y = -state.angle;
      // arm: a stiff, slightly underdamped servo, like a real seek;
      // fixed small steps keep the spring stable at any frame rate
      const k = 520, c = 30, steps = Math.ceil(dt / (1 / 240));
      for (let i = 0, h = dt / steps; i < steps; i++) {
        state.armVel += ((state.armTarget - state.armAngle) * k - state.armVel * c) * h;
        state.armAngle += state.armVel * h;
      }
      armPivot.rotation.y = -state.armAngle;
      // exploded view and the removable lid
      const e = state.explode;
      for (const [name, off] of Object.entries(EXPLODE)) {
        const p = parts[name];
        if (!p || name === "screws") continue;
        // stagger: higher parts lead, so the stack opens from the top
        const lead = (off - EXPLODE.pcb) / (EXPLODE.screws - EXPLODE.pcb);
        const t = ease(clamp01((e - (1 - lead) * 0.3) / 0.7));
        p.position.y = p.userData.base.y + off * t;
      }
      const lt = ease(clamp01((e - 0) / 0.7));
      // lid off: it rises clear of the drive and tips back, out of the way
      const l = state.lid;
      lid.position.y += smoothstep(0.25, 1, l) * 14;
      lid.position.z = smoothstep(0.25, 1, l) * -6;
      lid.rotation.x = -smoothstep(0.3, 1, l) * 0.6;
      lid.visible = l < 0.999;
      // each screw backs out, spinning, then lifts away before the lid goes
      lidScrews.forEach((s, i) => {
        const st = clamp01(l * 1.6 - (i % 5) * 0.05);
        const out = smoothstep(0, 0.45, st), away = smoothstep(0.45, 1, st);
        s.position.copy(s.userData.rest);
        s.position.y += EXPLODE.screws * lt + out * 0.45 + away * 9;
        s.rotation.y = s.userData.spin - out * Math.PI * 6;
        s.visible = away < 0.999;
      });
      // the cable slides into the port
      const pl = state.plug;
      cable.position.set(port.x, port.y, port.z + 0.02 + (1 - easeOut(pl)) * 7.5);
      cable.visible = pl > 0.002;
      led.material.emissiveIntensity = state.led * 6;
      // track rings: the current project's track is inked in
      trackRings.visible = state.tracks > 0.01;
      ringMats.forEach((mat, i) => {
        const on = i === state.track;
        mat.color.lerp(on ? active : cream, 1 - Math.exp(-dt * 10));
        mat.opacity += ((on ? 0.9 : 0.3) * state.tracks - mat.opacity) * (1 - Math.exp(-dt * 10));
      });
    },
  };
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t) => 1 - (1 - t) ** 3;
