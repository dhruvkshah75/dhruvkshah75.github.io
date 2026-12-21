import * as THREE from 'three'
import { AZURE, EMBER, glowing, ICE, metal, surface, type Box, type Down } from './surface.ts'

const FRONT = { declare: 'varying float vFront;', vertex: 'vFront = step(.5, normal.z);' }

const PLATE = /* glsl */ `
uniform vec2 uSize; uniform vec3 uIce;
varying float vFront;
void main() {
  vec3 N = normalize(vN);
  if (vFront < .5) { gl_FragColor = finish(lit(vec3(.03, .037, .046), N, .3, 30.)); return; }
  vec2 p = vUv * uSize;               // from the bottom left, in world units
  vec2 e = min(p, uSize - p);
  // brushed along its length
  float brush = hash(vec2(floor(p.y * 90.), 3.)) * .5 + hash(vec2(floor(p.y * 260.), floor(p.x * .6))) * .5;
  float bevel = smoothstep(.035, .0, min(e.x, e.y));
  N = normalize(vec3((e.x < e.y ? (p.x < uSize.x * .5 ? -1. : 1.) : 0.) * bevel, (e.y <= e.x ? (p.y < uSize.y * .5 ? -1. : 1.) : 0.) * bevel + (brush - .5) * .16, 1.));
  float a = .022 + .012 * brush;
  // pull handles at both ends, a socket screw above and below each
  float hx = e.x - .26;
  float grip = smoothstep(.055, .045, abs(hx)) * smoothstep(.24, .25, e.y);
  N = mix(N, normalize(vec3(hx * (p.x < uSize.x * .5 ? 16. : -16.), 0., 1.)), grip);
  a = mix(a, .11, grip);
  vec2 sp = vec2(hx, e.y - .13);
  float screw = smoothstep(.05, .042, length(sp)) * (1. - smoothstep(.024, .018, length(sp)));
  a = mix(a, .2, screw);
  a *= 1. - .9 * smoothstep(.024, .018, length(sp));
  vec3 c = lit(vec3(.84, .94, 1.) * a, N, mix(.13, .8, max(grip, screw)), mix(16., 60., grip));
  float led = smoothstep(.034, .02, length(p - vec2(uSize.x - .62, uSize.y - .22)));
  c += uIce * led * (1.4 + step(.6, hash(vec2(floor(uTime * 6.), 1.))) * 2.4);
  gl_FragColor = finish(c);
}`

/** One rack-mounted steel front, sized to a box on the page. */
export class Plate {
  readonly mesh: THREE.Mesh
  private readonly size = new THREE.Vector2(1, 1)

  constructor(down?: Down) {
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), surface({ ...FRONT, down, uniforms: { uSize: { value: this.size }, uIce: { value: ICE } }, fragment: PLATE }))
  }

  layout(b: Box, front = -0.01) {
    this.size.set(b.w, b.h)
    this.mesh.scale.set(b.w, b.h, 0.9)
    this.mesh.position.set(b.x, b.y, front - 0.45)
  }
}

const POST = /* glsl */ `
varying float vFront;
void main() {
  float y = fract(vP.y / .3);
  float hole = step(.3, y) * step(y, .7) * step(abs(vUv.x - .5), .19) * vFront;
  gl_FragColor = finish(lit(vec3(.05, .06, .072) * (1. - .93 * hole), normalize(vN), .4 * (1. - hole), 30.));
}`

/** The experience rack: two installed servers, an empty slot, and the posts that hold them. */
export class Units {
  readonly group = new THREE.Group()
  private readonly plates: Plate[]
  private readonly posts: THREE.Mesh[]
  private readonly hole: THREE.Mesh

  constructor(count: number, down: Down) {
    const box = new THREE.BoxGeometry(1, 1, 1)
    this.plates = Array.from({ length: count }, () => new Plate(down))
    const steel = surface({ ...FRONT, down, fragment: POST })
    this.posts = [0, 1, 2, 3].map(() => new THREE.Mesh(box, steel))
    this.hole = new THREE.Mesh(box, metal('.006, .008, .011', 0.02, 10, down))
    this.group.add(...this.plates.map((p) => p.mesh), ...this.posts, this.hole)
  }

