// A 65% mechanical keyboard: an anodised aluminium case, a plate with switch
// housings, and 68 sculpted keycaps (row-dependent height and pitch,
// cylindrical dish, rounded tops). Legends come from one atlas texture laid
// out like the board itself. One key unit (19.05 mm) is 1 world unit.
import * as THREE from "three";

const CELL = 128;                       // atlas pixels per key unit
const GAP = 0.055;

// [code, legend, width, colour, shifted legend]
const ROWS = [
  [["Escape", "esc", 1, "accent"], ["Digit1", "1", 1, 0, "!"], ["Digit2", "2", 1, 0, "@"], ["Digit3", "3", 1, 0, "#"], ["Digit4", "4", 1, 0, "$"], ["Digit5", "5", 1, 0, "%"], ["Digit6", "6", 1, 0, "^"], ["Digit7", "7", 1, 0, "&"], ["Digit8", "8", 1, 0, "*"], ["Digit9", "9", 1, 0, "("], ["Digit0", "0", 1, 0, ")"], ["Minus", "-", 1, 0, "_"], ["Equal", "=", 1, 0, "+"], ["Backspace", "backspace", 2, "mod"], ["Delete", "del", 1, "mod"]],
  [["Tab", "tab", 1.5, "mod"], ["KeyQ", "Q"], ["KeyW", "W"], ["KeyE", "E"], ["KeyR", "R"], ["KeyT", "T"], ["KeyY", "Y"], ["KeyU", "U"], ["KeyI", "I"], ["KeyO", "O"], ["KeyP", "P"], ["BracketLeft", "[", 1, 0, "{"], ["BracketRight", "]", 1, 0, "}"], ["Backslash", "\\", 1.5, 0, "|"], ["PageUp", "pg up", 1, "mod"]],
  [["CapsLock", "caps", 1.75, "mod"], ["KeyA", "A"], ["KeyS", "S"], ["KeyD", "D"], ["KeyF", "F"], ["KeyG", "G"], ["KeyH", "H"], ["KeyJ", "J"], ["KeyK", "K"], ["KeyL", "L"], ["Semicolon", ";", 1, 0, ":"], ["Quote", "'", 1, 0, "\""], ["Enter", "enter", 2.25, "accent"], ["PageDown", "pg dn", 1, "mod"]],
  [["ShiftLeft", "shift", 2.25, "mod"], ["KeyZ", "Z"], ["KeyX", "X"], ["KeyC", "C"], ["KeyV", "V"], ["KeyB", "B"], ["KeyN", "N"], ["KeyM", "M"], ["Comma", ",", 1, 0, "<"], ["Period", ".", 1, 0, ">"], ["Slash", "/", 1, 0, "?"], ["ShiftRight", "shift", 1.75, "mod"], ["ArrowUp", "↑", 1, "mod"], ["End", "end", 1, "mod"]],
  [["ControlLeft", "ctrl", 1.25, "mod"], ["MetaLeft", "super", 1.25, "mod"], ["AltLeft", "alt", 1.25, "mod"], ["Space", "", 6.25, "mod"], ["AltRight", "alt", 1, "mod"], ["Fn", "fn", 1, "mod"], ["ControlRight", "ctrl", 1, "mod"], ["ArrowLeft", "←", 1, "mod"], ["ArrowDown", "↓", 1, "mod"], ["ArrowRight", "→", 1, "mod"]],
];
// Cherry-style sculpt: height and top pitch per row (positive faces the typist)
const PROFILE = [{ h: 0.53, pitch: 0.16 }, { h: 0.47, pitch: 0.08 }, { h: 0.45, pitch: 0.02 }, { h: 0.47, pitch: -0.06 }, { h: 0.47, pitch: -0.06 }];
export const COLORS = {
  alpha: { cap: "#e8e0ce", ink: "#1f1b18" },
  mod: { cap: "#2b2826", ink: "#ece4d2" },
  accent: { cap: "#c23039", ink: "#f8eedd" },
};
export const BOARD_W = 16, BOARD_D = 5;

