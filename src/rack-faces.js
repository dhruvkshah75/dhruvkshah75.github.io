// Canvas painters for rack equipment front panels. Everything is drawn in
// pixels at PX pixels per world unit, so port positions can be turned back
// into 3D coordinates for the patch cables.
export const U = 0.16;          // one rack unit in world units
export const FACE_W = 1.9;      // 19" faceplate including ears
export const PX = 640;          // canvas pixels per world unit
const EAR = Math.round(0.085 * PX);

export const LED = { green: "#53e07a", amber: "#ffb02e", blue: "#4ea8ff", red: "#ff3b30", white: "#dfe9ff" };

export function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function led(g, x, y, r, color, on = true) {
  if (!on) return;
  g.save();
  g.fillStyle = color; g.shadowColor = color; g.shadowBlur = r * 3;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.restore();
}

function ears(c, w, h, light) {
  const tone = light ? "rgba(0,0,0,.06)" : "rgba(255,255,255,.035)";
  c.fillStyle = tone;
  c.fillRect(0, 0, EAR, h);
  c.fillRect(w - EAR, 0, EAR, h);
  const holes = Math.max(1, Math.round(h / (U * PX)));
  for (let i = 0; i < holes; i++) {
    const y = (i + 0.5) * (h / holes);
    [EAR * 0.45, w - EAR * 0.45].forEach((x) => {
      c.fillStyle = "#07080a"; rr(c, x - 9, y - 6, 18, 12, 6); c.fill();
      c.fillStyle = light ? "#9da3a9" : "#4a5058";
      c.beginPath(); c.arc(x, y, 7.5, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "rgba(0,0,0,.6)"; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x - 4, y); c.lineTo(x + 4, y); c.moveTo(x, y - 4); c.lineTo(x, y + 4); c.stroke();
    });
  }
  // subtle top/bottom edge highlight
  c.fillStyle = light ? "rgba(255,255,255,.5)" : "rgba(255,255,255,.07)";
  c.fillRect(0, 0, w, 2);
  c.fillStyle = "rgba(0,0,0,.35)";
  c.fillRect(0, h - 2, w, 2);
}

function honeycomb(c, x, y, w, h, r = 6) {
  c.save();
  c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.fillStyle = "#050607";
  const dx = r * 2.4, dy = r * 2.1;
  for (let row = 0, yy = y + r; yy < y + h + r; row++, yy += dy) {
    for (let xx = x + (row % 2 ? dx / 2 : 0) + r; xx < x + w + r; xx += dx) {
      c.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = Math.PI / 6 + (k * Math.PI) / 3;
        c.lineTo(xx + Math.cos(a) * r, yy + Math.sin(a) * r);
      }
      c.fill();
    }
  }
  c.restore();
}

function slots(c, x, y, w, h, count, color = "#050607") {
  const gap = w / count;
  c.fillStyle = color;
  for (let i = 0; i < count; i++) { rr(c, x + i * gap + gap * 0.2, y, gap * 0.6, h, Math.min(4, gap * 0.3)); c.fill(); }
}

function sticker(c, x, y, w, h, rnd) {
  c.fillStyle = "#f5d547";
  c.fillRect(x, y, w, h);
  c.fillStyle = "rgba(0,0,0,.55)";
  for (let i = 0; i < 3; i++) c.fillRect(x + 6, y + 5 + i * (h - 10) / 3, (w - 12) * (0.5 + rnd() * 0.5), 2);
}

function tray(c, g, x, y, w, h, rnd, vertical = false) {
  c.fillStyle = "#24272b"; rr(c, x, y, w, h, 3); c.fill();
  c.fillStyle = "#2f3338"; rr(c, x + 3, y + 3, w - 6, h - 6, 2); c.fill();
  // grille
  c.fillStyle = "#121417";
  if (vertical) for (let yy = y + 10; yy < y + h * 0.7; yy += 7) c.fillRect(x + 6, yy, w - 12, 3);
  else for (let xx = x + 10; xx < x + w * 0.7; xx += 7) c.fillRect(xx, y + 6, 3, h - 12);
  // release latch
  c.fillStyle = "#8b9197";
  if (vertical) c.fillRect(x + 5, y + h - 14, w - 10, 5);
  else c.fillRect(x + w - 14, y + 5, 5, h - 10);
  const lx = vertical ? x + w / 2 : x + w - 26, ly = vertical ? y + h - 24 : y + h / 2;
  c.fillStyle = "#0a0b0c"; c.beginPath(); c.arc(lx, ly, 4, 0, Math.PI * 2); c.fill();
  led(g, lx, ly, 3, rnd() > 0.2 ? LED.green : LED.blue, rnd() > 0.1);
}