  layout(units: Box[], open: Box, floor: number) {
    units.forEach((b, i) => this.plates[i].layout(b))
    const top = units[0].y + units[0].h / 2 + 0.3
    const h = top - floor
    const w = open.w / 2
    this.posts.forEach((m, i) => {
      const back = i > 1
      m.scale.set(0.24, h, 0.12)
      m.position.set(open.x + (i % 2 ? 1 : -1) * (w + (back ? -0.2 : 0.1)), floor + h / 2, back ? -1.9 : -0.09)
    })
    this.hole.scale.set(open.w + 0.2, h, 0.1)
    this.hole.position.set(open.x, floor + h / 2, -2.05)
  }
}

const MODULE = /* glsl */ `
uniform vec2 uSize; uniform vec3 uIce, uAzure; uniform float uOut;
varying float vFront;
void main() {
  vec3 N = normalize(vN);
  if (vFront < .5) { gl_FragColor = finish(lit(vec3(.07, .085, .1), N, .6, 40.) + uAzure * uOut * .02); return; }
  vec2 p = vUv * uSize, e = min(p, uSize - p);
  float bevel = smoothstep(.022, .0, min(e.x, e.y));
  N = normalize(vec3((e.x < e.y ? (p.x < uSize.x * .5 ? -1. : 1.) : 0.) * bevel, (e.y <= e.x ? (p.y < uSize.y * .5 ? -1. : 1.) : 0.) * bevel, 1.));
  float a = .03;
  // latch on the right: a slotted lever
  float lx = uSize.x - p.x;
  float latch = step(.07, lx) * step(lx, .2) * step(.08, e.y);
  float slot = step(.105, lx) * step(lx, .165) * step(.16, e.y) * step(.42, fract(p.y * 16.));
  a = mix(a, .075, latch) * (1. - .8 * slot);
  vec3 c = lit(vec3(.86, .95, 1.) * a, N, .3 + .3 * latch, 36.);
  float led = smoothstep(.03, .018, length(p - vec2(.14, uSize.y * .5)));
  float on = step(.3, hash(vec2(floor(uTime * 5. + p.y), floor(vP.x * 3.) + floor(vP.y * 3.))));
  c += mix(mix(uIce, uAzure, .6) * on * 1.5, uAzure * 4., uOut) * led;
  c += uAzure * uOut * bevel * .5;
  gl_FragColor = finish(c);
}`

/** Skills as hot-swap modules in a chassis: each slides out when you point at it. */
export class Modules {
  readonly group = new THREE.Group()
  private readonly slots: { mesh: THREE.Mesh; size: THREE.Vector2; out: { value: number } }[]
  private readonly cases: THREE.Mesh[]
  hot = -1

  constructor(count: number, groups: number, down: Down) {
    const box = new THREE.BoxGeometry(1, 1, 1)
    this.slots = Array.from({ length: count }, () => {
      const size = new THREE.Vector2(1, 1)
      const out = { value: 0 }
      return { size, out, mesh: new THREE.Mesh(box, surface({ ...FRONT, down, uniforms: { uSize: { value: size }, uIce: { value: ICE }, uAzure: { value: AZURE }, uOut: out }, fragment: MODULE })) }
    })
    const dark = metal('.012, .015, .019', 0.16, 24, down)
    this.cases = Array.from({ length: groups }, () => new THREE.Mesh(box, dark))
    this.group.add(...this.slots.map((s) => s.mesh), ...this.cases)
  }

  layout(slots: Box[], cases: Box[]) {
    slots.forEach((b, i) => {
      const s = this.slots[i]
      s.size.set(b.w, b.h)
      s.mesh.scale.set(b.w, b.h, 1.3)
      s.mesh.position.set(b.x, b.y, -0.65)
    })
    cases.forEach((b, i) => {
      this.cases[i].scale.set(b.w, b.h, 1.6)
      this.cases[i].position.set(b.x, b.y, -0.87)
    })
  }

