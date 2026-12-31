// Makes src/mind/head.bin: a head cut into flat layers, like a sculpture built from plates.
//
//   node scripts/mind.mjs [CONTOURS.json]
//
// The head is described as a distance field: round shapes melted together, with the eye sockets pressed in. Each
// layer is the outline of that shape at one height, given a thickness. The layers turn about the y axis, so the
// middle of the skull is at x = z = 0. y is 0 at the chin and 2.3 at the crown; the face looks toward +z.
// With a file name it also writes the outlines, which is what the 3D Build of the head is made from.
import { writeFileSync } from 'node:fs'
import * as THREE from 'three'
import { pack } from './pack.mjs'

const BOTTOM = -1.83, TOP = 2.33, LAYERS = 73
const PITCH = (TOP - BOTTOM) / LAYERS, THICK = PITCH * 0.84

const { hypot, min, max, abs, sqrt, sin, cos } = Math
/** Melts two shapes together over a distance of about k. */
const join = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - (h * h * h * k) / 6 }
const press = (a, b, k) => -join(-a, b, k)
const ball = (x, y, z, r) => hypot(x, y, z) - r
const egg = (x, y, z, a, b, c) => { const k0 = hypot(x / a, y / b, z / c), k1 = hypot(x / (a * a), y / (b * b), z / (c * c)); return k1 ? (k0 * (k0 - 1)) / k1 : -min(a, b, c) }
/** A rod from p to q that goes from radius r to radius s. */
const rod = (x, y, z, [px, py, pz], [qx, qy, qz], r, s) => {
  const dx = qx - px, dy = qy - py, dz = qz - pz, ux = x - px, uy = y - py, uz = z - pz
  const t = min(1, max(0, (ux * dx + uy * dy + uz * dz) / (dx * dx + dy * dy + dz * dz)))
  return hypot(ux - dx * t, uy - dy * t, uz - dz * t) - (r + (s - r) * t)
}

export function head(x, y, z) {
  const m = abs(x) // both sides are the same
  // Skull, face and jaw
  let d = egg(x, y - 1.5, z + 0.16, 0.75, 0.82, 0.95)
  d = join(d, egg(x, y - 1.62, z - 0.26, 0.62, 0.52, 0.5), 0.3) // forehead
  d = join(d, egg(x, y - 0.92, z - 0.22, 0.6, 0.72, 0.56), 0.3) // face
  d = join(d, rod(m, y, z, [0.5, 0.52, -0.02], [0.16, 0.2, 0.6], 0.16, 0.17), 0.26) // jaw
  d = join(d, egg(x, y - 0.17, z - 0.72, 0.21, 0.16, 0.18), 0.14) // chin
  d = join(d, ball(m - 0.43, y - 0.98, z - 0.46, 0.2), 0.22) // cheekbones
  d = join(d, egg(x, y - 0.56, z - 0.6, 0.3, 0.24, 0.25), 0.18) // around the mouth
  // Eyes: sockets pressed in, with closed lids in them
  d = join(d, rod(m, y, z, [0.07, 1.355, 0.8], [0.46, 1.36, 0.56], 0.095, 0.085), 0.13) // brow
  d = press(d, egg(m - 0.3, y - 1.16, z - 0.93, 0.24, 0.145, 0.28), 0.12)
  d = join(d, egg(m - 0.29, y - 1.14, z - 0.575, 0.18, 0.115, 0.165), 0.035)
  // Nose
  d = join(d, rod(x, y, z, [0, 1.3, 0.78], [0, 0.86, 1.035], 0.075, 0.09), 0.1)
  d = join(d, ball(x, y - 0.825, z - 1.035, 0.115), 0.08)
  d = join(d, egg(m - 0.125, y - 0.79, z - 0.92, 0.085, 0.075, 0.11), 0.06)
  // Lips, with the line between them
  d = join(d, egg(x, y - 0.58, z - 0.825, 0.23, 0.065, 0.1), 0.05)
  d = join(d, egg(x, y - 0.46, z - 0.815, 0.195, 0.07, 0.1), 0.05)
  d = press(d, egg(x, y - 0.525, z - 0.97, 0.26, 0.018, 0.1), 0.04)
  d = press(d, egg(x, y - 0.335, z - 0.93, 0.2, 0.06, 0.12), 0.09) // under the lower lip
  // Ears: a bowl lying against the head, open to the front
  {
    const a = 0.3, ex = m - 0.7, ez = z + 0.14, u = ex * cos(a) + ez * sin(a), w = -ex * sin(a) + ez * cos(a), v = y - 1.02, tilt = w + v * 0.22
    let ear = egg(u, v, tilt, 0.085, 0.31, 0.2)
    ear = press(ear, egg(u - 0.09, v - 0.03, tilt - 0.03, 0.065, 0.2, 0.115), 0.05)
    d = join(d, ear, 0.09)
  }
  // Neck, with the two muscles that run down from behind the ears
  let neck = rod(x, y, z, [0, 0.7, -0.34], [0, -1.5, -0.46], 0.45, 0.47)
  neck = join(neck, rod(m, y, z, [0.52, 0.7, -0.3], [0.12, -1.35, 0], 0.11, 0.12), 0.15)
  neck = join(neck, egg(x, y + 0.42, z - 0.05, 0.13, 0.2, 0.13), 0.14) // throat
  neck = join(neck, egg(x, y + 2.28, z + 0.42, 1.5, 0.72, 0.8), 0.5) // shoulders begin
  return join(d, neck, 0.16)
}