function port(c, x, y, w, h, light) {
  c.fillStyle = light ? "#3b3f44" : "#2a2d31";
  c.fillRect(x - 2, y - 2, w + 4, h + 4);
  c.fillStyle = "#08090a";
  c.fillRect(x, y, w, h);
  c.fillStyle = "#16181b";
  c.fillRect(x + w * 0.3, y + h - 6, w * 0.4, 6); // latch notch
  c.fillStyle = "#8a7a3a";
  for (let k = 0; k < 6; k++) c.fillRect(x + 5 + k * ((w - 10) / 6), y + 3, 2, 4); // pins
}

/* ------------------------------------------------------------ device types
   each painter returns an array of port centres in canvas px (for cables) */
export const PAINTERS = {
  fan(c, g, w, h) {
    for (let k = 0; k < 5; k++) slots(c, EAR + 40 + k * ((w - 2 * EAR - 80) / 5), h * 0.25, (w - 2 * EAR - 80) / 5 - 30, h * 0.5, 9);
    led(g, w / 2, h * 0.5, 5, LED.red);
    return [];
  },
  blank(c, g, w, h) {
    c.fillStyle = "rgba(255,255,255,.03)";
    for (let y = 14; y < h - 10; y += 22) c.fillRect(EAR + 20, y, w - 2 * EAR - 40, 2);
    return [];
  },
  brush(c, g, w, h) {
    c.fillStyle = "#050607";
    rr(c, EAR + 30, h * 0.3, w - 2 * EAR - 60, h * 0.4, 8); c.fill();
    c.fillStyle = "#2a2e33";
    for (let x = EAR + 36; x < w - EAR - 36; x += 3) c.fillRect(x, h * 0.32, 1, h * 0.36);
    return [];
  },
  server1u(c, g, w, h, rnd) {
    const ty = h * 0.14, th = h * 0.72, tw = 150;
    for (let i = 0; i < 4; i++) tray(c, g, EAR + 26 + i * (tw + 8), ty, tw, th, rnd);
    honeycomb(c, EAR + 26 + 4 * (tw + 8) + 20, ty, w * 0.33, th, 5);
    const bx = w - EAR - 70;
    c.fillStyle = "#0a0b0c"; c.beginPath(); c.arc(bx, h / 2, 14, 0, Math.PI * 2); c.fill();
    c.strokeStyle = "#3c4148"; c.lineWidth = 3; c.stroke();
    led(g, bx, h / 2, 9, LED.blue);
    led(g, bx - 46, h * 0.35, 3.5, LED.green);
    led(g, bx - 46, h * 0.65, 3.5, rnd() > 0.5 ? LED.amber : LED.green);
    return [];
  },
  server2u(c, g, w, h, rnd) {
    // control strip
    c.fillStyle = "#0d0e10"; rr(c, EAR + 18, h * 0.1, 70, h * 0.8, 4); c.fill();
    led(g, EAR + 53, h * 0.25, 6, LED.blue);
    for (let i = 0; i < 4; i++) led(g, EAR + 53, h * 0.42 + i * 22, 3.5, i === 3 ? LED.amber : LED.green, rnd() > 0.15);
    const cols = 4, rows = 3, x0 = EAR + 104, tw = 152, th = (h * 0.84) / rows;
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) tray(c, g, x0 + k * (tw + 6), h * 0.08 + r * th, tw, th - 5, rnd);
    honeycomb(c, x0 + cols * (tw + 6) + 14, h * 0.08, w - EAR - 30 - (x0 + cols * (tw + 6) + 14), h * 0.84, 6);
    return [];
  },
  storage3u(c, g, w, h, rnd) {
    const cols = 12, x0 = EAR + 30, tw = (w - 2 * EAR - 60 - 150) / cols;
    for (let k = 0; k < cols; k++) tray(c, g, x0 + k * tw, h * 0.07, tw - 5, h * 0.86, rnd, true);
    const sx = x0 + cols * tw + 16;
    honeycomb(c, sx, h * 0.07, 120, h * 0.55, 6);
    c.fillStyle = "#0b0c0e"; rr(c, sx, h * 0.68, 120, h * 0.25, 4); c.fill();
    led(g, sx + 24, h * 0.8, 6, LED.blue);
    led(g, sx + 60, h * 0.8, 4, LED.green);
    led(g, sx + 90, h * 0.8, 4, LED.green);
    return [];
  },
  ring1u(c, g, w, h, rnd) {
    // bezel with the curved white stripe and power ring
    const grad = c.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#1b1d21"); grad.addColorStop(1, "#0e0f11");
    c.fillStyle = grad; c.fillRect(EAR, 0, w - 2 * EAR, h);
    c.strokeStyle = "#e9ecef"; c.lineWidth = 7;
    c.beginPath(); c.moveTo(EAR + 20, h * 0.22); c.quadraticCurveTo(w / 2, h * 0.02, w - EAR - 20, h * 0.22); c.stroke();
    c.strokeStyle = "#d5dade"; c.lineWidth = 4;
    c.beginPath(); c.arc(w / 2, h * 0.58, h * 0.24, 0, Math.PI * 2); c.stroke();
    led(g, w / 2, h * 0.58, 3, LED.white);
    sticker(c, EAR + 40, h * 0.42, 70, h * 0.36, rnd);
    led(g, w - EAR - 60, h * 0.6, 3.5, LED.green);
    led(g, w - EAR - 44, h * 0.6, 3.5, rnd() > 0.5 ? LED.green : LED.amber);
    return [];
  },
  switch(c, g, w, h, rnd) {
    const grad = c.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#dfe2e5"); grad.addColorStop(1, "#b9bdc2");
    c.fillStyle = grad; c.fillRect(0, 0, w, h);
    sticker(c, EAR + 22, 6, 120, 18, rnd);
    c.fillStyle = "#5b6168"; c.font = "600 13px Archivo, sans-serif";
    c.fillText("24-PORT GIGABIT", EAR + 22, h - 16);
    led(g, EAR + 170, h * 0.4, 3.5, LED.green);
    led(g, EAR + 170, h * 0.62, 3.5, LED.green);
    const pw = 34, ph = 27, gap = 8, block = 6 * (pw + gap) + 22;
    const x0 = EAR + 220, ports = [];
    for (let b = 0; b < 2; b++) {
      for (let k = 0; k < 6; k++) {
        for (let r = 0; r < 2; r++) {
          const x = x0 + b * block + k * (pw + gap), y = 22 + r * (ph + 16);
          port(c, x, y, pw, ph, true);
          led(g, x + pw / 2, r ? y + ph + 6 : y - 7, 2.6, rnd() > 0.3 ? LED.green : LED.amber, rnd() > 0.15);
          ports.push([x + pw / 2, y + ph / 2]);
        }
      }
    }
    // SFP uplinks
    const sx = x0 + 2 * block + 24;
    for (let k = 0; k < 4; k++) {
      c.fillStyle = "#30353b"; c.fillRect(sx + k * 46, 30, 40, 18);
      c.fillStyle = "#07080a"; c.fillRect(sx + k * 46 + 3, 33, 34, 12);
      led(g, sx + k * 46 + 20, 60, 2.6, LED.green, k < 2);
    }
    return ports;
  },
  patch(c, g, w, h, rnd) {
    // yellow label strip across the top, numbered
    c.fillStyle = "#f5d547";
    c.fillRect(EAR + 14, 6, w - 2 * EAR - 28, 22);
    c.fillStyle = "#1a1a12"; c.font = "600 12px Archivo, sans-serif"; c.textAlign = "center";
    const pw = 32, ph = 30, gap = 10, group = 6 * (pw + gap) + 26;
    const x0 = EAR + 70, ports = [];
    for (let b = 0; b < 4; b++) {
      for (let k = 0; k < 6; k++) {
        const x = x0 + b * group + k * (pw + gap), y = 40;
        c.fillText(String(b * 6 + k + 1).padStart(2, "0"), x + pw / 2, 22);
        port(c, x, y, pw, ph, false);
        ports.push([x + pw / 2, y + ph / 2]);
      }
    }
    c.textAlign = "left";
    return ports;
  },
};

export const BASE = {
  fan: "#121417", blank: "#141619", brush: "#131518", server1u: "#16181b", server2u: "#15171a",
  storage3u: "#141619", ring1u: "#111316", switch: "#cfd3d7", patch: "#141619",
};

export function paintFace(type, nU, seed, cv, gv) {
  const w = Math.round(FACE_W * PX), h = Math.round(nU * U * PX);
  cv.width = gv.width = w;
  cv.height = gv.height = h;
  const c = cv.getContext("2d"), g = gv.getContext("2d");
  const rnd = mulberry(seed);
  c.fillStyle = BASE[type]; c.fillRect(0, 0, w, h);
  // faint brushed texture
  c.globalAlpha = 0.035;
  for (let y = 0; y < h; y += 2) { c.fillStyle = rnd() > 0.5 ? "#fff" : "#000"; c.fillRect(0, y, w, 1); }
  c.globalAlpha = 1;
  g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
  const ports = PAINTERS[type](c, g, w, h, rnd);
  ears(c, w, h, type === "switch");
  return { ports, w, h };
}
