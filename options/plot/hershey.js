// Single-stroke lettering for the plotter. The Hershey fonts (1967) were made
// for pen plotters: every letter is a path the pen traces once, with no fill.
// Text is laid out into SVG paths in pixel space (one path per letter), so a
// pen can draw them at constant speed.
import fonts from "./hershey.json";

// the 1967 hyphen is a minus sign, far too long inside words like "Event-driven"
for (const f of Object.values(fonts)) {
  if (!f.glyphs) continue;                     // the notice that travels with the font data
  const y = Math.round(f.x * 0.52);
  f.glyphs["-"] = [430, `M 80 ${y} L 340 ${y}`];
}

// curly quotes and dashes are not in the 1967 set
const plain = (s) => s.replace(/[’‘]/g, "'").replace(/[“”]/g, "\"").replace(/[–—]/g, "-");

/**
 * @param {string} text
 * @param {object} o
 * @param {"script"|"serif"|"sans"} [o.font]
 * @param {number} [o.cap]        cap height in px
 * @param {number} [o.maxWidth]   wrap width in px
 * @param {number} [o.leading]    line height as a multiple of cap height
 * @param {number} [o.tracking]   extra space between letters, in em of the font
 */
export function layout(text, { font = "serif", cap = 40, maxWidth = Infinity, leading = 1.75, tracking = 0 } = {}) {
  const f = fonts[font];
  const k = cap / f.cap;
  const adv = (ch) => ((f.glyphs[ch] || f.glyphs["?"])[0] + tracking * f.em) * k;
  const wordWidth = (w) => [...w].reduce((s, ch) => s + adv(ch), 0);
  const space = adv(" ");

  // greedy word wrap
  const lines = [];
  let line = [], width = 0;
  for (const word of plain(text).split(/\s+/).filter(Boolean)) {
    const w = wordWidth(word);
    if (line.length && width + space + w > maxWidth) { lines.push({ words: line, width }); line = []; width = 0; }
    width += (line.length ? space : 0) + w;
    line.push(word);
  }
  if (line.length) lines.push({ words: line, width });

  const lh = cap * leading;
  const top = cap * 0.25;                      // room for accents and ascenders above cap height
  const glyphs = [];
  lines.forEach((ln, li) => {
    const base = top + cap + li * lh;
    let x = 0;
    ln.words.forEach((word, wi) => {
      if (wi) x += space;
      for (const ch of word) {
        const g = f.glyphs[ch] || f.glyphs["?"];
        if (g[1]) glyphs.push({ ch, d: transform(g[1], x, base, k) });
        x += adv(ch);
      }
    });
  });
  const descent = -f.desc * k;
  return {
    glyphs,
    width: Math.max(...lines.map((l) => l.width), 0),
    height: top + cap + (lines.length - 1) * lh + descent + 2,
    lines: lines.length,
  };
}

// font units (y up, baseline 0) → pixels (y down) at an offset
function transform(d, ox, base, k) {
  let out = "", i = 0;
  const nums = [];
  for (const tok of d.split(" ")) {
    if (tok === "M" || tok === "L") { out += tok; continue; }
    nums.push(+tok);
    if (nums.length === 2) {
      const [x, y] = nums;
      out += `${(ox + x * k).toFixed(1)},${(base - y * k).toFixed(1)} `;
      nums.length = 0;
      i++;
    }
  }
  return out.trim();
}

/** Builds an <svg> for the laid-out text; returns the element and its paths. */
export function plotSVG(text, opts = {}) {
  const lay = layout(text, opts);
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `-2 0 ${Math.ceil(lay.width) + 4} ${Math.ceil(lay.height)}`);
  svg.setAttribute("width", Math.ceil(lay.width) + 4);
  svg.setAttribute("height", Math.ceil(lay.height));
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("hershey");
  const paths = lay.glyphs.map((g) => {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", g.d);
    svg.appendChild(p);
    return p;
  });
  return { svg, paths, ...lay };
}
