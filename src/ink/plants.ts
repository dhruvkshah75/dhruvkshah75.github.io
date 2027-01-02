// Leaves and palms. Each is a small picture that always faces the viewer. What is stored in it is not ink but how
// dark it has to be at a place before there is ink: outlines come first, and the sunny top of a tuft stays paper longest.
import { BufferAttribute, CanvasTexture, DoubleSide, GLSL3, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, LinearFilter, LinearMipmapLinearFilter, ShaderMaterial, Sphere, Vector3, type Texture } from 'three'
import { seeded } from '../shared/random.ts'
import { pieces, type Own } from './ink.ts'
import type { Kit, V3 } from './kit.ts'

const WIDE = 2048, HIGH = 768
/** Where each picture is: left, top, width and height. */
const LEAVES = Array.from({ length: 8 }, (_, k) => [(k % 8) * 256, 0, 256, 256] as const)
const PALMS = Array.from({ length: 4 }, (_, k) => [k * 512, 256, 512, 512] as const)

type Box = readonly [number, number, number, number]
const grey = (t: number) => `rgb(${Math.round(t * 255)},0,0)`

/** A tuft of leaves: lobes at the top, and the shade gathers below. */
function tuft(c: CanvasRenderingContext2D, x: number, y: number, r: number, random: () => number) {
  const lobes = 5 + Math.floor(random() * 3), lean = (random() - 0.5) * 0.5
  const round = Array.from({ length: lobes }, (_, k) => {
    const t = Math.PI * (1.02 + (0.96 * k) / (lobes - 1)) + lean * 0.4
    return [x + Math.cos(t) * r * 0.74, y + Math.sin(t) * r * 0.55, r * (0.27 + random() * 0.13)] as const
  })
  const blob = (more: number) => {
    c.beginPath()
    for (const [px, py, pr] of round) {
      c.moveTo(px + pr + more, py)
      c.arc(px, py, pr + more, 0, 7)
    }
    c.moveTo(x + r * 0.8 + more, y)
    c.ellipse(x, y + r * 0.04, r * 0.8 + more, r * 0.5 + more, 0, 0, 7)
    c.fill()
  }
  c.fillStyle = grey(0.02)
  blob(3.1)
  const g = c.createLinearGradient(x - r * 0.15, y - r * 0.95, x + r * 0.2, y + r * 0.6)
  g.addColorStop(0, grey(1))
  g.addColorStop(0.3, grey(0.9))
  g.addColorStop(0.52, grey(0.58))
  g.addColorStop(0.76, grey(0.27))
  g.addColorStop(1, grey(0.05))
  c.fillStyle = g
  blob(0)
  // Leaves, as an engraver writes them: little threes and curls.
  c.lineCap = 'round'
  for (let k = 0; k < 11; k++) {
    const px = x + (random() - 0.5) * r * 1.35, py = y + (random() - 0.62) * r * 0.8, s = r * (0.1 + random() * 0.09), t = random() * 6
    c.strokeStyle = grey(0.22 + random() * 0.32)
    c.lineWidth = 2 + random() * 1.5
    c.beginPath()
    c.arc(px, py, s, t, t + 2.4)
    c.arc(px + Math.cos(t + 2.4) * s * 2, py + Math.sin(t + 2.4) * s * 2, s, t + 2.4 + Math.PI, t + Math.PI + 4.6)
    c.stroke()
  }
  // Light leaves in the shade
  for (let k = 0; k < 5; k++) {
    const px = x + (random() - 0.5) * r * 1.2, py = y + (0.05 + random() * 0.35) * r, s = r * (0.07 + random() * 0.07), t = Math.PI + random() * 0.8
    c.strokeStyle = grey(0.72 + random() * 0.2)
    c.lineWidth = 1.8 + random() * 1.5
    c.beginPath()
    c.arc(px, py, s, t, t + 2.2)
    c.stroke()
  }
}

