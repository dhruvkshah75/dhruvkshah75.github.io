// How one drawing becomes the next: its hatching runs out, and its lines leave their places and build the other one. They
// are the same lines all the way. Where one starts or ends behind something it is hidden there, so nothing ever pops up.
import { BufferAttribute, Camera, DoubleSide, GLSL3, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, Scene, ShaderMaterial, Vector2, Vector3, type InterleavedBufferAttribute as Attribute, type Object3D, type PerspectiveCamera } from 'three'
import { ink } from '../ink/ink.ts'
import { LINES, type Stage } from '../ink/stage.ts'
import { seeded } from '../shared/random.ts'

/** So many lines are on the way at most, and at least, if they can be cut into that many. */
const MOST = 2600, LEAST = 700, STRIDE = 16, EACH = 8

/** Lines as they are on the screen: two ends with their depth, how thick, and which part of the picture they belong to. */
export interface Strokes { count: number; data: Float32Array; inks: Vector3[] }
export const strokes = (): Strokes => ({ count: 0, data: new Float32Array(60000 * EACH), inks: [] })

const a = new Vector3(), b = new Vector3(), n = new Vector3(), m = new Vector3(), look = new Vector3()

/** Collects the lines of a drawing that can be seen from the camera, the way the shader for lines would draw them. */
export function collect(into: Strokes, root: Object3D, camera: PerspectiveCamera, colour: Vector3, within: { left: number; right: number; bottom: number; top: number }) {
  const group = into.inks.push(colour) - 1, eye = new Vector3().setFromMatrixPosition(camera.matrixWorld), { uPlace, uFocus } = ink, place = uPlace.value
  camera.updateMatrixWorld()
  root.updateMatrixWorld(true)
  /** Adds the line from a to b, if it is in the picture. */
  const add = (w: number) => {
    a.applyMatrix4(camera.matrixWorldInverse).multiplyScalar(0.9985).applyMatrix4(camera.projectionMatrix)
    b.applyMatrix4(camera.matrixWorldInverse).multiplyScalar(0.9985).applyMatrix4(camera.projectionMatrix)
    if (a.z > 1 || b.z > 1 || into.count * EACH + EACH > into.data.length) return
    // Only the piece of it that lies within the picture
    const dx = b.x - a.x, dy = b.y - a.y
    let s = 0, t = 1
    for (const [by, room] of [[-dx, a.x - within.left], [dx, within.right - a.x], [-dy, a.y - within.bottom], [dy, within.top - a.y]]) {
      if (Math.abs(by) < 1e-9) { if (room < 0) return }
      else if (by < 0) s = Math.max(s, room / by)
      else t = Math.min(t, room / by)
    }
    if (s >= t) return
    n.copy(a).lerp(b, s)
    b.copy(m.copy(a).lerp(b, t))
    a.copy(n)
    into.data.set([a.x, a.y, a.z, b.x, b.y, b.z, w, group], into.count++ * EACH)
  }
  root.traverseVisible((o) => {
    // What is dark on a screen counts as lines that lie close to each other.
    const [wide, high, rows] = (o.userData.rows ?? [0, 0, 0]) as number[]
    for (let i = 0; i < rows; i++) {
      const y = ((i + 0.5) / rows - 0.5) * high
      a.set(-wide / 2, y, 0).applyMatrix4(o.matrixWorld)
      b.set(wide / 2, y, 0).applyMatrix4(o.matrixWorld)
      add(0.9)
    }
    if (!(o instanceof Mesh) || !o.layers.isEnabled(LINES)) return
    const g = o.geometry as InstancedBufferGeometry, own = (o.material as ShaderMaterial).uniforms
    if (own.uLine.value < 0.05) return
    if (o.frustumCulled && g.boundingSphere) {
      // A part of the city that lies outside of what is drawn
      a.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld)
      if (Math.hypot(a.x - place.x, a.z - place.y) > place.z + g.boundingSphere.radius) return
    }
    const e = (g.getAttribute('a') as Attribute).data.array, build = own.uBuild.value, wait = own.uWait.value, rise = own.uRise.value > 0.5, from = own.uFrom.value as Vector3, glass = own.uGlass.value, thick = own.uLine.value
    for (let i = 0; i < g.instanceCount * STRIDE; i += STRIDE) {
      if (into.count * EACH + EACH > into.data.length) return
      const kind = e[i + 13], k = Math.min(1, Math.max(0, build * (1 + wait) - e[i + 15] * wait))
      if (k <= 0 && !rise) continue
      a.set(e[i], e[i + 1], e[i + 2])
      b.set(e[i + 3], e[i + 4], e[i + 5])
      if (rise) { const r = k * k * (3 - 2 * k); a.y *= r; b.y *= r }
      else if (k < 1) { const l = (1 - k) ** 3; a.addScaledVector(from, l); b.addScaledVector(from, l) }
      a.applyMatrix4(o.matrixWorld)
      b.applyMatrix4(o.matrixWorld)
      if (place.z < 1000) {
        // Only the piece of it that lies where there is ink
        const dx = b.x - a.x, dz = b.z - a.z, ox = a.x - place.x, oz = a.z - place.y, r = place.z - place.w * 0.5, A = dx * dx + dz * dz, B = ox * dx + oz * dz, C = ox * ox + oz * oz - r * r
        if (A < 1e-6) { if (C > 0) continue }
        else {
          const D = B * B - A * C
          if (D <= 0) continue
          const s = Math.max(0, (-B - Math.sqrt(D)) / A), t = Math.min(1, (-B + Math.sqrt(D)) / A)
          if (s >= t) continue
          n.copy(a).lerp(b, s)
          b.copy(m.copy(a).lerp(b, t))
          a.copy(n)
        }
      }
      look.copy(a).add(b).multiplyScalar(-0.5).add(eye)
      const f = n.set(e[i + 6], e[i + 7], e[i + 8]).transformDirection(o.matrixWorld).dot(look) > 0, h = m.set(e[i + 9], e[i + 10], e[i + 11]).transformDirection(o.matrixWorld).dot(look) > 0
      let w = kind === 3 ? 0.9 : kind === 2 ? (f ? 0.8 : 0) : !f && !h ? (kind === 1 ? 0 : 0.5 * glass) : f !== h ? 1.55 : kind === 1 ? 0 : 0.85
      w *= e[i + 12] * thick
      if (w < 0.1) continue
      const away = look.length()
      add(w * Math.min(1.7, Math.max(0.3, (uFocus.value / away) ** 0.8)))
    }
  })
}