  frame(dt: number) {
    this.slots.forEach((s, i) => {
      s.out.value += ((i === this.hot ? 1 : 0) - s.out.value) * Math.min(1, dt * 11)
      s.mesh.position.z = -0.65 + s.out.value * 0.42
    })
  }
}

const SOCKET = /* glsl */ `
uniform float uOn; uniform vec3 uAzure, uEmber;
varying float vFront;
void main() {
  vec3 N = normalize(vN);
  vec3 c = lit(vec3(.1, .115, .135), N, .5, 40.);
  if (vFront > .5) {
    vec2 p = vUv - .5;
    float inside = max(step(abs(p.x), .33) * step(abs(p.y + .06), .29), step(abs(p.x), .13) * step(abs(p.y - .3), .1));
    // the eight contacts at the back of an RJ45 port
    float pins = step(.35, abs(fract(p.x * 12.) - .5)) * step(abs(p.x), .29) * step(abs(p.y + .2), .1);
    c = mix(c, vec3(.004) + vec3(.35, .25, .1) * pins * .06, inside);
    vec2 l = abs(vec2(abs(p.x) - .4, p.y - .4));
    float led = step(l.x, .05) * step(l.y, .045);
    c += mix(uEmber * .5, uAzure * 4., uOn) * led;
  }
  gl_FragColor = finish(c);
}`

export const socket = (on: THREE.IUniform<number>, down: Down) =>
  new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), surface({ ...FRONT, down, uniforms: { uOn: on, uAzure: { value: AZURE }, uEmber: { value: EMBER } }, fragment: SOCKET }))

const POINTS = 26
const RINGS = 90
const SIDES = 12

/** The one cable on the site: a braided patch lead that plugs into whatever you point at. */
export class Lead {
  readonly group = new THREE.Group()
  /** The socket to be in, if any. */
  target: THREE.Vector3 | null = null
  private readonly rope: THREE.Mesh
  private readonly head = new THREE.Group()
  private readonly pts = Array.from({ length: POINTS }, () => new THREE.Vector3())
  private readonly old = Array.from({ length: POINTS }, () => new THREE.Vector3())
  private readonly anchor = new THREE.Vector3()
  private readonly curve = new THREE.CatmullRomCurve3(this.pts)
  private seg = 0.2
  private readonly d = new THREE.Vector3()
  private readonly p = new THREE.Vector3()
  private readonly a = new THREE.Vector3()
  private readonly b = new THREE.Vector3()
  private readonly q = new THREE.Quaternion()
  private readonly into = new THREE.Vector3(0, 0.12, 1).normalize()
  private readonly up = new THREE.Vector3(0, 1, 0)