/** Many tufts, the lower ones in front. */
function clump(c: CanvasRenderingContext2D, [x, y, w, h]: Box, random: () => number) {
  const tufts: [number, number, number][] = []
  const rx = w * 0.34, ry = h * 0.3, cx = x + w / 2, cy = y + h * 0.53, count = 19
  for (let k = 0; k < 400 && tufts.length < count; k++) {
    const t = random() * 7, d = Math.sqrt(random()), px = cx + Math.cos(t) * d * rx, py = cy + Math.sin(t) * d * ry
    if (tufts.every(([qx, qy]) => Math.hypot((qx - px) * 0.8, qy - py) > w * 0.083)) tufts.push([px, py, w * (0.1 + random() * 0.045)])
  }
  tufts.sort((p, q) => p[1] - q[1])
  for (const [px, py, r] of tufts) tuft(c, px, py, r, random)
}

/** A palm, seen from the side: ribs that rise, spread and bend down, and narrow leaves that hang from them. */
function palm(c: CanvasRenderingContext2D, [x, y, w, h]: Box, random: () => number) {
  const cx = x + w / 2, cy = y + h * 0.44
  // Angles around the crown, from straight left over the top to straight right, and a few that hang at the back.
  const fronds = [-176, -158, -139, -118, -97, -76, -55, -37, -19, -3, 22, 160].map((degrees, k) => {
    const a = ((degrees + (random() - 0.5) * 9) * Math.PI) / 180, long = w * (0.4 + random() * 0.07), dx = Math.cos(a), dy = Math.sin(a)
    const bend = h * (0.03 + 0.15 * Math.abs(dx))
    return { ex: cx + dx * long, ey: cy + dy * long * 0.84 + bend, bx: cx + dx * long * 0.5, by: cy + dy * long * 0.66 - h * (0.05 + 0.1 * Math.abs(dx)), back: [4, 9, 2, 7, 1, 0, 6, 3, 8, 5, 10, 11][k], side: dx }
  })
  fronds.sort((p, q) => p.back - q.back)
  c.lineCap = 'round'
  for (const f of fronds) {
    const at = (t: number) => [(1 - t) ** 2 * cx + 2 * t * (1 - t) * f.bx + t * t * f.ex, (1 - t) ** 2 * cy + 2 * t * (1 - t) * f.by + t * t * f.ey] as const
    const leaves: (readonly [number, number, number, number, boolean])[] = []
    for (let t = 0.1; t <= 1; t += 0.029) {
      const [px, py] = at(t), [qx, qy] = at(t + 0.02), a = Math.atan2(qy - py, qx - px)
      const long = w * 0.125 * Math.sin(Math.PI * (0.16 + t * 0.74)) * (0.86 + random() * 0.28)
      for (const s of [-1, 1]) {
        const b = a + s * (0.92 - t * 0.5), dx = Math.cos(b), dy = Math.sin(b) + 0.26
        // The leaves on the upper side are in the sun.
        leaves.push([px, py, px + dx * long, py + dy * long, s * Math.sign(f.side || 1) < 0])
      }
    }
    const blade = (px: number, py: number, qx: number, qy: number, wide: number) => {
      const l = Math.hypot(qx - px, qy - py) || 1, nx = (-(qy - py) / l) * wide, ny = ((qx - px) / l) * wide, mx = px + (qx - px) * 0.4, my = py + (qy - py) * 0.4 - 2
      c.beginPath()
      c.moveTo(px, py)
      c.quadraticCurveTo(mx + nx, my + ny, qx, qy)
      c.quadraticCurveTo(mx - nx, my - ny, px, py)
      c.fill()
    }
    // Paper around it first, so that it stands out from what is behind.
    c.strokeStyle = grey(1)
    c.lineWidth = 4.6
    for (const [px, py, qx, qy] of leaves) { c.beginPath(); c.moveTo(px, py); c.lineTo(qx, qy); c.stroke() }
    for (const [px, py, qx, qy, sunny] of leaves) {
      c.fillStyle = grey(sunny ? 0.42 + random() * 0.3 : 0.04 + random() * 0.14)
      blade(px, py, qx, qy, sunny ? 2.9 : 4.4)
    }
    c.strokeStyle = grey(0.02)
    c.lineWidth = 3
    c.beginPath(); c.moveTo(cx, cy); c.quadraticCurveTo(f.bx, f.by, f.ex, f.ey); c.stroke()
  }
  for (let k = 0; k < 5; k++) {
    const px = cx + (k - 2) * 9, py = cy + 9 + (k % 2) * 8
    c.fillStyle = grey(0.02)
    c.beginPath(); c.arc(px, py, 9.5, 0, 7); c.fill()
    c.fillStyle = grey(0.8)
    c.beginPath(); c.arc(px - 2, py - 3, 4.4, 0, 7); c.fill()
  }
}