const vertex = /* glsl */ `
in vec3 a0, b0, a1, b1;
in vec4 pen;
in float luck;
out vec2 vSide;
out vec3 vInk;
uniform float uTime, uPhase, uGroup, uWay, uDots;
uniform vec2 uRes;
uniform vec3 uFrom[8], uTo[8];
const float SPREAD = .95;
float soft(float a, float b, float t) { t = clamp((t - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }
void main() {
  // They leave one after the other, in a wave that runs through the picture.
  float turn = clamp(((a0.x + a1.x) * .25 * uWay + .5) * .72 + luck * .28, 0., 1.);
  float t = clamp(uTime * (1. + SPREAD) - turn * SPREAD, 0., 1.);
  float group = uPhase < .5 ? pen.z : pen.w;
  if ((uPhase < .5) != (t < .5) || group != uGroup) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float e = t < .5 ? 8. * t * t * t * t : 1. - 8. * pow(1. - t, 4.), s = sin(3.14159 * e);
  vec2 wide = vec2(uRes.x / uRes.y, 1.);
  vec2 m0 = (a0.xy + b0.xy) * .5, m1 = (a1.xy + b1.xy) * .5, d = (m1 - m0) * wide;
  vec2 bow = vec2(-d.y, d.x) * (.16 + .1 * luck) * uWay;
  vec2 m = mix(m0, m1, e) + bow * s / wide;
  vec2 h = mix((b0.xy - a0.xy), (b1.xy - a1.xy), e) * .5 * wide;
  h /= wide;
  vec2 A = m - h, B = m + h, dir = (B - A) * uRes;
  float size = length(dir);
  dir = size > 1e-4 ? dir / size : vec2(1., 0.);
  float w = mix(pen.x, pen.y, e) * uDots, half_ = w * .5 + 1.;
  vec2 p = (position.x < .5 ? A : B) + (vec2(-dir.y, dir.x) * position.y * half_ + dir * (position.x * 2. - 1.) * min(w * .35, 1.2 * uDots)) / uRes * 2.;
  float z = uPhase < .5 ? mix(position.x < .5 ? a0.z : b0.z, -1., soft(.0, .2, t)) : mix(-1., position.x < .5 ? a1.z : b1.z, soft(.8, 1., t));
  gl_Position = vec4(p, z, 1.);
  vSide = vec2(position.y * half_, w);
  vInk = mix(uFrom[int(pen.z + .5)], uTo[int(pen.w + .5)], soft(.2, .8, t));
}
`
const fragment = /* glsl */ `
precision highp float;
in vec2 vSide;
in vec3 vInk;
out vec4 color;
void main() { color = vec4(vInk, clamp(vSide.y * .5 - abs(vSide.x) + .5, 0., 1.) * min(1., vSide.y)); }
`