/* ---------------------------------------------------------------- geometry */
// rounded rectangle outline, same point count for any size with the same params
function outline(w, d, r, cs, ex, ez, cx = 0, cz = 0) {
  const pts = [];
  const hw = w / 2, hd = d / 2;
  r = Math.min(r, hw - 1e-3, hd - 1e-3);
  const centres = [[hw - r, hd - r], [-(hw - r), hd - r], [-(hw - r), -(hd - r)], [hw - r, -(hd - r)]];
  for (let k = 0; k < 4; k++) {
    const [ox, oz] = centres[k];
    for (let s = 0; s <= cs; s++) {
      const a = (k + s / cs) * Math.PI / 2;
      pts.push([cx + ox + r * Math.cos(a), cz + oz + r * Math.sin(a)]);
    }
    // straight run to the next corner
    const [nx, nz] = centres[(k + 1) % 4];
    const a1 = (k + 1) * Math.PI / 2;
    const sx = ox + r * Math.cos(a1), sz = oz + r * Math.sin(a1);
    const tx = nx + r * Math.cos(a1), tz = nz + r * Math.sin(a1);
    const runs = k % 2 === 0 ? ex : ez;
    for (let j = 1; j <= runs; j++) {
      const f = j / (runs + 1);
      pts.push([cx + sx + (tx - sx) * f, cz + sz + (tz - sz) * f]);
    }
  }
  return pts;
}

function keycapGeometry(wu, row, cell, atlasW, atlasH) {
  const W = wu - GAP, D = 1 - GAP;
  const { h: H, pitch } = PROFILE[row];
  const Wt = W - 0.24, Dt = D - 0.22, tz = -0.035;            // top face, set back a little
  const dish = wu > 3 ? 0.008 : 0.03;
  const cs = 5, ex = Math.max(2, Math.round(wu * 3)), ez = 2;
  const bottom = outline(W, D, 0.07, cs, ex, ez);
  const top = outline(Wt, Dt, 0.13, cs, ex, ez, 0, tz);
  const topY = (x, z) => H + (tz - z) * Math.tan(pitch) - dish * Math.max(0, 1 - (2 * x / Wt) ** 2);

  const rings = [];
  // side wall: bottom → top edge, bowing out slightly like a real cap
  [0, 0.3, 0.62, 0.86, 1].forEach((t) => {
    rings.push(bottom.map(([bx, bz], i) => {
      const [txx, tzz] = top[i];
      const bulge = Math.sin(Math.PI * t) * 0.018;
      const x = bx + (txx - bx) * t, z = bz + (tzz - bz) * t;
      const len = Math.hypot(x, z - tz * t) || 1;
      return [x + (x / len) * bulge, topY(txx, tzz) * (t ** 0.92), z + ((z - tz * t) / len) * bulge];
    }));
  });
  // top face: rings shrinking to the centre, following pitch and dish
  [0.84, 0.62, 0.4, 0.18].forEach((s) => {
    rings.push(top.map(([x, z]) => { const px = x * s, pz = tz + (z - tz) * s; return [px, topY(px, pz), pz]; }));
  });

  const pos = [], uv = [], idx = [];
  const m = bottom.length;
  const toUV = (x, z) => {
    const fx = Math.min(1, Math.max(0, x / Wt + 0.5));
    const fz = Math.min(1, Math.max(0, (z - tz) / Dt + 0.5));
    const px = cell.x + cell.w * (0.08 + 0.84 * fx);
    const py = cell.y + cell.h * (0.08 + 0.84 * fz);
    return [px / atlasW, 1 - py / atlasH];
  };
  rings.forEach((ring) => ring.forEach(([x, y, z]) => { pos.push(x, y, z); uv.push(...toUV(x, z)); }));
  const centre = pos.length / 3;
  pos.push(0, topY(0, tz), tz);
  uv.push(...toUV(0, tz));
  for (let j = 0; j < rings.length - 1; j++) {
    for (let i = 0; i < m; i++) {
      const a = j * m + i, b = j * m + ((i + 1) % m), c = (j + 1) * m + ((i + 1) % m), d = (j + 1) * m + i;
      idx.push(a, c, b, a, d, c);
    }
  }
  const last = (rings.length - 1) * m;
  for (let i = 0; i < m; i++) idx.push(last + i, centre, last + ((i + 1) % m));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* ---------------------------------------------------------------- legends */
function paintAtlas(cv, keys) {
  const c = cv.getContext("2d");
  c.clearRect(0, 0, cv.width, cv.height);
  keys.forEach((k) => {
    const { x, y, w, h } = k.cell;
    const col = COLORS[k.color];
    c.fillStyle = col.cap;
    c.fillRect(x, y, w, h);
    // a faint vertical sheen so the dish reads under the lamp
    const g = c.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, "rgba(0,0,0,.05)"); g.addColorStop(0.5, "rgba(255,255,255,.05)"); g.addColorStop(1, "rgba(0,0,0,.05)");
    c.fillStyle = g; c.fillRect(x, y, w, h);
    if (!k.legend) return;
    c.fillStyle = col.ink;
    const inner = { x: x + w * 0.08, y: y + h * 0.08, w: w * 0.84, h: h * 0.84 };
    const word = k.legend.length > 1 && !/^[←↑→↓]$/.test(k.legend);
    if (k.shift) {
      c.font = `650 ${Math.round(h * 0.235)}px Recursive, ui-sans-serif, sans-serif`;
      c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText(k.shift, inner.x + inner.w * 0.5, inner.y + inner.h * 0.3);
      c.fillText(k.legend, inner.x + inner.w * 0.5, inner.y + inner.h * 0.64);
    } else if (word) {
      c.font = `650 ${Math.round(h * 0.17)}px Recursive, ui-sans-serif, sans-serif`;
      c.textAlign = "left"; c.textBaseline = "top";
      c.fillText(k.legend, inner.x + inner.w * 0.14 / Math.max(1, k.w * 0.8), inner.y + inner.h * 0.2);
    } else {
      c.font = `650 ${Math.round(h * 0.34)}px Recursive, ui-sans-serif, sans-serif`;
      c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText(k.legend, inner.x + inner.w * 0.5, inner.y + inner.h * 0.47);
    }
  });
}

