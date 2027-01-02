// How everything looks: one ink on paper. Nothing is ever grey here. A surface gets darker the way it does in an
// engraving, by lines that swell until they touch. All materials share the uniforms in `ink`.
import { DataTexture, DoubleSide, GLSL3, LinearFilter, LinearMipmapLinearFilter, Matrix4, RepeatWrapping, RGBAFormat, ShaderMaterial, Vector2, Vector3, Vector4, type IUniform, type Texture } from 'three'
import { seeded } from '../shared/random.ts'
import { ASHLAR, BANDS, DARK, FINS, GLASS, GRID, PICTURE, PLATE, RUBBLE, RULED, SOLID } from './kit.ts'

type Uniforms = Record<string, IUniform>

/** Uniforms that are the same for everything. */
export const ink = {
  uInk: { value: new Vector3(0.1, 0.2, 0.5) },
  uPaper: { value: new Vector3(0.98, 0.98, 0.98) },
  /** Size of the picture in dots, and how many of them make one CSS pixel. */
  uRes: { value: new Vector2(1, 1) },
  /** Where it starts on the canvas, if it is only a part of it. */
  uOrigin: { value: new Vector2() },
  uDots: { value: 1 },
  /** The least distance between two lines of a hatching, in CSS pixels. */
  uPitch: { value: 3.5 },
  uSun: { value: new Vector3(-0.52, 0.72, 0.46).normalize() },
  /** How far away what is looked at is. Lines get thinner behind it. */
  uFocus: { value: 50 },
  /** From where to where things fade into the distance. */
  uHaze: { value: new Vector2(80, 200) },
  /** The part of the picture that has ink, as left, right, bottom and top from 0 to 1, and how soft each side is. */
  uFrame: { value: new Vector4(0, 1, 0, 1) },
  uSoft: { value: new Vector4(0.0001, 0.0001, 0.0001, 0.0001) },
  /** The same on the ground: x and z of the middle, how far around it there is ink, and how soft its border is. */
  uPlace: { value: new Vector4(0, 0, 1e5, 1) },
  uShade: { value: null as Texture | null },
  uShadeAt: { value: new Matrix4() },
  uShadeSize: { value: 2048 },
  uMirror: { value: null as Texture | null },
  uNoise: { value: null as Texture | null },
  /** All pictures that are made of dots, on one sheet. */
  uSheet: { value: null as Texture | null },
  uTime: { value: 0 },
  /** 1 while the picture for the reflection is drawn: plain tones, and only what is above the water. */
  uTone: { value: 0 },
} satisfies Uniforms

/** Uniforms that each structure has for itself. */
export const own = () => ({
  uInk: { value: ink.uInk.value },
  /** Things rise from flat to their real height instead of coming from somewhere else. */
  uRise: { value: 0 },
  /** How much of it is in its place, 0 to 1, where its parts come from, and how much they wait for each other. */
  uBuild: { value: 1 },
  uFrom: { value: new Vector3(0, 10, 0) },
  uWait: { value: 2.5 },
  /** How much of its hatching is there, and how strong its lines are. */
  uFill: { value: 1 },
  uLine: { value: 1 },
  /** Makes the hatching and the lines weaker, for when a drawing comes, goes, or matters less than another one. */
  uDim: { value: 1 },
  uThin: { value: 1 },
  /** Shows the lines that are out of sight as well. */
  uGlass: { value: 0 },
  /** For pictures made of dots: where another one is on the sheet, and how many dots have changed to it. */
  uOther: { value: new Vector2() },
  uMix: { value: 0 },
})
export type Own = ReturnType<typeof own>

