import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js'
import { noise } from '../noise.glsl.ts'
import { distances } from './sdf.ts'

// A wall with words standing out of it, lit by one bar of light. Every pixel is traced:
// first to the wall or a letter, then from there back to points along the bar, so the
// letters throw real shadows. One unit is half the height of the window.

const vertexShader = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`

/** Troweled plaster: slope in rg, height in b, speckle in a. Repeats. */
export function plaster(renderer: THREE.WebGLRenderer, size: number) {
  const target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping })
  const quad = new FullScreenQuad(
    new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader: /* glsl */ `varying vec2 vUv;
        ${noise}
        float h(vec2 uv) {
          vec2 q = uv * 6.;
          vec2 w = vec2(fbm(q, 6., 4), fbm(q + 3., 6., 4));
          return fbm(uv * 14. + w, 14., 6) * .6 + fbm(uv * 90., 90., 3) * .16 + fbm(uv * 4., 4., 3) * .5;
        }
        void main() {
          float e = 1.5 / ${size.toFixed(1)}, a = h(vUv);
          vec2 slope = vec2(h(vUv + vec2(e, 0.)) - a, h(vUv + vec2(0., e)) - a) / e;
          gl_FragColor = vec4(slope * .035 + .5, a + .5, hash2(floor(vUv * ${size.toFixed(1)})).x);
        }`,
    }),
  )
  renderer.setRenderTarget(target)
  quad.render(renderer)
  renderer.setRenderTarget(null)
  quad.material.dispose()
  quad.dispose()
  return target.texture
}

const fragmentShader = /* glsl */ `
uniform sampler2D tInk, tWall;
uniform vec2 uHalf;
uniform vec3 uEye;
uniform vec4 uBar;      // x, y, half height, half width
uniform float uBarZ, uPower, uAmbient;
uniform vec2 uDepth;    // how far letters stand out, above and below the line uCut.y
uniform vec4 uCut;      // letters exist left of .x above the line .y, and left of .z below it
uniform vec3 uCool, uWarm;
varying vec2 vUv;

float ink(vec2 p) {
  float d = texture2D(tInk, p / uHalf * .5 + .5).r;
  return max(d, p.x - (p.y > uCut.y ? uCut.x : uCut.z));
}
float tall(float y) { return y > uCut.y ? uDepth.x : uDepth.y; }
vec2 slope(vec2 p) {
  const float e = .004;
  return normalize(vec2(ink(p + vec2(e, 0.)) - ink(p - vec2(e, 0.)), ink(p + vec2(0., e)) - ink(p - vec2(0., e))) + 1e-6);
}

// Walks from a point toward the light. How closely it passes the letters, over them as well
// as beside them, is how much of the bar is hidden, so shadows are soft on every side.
float clear(vec3 P, vec3 L) {
  vec3 d = L - P;
  float len = length(d), t = .010 / len, s = 1.;
  for (int i = 0; i < 13; i++) {
    vec3 at = P + d * t;
    float q = max(ink(at.xy), at.z - tall(at.y));
    if (q < .0008) return 0.;
    s = min(s, q * 6. / (t * len + .02));
    t += max(q, .008) / len;
    if (t > 1.) break;
  }
  return s * s * (3. - 2. * s);
}

vec3 aces(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }

