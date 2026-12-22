// A small modelling kit: make a part, stain it, drop it in place. Parts that share a
// material are merged, so a whole module costs a handful of draw calls.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** How many scene units one repeat of the hull textures covers. */
const TILE = 3.2

/** Lays the texture on flat, looking along whichever axis each face points at. */
export function flatUV(g: THREE.BufferGeometry) {
  const p = g.attributes.position, n = g.attributes.normal
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i))
    const [u, v] = x > y && x > z ? [p.getZ(i), p.getY(i)] : y > z ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)]
    uv[i * 2] = u / TILE
    uv[i * 2 + 1] = v / TILE
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}

/** Gives a round part's texture its real size, `around` by `along`, so foil crinkles the same everywhere. */
export function wrapUV(g: THREE.BufferGeometry, around: number, along: number) {
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * around) / TILE, (uv.getY(i) * along) / TILE)
  return g
}

/** How many sides a round part needs to stay within a sixth of a dot of a true circle, as close as any page comes to it. */
export const sidesFor = (r: number) => Math.min(72, Math.max(6, Math.ceil(Math.PI / Math.acos(1 - 0.002 / Math.max(r, 0.004)))))

/**
 * Puts corners that are the same in every respect together. The graphics card then works each of them out once instead of
 * once for every face around it, and that is most of the work these models are.
 */
export function weld(g: THREE.BufferGeometry) {
  const all = Object.entries(g.attributes) as [string, THREE.BufferAttribute][], count = all[0][1].count, index = g.index!
  const fields = all.map(([, a]) => {
    const values = a.array as Float32Array
    for (let i = 0; i < values.length; i++) values[i] += 0 // no minus zeros
    return { bits: new Int32Array(values.buffer, values.byteOffset, values.length), n: a.itemSize }
  })
  let size = 1024
  while (size < count * 2) size *= 2
  const table = new Int32Array(size).fill(-1), to = new Uint32Array(count), kept = new Uint32Array(count)
  let n = 0
  const same = (i: number, j: number) => {
    for (const { bits, n } of fields) for (let k = 0; k < n; k++) if (bits[i * n + k] !== bits[j * n + k]) return false
    return true
  }
  for (let i = 0; i < count; i++) {
    let h = 0
    for (const { bits, n } of fields) for (let k = 0; k < n; k++) h = Math.imul(h ^ bits[i * n + k], 0x9e3779b1) ^ (h >>> 13)
    let at = (h ^ (h >>> 16)) & (size - 1)
    while (table[at] >= 0 && !same(i, kept[table[at]])) at = (at + 1) & (size - 1)
    if (table[at] < 0) {
      table[at] = n
      kept[n++] = i
    }
    to[i] = table[at]
  }
  for (const [name, a] of all) {
    const values = new Float32Array(n * a.itemSize)
    for (let i = 0; i < n; i++) for (let k = 0; k < a.itemSize; k++) values[i * a.itemSize + k] = a.array[kept[i] * a.itemSize + k]
    g.setAttribute(name, new THREE.BufferAttribute(values, a.itemSize))
  }
  const faces = n > 65535 ? new Uint32Array(index.count) : new Uint16Array(index.count)
  for (let i = 0; i < faces.length; i++) faces[i] = to[index.array[i]]
  return g.setIndex(new THREE.BufferAttribute(faces, 1))
}

type Outline = number[][]

/**
 * Carries a closed outline of [radius, height] pairs around the ring from angle a0 to a1. The outline
 * may change on the way: give a function of 0 to 1. `smooth` rounds the corners off in the shading.
 */
