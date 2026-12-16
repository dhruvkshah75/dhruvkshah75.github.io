// A 3.5-inch hard disk drive, modelled in code at real proportions
// (1 unit = 10 mm): a cast base with the platter well and actuator bay, a
// mirror platter on a spindle with its clamp, the head stack (E-block, arm,
// suspension, slider, voice coil) under its magnet plate, a Kapton flex
// cable, the lid with its label and screws, and the PCB with the SATA
// connector underneath. Every part can be moved apart for an exploded view.
import * as THREE from "three";

export const W = 10.16, L = 14.7;                       // footprint
export const PLATTER = { x: 0, z: -2.3, r: 4.75 };      // centre and radius
export const PIVOT = { x: 2.6, z: 4.5 };                // actuator pivot
export const ARM = 6.2;                                 // pivot → head
export const TRACKS = [4.3, 3.76, 3.22, 2.68, 2.14];   // one track per project, outermost first
const WELL = 4.92;                                      // radius of the platter well
const Y = { pcb: -1.32, floor: -1.15, cavity: -0.55, rim: 1.15, platter: 0.15, arm: 0.3 };

// where each part sits when the drive is taken apart, along the drive's own up axis
export const EXPLODE = { pcb: -2.9, base: 0, platter: 2.5, hub: 3.3, arm: 4.5, magnet: 5.9, lid: 7.9, screws: 9.0 };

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

// a bead-blasted casting: fine grey noise used as a roughness map
function castRoughness() {
  return canvasTexture(256, 256, (c, w, h) => {
    const img = c.createImageData(w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 150 + Math.random() * 70;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    c.putImageData(img, 0, 0);
  }, { srgb: false, repeat: true });
}

// a few faint smudges on the platter, so you can see it turn
function platterRoughness() {
  return canvasTexture(512, 64, (c, w, h) => {
    c.fillStyle = "rgb(14,14,14)"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) {
      const x = Math.random() * w, y = Math.random() * h, len = 30 + Math.random() * 90;
      const g = c.createLinearGradient(x, 0, x + len, 0);
      const a = 0.05 + Math.random() * 0.08;
      g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, `rgba(255,255,255,${a})`); g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g; c.fillRect(x, y, len, 2 + Math.random() * 6);
    }
  }, { srgb: false, repeat: true });
}

// copper traces on amber polyimide
function kaptonTexture() {
  return canvasTexture(512, 64, (c, w, h) => {
    c.fillStyle = "#c9811f"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) {
      const y = 8 + i * 6;
      c.fillStyle = "rgba(122,62,18,.75)"; c.fillRect(0, y, w, 2);
    }
    c.fillStyle = "rgba(255,226,160,.18)"; c.fillRect(0, 0, w, 3);
  });
}

// a green board with traces and silkscreen
function pcbTexture() {
  return canvasTexture(512, 768, (c, w, h) => {
    c.fillStyle = "#123129"; c.fillRect(0, 0, w, h);
    c.strokeStyle = "rgba(60,120,96,.55)"; c.lineWidth = 3; c.lineCap = "round";
    for (let i = 0; i < 46; i++) {
      let x = Math.random() * w, y = Math.random() * h;
      c.beginPath(); c.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        const len = 30 + Math.random() * 110;
        if (Math.random() > 0.5) x += (Math.random() > 0.5 ? 1 : -1) * len; else y += (Math.random() > 0.5 ? 1 : -1) * len;
        c.lineTo(x, y);
      }
      c.stroke();
    }
    c.fillStyle = "rgba(208,176,92,.9)";
    for (let i = 0; i < 60; i++) { c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 3, 0, 7); c.fill(); }
  });
}

// the head of a Torx screw: a six-lobed recess in a domed steel head
function torxTexture() {
  return canvasTexture(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(w * 0.42, h * 0.38, 4, w / 2, h / 2, w / 2);
    g.addColorStop(0, "#8b9097"); g.addColorStop(1, "#3a3d42");
    c.fillStyle = g; c.beginPath(); c.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#121315";
    c.beginPath();
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const r = 22 + 7 * Math.cos(a * 6);
      const x = w / 2 + Math.cos(a) * r, y = h / 2 + Math.sin(a) * r;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.fill();
  });
}