void main() {
  vec2 screen = (vUv * 2. - 1.) * uHalf;
  vec3 rd = normalize(vec3(screen, 0.) - uEye);
  float deep = tall(screen.y);
  vec3 top = uEye + rd * ((deep - uEye.z) / rd.z), wall = uEye + rd * (-uEye.z / rd.z);

  // What does this pixel see: the face of a letter, its side, or the wall?
  vec3 P = wall, N = vec3(0., 0., 1.);
  float letter = 0., face = 0.;
  float d = ink(top.xy);
  if (d < 0.) {
    P = top;
    letter = face = 1.;
    float edge = smoothstep(-.011, 0., d); // softened rim
    if (edge > 0.) N = normalize(vec3(slope(top.xy) * edge * 1.1, 1.));
  } else {
    vec2 run = wall.xy - top.xy;
    float len = length(run) + 1e-5, s = 0.;
    for (int i = 0; i < 9; i++) {
      s += max(d, .0015) / len;
      if (s > 1.) break;
      d = ink(top.xy + run * s);
      if (d < .0012) {
        P = vec3(top.xy + run * s, deep * (1. - s));
        N = vec3(slope(P.xy), 0.);
        letter = 1.;
        break;
      }
    }
  }

  vec4 skin = texture2D(tWall, P.xy * .55 + letter * .37);
  vec2 bump = (skin.rg - .5) * (letter > .5 ? .035 : .16);
  if (letter < .5 || face > .5) N = normalize(N + vec3(-bump, 0.));
  float albedo = letter > .5 ? .84 : .42 + (skin.b - .5) * .10;
  // The corner where a letter meets the wall is always a little darker.
  float corner = letter > .5 ? 1. : .45 + .55 * smoothstep(0., .07, d);

  vec3 light = vec3(0.);
  for (int k = 0; k < 6; k++) {
    // The bar runs from cool at its foot to warm at its head, and from cool to warm across
    // its width: hardly there in the light itself, but it paints the edges of the shadows.
    float side = float(k - (k / 3) * 3) - 1.;
    float up = (float(k) + .5) / 6. * 2. - 1.;
    vec3 L = vec3(uBar.x + side * .034, uBar.y + up * uBar.z, uBarZ), to = L - P;
    float dd = dot(to, to), nl = dot(N, to) * inversesqrt(dd);
    if (nl <= 0.) continue;
    float seen = face > .5 ? 1. : clear(P + N * .003, L);
    light += (side < 0. ? uCool : side > 0. ? uWarm : 3. - uCool - uWarm) * nl * seen / (dd + .035);
  }
  vec3 col = albedo * (light / 6. * uPower * .62 + uAmbient * corner * vec3(.80, .90, 1.1));

  // The bar itself, and the air around it.
  vec3 at = uEye + rd * ((uBarZ - uEye.z) / rd.z);
  vec2 q = abs(at.xy - uBar.xy) - vec2(uBar.w, uBar.z) + uBar.w;
  float b = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uBar.w;
  float px = 1.2 * fwidth(at.y);
  float on = uBar.z > .001 ? 1. : 0.;
  col += on * uPower * vec3(1., .98, .95) * (.0022 / (b * b * 6. + .010) + .05 * exp(-max(b, 0.) * 5.));
  col = mix(col, vec3(1., .99, .97) * (.25 + 6. * uPower), on * smoothstep(px, -px, b));

  col = pow(aces(col), vec3(1. / 2.2));
  col += (skin.a - .5) * .012;
  gl_FragColor = vec4(col, 1.);
}`

export function createRelief(renderer: THREE.WebGLRenderer, wall: THREE.Texture) {
  const uniforms = {
    tInk: { value: null as THREE.DataTexture | null },
    tWall: { value: wall },
    uHalf: { value: new THREE.Vector2(1, 1) },
    uEye: { value: new THREE.Vector3(0, 0, 3.4) },
    uBar: { value: new THREE.Vector4(0, 0, 0.4, 0.011) },
    uBarZ: { value: 0.3 },
    uPower: { value: 1 },
    uDepth: { value: new THREE.Vector2(0.13, 0.05) },
    uAmbient: { value: 0.12 },
    uCut: { value: new THREE.Vector4(99, 0, 99, 0) },
    uCool: { value: new THREE.Color(0.35, 0.8, 1.75) },
    uWarm: { value: new THREE.Color(1.75, 0.95, 0.4) },
  }
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader }))
  // A traced picture has no edges for the GPU to smooth, so it gets a pass of its own.
  const traced = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const smooth = new THREE.ShaderMaterial({ ...FXAAShader, uniforms: { tDiffuse: { value: traced.texture }, resolution: { value: new THREE.Vector2() } } })
  const finish = new FullScreenQuad(smooth)
  const canvas = document.createElement('canvas')
  const c = canvas.getContext('2d', { willReadFrequently: true })!

  /** Raises whatever `draw` paints. It works in CSS pixels of a window `w` by `h`. */
  function press(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
    const scale = Math.min(1, 1024 / Math.max(w, h))
    canvas.width = Math.round(w * scale)
    canvas.height = Math.round(h * scale)
    c.setTransform(scale, 0, 0, scale, 0, 0)
    c.fillStyle = '#fff'
    draw(c)
    const { data } = c.getImageData(0, 0, canvas.width, canvas.height)
    const alpha = new Uint8Array(canvas.width * canvas.height)
    for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3]
    const d = distances(alpha, canvas.width, canvas.height)
    const half = new Uint16Array(d.length)
    const unit = 2 / canvas.height
    // Rows are stored bottom up, the way the shader reads them.
    for (let y = 0; y < canvas.height; y++)
      for (let x = 0; x < canvas.width; x++) half[(canvas.height - 1 - y) * canvas.width + x] = THREE.DataUtils.toHalfFloat(d[y * canvas.width + x] * unit)
    uniforms.tInk.value?.dispose()
    const t = new THREE.DataTexture(half, canvas.width, canvas.height, THREE.RedFormat, THREE.HalfFloatType)
    t.minFilter = t.magFilter = THREE.LinearFilter
    t.needsUpdate = true
    uniforms.tInk.value = t
    uniforms.uHalf.value.set(w / h, 1)
  }

  const size = new THREE.Vector2()
  function draw() {
    renderer.getDrawingBufferSize(size)
    if (traced.width !== size.x || traced.height !== size.y) traced.setSize(size.x, size.y)
    smooth.uniforms.resolution.value.set(1 / size.x, 1 / size.y)
    renderer.setRenderTarget(traced)
    quad.render(renderer)
    renderer.setRenderTarget(null)
    finish.render(renderer)
  }

  return { uniforms, press, draw }
}
export type Relief = ReturnType<typeof createRelief>