/** A drawing with few lines has them cut into pieces, so that there is enough to build the next one with. */
function cut(s: Strokes, size: Vector2, least: number, shortest: number) {
  const { data, count } = s, long = (o: number) => Math.hypot((data[o] - data[o + 3]) * size.x, (data[o + 1] - data[o + 4]) * size.y) / 2
  if (count >= least) return
  let all = 0
  for (let i = 0; i < count; i++) all += long(i * EACH)
  const piece = Math.max(shortest, all / (least - count))
  for (let i = 0; i < count; i++) {
    const o = i * EACH, n = Math.min(40, Math.round(long(o) / piece)), line = data.slice(o, o + EACH)
    for (let j = 0; j < n; j++) {
      const to = j ? s.count++ * EACH : o
      for (let k = 0; k < 3; k++) { const d = line[k + 3] - line[k]; data[to + k] = line[k] + (d * j) / n; data[to + k + 3] = line[k] + (d * (j + 1)) / n }
      data.set(line.subarray(6), to + 6)
    }
  }
}
/** Takes the longest lines. */
function longest({ count, data }: Strokes, size: Vector2, most: number) {
  const list = Array.from({ length: count }, (_, i) => i * EACH)
  if (count <= most) return list
  const long = (i: number) => Math.hypot((data[i] - data[i + 3]) * size.x, (data[i + 1] - data[i + 4]) * size.y) * (0.4 + data[i + 6])
  return list.map((i) => [i, long(i)] as const).sort((p, q) => q[1] - p[1]).slice(0, most).map(([i]) => i)
}
/** So many groups of lines that point in about the same direction. */
const WAYS = 7
/**
 * Puts them in an order in which the lines of two drawings belong together: first by their direction, so that what lies
 * stays lying and what stands stays standing, and then by their place, so that neighbours stay neighbours.
 */
