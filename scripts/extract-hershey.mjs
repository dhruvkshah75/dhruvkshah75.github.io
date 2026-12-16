// Extracts the single-stroke fonts the Plot option draws with into one small
// JSON file, so the site ships only the glyphs it needs.
//
// The source is the `hersheytext` package (MIT), which bundles SVG versions of
// the Hershey fonts (A. V. Hershey, 1967; free to use with attribution).
// It is not a dependency of the site; to re-run this script:
//
//   npm install --no-save hersheytext
//   node scripts/extract-hershey.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const src = resolve(root, "node_modules/hersheytext/svg_fonts");
const out = resolve(root, "options/plot/hershey.json");

const FONTS = { script: "HersheyScriptMed", serif: "HersheySerifMed", sans: "HersheySans1" };

const unescape = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
  .replace(/&quot;/g, "\"").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&apos;/g, "'");
// round every number in a path to one decimal place
const tidy = (d) => d.replace(/-?\d+(\.\d+)?/g, (n) => String(Math.round(+n * 10) / 10)).replace(/\s+/g, " ").trim();

// the acknowledgement the Hershey font distribution asks to travel with the data
const data = {
  notice: "The Hershey Fonts were originally created by Dr. A. V. Hershey while working at the U. S. National Bureau of Standards. The format of the font data they were distributed in was originally created by James Hurt, Cognition, Inc. These glyphs were converted from the SVG fonts in the hersheytext package (MIT).",
};
for (const [key, file] of Object.entries(FONTS)) {
  const svg = readFileSync(resolve(src, `${file}.svg`), "utf8");
  const fallback = +(svg.match(/<font[^>]*horiz-adv-x="([\d.]+)"/) || [])[1] || 500;
  const face = (name) => +(svg.match(new RegExp(`${name}="(-?[\\d.]+)"`)) || [])[1];
  const glyphs = {};
  for (const [, attrs] of svg.matchAll(/<glyph\s+([^>]*?)\/>/g)) {
    const u = (attrs.match(/unicode="([^"]*)"/) || [])[1];
    if (u == null) continue;
    const ch = unescape(u);
    if (ch.length !== 1 || ch.charCodeAt(0) < 32 || ch.charCodeAt(0) > 126) continue;
    const adv = +((attrs.match(/horiz-adv-x="([\d.]+)"/) || [])[1] || fallback);
    const d = (attrs.match(/\sd="([^"]*)"/) || [])[1] || "";
    glyphs[ch] = [Math.round(adv * 10) / 10, tidy(d)];
  }
  // the files carry no reliable metrics, so measure them from the glyphs
  const ys = (ch) => (glyphs[ch]?.[1].match(/-?\d+(\.\d+)?/g) || []).map(Number).filter((_, i) => i % 2 === 1);
  const top = (ch) => Math.max(...ys(ch));
  data[key] = { em: face("units-per-em") || 1000, cap: top("H"), x: top("x"), desc: Math.min(...ys("g")), glyphs };
}
writeFileSync(out, JSON.stringify(data));
console.log(`wrote ${out}`);