  constructor(down: Down) {
    const g = new THREE.BufferGeometry()
    const count = (RINGS + 1) * (SIDES + 1)
    const uv = new Float32Array(count * 2)
    for (let i = 0; i <= RINGS; i++) for (let s = 0; s <= SIDES; s++) uv.set([s / SIDES, i / RINGS], (i * (SIDES + 1) + s) * 2)
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    const index: number[] = []
    for (let i = 0; i < RINGS; i++)
      for (let s = 0; s < SIDES; s++) {
        const a = i * (SIDES + 1) + s
        index.push(a, a + SIDES + 1, a + 1, a + 1, a + SIDES + 1, a + SIDES + 2)
      }
    g.setIndex(index)
    this.rope = new THREE.Mesh(
      g,
      surface({
        down,
        fragment: /* glsl */ `
void main() {
  // woven sleeve: two sets of strands crossing over and under
  vec2 w = vec2(vUv.x * 7., vUv.y * 190.);
  float over = step(.5, fract((floor(w.x + w.y) + floor(w.x - w.y)) * .5));
  float strand = mix(abs(fract(w.x + w.y) - .5), abs(fract(w.x - w.y) - .5), over);
  float px = fwidth(w.y);
  float relief = mix(smoothstep(.5, .12, strand), .7, smoothstep(.35, .9, px));
  gl_FragColor = finish(lit(vec3(.075, .095, .125) * mix(.35, 1.15, relief), normalize(vN), .34 * relief, 22.));
}`,
      }),
    )
    this.rope.frustumCulled = false
    const box = (w: number, h: number, d: number, y: number, z: number, m: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
      mesh.position.set(0, y, z)
      return mesh
    }
    const rubber = metal('.02, .024, .03', 0.25, 20, down)
    const clear = metal('.12, .15, .18', 0.3, 50, down)
    const gold = metal('.5, .34, .12', 0.9, 60, down)
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.115, 0.3, 16), rubber)
    boot.position.y = 0.27
    const ribs = [0.19, 0.26, 0.33].map((y) => {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.1 - (y - 0.19) * 0.16, 0.012, 8, 20).rotateX(Math.PI / 2), rubber)
      r.position.y = y
      return r
    })
    const latch = box(0.11, 0.3, 0.02, 0.0, 0.155, clear)
    latch.rotation.x = 0.14
    this.head.add(boot, ...ribs, box(0.3, 0.34, 0.22, -0.03, 0, clear), latch, ...[-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5].map((k) => {
      const pin = box(0.018, 0.12, 0.012, -0.13, -0.114, gold)
      pin.position.x = k * 0.032
      return pin
    }))
    this.head.scale.setScalar(1.2)
    this.group.add(this.rope, this.head)
  }

  layout(x: number, top: number, length: number) {
    this.anchor.set(x, top, -0.5)
    this.seg = length / (POINTS - 1)
    this.pts.forEach((p, i) => p.set(x + i * 0.02, top - i * this.seg, -0.5 + (i / POINTS) * 0.8))
    this.old.forEach((p, i) => p.copy(this.pts[i]))
  }

  frame(dt: number) {
    const h = Math.min(dt, 1 / 30)
    const { pts, old, d } = this
    const last = POINTS - 1
    if (h > 0) {
      for (let i = 1; i < POINTS; i++) {
        d.subVectors(pts[i], old[i]).multiplyScalar(0.98)
        old[i].copy(pts[i])
        pts[i].add(d)
        pts[i].y -= (i === last ? 16 : 12) * h * h
      }
      for (let pass = 0; pass < 14; pass++) {
        pts[0].copy(this.anchor)
        if (this.target) pts[last].lerp(this.target, 0.12)
        else pts[last].z += (0.35 - pts[last].z) * 0.02
        for (let i = 0; i < last; i++) {
          d.subVectors(pts[i + 1], pts[i])
          const off = 1 - this.seg / Math.max(d.length(), 1e-4)
          if (i) pts[i].addScaledVector(d, off * 0.5)
          pts[i + 1].addScaledVector(d, -off * (i ? 0.5 : 1))
        }
      }
    }
    // the plug hangs along the cable, or faces into the socket
    d.subVectors(pts[last - 1], pts[last]).normalize()
    if (this.target && pts[last].distanceTo(this.target) < 0.5) d.lerp(this.into, 0.85).normalize()
    this.head.quaternion.slerp(this.q.setFromUnitVectors(this.up, d), 0.35)
    this.head.position.copy(pts[last])

    const pos = this.rope.geometry.attributes.position as THREE.BufferAttribute
    const nrm = this.rope.geometry.attributes.normal as THREE.BufferAttribute
    const { p, a, b } = this
    for (let i = 0; i <= RINGS; i++) {
      this.curve.getPoint(i / RINGS, p)
      this.curve.getTangent(i / RINGS, d)
      a.set(d.y, -d.x, 0).normalize()
      b.crossVectors(d, a)
      for (let s = 0; s <= SIDES; s++) {
        const t = (s / SIDES) * Math.PI * 2
        const nx = a.x * Math.cos(t) + b.x * Math.sin(t)
        const ny = a.y * Math.cos(t) + b.y * Math.sin(t)
        const nz = a.z * Math.cos(t) + b.z * Math.sin(t)
        pos.setXYZ(i * (SIDES + 1) + s, p.x + nx * 0.066, p.y + ny * 0.066, p.z + nz * 0.066)
        nrm.setXYZ(i * (SIDES + 1) + s, nx, ny, nz)
      }
    }
    pos.needsUpdate = nrm.needsUpdate = true
  }

  /** A nudge from the cursor passing by. */
  brush(x: number, y: number, dx: number, dy: number) {
    for (let i = 3; i < POINTS; i++) {
      const near = 1 - Math.hypot(this.pts[i].x - x, this.pts[i].y - y) / 0.8
      if (near > 0) this.pts[i].add(this.d.set(dx, dy, 0).multiplyScalar(near * 0.35))
    }
  }
}