/* ---------------------------------------------------------------- board */
export function buildKeyboard() {
  const group = new THREE.Group();
  const keys = [];
  const byCode = new Map();
  ROWS.forEach((row, r) => {
    let x = 0;
    row.forEach(([code, legend, w = 1, color = "alpha", shift]) => {
      const k = { code, legend, w, row: r, color: color || "alpha", shift, cx: x + w / 2 - BOARD_W / 2, cz: r + 0.5 - BOARD_D / 2, cell: { x: x * CELL, y: r * CELL, w: w * CELL, h: CELL } };
      keys.push(k);
      byCode.set(code, k);
      x += w;
    });
  });

  const atlasCv = document.createElement("canvas");
  atlasCv.width = BOARD_W * CELL;
  atlasCv.height = BOARD_D * CELL;
  paintAtlas(atlasCv, keys);
  const atlas = new THREE.CanvasTexture(atlasCv);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = 8;
  const capMat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.62, metalness: 0 });

  // plate and switch housings
  const plate = new THREE.Mesh(new THREE.BoxGeometry(BOARD_W + 0.1, 0.06, BOARD_D + 0.1), new THREE.MeshStandardMaterial({ color: 0x18181a, metalness: 0.7, roughness: 0.45 }));
  plate.position.y = -0.3;
  plate.receiveShadow = true;
  group.add(plate);
  const housings = new THREE.InstancedMesh(new THREE.BoxGeometry(0.58, 0.26, 0.58), new THREE.MeshStandardMaterial({ color: 0x101011, roughness: 0.6 }), keys.length);
  const m4 = new THREE.Matrix4();
  keys.forEach((k, i) => { m4.makeTranslation(k.cx, -0.15, k.cz); housings.setMatrixAt(i, m4); });
  group.add(housings);

  keys.forEach((k) => {
    const geo = keycapGeometry(k.w, k.row, k.cell, atlasCv.width, atlasCv.height);
    const mesh = new THREE.Mesh(geo, capMat);
    mesh.position.set(k.cx, 0, k.cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.code = k.code;
    k.mesh = mesh;
    k.depth = 0; k.vel = 0; k.hold = 0; k.until = 0;
    group.add(mesh);
  });

  // case: a tray with a raised rim around the keys
  const outer = new THREE.Shape();
  const inner = new THREE.Path();
  const rr = (p, w, d, r) => {
    p.moveTo(-w / 2 + r, -d / 2);
    p.lineTo(w / 2 - r, -d / 2); p.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
    p.lineTo(w / 2, d / 2 - r); p.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
    p.lineTo(-w / 2 + r, d / 2); p.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
    p.lineTo(-w / 2, -d / 2 + r); p.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
  };
  rr(outer, BOARD_W + 0.95, BOARD_D + 0.95, 0.42);
  rr(inner, BOARD_W + 0.14, BOARD_D + 0.14, 0.14);
  outer.holes.push(inner);
  const caseGeo = new THREE.ExtrudeGeometry(outer, { depth: 1.0, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 4, curveSegments: 10 });
  caseGeo.rotateX(-Math.PI / 2);
  const caseMat = new THREE.MeshStandardMaterial({ color: 0x2d2d31, metalness: 0.82, roughness: 0.36 });
  const shell = new THREE.Mesh(caseGeo, caseMat);
  shell.position.y = -0.82;
  shell.castShadow = true;
  shell.receiveShadow = true;
  group.add(shell);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(BOARD_W + 0.4, 0.1, BOARD_D + 0.4), caseMat);
  floor.position.y = -0.8;
  group.add(floor);

  return {
    group, keys, byCode, atlas, capMat,
    repaint() { paintAtlas(atlasCv, keys); atlas.needsUpdate = true; },
    // key travel, sprung: press() holds a key down until release() or `ms` passes
    press(code, ms = 0) {
      const k = byCode.get(code);
      if (!k) return;
      k.hold = 1;
      k.until = ms ? performance.now() + ms : 0;
    },
    release(code) { const k = byCode.get(code); if (k) { k.hold = 0; k.until = 0; } },
    // a ripple of keypresses across the board, left to right (dir 1) or back
    sweep(dir = 1, ms = 620) {
      const now = performance.now();
      keys.forEach((k) => {
        const along = (k.cx / BOARD_W + 0.5) * dir + (dir < 0 ? 1 : 0);
        k.at = now + (along * 0.82 + (k.cz / BOARD_D + 0.5) * 0.18) * ms;
      });
    },
    update(dt) {
      const now = performance.now();
      keys.forEach((k) => {
        if (k.at && now >= k.at) { k.at = 0; if (!k.hold) { k.hold = 1; k.until = now + 95; } }
        if (k.until && now >= k.until) { k.hold = 0; k.until = 0; }
        // stiff spring with a little bounce on the way back up
        const target = k.hold ? 1 : 0;
        k.vel += ((target - k.depth) * 900 - k.vel * (k.hold ? 46 : 22)) * dt;
        k.depth += k.vel * dt;
        k.mesh.position.y = -Math.min(1.08, Math.max(-0.12, k.depth)) * 0.16;
      });
    },
  };
}

// which key (and whether Shift is needed) types a character
const SHIFTED = { "!": "Digit1", "@": "Digit2", "#": "Digit3", "&": "Digit7", "?": "Slash", ":": "Semicolon", "\"": "Quote", "_": "Minus", "(": "Digit9", ")": "Digit0" };
const PLAIN = { " ": "Space", ".": "Period", ",": "Comma", "-": "Minus", "'": "Quote", "’": "Quote", "/": "Slash", ";": "Semicolon", "=": "Equal" };
export function keyFor(ch) {
  if (/^[a-z]$/.test(ch)) return { code: `Key${ch.toUpperCase()}`, shift: false };
  if (/^[A-Z]$/.test(ch)) return { code: `Key${ch}`, shift: true };
  if (/^[0-9]$/.test(ch)) return { code: `Digit${ch}`, shift: false };
  if (SHIFTED[ch]) return { code: SHIFTED[ch], shift: true };
  if (PLAIN[ch]) return { code: PLAIN[ch], shift: false };
  return null;
}