function noise() {
  const size = 128, random = seeded(7), grid = (cells: number) => Float32Array.from({ length: cells * cells }, random)
  const layers = [grid(16), grid(32), grid(size), grid(8)], cells = [16, 32, size, 8], data = new Uint8Array(size * size * 4)
  const at = (g: Float32Array, c: number, x: number, y: number) => {
    const fx = (x / size) * c, fy = (y / size) * c, x0 = Math.floor(fx), y0 = Math.floor(fy), s = (t: number) => t * t * (3 - 2 * t), tx = s(fx - x0), ty = s(fy - y0)
    const p = (i: number, j: number) => g[(((j + c) % c) * c) + ((i + c) % c)]
    return (p(x0, y0) * (1 - tx) + p(x0 + 1, y0) * tx) * (1 - ty) + (p(x0, y0 + 1) * (1 - tx) + p(x0 + 1, y0 + 1) * tx) * ty
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (let k = 0; k < 4; k++) data[(y * size + x) * 4 + k] = at(layers[k], cells[k], x, y) * 255
  const t = new DataTexture(data, size, size, RGBAFormat)
  t.wrapS = t.wrapT = RepeatWrapping
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}
ink.uNoise.value = noise()

/** What everything that stands somewhere has in common. */
const PLACING = /* glsl */ `
uniform float uBuild, uWait, uRise;
uniform vec3 uFrom;
/** How far a part that comes at \`order\` has got on its way. */
float arrived(float order) { return clamp(uBuild * (1. + uWait) - order * uWait, 0., 1.); }
float risen(float k) { return k * k * (3. - 2. * k); }
vec3 placed(vec3 p, float k) { float l = 1. - k; return uRise > .5 ? vec3(p.x, p.y * risen(k), p.z) : p + uFrom * l * l * l; }
`

/** How much ink there is at all: it runs out towards the borders, where the lines get thinner. */
const FRAME = /* glsl */ `
uniform vec4 uFrame, uSoft, uPlace;
uniform sampler2D uNoise;
uniform vec2 uOrigin;
float framed(vec2 at, vec3 world) {
  float n = (texture(uNoise, at * vec2(3.1, 2.3)).r - .5) * 1.1;
  vec4 s = vec4(at.x - uFrame.x, uFrame.y - at.x, at.y - uFrame.z, uFrame.w - at.y) / uSoft;
  vec4 m = clamp(s + n * clamp(1. - abs(s - .5), 0., 1.), 0., 1.);
  float r = (uPlace.z - distance(world.xz, uPlace.xy)) / uPlace.w;
  r = clamp(r + n * clamp(1. - abs(r - .5), 0., 1.), 0., 1.);
  return m.x * m.y * m.z * m.w * r;
}
`

/** Where the ink runs out, what is drawn breaks up into strokes that get thinner. It never turns grey. */
const STROKES = /* glsl */ `
float strokes(float m) {
  if (m > .999) return 1.;
  vec2 p = (gl_FragCoord.xy - uOrigin) / uDots;
  float y = p.y + (texture(uNoise, p * vec2(.0021, .009)).r - .5) * 5., s = 3.3;
  return clamp((m * 1.25 * s * .5 - abs(fract(y / s) - .5) * s) * uDots + .5, 0., 1.) * min(1., m * 1.25 * s * uDots);
}
`

const TONE = /* glsl */ `
uniform vec3 uSun;
uniform highp sampler2D uShade;
uniform mat4 uShadeAt;
uniform float uShadeSize;
/** 1 in the sun, 0 in a shadow. \`even\` is for what throws no shadow itself. It can be as exact as possible. */
float sunny(vec3 world, vec3 normal, bool even) {
  float slope = 1. - max(0., dot(normal, uSun));
  vec4 p = uShadeAt * vec4(world + normal * (even ? -.015 : .05 + .12 * slope), 1.);
  vec3 c = p.xyz * .5 + .5;
  if (c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. || c.z > 1.) return 1.;
  float d = 1. / uShadeSize, z = c.z - (even ? .00002 : .0006), s = 0.;
  if (even) {
    vec2 p = c.xy * uShadeSize - .5, f = fract(p);
    ivec2 i = ivec2(floor(p));
    vec4 t = step(vec4(z), vec4(texelFetch(uShade, i, 0).r, texelFetch(uShade, i + ivec2(1, 0), 0).r, texelFetch(uShade, i + ivec2(0, 1), 0).r, texelFetch(uShade, i + ivec2(1, 1), 0).r));
    return mix(mix(t.x, t.y, f.x), mix(t.z, t.w, f.x), f.y);
  }
  s += step(z, texture(uShade, c.xy + vec2(-.6, -.3) * d).r);
  s += step(z, texture(uShade, c.xy + vec2(.3, -.6) * d).r);
  s += step(z, texture(uShade, c.xy + vec2(.6, .3) * d).r);
  s += step(z, texture(uShade, c.xy + vec2(-.3, .6) * d).r);
  return s * .25;
}
float darkness(vec3 world, vec3 normal, bool even) {
  return clamp(.8 - .1 * normal.y - .95 * smoothstep(0., .62, max(0., dot(normal, uSun))) * sunny(world, normal, even), 0., 1.);
}
float darkness(vec3 world, vec3 normal) { return darkness(world, normal, false); }
`

const HATCH = /* glsl */ `
uniform float uDots, uPitch;
/** Lines across \`x\`, which changes by \`w\` from dot to dot, and that cover so much of the paper. Where they would get too
    close, every other one gets thinner until it is gone, so that their distance on the screen stays about the same. */
float hatch(float x, float w, float cover) {
  w = max(w, 1e-5);
  float lod = log2(uPitch * uDots * w), l = floor(lod), f = smoothstep(.15, .85, lod - l), s = exp2(l);
  float two = s * 2., thin = cover * s * (1. - f), wide = cover * two - thin;
  float even = abs(fract(x / two + .5) - .5) * two, odd = abs(fract(x / two) - .5) * two;
  float i = clamp((wide * .5 - even) / w + .5, 0., min(1., wide / w)), j = clamp((thin * .5 - odd) / w + .5, 0., min(1., thin / w));
  return max(i, j);
}
/** One line that is so far away and so thick. Lines too thin for a dot are drawn fainter instead. */
float line(float away, float thick, float w) { return clamp((thick * .5 - abs(away)) / w + .5, 0., 1.) * min(1., thick / w); }
`

const faceVertex = /* glsl */ `
in vec4 info;
out vec3 vWorld, vNormal;
out vec2 vUv;
out float vAway;
flat out vec4 vInfo;
uniform float uTone;
${PLACING}
void main() {
  float k = arrived(info.w);
  vec4 w = modelMatrix * vec4(placed(position, k), 1.);
  vWorld = w.xyz;
  vNormal = mat3(modelMatrix) * (uRise > .5 ? normalize(mix(vec3(0., 1., 0.), normal, risen(k))) : normal);
  vUv = uv;
  vInfo = info;
  // The reflection is the same thing upside down.
  if (uTone > .5) { w.y = -w.y; }
  vec4 v = viewMatrix * w;
  vAway = -v.z;
  gl_Position = k > 0. || uRise > .5 ? projectionMatrix * v : vec4(2., 2., 2., 1.);
}
`

const faceFragment = /* glsl */ `
precision highp float;
in vec3 vWorld, vNormal;
in vec2 vUv;
in float vAway;
flat in vec4 vInfo;
out vec4 color;
uniform vec3 uInk, uPaper;
uniform vec2 uRes, uHaze;
uniform float uFill, uTone, uLine, uMix, uDim;
uniform vec2 uOther;
uniform sampler2D uSheet;
${FRAME}${TONE}${HATCH}${STROKES}

/** How much of a dot lies in a window that is so wide and high, in the middle of its cell. */
float pane(vec2 f, vec2 size, vec2 w) {
  vec2 c = clamp((size * .5 - abs(f)) / w + .5, 0., 1.);
  return c.x * c.y;
}
/** The front of a building. Gives the ink of its windows, and the lines that stay white when it lies in the shade. */
vec2 front(int mode, vec2 p, vec2 w, float seed, float glow, out float tone) {
  float a = fract(seed * 17.3), b = fract(seed * 41.7);
  vec2 cell = mode == ${BANDS} ? vec2(1.6 + a, 1.) : mode == ${FINS} ? vec2(.52 + .3 * a, 4.) : mode == ${GLASS} ? vec2(.8 + .5 * a, 1.) : vec2(.86 + .5 * a, 1.);
  vec2 q = p / cell, id = floor(q), f = (fract(q) - .5) * cell;
  float luck = texture(uNoise, (id + .5) / 128. + vec2(seed * 3.7, b)).b, show = smoothstep(1.7, 3.6, min(cell.x / w.x, cell.y / w.y) / uDots);
  float thin = .7 * uDots;
  float floors = line(.5 * cell.y - abs(f.y), max(.05, thin * w.y), w.y), posts = line(.5 * cell.x - abs(f.x), max(.05, thin * w.x), w.x);
  float day = 0., night = 0.;
  if (mode == ${GRID}) {
    vec2 size = vec2(cell.x * (.5 + .2 * b), .56);
    day = pane(f, size, w) * step(.14, luck);
    // A blind here and there
    day *= 1. - step(.72, luck) * step(.02, f.y);
    night = pane(f, size, w) * step(.66, luck) + max(floors * .0, line(abs(f.y) - .36, thin * w.y, w.y) * .8);
    tone = .34;
  } else if (mode == ${BANDS}) {
    float band = clamp((.25 - abs(f.y + .04)) / w.y + .5, 0., 1.);
    day = band * (1. - posts * .9) * (1. - .8 * step(.86, luck));
    night = line(abs(f.y + .04) - .27, max(.06, thin * w.y), w.y) + band * step(.8, luck) * .8;
    tone = .5;
  } else if (mode == ${FINS}) {
    float rib = clamp((cell.x * (.17 + .1 * b) - abs(f.x)) / w.x + .5, 0., 1.);
    day = rib * (1. - .92 * line(.5 * cell.y - abs(f.y), .3, w.y));
    night = clamp((cell.x * .13 - abs(f.x)) / w.x + .5, 0., 1.) * .95;
    tone = .44;
    show = smoothstep(1.7, 3.6, cell.x / w.x / uDots);
  } else if (mode == ${GLASS}) {
    // Glass shows the sky: long slanting lights, and panes that differ a little.
    float slant = (p.x + p.y * (.38 + .2 * b)) / (15. + 9. * a) + seed * 7., part = fract(slant), turn = floor(slant);
    float wide = .3 + .34 * fract(turn * .618 + seed * 5.), slit = .07 * step(.3, fract(turn * .37 + b));
    float sky = step(wide, part) * (1. - step(wide + .08, part) * step(part, wide + .08 + slit));
    float fill = step(luck, mix(.1 + glow * .2, .93, sky));
    day = max(pane(f, cell * vec2(.86, .8), w) * fill, max(floors, posts * .8));
    night = max(floors, posts) * .85 + pane(f, cell * .8, w) * step(.88, luck);
    tone = .12 + .6 * sky;
  } else {
    // A net of steel in front of the floors: two sets of slanting bars that cross every four floors.
    float h = 4. + 2. * step(.5, a), run = h * .62, x = p.x / run, y = p.y / h;
    float d1 = abs(fract(x + y) - .5) * run, d2 = abs(fract(x - y) - .5) * run, k = length(vec2(w.x, w.y * run / h));
    float bars = max(line(d1, max(.2, thin * k), k), line(d2, max(.2, thin * k), k));
    vec2 tri = vec2(floor(x + y + .5), floor(x - y + .5));
    float l2 = texture(uNoise, (tri + .5) / 128. + seed).b;
    day = max(step(.58, l2) * (1. - bars) * .0 + floors * .7, 0.) + pane(f, vec2(cell.x * .8, .5), w) * step(.45, l2);
    day = max(day * (1. - clamp(line(d1, .5, k) + line(d2, .5, k), 0., 1.)), 0.);
    night = bars + floors * .3;
    tone = .34;
  }
  tone *= 1. - show;
  return vec2(day, night) * show;
}

float stone(vec2 cell) { return texture(uNoise, (cell + .5) / 128. * vec2(1.7, 2.3)).b; }

void main() {
#ifdef SHADE
  color = vec4(1.);
#else
  vec3 n = normalize(vNormal) * (gl_FrontFacing == (uTone < .5) ? 1. : -1.);
  vec2 at = (gl_FragCoord.xy - uOrigin) / uRes;
  float shade = vInfo.x, seed = vInfo.z;
  int mode = int(vInfo.y + .5);
  vec2 du = vec2(dFdx(vUv.x), dFdy(vUv.x)), dv = vec2(dFdx(vUv.y), dFdy(vUv.y));
  float wu = length(du), wv = length(dv);

  // How much light there is
  float dark = clamp(darkness(vWorld, n, mode == ${RULED}) - shade, 0., 1.);
  float haze = smoothstep(uHaze.x, uHaze.y, vAway);

#ifdef TONED
  if (vWorld.y < 0.) discard;
  color = vec4(mix(dark, dark * .4, haze) * uFill * uDim, 0., 0., 1.);
  return;
#endif
  float border = strokes(framed(at, vWorld)), m = uFill * uDim;
  if (border <= 0.) { color = vec4(uPaper, 1.); return; }
  float coarse = texture(uNoise, vUv * .11 + seed).r, fine = texture(uNoise, vUv * .37 + seed).g;

  // What it is made of
  float drawn = 0., hx = vUv.y, hw = wv, wob = .03;
  if (mode == ${ASHLAR}) {
    vec2 size = vec2(1.5, .62), p = vUv / size;
    float row = floor(p.y);
    p.x += .5 * mod(row, 2.) + .35 * stone(vec2(row, 3.));
    vec2 cell = vec2(floor(p.x), row), f = fract(p);
    float show = smoothstep(2.6, 6., size.y / wv / uDots), r = stone(cell);
    float j = min(f.y, 1. - f.y) * size.y, i = min(f.x, 1. - f.x) * size.x, thick = max(.035, .8 * uDots * wv);
    // Joints are not drawn all the way along. That is what makes it look like a hand did it.
    float gap = smoothstep(.2, .45, texture(uNoise, vUv * vec2(.5, .31) + .3).g);
    thick *= m * show;
    drawn = max(line(j, thick * mix(.45, 1.15, gap), wv), line(i, thick, wu));
    // No two stones are the same: some are rough, and near the water they are all darker.
    dark += ((r - .5) * .3 + step(.8, r) * .2) * show * (.45 + dark) + .1 * smoothstep(2.6, 0., vWorld.y) * show;
  } else if (mode == ${RUBBLE}) {
    float n1 = texture(uNoise, vWorld.xz * .21 + vWorld.y * .17).r, n2 = texture(uNoise, vec2(vWorld.x + vWorld.z, vWorld.y * 1.7) * .13).g;
    dark += (n1 - .5) * .5 + (n2 - .5) * .35;
    hx += (n1 - .5) * 1.1;
    hw *= 1.2; wob = .12;
  } else if (mode == ${PLATE}) {
    vec2 p = vec2(fract(vUv.x / .5) - .5, fract(vUv.y / .5) - .5) * .5;
    float w = max(wu, wv);
    drawn = clamp((.055 - length(p)) / w + .5, 0., 1.) * smoothstep(3., 6., .5 / w / uDots) * m * .8;
  } else if (mode == ${DARK}) {
    dark = .93 + shade;
  }
  float spared = 0.;
  if (mode == ${PICTURE}) {
    // The darker a dot of the picture is, the larger it is.
    vec2 cell = floor(vUv);
    float other = step(stone(cell + 7.) + .001, uMix);
    float v = texelFetch(uSheet, ivec2(cell + uOther * other), 0).r, w = max(wu, wv);
    vec2 f = abs(fract(vUv) - .5), size = vec2(sqrt(v) * .47);
    vec2 c = clamp((size - f) / vec2(wu, wv) + .5, 0., 1.);
    float show = smoothstep(1.6, 3.2, 1. / w / uDots);
    drawn = mix(v, c.x * c.y, show) * m;
    vec2 grid = .5 - f;
    drawn = max(drawn, max(line(grid.x, .5 * uDots * wu, wu), line(grid.y, .5 * uDots * wv, wv)) * show * .5 * m * step(.25, seed));
    // It has its own light.
    dark = 0.;
  } else if (mode == ${SOLID}) {
    drawn = 1.;
  } else if (mode >= ${GRID} && mode < ${PICTURE}) {
    float tone;
    vec2 w = front(mode, vUv, vec2(wu, wv), seed, .22 * (.5 - dark), tone);
    w = w.yx;
    vec2 f = vec2(w.y, w.x);
    float night = smoothstep(.5, .64, dark);
    drawn = f.x * (1. - night) * step(.5, m);
    spared = clamp(f.y, 0., 1.) * night;
    dark = clamp(dark + tone * (1. - night) + .1 * night, 0., 1.);
  }

  dark = mix(dark, dark * .42, haze);
  // Lines are a little uneven, and a little thicker in some places than in others.
  float hand = mode == ${RULED} ? 0. : 1.;
  dark = clamp(dark + (fine - .5) * .09 * hand * smoothstep(.05, .3, dark), 0., 1.);
  float cover = smoothstep(.06, 1.02, dark) * m;
  hx += (coarse - .5) * hw * uPitch * uDots * wob * hand * 8.;
  float i = hatch(hx, hw, cover * .96);
  // In the shade a second layer crosses the first one.
  float cross = smoothstep(.56, .95, dark) * .62 * m;
  if (cross > .01) {
    vec2 d = normalize(vec2(1., .72));
    float w2 = length(vec2(dot(vec2(du.x, dv.x), d), dot(vec2(du.y, dv.y), d)));
    i = max(i, hatch(dot(vUv, d), w2, cross));
  }
  i = max(i, drawn * uLine) * (1. - spared) * border;
  color = vec4(mix(uPaper, uInk, i), 1.);
#endif
}
`

const lineVertex = /* glsl */ `
in vec3 a, b, na, nb;
in vec4 pen;
out vec2 vSide;
out float vPaper;
uniform vec2 uRes, uHaze;
uniform float uDots, uFocus, uLine, uGlass, uFill, uThin;
${PLACING}${FRAME}${TONE}
void main() {
  float k = arrived(pen.w);
  vec3 A = (modelMatrix * vec4(placed(a, k), 1.)).xyz, B = (modelMatrix * vec4(placed(b, k), 1.)).xyz;
  vec3 look = cameraPosition - (A + B) * .5;
  float f = dot(mat3(modelMatrix) * na, look), g = dot(mat3(modelMatrix) * nb, look);
  // An outline is where one of the two faces beside it can be seen and the other one cannot.
  bool outline = (f > 0.) != (g > 0.), hidden = f <= 0. && g <= 0.;
  int kind = int(pen.y + .5);
  float w = kind == 3 ? .9 : kind == 2 ? (f > 0. ? .8 : 0.) : hidden ? uGlass * (kind == 1 ? 0. : .5) : outline ? 1.55 : kind == 1 ? 0. : .85;
  w *= pen.x * uLine * uThin;
  // A line on a dark surface is left white, as if it had been spared from the ink.
  vPaper = 0.;
  if (kind != 3 && !outline && !hidden) {
    vec3 P = position.x < .5 ? A : B, n1 = normalize(mat3(modelMatrix) * na), n2 = normalize(mat3(modelMatrix) * nb);
    vPaper = smoothstep(.6, .72, min(darkness(P, n1), kind == 2 ? 1. : darkness(P, n2)) * uFill);
  }

  vec4 va = viewMatrix * vec4(A, 1.), vb = viewMatrix * vec4(B, 1.);
  const float near = -.5;
  if (va.z > near && vb.z > near) w = 0.;
  else if (va.z > near) va.xyz = mix(vb.xyz, va.xyz, (near - vb.z) / (va.z - vb.z));
  else if (vb.z > near) vb.xyz = mix(va.xyz, vb.xyz, (near - va.z) / (vb.z - va.z));
  // A little closer to the eye, so that a line is not lost in its own faces.
  vec4 ca = projectionMatrix * vec4(va.xyz * .9985, 1.), cb = projectionMatrix * vec4(vb.xyz * .9985, 1.);
  vec2 sa = ca.xy / ca.w, sb = cb.xy / cb.w, d = (sb - sa) * uRes;
  float size = length(d);
  d = size > 1e-4 ? d / size : vec2(1., 0.);

  vec4 c = position.x < .5 ? ca : cb;
  float away = position.x < .5 ? -va.z : -vb.z;
  w *= clamp(pow(uFocus / away, .8), .3, 1.7) * mix(1., .55, smoothstep(uHaze.x, uHaze.y, away));
  w *= framed(c.xy / c.w * .5 + .5, position.x < .5 ? A : B);
  w *= uDots;
  if (w < .02 || (k <= 0. && uRise < .5)) { gl_Position = vec4(2., 2., 2., 1.); vSide = vec2(0.); vPaper = 0.; return; }
  float half_ = w * .5 + 1.;
  vec2 side = vec2(-d.y, d.x) * position.y * half_ + d * (position.x * 2. - 1.) * min(w * .35, 1.2 * uDots);
  c.xy += side / uRes * 2. * c.w;
  gl_Position = c;
  vSide = vec2(position.y * half_, w);
}
`

const lineFragment = /* glsl */ `
precision highp float;
in vec2 vSide;
in float vPaper;
out vec4 color;
uniform vec3 uInk, uPaper;
void main() {
  color = vec4(mix(uInk, uPaper, step(.5, vPaper)), clamp(vSide.y * .5 - abs(vSide.x) + .5, 0., 1.) * min(1., vSide.y));
}
`

const shared = (names: (keyof typeof ink)[]): Uniforms => Object.fromEntries(names.map((name) => [name, ink[name]]))

/** For faces. */
export const faceMaterial = (mine: Own, kind: '' | 'TONED' | 'RISING' = '') =>
  new ShaderMaterial({
    defines: kind ? { [kind]: 1 } : {}, glslVersion: GLSL3, vertexShader: faceVertex, fragmentShader: faceFragment, side: DoubleSide,
    uniforms: { ...shared(['uInk', 'uPaper', 'uRes', 'uOrigin', 'uDots', 'uPitch', 'uSun', 'uHaze', 'uFrame', 'uSoft', 'uPlace', 'uShade', 'uShadeAt', 'uShadeSize', 'uNoise', 'uTone', 'uSheet']), ...mine },
  })

/** For the same faces while the shadows are worked out. */
export const shadeMaterial = (mine: Own) =>
  new ShaderMaterial({
    glslVersion: GLSL3, vertexShader: faceVertex, fragmentShader: faceFragment, side: DoubleSide, defines: { SHADE: 1 },
    uniforms: { uTone: { value: 0 }, ...mine }, colorWrite: false,
  })

/** For lines. */
export const lineMaterial = (mine: Own) =>
  new ShaderMaterial({
    glslVersion: GLSL3, vertexShader: lineVertex, fragmentShader: lineFragment, transparent: true, depthWrite: false, side: DoubleSide,
    uniforms: { ...shared(['uInk', 'uPaper', 'uRes', 'uOrigin', 'uDots', 'uFocus', 'uHaze', 'uFrame', 'uSoft', 'uPlace', 'uNoise', 'uSun', 'uShade', 'uShadeAt', 'uShadeSize']), ...mine },
  })

export const pieces = { PLACING, FRAME, TONE, HATCH, STROKES, shared }