let atlas: Texture | undefined
function leafAtlas() {
  if (atlas) return atlas
  const canvas = document.createElement('canvas'), random = seeded(11)
  canvas.width = WIDE
  canvas.height = HIGH
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  for (const box of LEAVES) clump(c, box, random)
  for (const box of PALMS) palm(c, box, random)
  atlas = new CanvasTexture(canvas)
  atlas.premultiplyAlpha = false
  atlas.minFilter = LinearMipmapLinearFilter
  atlas.magFilter = LinearFilter
  atlas.anisotropy = 4
  atlas.flipY = false
  return atlas
}

const STRIDE = 13

/** Collects plants. Their trunks go into the Kit, their leaves into this. */
export class Plants {
  private data: number[] = []
  private random: () => number
  private kit: Kit
  /** What their shadows are made of: simple round shapes. */
  readonly crowns: [number, number, number, number][] = []
  order = 0

  constructor(kit: Kit, seed = 3) {
    this.kit = kit
    this.random = seeded(seed)
  }

  private put(box: Box, x: number, y: number, z: number, w: number, h: number, dark: number, flip = this.random() < 0.5) {
    const u = box[0] / WIDE, v = box[1] / HIGH, du = box[2] / WIDE, dv = box[3] / HIGH
    this.data.push(x, y, z, w, h, dark, this.order, flip ? u + du : u, v, flip ? -du : du, dv, this.random(), 0)
  }
  private any<T>(list: readonly T[]) { return list[Math.floor(this.random() * list.length)] }

  /** A tree with a round crown. `size` is how tall it is. */
  tree(x: number, y: number, z: number, size: number, dark = 0) {
    const r = this.random, k = this.kit, wide = size * (0.34 + r() * 0.08), top = y + size * 0.66, lean = (r() - 0.5) * size * 0.12
    k.use({ shade: -0.34, order: this.order, weight: 0.8 }, () => {
      const fork: V3 = [x + lean, y + size * 0.36, z]
      k.beam([x, y - 0.1, z], fork, size * 0.055)
      for (const s of [-1, 0.2, 1]) k.beam(fork, [x + lean + s * wide * 0.62, top - size * 0.02 * Math.abs(s), z + (r() - 0.5) * wide * 0.5], size * 0.03)
    })
    const count = Math.round(8 + size * 0.45)
    this.crowns.push([x + lean, top, z, wide * 0.92])
    for (let i = 0; i < count; i++) {
      // Evenly over the crown, from the top down, with the last ones in front.
      const h = 1 - (i + 0.5) / count * 1.55, a = i * 2.4 + r(), d = Math.sqrt(Math.max(0, 1 - h * h)), s = size * (0.33 + r() * 0.1)
      const dx = Math.cos(a) * d, dz = Math.sin(a) * d
      const shade = 0.66 - 0.32 * h + 0.2 * dx - 0.1 * dz + dark + (r() - 0.5) * 0.08
      this.put(this.any(LEAVES), x + lean + dx * wide * 0.78, top + h * size * 0.24, z + dz * wide * 0.78, s * 1.28, s * 1.12, shade)
    }
  }

  /** A coconut palm. */
  palm(x: number, y: number, z: number, size: number, lean = (this.random() - 0.5) * 0.5, dark = 0) {
    const k = this.kit, parts = 7, path = Array.from({ length: parts + 1 }, (_, i) => {
      const t = i / parts
      return [x + lean * size * 0.5 * t ** 1.7, y + size * 0.82 * t, z] as V3
    })
    k.use({ shade: -0.12, order: this.order, weight: 0.75 }, () => {
      for (let i = 0; i < parts; i++) {
        const w = size * (0.042 - 0.02 * (i / parts)) + (i ? 0 : size * 0.014)
        k.beam(path[i], path[i + 1], w, w, false)
        for (const t of [0.25, 0.75]) {
          const p = path[i].map((v, j) => v + (path[i + 1][j] - v) * t) as unknown as V3
          k.mark([p[0] - w / 2, p[1], p[2] + w / 2], [p[0] + w / 2, p[1] + w * 0.12, p[2] + w / 2], [0, 0, 1], 0.6)
        }
      }
    })
    const [tx, ty, tz] = path[parts], s = size * (0.74 + this.random() * 0.14)
    this.crowns.push([tx, ty + size * 0.02, tz, size * 0.2])
    this.put(this.any(PALMS), tx, ty + s * 0.03, tz + 0.05, s, s, 0.5 + dark)
  }