// the label on the lid, printed with the site's own words
export function labelTexture(lines) {
  return canvasTexture(1024, 1180, (c, w, h) => {
    c.fillStyle = "#e4e7ea"; c.fillRect(0, 0, w, h);
    // a faint satin sheen
    const sheen = c.createLinearGradient(0, 0, w, h);
    sheen.addColorStop(0, "rgba(255,255,255,.35)"); sheen.addColorStop(0.5, "rgba(255,255,255,0)"); sheen.addColorStop(1, "rgba(0,0,0,.06)");
    c.fillStyle = sheen; c.fillRect(0, 0, w, h);
    const ink = "#15171a";
    const font = (wdth, wght, px) => `${wght} ${px}px "Archivo Variable", "Archivo", ui-sans-serif, sans-serif`;
    c.fillStyle = ink;
    c.textBaseline = "alphabetic";
    // the name, set wide (canvas has no width axis, so it is letter-spaced)
    c.font = font(125, 800, 128);
    c.letterSpacing = "6px";
    c.fillText(lines.name, 64, 210);
    c.letterSpacing = "0px";
    c.font = font(100, 500, 46);
    c.fillText(lines.role, 68, 286);
    c.fillRect(64, 336, w - 128, 6);
    c.font = font(100, 600, 40);
    c.fillText(lines.lede, 68, 420);
    c.font = font(100, 400, 34);
    c.fillStyle = "#3b4046";
    wrap(c, lines.sub, 68, 478, w - 136, 46);
    // a barcode of the GitHub handle
    c.fillStyle = ink;
    let x = 68;
    const code = [...lines.handle].flatMap((ch) => { const n = ch.charCodeAt(0); return [1 + (n % 3), 1 + ((n >> 2) % 3), 1 + ((n >> 4) % 2), 2]; });
    code.forEach((u, i) => { if (i % 2 === 0) c.fillRect(x, 760, u * 4.4, 210); x += u * 4.4; });
    c.font = font(100, 500, 32);
    c.fillText(lines.handle, 68, 1016);
    c.font = font(100, 600, 30);
    c.fillStyle = "#3b4046";
    c.fillText(lines.mail, 68, 1110);
    // registration block in the corner
    c.fillStyle = ink;
    c.fillRect(w - 64 - 150, 760, 150, 150);
    c.fillStyle = "#e4e7ea";
    c.font = font(110, 800, 72);
    c.fillText("ds", w - 64 - 128, 862);
  });
}
function wrap(c, text, x, y, max, lh) {
  let line = "";
  for (const word of text.split(" ")) {
    const test = line ? `${line} ${word}` : word;
    if (c.measureText(test).width > max && line) { c.fillText(line, x, y); line = word; y += lh; }
    else line = test;
  }
  if (line) c.fillText(line, x, y);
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
function extrude(shape, y0, depth, bevel = 0, curveSegments = 12) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, depth - bevel * 2), curveSegments,
    bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0 + bevel, 0);
  return g;
}
// a flat ring around the y axis whose uv.x runs around it, so anisotropy reads as lathe-turned
function lathe(points, segments = 128) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}
function mesh(geo, mat, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast; m.receiveShadow = receive;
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

  // materials
  const cast = new THREE.MeshPhysicalMaterial({ color: 0x8e9399, metalness: 1, roughness: 0.62, roughnessMap: castRoughness() });
  cast.roughnessMap.repeat.set(4, 4);
  const castDark = new THREE.MeshPhysicalMaterial({ color: 0x5c6167, metalness: 1, roughness: 0.55 });
  const brushed = new THREE.MeshPhysicalMaterial({ color: 0xc4c8cd, metalness: 1, roughness: 0.34, anisotropy: 0.75, anisotropyRotation: Math.PI / 2 });
  const mirror = new THREE.MeshPhysicalMaterial({ color: 0xe6e9ed, metalness: 1, roughness: 1, roughnessMap: platterRoughness(), anisotropy: 0.55, anisotropyRotation: Math.PI / 2, clearcoat: 0.6, clearcoatRoughness: 0.04 });
  const polished = new THREE.MeshPhysicalMaterial({ color: 0xd9dce0, metalness: 1, roughness: 0.16, anisotropy: 0.8, anisotropyRotation: Math.PI / 2 });
  const steel = new THREE.MeshPhysicalMaterial({ color: 0xb7bcc3, metalness: 1, roughness: 0.22 });
  const screwHead = new THREE.MeshPhysicalMaterial({ map: torxTexture(), metalness: 0.9, roughness: 0.35 });
  const screwSide = new THREE.MeshPhysicalMaterial({ color: 0x45484d, metalness: 1, roughness: 0.4 });
  const copper = new THREE.MeshPhysicalMaterial({ color: 0xb8713d, metalness: 1, roughness: 0.32, anisotropy: 0.6 });
  const nickel = new THREE.MeshPhysicalMaterial({ color: 0x9fa4aa, metalness: 1, roughness: 0.18, clearcoat: 0.3 });
  const plastic = new THREE.MeshPhysicalMaterial({ color: 0x18191b, metalness: 0, roughness: 0.55 });
  const kapton = new THREE.MeshPhysicalMaterial({ map: kaptonTexture(), metalness: 0.1, roughness: 0.32, side: THREE.DoubleSide, sheen: 0.4, sheenColor: new THREE.Color(0xffc56b) });
  const pcbMat = new THREE.MeshPhysicalMaterial({ map: pcbTexture(), metalness: 0.1, roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  const chip = new THREE.MeshPhysicalMaterial({ color: 0x0f1011, metalness: 0.2, roughness: 0.4 });
  const gold = new THREE.MeshPhysicalMaterial({ color: 0xd6a94a, metalness: 1, roughness: 0.25 });
  const hole = new THREE.MeshBasicMaterial({ color: 0x0b0c0d });

  /* ---------------- base: floor slab, walls around the well and the actuator bay */
  const base = part("base");
  {
    const outer = roundRect(new THREE.Shape(), -W / 2, -L / 2, W / 2, L / 2, 0.42);
    base.add(mesh(extrude(outer, Y.floor, Y.cavity - Y.floor + 0.02, 0.05), cast));

    const wall = roundRect(new THREE.Shape(), -W / 2, -L / 2, W / 2, L / 2, 0.42);
    const bayL = -1.3, bayR = 4.62, bayBack = 6.75;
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
    base.add(mesh(extrude(wall, Y.cavity, Y.rim - Y.cavity, 0.05, 24), cast));

    // threaded holes for the lid screws, a gasket line, and the motor's well floor
    const screwSpots = LID_SCREWS;
    screwSpots.forEach(([x, z]) => {
      const h = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20), hole);
      h.rotation.x = -Math.PI / 2; h.position.set(x, Y.rim + 0.003, z);
      base.add(h);
    });
    const floorDisc = mesh(lathe([[WELL - 0.05, Y.cavity + 0.025], [1.4, Y.cavity + 0.025]], 96), castDark, { cast: false });
    base.add(floorDisc);

    // spindle motor stator under the hub
    base.add(mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.5, 48).translate(PLATTER.x, Y.cavity + 0.25, PLATTER.z), castDark));

    // the parking ramp at the outer edge of the platter
    const parkA = armAngleFor(PARK_R);
    const hx = PIVOT.x + Math.cos(parkA) * ARM, hz = PIVOT.z + Math.sin(parkA) * ARM;
    const rampA = Math.atan2(hz - PLATTER.z, hx - PLATTER.x);
    const ramp = mesh(new THREE.BoxGeometry(0.9, 0.42, 0.34), plastic);
    ramp.position.set(PLATTER.x + Math.cos(rampA) * 5.02, Y.platter + 0.12, PLATTER.z + Math.sin(rampA) * 5.02);
    ramp.rotation.y = -rampA;
    base.add(ramp);

    // recirculation filter, front left
    const filter = mesh(new THREE.BoxGeometry(0.16, 0.8, 1.3), new THREE.MeshPhysicalMaterial({ color: 0xe9e6df, roughness: 0.9 }));
    filter.position.set(-4.55, Y.cavity + 0.42, -5.6);
    filter.rotation.y = 0.5;
    base.add(filter);

    // flex cable from the head stack to its bracket by the rear wall
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(PIVOT.x - 0.45, 0, PIVOT.z + 0.62),
      new THREE.Vector3(PIVOT.x - 1.4, 0, PIVOT.z + 1.35),
      new THREE.Vector3(PIVOT.x - 2.8, 0, PIVOT.z + 1.25),
      new THREE.Vector3(-0.85, 0, bayBack - 0.35),
    ]);
    const n = 48, posA = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const p = curve.getPoint(i / n);
      posA.push(p.x, Y.cavity + 0.12, p.z, p.x, Y.cavity + 0.62, p.z);
      uv.push(i / n, 0, i / n, 1);
      if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute("position", new THREE.Float32BufferAttribute(posA, 3));
    fg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    fg.setIndex(idx); fg.computeVertexNormals();
    base.add(mesh(fg, kapton));
    const bracket = mesh(new THREE.BoxGeometry(0.9, 0.7, 0.35), plastic);
    bracket.position.set(-0.85, Y.cavity + 0.35, bayBack - 0.25);
    base.add(bracket);
  }

  /* ---------------- platter */
  const platter = part("platter");
  {
    const y0 = Y.platter - 0.064, y1 = Y.platter + 0.064, R = PLATTER.r;
    const top = mesh(lathe([[R - 0.03, y1], [1.3, y1]], 360), mirror);
    const bottom = mesh(lathe([[1.3, y0], [R - 0.03, y0]], 180), mirror);
    const edge = mesh(lathe([[R - 0.03, y0], [R, y0 + 0.03], [R, y1 - 0.03], [R - 0.03, y1]], 180), steel);
    platter.add(top, bottom, edge);
    platter.position.set(PLATTER.x, 0, PLATTER.z);
    top.material.roughnessMap.repeat.set(1, 1);
  }

  /* ---------------- hub: clamp and its screws (they show the spin) */
  const hub = part("hub");
  {
    const y = Y.platter + 0.064;
    hub.add(mesh(lathe([[0, y + 0.17], [0.32, y + 0.17], [0.38, y + 0.15], [0.62, y + 0.14], [1.08, y + 0.09], [1.42, y + 0.05], [1.46, y + 0.02], [1.46, y]], 96), polished));
    const screwGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.05, 20);
    const capGeo = new THREE.CircleGeometry(0.11, 20).rotateX(-Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const s = new THREE.Group();
      s.add(mesh(screwGeo, screwSide), mesh(capGeo.clone().translate(0, 0.026, 0), screwHead));
      s.position.set(Math.cos(a) * 0.86, y + 0.135, Math.sin(a) * 0.86);
      s.rotation.y = a * 3;
      hub.add(s);
    }
    const centre = new THREE.Group();
    centre.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 24), screwSide), mesh(new THREE.CircleGeometry(0.2, 24).rotateX(-Math.PI / 2).translate(0, 0.031, 0), screwHead));
    centre.position.set(0, y + 0.2, 0);
    hub.add(centre);
    hub.position.set(PLATTER.x, 0, PLATTER.z);
  }

  /* ---------------- head stack: E-block, arm, suspension, slider, voice coil */
  const arm = part("arm");
  const armPivot = new THREE.Group();          // rotates about the pivot
  arm.add(armPivot);
  arm.position.set(PIVOT.x, Y.arm, PIVOT.z);
  {
    const alu = new THREE.MeshPhysicalMaterial({ color: 0xb9bdc2, metalness: 1, roughness: 0.3, anisotropy: 0.5 });
    // E-block body and bearing cap
    armPivot.add(mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.1, 48).translate(0, -0.25, 0), alu));
    armPivot.add(mesh(lathe([[0, 0.44], [0.32, 0.44], [0.42, 0.4], [0.5, 0.3]], 48), polished));
    // arm plate with lightening holes; local +x points to the head, z is lateral
    const s = new THREE.Shape();
    s.moveTo(0.2, -0.6);
    s.lineTo(4.35, -0.22); s.quadraticCurveTo(4.6, 0, 4.35, 0.22);
    s.lineTo(0.2, 0.6); s.absarc(0, 0, 0.62, Math.PI * 0.32, -Math.PI * 0.32, false);
    const h1 = new THREE.Path(); h1.moveTo(1.0, -0.3); h1.lineTo(2.85, -0.12); h1.lineTo(1.0, 0.24); h1.closePath();
    const h2 = new THREE.Path(); h2.moveTo(3.05, -0.11); h2.lineTo(3.9, -0.05); h2.lineTo(3.05, 0.1); h2.closePath();
    s.holes.push(h1, h2);
    const plate = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 });
    plate.rotateX(-Math.PI / 2); plate.translate(0, -0.05, 0);
    armPivot.add(mesh(plate, alu));
    // stainless suspension, tapering to the slider
    const sus = new THREE.Shape();
    sus.moveTo(4.05, -0.21); sus.lineTo(6.1, -0.065); sus.quadraticCurveTo(6.28, 0, 6.1, 0.065); sus.lineTo(4.05, 0.21); sus.closePath();
    const susG = new THREE.ExtrudeGeometry(sus, { depth: 0.012, bevelEnabled: false });
    susG.rotateX(-Math.PI / 2); susG.translate(0, -0.075, 0);
    armPivot.add(mesh(susG, steel));
    const slider = mesh(new THREE.BoxGeometry(0.15, 0.05, 0.12), new THREE.MeshPhysicalMaterial({ color: 0x2a2826, metalness: 0.4, roughness: 0.3 }));
    slider.position.set(ARM, -0.1, 0);
    armPivot.add(slider);
    // a hair-thin wire from the head back along the arm
    const wire = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.012, 0.012), copper);
    wire.position.set(3.0, 0.035, 0.12);
    armPivot.add(wire);
    // voice coil: a trapezoid of copper behind the pivot, in a plastic carrier
    const coil = new THREE.Shape();
    coil.moveTo(-0.5, -0.5); coil.lineTo(-1.62, -0.82); coil.quadraticCurveTo(-1.78, 0, -1.62, 0.82); coil.lineTo(-0.5, 0.5); coil.closePath();
    const coilHole = new THREE.Path();
    coilHole.moveTo(-0.74, -0.3); coilHole.lineTo(-1.42, -0.52); coilHole.quadraticCurveTo(-1.52, 0, -1.42, 0.52); coilHole.lineTo(-0.74, 0.3); coilHole.closePath();
    coil.holes.push(coilHole);
    const coilG = new THREE.ExtrudeGeometry(coil, { depth: 0.26, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
    coilG.rotateX(-Math.PI / 2); coilG.translate(0, -0.16, 0);
    armPivot.add(mesh(coilG, copper));
    const carrier = mesh(new THREE.BoxGeometry(0.45, 0.3, 1.05).translate(-0.48, -0.03, 0), plastic);
    armPivot.add(carrier);
  }

  /* ---------------- top magnet plate over the coil */
  const magnet = part("magnet");
  {
    const sh = new THREE.Shape();
    const a0 = 0.06, a1 = 1.32, r0 = 0.82, r1 = 2.05;
    const pts = [];
    for (let i = 0; i <= 24; i++) { const a = a0 + (a1 - a0) * (i / 24); pts.push(pt(PIVOT.x + Math.cos(a) * r1, PIVOT.z + Math.sin(a) * r1)); }
    for (let i = 24; i >= 0; i--) { const a = a0 + (a1 - a0) * (i / 24); pts.push(pt(PIVOT.x + Math.cos(a) * r0, PIVOT.z + Math.sin(a) * r0)); }
    sh.setFromPoints(pts);
    magnet.add(mesh(extrude(sh, Y.arm + 0.22, 0.14, 0.03, 4), nickel));
    // posts holding it up
    [[a0 + 0.08, r1 - 0.2], [a1 - 0.08, r1 - 0.2]].forEach(([a, r]) => {
      magnet.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.0, 16).translate(PIVOT.x + Math.cos(a) * r, Y.cavity + 0.5, PIVOT.z + Math.sin(a) * r), castDark));
    });
  }

  /* ---------------- lid: brushed plate, a stamped panel, the label */
  const lid = part("lid");
  {
    const plate = roundRect(new THREE.Shape(), -W / 2, -L / 2, W / 2, L / 2, 0.42);
    lid.add(mesh(extrude(plate, Y.rim, 0.08, 0.025), brushed));
    const panel = roundRect(new THREE.Shape(), -W / 2 + 0.55, -L / 2 + 0.6, W / 2 - 0.55, L / 2 - 0.6, 0.6);
    lid.add(mesh(extrude(panel, Y.rim + 0.08, 0.03, 0.015), brushed));
    const tex = labelTexture(label);
    const labelMat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.55, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.4 });
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 8.3), labelMat);
    lab.rotation.x = -Math.PI / 2;
    lab.position.set(0, Y.rim + 0.113, -2.0);
    lab.receiveShadow = true;
    lid.add(lab);
    lid.userData.label = tex;
  }

  /* ---------------- lid screws, one group each so they can unscrew */
  const screws = part("screws");
  const lidScrews = [];
  {
    const geo = new THREE.CylinderGeometry(0.21, 0.21, 0.08, 24);
    const cap = new THREE.CircleGeometry(0.21, 24).rotateX(-Math.PI / 2).translate(0, 0.041, 0);
    const shank = new THREE.CylinderGeometry(0.09, 0.09, 0.5, 12).translate(0, -0.29, 0);
    LID_SCREWS.forEach(([x, z]) => {
      const s = new THREE.Group();
      s.add(mesh(geo, screwSide), mesh(cap, screwHead), mesh(shank, screwSide));
      s.position.set(x, Y.rim + 0.12, z);
      s.rotation.y = Math.random() * Math.PI;
      s.userData.rest = s.position.clone();
      s.userData.spin = s.rotation.y;
      screws.add(s);
      lidScrews.push(s);
    });
  }

  /* ---------------- PCB and the SATA connector at the back */
  const pcb = part("pcb");
  const port = new THREE.Vector3();
  let led;
  {
    const board = roundRect(new THREE.Shape(), -W / 2 + 0.25, -1.6, W / 2 - 0.25, L / 2 - 0.05, 0.25);
    pcb.add(mesh(extrude(board, Y.pcb, 0.12, 0.01), pcbMat));
    const chips = [[-1.8, 2.0, 1.6, 1.6], [1.6, 1.0, 1.1, 1.1], [2.4, 3.6, 0.9, 1.3], [-3.2, 4.4, 0.7, 0.9], [0.2, 5.0, 1.8, 0.7]];
    chips.forEach(([x, z, w, d]) => pcb.add(mesh(new THREE.BoxGeometry(w, 0.1, d).translate(x, Y.pcb - 0.05, z), chip)));
    // the connector hangs off the back edge: data and power ports in one housing
    const conn = new THREE.Group();
    conn.add(mesh(new THREE.BoxGeometry(4.4, 0.62, 0.8), plastic));
    [[-1.65, 1.0], [0.55, 2.4]].forEach(([x, w]) => {
      const slot = mesh(new THREE.BoxGeometry(w, 0.3, 0.06), hole);
      slot.position.set(x, 0.02, 0.38);
      conn.add(slot);
      const tongue = mesh(new THREE.BoxGeometry(w - 0.2, 0.08, 0.5), plastic);
      tongue.position.set(x, -0.04, 0.2);
      conn.add(tongue);
      const contacts = mesh(new THREE.BoxGeometry(w - 0.3, 0.012, 0.42), gold);
      contacts.position.set(x, 0.004, 0.22);
      conn.add(contacts);
    });
    conn.position.set(-0.9, Y.pcb - 0.31, L / 2 - 0.2);
    pcb.add(conn);
    port.set(-0.9 - 1.65, Y.pcb - 0.31 + 0.02, L / 2 + 0.25);
    // jumper block and an activity light beside the connector
    pcb.add(mesh(new THREE.BoxGeometry(0.8, 0.4, 0.5).translate(2.2, Y.pcb - 0.22, L / 2 - 0.35), plastic));
    led = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.1), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffb43c, emissiveIntensity: 0 }));
    led.position.set(3.3, Y.pcb - 0.04, L / 2 - 0.3);
    pcb.add(led);
  }

  /* ---------------- the cable that plugs into the data port (contact section) */
  const cable = part("cable");
  {
    const accent = new THREE.MeshPhysicalMaterial({ color: 0xf0a33a, roughness: 0.42, metalness: 0, clearcoat: 0.2 });
    const plug = mesh(new THREE.BoxGeometry(1.25, 0.48, 1.1), plastic);
    plug.position.set(0, 0, 0.55);
    const grip = mesh(new THREE.BoxGeometry(1.3, 0.52, 0.3), accent);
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
    const ribbon = mesh(rg, new THREE.MeshPhysicalMaterial({ color: 0xf0a33a, roughness: 0.5, side: THREE.DoubleSide }));
    cable.add(plug, grip, ribbon);
    cable.userData.port = port;
  }

  /* ---------------- the five tracks, drawn as hairlines just above the platter (they don't spin) */
  const trackRings = new THREE.Group();
  trackRings.position.set(PLATTER.x, Y.platter + 0.075, PLATTER.z);
  group.add(trackRings);
  const ringMats = TRACKS.map((r) => {
    const mat = new THREE.MeshBasicMaterial({ color: 0xeceef0, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.014, r + 0.014, 256), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.userData.noShadow = true;
    trackRings.add(ring);
    return mat;
  });
  const amber = new THREE.Color(0xf0a33a), white = new THREE.Color(0xeceef0);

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
      // platter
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
      // track rings: the current project's track glows amber
      trackRings.visible = state.tracks > 0.01;
      ringMats.forEach((mat, i) => {
        const on = i === state.track;
        mat.color.lerp(on ? amber : white, 1 - Math.exp(-dt * 10));
        mat.opacity += ((on ? 0.95 : 0.18) * state.tracks - mat.opacity) * (1 - Math.exp(-dt * 10));
      });
    },
  };
}

// lid screw positions on the rim of the base
const LID_SCREWS = [[-4.72, -6.95], [4.72, -6.95], [-4.72, 6.98], [4.84, 7.04], [-4.84, 1.7], [4.86, 1.2]];

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t) => 1 - (1 - t) ** 3;