function ranked(list: number[], { data }: Strokes, size: Vector2) {
  const angle = new Map(list.map((i) => {
    // From -45 to 135 degrees, so that lines that lie and lines that stand are both far from where the count starts.
    const t = Math.atan2((data[i + 4] - data[i + 1]) * size.y, (data[i + 3] - data[i]) * size.x)
    return [i, (((t + Math.PI / 4) % Math.PI) + Math.PI) % Math.PI] as const
  }))
  list.sort((p, q) => angle.get(p)! - angle.get(q)!)
  const out: number[] = []
  for (let w = 0; w < WAYS; w++) {
    const some = list.slice(Math.round((w * list.length) / WAYS), Math.round(((w + 1) * list.length) / WAYS))
    const bins = Math.max(1, Math.round(Math.sqrt(some.length / 2.4))), each = Math.ceil(some.length / bins)
    some.sort((p, q) => data[p] + data[p + 3] - data[q] - data[q + 3])
    for (let b = 0; b < bins; b++) out.push(...some.slice(b * each, (b + 1) * each).sort((p, q) => data[p + 1] + data[p + 4] - data[q + 1] - data[q + 4]))
  }
  return out
}

export function createMorph() {
  const g = new InstancedBufferGeometry(), N = 18, store = new InstancedInterleavedBuffer(new Float32Array(MOST * N), N), random = seeded(2)
  g.setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  for (const [name, size, at] of [['a0', 3, 0], ['b0', 3, 3], ['a1', 3, 6], ['b1', 3, 9], ['pen', 4, 12], ['luck', 1, 16]] as const) g.setAttribute(name, new InterleavedBufferAttribute(store, size, at))
  const inks = () => ({ value: Array.from({ length: 8 }, () => new Vector3()) })
  const u = { uTime: { value: 0 }, uPhase: { value: 0 }, uGroup: { value: 0 }, uWay: { value: 1 }, uFrom: inks(), uTo: inks(), uRes: ink.uRes, uDots: ink.uDots }
  const material = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: vertex, fragmentShader: fragment, uniforms: u, transparent: true, depthWrite: false, side: DoubleSide })
  const mesh = new Mesh(g, material), scene = new Scene(), camera = new Camera()
  mesh.frustumCulled = false
  scene.add(mesh)
  return {
    /** Gives every line its two places. `way` is 1 forwards and -1 backwards. */
    set(from: Strokes, to: Strokes, way: 1 | -1, most = MOST) {
      const size = ink.uRes.value, shortest = 26 * ink.uDots.value
      cut(from, size, LEAST, shortest)
      cut(to, size, LEAST, shortest)
      const P = ranked(longest(from, size, most), from, size), Q = ranked(longest(to, size, most), to, size), count = Math.max(P.length, Q.length), d = store.array as Float32Array
      if (!P.length || !Q.length) return void (g.instanceCount = 0)
      for (let i = 0; i < count; i++) {
        // Where one drawing has fewer lines, some of them split in two on the way, or two become one.
        const p = P[Math.floor((i * P.length) / count)], q = Q[Math.floor((i * Q.length) / count)], A = from.data, B = to.data, o = i * N
        d.set(A.subarray(p, p + 6), o)
        // The end that is closer stays the same end, so that a line does not turn over.
        const same = (A[p + 3] - A[p]) * (B[q + 3] - B[q]) + (A[p + 4] - A[p + 1]) * (B[q + 4] - B[q + 1]) >= 0
        d.set(B.subarray(same ? q : q + 3, same ? q + 3 : q + 6), o + 6)
        d.set(B.subarray(same ? q + 3 : q, same ? q + 6 : q + 3), o + 9)
        d.set([A[p + 6], B[q + 6], A[p + 7], B[q + 7], random()], o + 12)
      }
      store.needsUpdate = true
      g.instanceCount = count
      u.uWay.value = way
      from.inks.forEach((c, i) => u.uFrom.value[i].copy(c))
      to.inks.forEach((c, i) => u.uTo.value[i].copy(c))
    },
    /** Draws those that still belong to the old drawing (phase 0) or already to the new one (phase 1), for one part of it. */
    draw(stage: Stage, time: number, phase: 0 | 1, group: number) {
      u.uTime.value = time
      u.uPhase.value = phase
      u.uGroup.value = group
      stage.renderer.render(scene, camera)
    },
  }
}