  get count() { return this.data.length / STRIDE }

  geometry() {
    const g = new InstancedBufferGeometry(), data = new InstancedInterleavedBuffer(new Float32Array(this.data), STRIDE)
    g.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    g.setAttribute('spot', new InterleavedBufferAttribute(data, 3, 0))
    g.setAttribute('size', new InterleavedBufferAttribute(data, 4, 3))
    g.setAttribute('box', new InterleavedBufferAttribute(data, 4, 7))
    g.setAttribute('luck', new InterleavedBufferAttribute(data, 1, 11))
    g.instanceCount = this.count
    const middle = new Vector3(), p = new Vector3()
    let r = 0
    for (let i = 0; i < this.data.length; i += STRIDE) middle.add(p.set(this.data[i], this.data[i + 1], this.data[i + 2]))
    middle.divideScalar(Math.max(1, this.count))
    for (let i = 0; i < this.data.length; i += STRIDE) r = Math.max(r, middle.distanceTo(p.set(this.data[i], this.data[i + 1], this.data[i + 2])) + this.data[i + 3])
    g.boundingSphere = new Sphere(middle, r)
    return g
  }
}

const vertex = /* glsl */ `
in vec3 spot;
in vec4 size, box;
in float luck;
out vec2 vUv;
out vec3 vWorld;
out float vAway;
flat out float vDark;
uniform float uTone;
${pieces.PLACING}
void main() {
  float k = arrived(size.w);
  float grown = k * (2. - k);
  vec3 w = (modelMatrix * vec4(spot, 1.)).xyz;
  vWorld = w;
  if (uTone > .5) w.y = -w.y;
  vec4 v = viewMatrix * vec4(w, 1.);
  float scale = length(modelMatrix[0].xyz), t = (luck - .5) * .5;
  vec2 p = position.xy * size.xy * scale * grown * (uTone > .5 ? vec2(1., -1.) : vec2(1.));
  v.xy += mat2(cos(t), sin(t), -sin(t), cos(t)) * p;
  vAway = -v.z;
  vDark = size.z;
  vUv = box.xy + vec2(position.x + .5, .5 - position.y) * box.zw;
  gl_Position = k > 0. ? projectionMatrix * v : vec4(2., 2., 2., 1.);
}
`

const fragment = /* glsl */ `
precision highp float;
in vec2 vUv;
in vec3 vWorld;
in float vAway;
flat in float vDark;
out vec4 color;
uniform vec3 uInk, uPaper;
uniform vec2 uRes, uHaze;
uniform sampler2D uLeaf;
uniform float uTone, uFill, uDots, uDim;
${pieces.FRAME}${pieces.STROKES}
void main() {
  vec4 t = texture(uLeaf, vUv);
  float a = clamp((t.a - .5) / max(fwidth(t.a), .02) + .5, 0., 1.);
  if (a < .5) discard;
  float haze = smoothstep(uHaze.x, uHaze.y, vAway);
  if (uTone > .5) {
    if (vWorld.y < 0.) discard;
    color = vec4(mix(.75, .3, haze) * uFill, 0., 0., 1.);
    return;
  }
  float d = mix(-.04, mix(vDark, vDark * .72, haze), uFill * uDim);
  float i = clamp((d - t.r) / max(fwidth(t.r), .025) + .5, 0., 1.) * strokes(framed((gl_FragCoord.xy - uOrigin) / uRes, vWorld));
  color = vec4(mix(uPaper, uInk, i), 1.);
}
`

export const leafMaterial = (mine: Own) =>
  new ShaderMaterial({
    glslVersion: GLSL3, vertexShader: vertex, fragmentShader: fragment, side: DoubleSide,
    uniforms: { ...pieces.shared(['uInk', 'uPaper', 'uRes', 'uOrigin', 'uDots', 'uHaze', 'uFrame', 'uSoft', 'uPlace', 'uNoise', 'uTone']), uLeaf: { value: leafAtlas() }, ...mine },
  })