export function sweep(outline: Outline | ((t: number) => Outline), a0: number, a1: number, steps = 6, origin = 0, smooth = false) {
  const shape = typeof outline === 'function' ? outline : () => outline
  const pos: number[] = [], nor: number[] = [], uv: number[] = []
  const at = (t: number, i: number) => {
    const o = shape(Math.min(Math.max(t, 0), 1)), a = a0 + (a1 - a0) * t, [r, y] = o[(i + o.length) % o.length]
    return new THREE.Vector3(r * Math.sin(a), y, r * Math.cos(a) - origin)
  }
  const sides = shape(0).length, along = new THREE.Vector3(), round = new THREE.Vector3()
  /** Normal at corner i, as seen from the face between corners f and f + 1. */
  const normal = (t: number, i: number, f: number) => {
    along.copy(at(t + 1e-3, i)).sub(at(t - 1e-3, i))
    if (smooth) round.copy(at(t, i + 1)).sub(at(t, i - 1))
    else round.copy(at(t, f + 1)).sub(at(t, f))
    return along.cross(round).normalize()
  }
  const first = shape(0), run = [0]
  for (let i = 0; i < sides; i++) run.push(run[i] + Math.hypot(first[(i + 1) % sides][0] - first[i][0], first[(i + 1) % sides][1] - first[i][1]))
  for (let s = 0; s < steps; s++)
    for (let i = 0; i < sides; i++) {
      const t0 = s / steps, t1 = (s + 1) / steps
      const corners = [[t0, i], [t1, i], [t1, i + 1], [t0, i + 1]].map(([t, k]) => ({ p: at(t, k), n: normal(t, k, i), u: ((a0 + (a1 - a0) * t) * 12) / TILE, v: run[k] / TILE }))
      for (const k of [0, 1, 2, 0, 2, 3]) pos.push(...corners[k].p), nor.push(...corners[k].n), uv.push(corners[k].u, corners[k].v)
    }
  // Flat ends
  for (const [t, dir] of [[0, -1], [1, 1]]) {
    const a = a0 + (a1 - a0) * t, n = [dir * Math.cos(a), 0, -dir * Math.sin(a)], o = shape(t)
    for (let i = 1; i < sides - 1; i++)
      for (const k of dir > 0 ? [0, i + 1, i] : [0, i, i + 1]) pos.push(...at(t, k)), nor.push(...n), uv.push(o[k][0] / TILE, o[k][1] / TILE)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return g
}

/** Rectangle outline for sweep(), with its corners cut off. */
export const bar = (r0: number, r1: number, y0: number, y1: number, cut = 0): Outline =>
  cut
    ? [[r0 + cut, y0], [r1 - cut, y0], [r1, y0 + cut], [r1, y1 - cut], [r1 - cut, y1], [r0 + cut, y1], [r0, y1 - cut], [r0, y0 + cut]]
    : [[r0, y0], [r1, y0], [r1, y1], [r0, y1]]

/** Round outline for sweep(). */
export const pipe = (r: number, y: number, radius: number, sides = 7): Outline =>
  Array.from({ length: sides }, (_, i) => [r + radius * Math.cos((i / sides) * 2 * Math.PI), y + radius * Math.sin((i / sides) * 2 * Math.PI)])

/** A piece of curved shell for sweep(): from angle p0 to p1 around the hull's own axis, 0 pointing outward and 90 up. */
export const shell = (r: number, y: number, p0: number, p1: number, outer: number, inner: number, n = 6): Outline => {
  const at = (deg: number, radius: number) => [r + radius * Math.cos((deg * Math.PI) / 180), y + radius * Math.sin((deg * Math.PI) / 180)]
  const angles = Array.from({ length: n + 1 }, (_, i) => p0 + ((p1 - p0) * i) / n)
  return [...angles.map((d) => at(d, outer)), ...angles.reverse().map((d) => at(d, inner))]
}

export type Materials = Record<string, THREE.Material>

const unit = new THREE.BoxGeometry()
const tones = new THREE.Color()
const up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1)

export class Kit {
  private parts = new Map<string, THREE.BufferGeometry[]>()

  /** Adds a finished geometry. `tone` multiplies the material's colour, unless it has been stained before. */
  add(material: string, geometry: THREE.BufferGeometry, tone: number | string = 1, matrix?: THREE.Matrix4, stained = false) {
    const g = geometry.clone()
    if (!g.index) g.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i), 1))
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', ...(stained ? ['color'] : [])].includes(name)) g.deleteAttribute(name)
    if (matrix) g.applyMatrix4(matrix)
    if (typeof tone === 'number') tones.setRGB(tone, tone, tone)
    else tones.set(tone)
    if (!stained) {
      const color = new Float32Array(g.attributes.position.count * 3)
      for (let i = 0; i < color.length; i += 3) tones.toArray(color, i)
      g.setAttribute('color', new THREE.BufferAttribute(color, 3))
    }
    const list = this.parts.get(material)
    if (list) list.push(g)
    else this.parts.set(material, [g])
    return this
  }

  box(material: string, size: number[], matrix: THREE.Matrix4, tone: number | string = 1) {
    return this.add(material, flatUV(unit.toNonIndexed().scale(size[0], size[1], size[2])), tone, matrix)
  }

  /** A rod between two points. */
  rod(material: string, from: THREE.Vector3, to: THREE.Vector3, radius: number, tone: number | string = 1, sides = 6) {
    const run = to.clone().sub(from)
    const g = new THREE.CylinderGeometry(radius, radius, run.length(), sides, 1, true)
    return this.add(material, g, tone, new THREE.Matrix4().compose(from.clone().addScaledVector(run, 0.5), new THREE.Quaternion().setFromUnitVectors(up, run.normalize()), one))
  }

  build(materials: Materials, shadows = true) {
    const group = new THREE.Group()
    for (const [name, list] of this.parts) {
      const mesh = new THREE.Mesh(weld(mergeGeometries(list)), materials[name])
      mesh.name = name
      mesh.castShadow = mesh.receiveShadow = shadows && !(materials[name] instanceof THREE.MeshBasicMaterial)
      group.add(mesh)
    }
    return group
  }
}

const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), v4 = new THREE.Vector3(), s4 = new THREE.Vector3(1, 1, 1)

/** Position and rotation as a matrix. */
export const put = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(v4.set(x, y, z), q4.setFromEuler(e4.set(rx, ry, rz)), s4)

/** The same, but standing on the ring at angle `a`, `r` from the hub: +z points outward. */
export const onRing = (origin: number, a: number, r: number, y: number, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().makeTranslation(0, 0, -origin).multiply(m4.makeRotationY(a)).multiply(put(0, y, r, rx, ry, rz))