/** A cone of light in the haze under a ceiling spot. */
export function shaft(down: Down) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 1, 1, 56, 1, true),
    surface({
      down,
      fragment: /* glsl */ `
void main() {
  vec3 V = normalize(cameraPosition - vP);
  float edge = pow(clamp(abs(dot(normalize(vN.xz + 1e-4), normalize(V.xz + 1e-4))), 0., 1.), 2.4);
  float drift = .82 + .18 * sin(vP.x * 1.1 + uTime * .25) * sin(vP.y * .9 - uTime * .2);
  gl_FragColor = vec4(uDownTint * edge * drift * pow(clamp(vUv.y, 0., 1.), 1.5) * .085 * min(uDown.w / 9., 1.), 1.);
}`,
      params: { ...glowing, side: THREE.FrontSide },
    }),
  )
  mesh.frustumCulled = false
  return mesh
}

const GROUND = /* glsl */ `
uniform vec3 uBulb;
uniform vec4 uBody;
uniform vec3 uFeet[4];
void main() {
  // wet asphalt: a pool of light, broken up by grain and shallow puddles
  vec2 g = vP.xz;
  float grain = hash(floor(g * 26.)) * .5 + hash(floor(g * 60.)) * .5;
  float puddle = smoothstep(.45, .7, sin(g.x * .9 + 1.7) * sin(g.y * .8 + g.x * .35) + .25 * sin(g.x * 2.7 + g.y));
  // rings where drops land
  vec2 cell = floor(g * 1.6), f = fract(g * 1.6) - .5;
  float beat = fract(uTime * .9 + hash(cell) * 7.);
  float ring = smoothstep(.05, 0., abs(length(f - (vec2(hash(cell + 3.), hash(cell + 7.)) - .5) * .5) - beat * .4)) * (1. - beat) * puddle;
  vec3 N = normalize(vec3((grain - .5) * mix(.5, .03, puddle) + ring * .5, 1., (hash(floor(g * 26.) + 9.) - .5) * mix(.5, .03, puddle)));
  vec3 L = uBulb - vP; float d2 = dot(L, L); L *= inversesqrt(d2);
  vec3 V = normalize(cameraPosition - vP);
  vec2 d = vP.xz - uBody.xy;
  float shade = exp(-dot(d, d) / (uBody.z * uBody.z)) * uBody.w;
  for (int i = 0; i < 4; i++) { vec2 p = vP.xz - uFeet[i].xy; shade = max(shade, exp(-dot(p, p) / (uBody.z * uBody.z * .02)) * uFeet[i].z * uBody.w); }
  vec3 c = from(L, N, V, vec3(.05, .056, .062) * (.6 + .7 * grain) * mix(1., .35, puddle), mix(.1, .8, puddle), 40.) * 26. / (1. + d2 * .16) * vec3(1., .93, .84);
  c = (c + lit(vec3(.02), N, .1, 20.)) * (1. - .85 * shade);
  gl_FragColor = finish(c);
}`

/** The closing shot: a street lamp in the rain, somewhere outside. */
export class Street {
  readonly group = new THREE.Group()
  readonly bulb = { value: new THREE.Vector3() }
  private readonly ground: THREE.Mesh
  private readonly post: THREE.Mesh
  private readonly arm: THREE.Mesh
  private readonly hood: THREE.Mesh
  private readonly glass: THREE.Mesh
  private readonly cone: THREE.Mesh
  private readonly size = { value: 1 }