/** The outlines of the shape at height y, as closed lines of [x, z]. */
function outlines(y) {
  const step = 0.02, from = -1.7, n = Math.round(3.4 / step), value = new Float32Array((n + 1) ** 2)
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) value[j * (n + 1) + i] = head(from + i * step, y, from + j * step)
  const at = (i, j) => value[j * (n + 1) + i], ends = new Map(), points = new Map()
  const cross = (i, j, k, l) => {
    const key = i < k || j < l ? `${i},${j},${k},${l}` : `${k},${l},${i},${j}`
    if (!points.has(key)) { const a = at(i, j), b = at(k, l), t = a / (a - b); points.set(key, [from + (i + (k - i) * t) * step, from + (j + (l - j) * t) * step]) }
    return key
  }
  // Marching squares, each piece with the inside on its left
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], inside = c.map(([a, b]) => at(a, b) < 0), out = [], into = []
    for (let e = 0; e < 4; e++) {
      const f = (e + 1) % 4
      if (inside[e] === inside[f]) continue
      ;(inside[e] ? out : into).push(cross(...c[e], ...c[f]))
    }
    out.forEach((key, k) => ends.set(key, into[k]))
  }
  const lines = []
  while (ends.size) {
    const [start] = ends.keys(), line = []
    for (let key = start; ends.has(key); ) { line.push(points.get(key)); const next = ends.get(key); ends.delete(key); key = next }
    if (line.length > 12) lines.push(line)
  }
  return lines
}

/** Leaves out points that lie within `error` of the line between their neighbours. */
function simplify(line, error) {
  const keep = (from, to) => {
    let far = 0, at = -1
    const [ax, ay] = line[from], [bx, by] = line[to], length = hypot(bx - ax, by - ay) || 1e-9
    for (let i = from + 1; i < to; i++) { const d = abs((bx - ax) * (line[i][1] - ay) - (by - ay) * (line[i][0] - ax)) / length; if (d > far) { far = d; at = i } }
    return far > error ? [...keep(from, at), ...keep(at, to)] : [from]
  }
  const half = Math.floor(line.length / 2)
  return [...keep(0, half), ...keep(half, line.length - 1)].map((i) => line[i])
}

const normal = (x, y, z, e = 0.012) => {
  const n = [head(x + e, y, z) - head(x - e, y, z), head(x, y + e, z) - head(x, y - e, z), head(x, y, z + e) - head(x, y, z - e)], l = hypot(...n) || 1
  return n.map((v) => v / l)
}

const position = [], normals = [], paint = [], index = [], plan = []
// From the crown down: what is on top hides what is below it, so the graphics card can skip that.
for (let layer = LAYERS - 1; layer >= 0; layer--) {
  const y = BOTTOM + (layer + 0.5) * PITCH, low = y - THICK / 2, high = y + THICK / 2
  const lines = outlines(y).map((l) => simplify(l, 0.0035))
  plan.unshift(lines.map((l) => l.map(([x, z]) => [+x.toFixed(4), +z.toFixed(4)])))
  for (const line of lines) {
    const n = line.length
    // The wall. It is lit as if it had the slope of the head, so the face reads as one smooth form.
    let base = position.length / 3
    for (const [x, z] of line) { const v = normal(x, y, z); for (const h of [low, high]) { position.push(x, h, z); normals.push(...v); paint.push(layer * 2) } }
    for (let i = 0; i < n; i++) { const a = base + i * 2, b = base + ((i + 1) % n) * 2; index.push(a, a + 1, b, b, a + 1, b + 1) }
    // Its upper face. The head is always seen from a little above, so the lower one would never show.
    const flat = THREE.ShapeUtils.triangulateShape(line.map(([x, z]) => new THREE.Vector2(x, z)), [])
    base = position.length / 3
    for (const [x, z] of line) { position.push(x, high, z); normals.push(0, 1, 0); paint.push(layer * 2 + 1) }
    for (const [a, b, c] of flat) index.push(base + a, base + c, base + b)
  }
}
const unit = max(...position.map(abs)) / 32767
const geometry = new THREE.BufferGeometry()
geometry.setAttribute('position', new THREE.BufferAttribute(Int16Array.from(position, (v) => Math.round(v / unit)), 3))
geometry.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(normals, (v) => Math.round(v * 127)), 3))
geometry.setAttribute('paint', new THREE.BufferAttribute(Uint8Array.from(paint), 1))
geometry.setIndex(index)
pack('src/mind/head.bin', [{ name: 'head', unit, geometry }])
console.log(`${LAYERS} layers, each ${THICK.toFixed(4)} thick, one every ${PITCH.toFixed(4)}, from y = ${BOTTOM} to ${TOP}`)
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({ layers: LAYERS, bottom: BOTTOM, pitch: PITCH, thick: THICK, outlines: plan }))