  constructor(shadow: { body: THREE.IUniform; feet: THREE.IUniform }) {
    const uBulb = this.bulb
    const iron = surface({
      uniforms: { uBulb },
      fragment: 'uniform vec3 uBulb; void main() { vec3 N = normalize(vN), L = uBulb - vec3(0., .5, -.3) - vP; float d2 = dot(L, L); gl_FragColor = finish(lit(vec3(.04, .046, .055), N, .3, 40.) + from(L * inversesqrt(d2), N, normalize(cameraPosition - vP), vec3(.05), .4, 40.) * 6. / (1. + d2 * .5)); }',
    })
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), surface({ uniforms: { uBulb, uBody: shadow.body, uFeet: shadow.feet }, fragment: GROUND }))
    this.post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.075, 1, 16), iron)
    this.arm = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.04, 10, 28, Math.PI / 2), iron)
    this.hood = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.42, 0.24, 32), iron)
    this.glass = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 12), surface({ fragment: 'void main() { gl_FragColor = vec4(vec3(1., .95, .88) * 6., 1.); }' }))
    this.cone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 1, 1, 56, 1, true),
      surface({
        fragment: /* glsl */ `
void main() {
  vec3 V = normalize(cameraPosition - vP);
  float edge = pow(clamp(abs(dot(normalize(vN.xz + 1e-4), normalize(V.xz + 1e-4))), 0., 1.), 2.2);
  float drift = .8 + .2 * sin(vP.x * 1.3 + uTime * .3) * sin(vP.y * 1.1 - uTime * .22);
  gl_FragColor = vec4(vec3(1., .94, .86) * edge * drift * pow(clamp(vUv.y, 0., 1.), 1.7) * .2, 1.);
}`,
        params: { ...glowing, side: THREE.FrontSide },
      }),
    )
    const drops = 900
    const pos = new Float32Array(drops * 6)
    const end = new Float32Array(drops * 2)
    for (let i = 0; i < drops; i++) {
      const p = [(Math.random() - 0.5) * 9, Math.random(), (Math.random() - 0.5) * 5]
      pos.set([...p, ...p], i * 6)
      end[i * 2 + 1] = 1
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(drops * 6), 3))
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(drops * 4), 2))
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1))
    const rain = new THREE.LineSegments(
      g,
      surface({
        uniforms: { uBulb, uHigh: this.size },
        declare: 'attribute float aEnd; uniform float uTime, uHigh; uniform vec3 uBulb;',
        vertex: `
float fall = fract(position.y - uTime * (1.15 + .3 * fract(position.x * 7.)) * 6. / (uHigh * 1.4));
w = vec4(uBulb.x + position.x + aEnd * .02, uBulb.y + .3 * uHigh - fall * uHigh * 1.4 + aEnd * .3, uBulb.z + position.z, 1.);`,
        fragment: /* glsl */ `
uniform vec3 uBulb;
void main() {
  vec3 L = uBulb - vP;
  float down = clamp(L.y / 1.5, 0., 1.);
  float inside = smoothstep(.62, .2, length(L.xz) / max(L.y + .5, .1));
  gl_FragColor = vec4(vec3(.96, .97, 1.) * down * inside * 1.2 / (1. + dot(L, L) * .09), 1.);
}`,
        params: glowing,
      }),
    )
    for (const m of [this.cone, rain, this.ground]) m.frustumCulled = false
    this.group.add(this.ground, this.post, this.arm, this.hood, this.glass, this.cone, rain)
  }

  /** The bulb hangs at (x, y); the ground is at `floor`. */
  layout(x: number, y: number, floor: number) {
    const high = y - floor
    this.size.value = high
    this.bulb.value.set(x, y, -0.4)
    this.ground.scale.set(80, 1, 24)
    this.ground.position.set(0, floor, -4)
    this.post.scale.y = high - 0.25
    this.post.position.set(x + 0.7, floor + (high - 0.25) / 2, -0.4)
    this.arm.position.set(x, y - 0.25, -0.4)
    this.hood.position.set(x, y + 0.36, -0.4)
    this.glass.position.set(x, y + 0.2, -0.4)
    this.cone.scale.set(high * 0.52, high, high * 0.52)
    this.cone.position.set(x, floor + high / 2 + 0.15, -0.4)
  }
}
