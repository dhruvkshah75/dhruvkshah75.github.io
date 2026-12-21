// A small modelling kit: make a part, stain it, drop it in place. Parts that share a
// material are merged, so a whole module costs a handful of draw calls.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** How many scene units one repeat of the hull texture covers. */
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

/** A closed outline of [radius, height] pairs carried around the ring from angle a0 to a1. */
export function sweep(outline: number[][], a0: number, a1: number, steps = 6, origin = 0) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = []
  const at = ([r, y]: number[], a: number) => [r * Math.sin(a), y, r * Math.cos(a) - origin]
  const quad = (a: number[], b: number[], c: number[], d: number[], n: number[][], t: number[][]) => {
    for (const k of [0, 1, 2, 0, 2, 3]) pos.push(...[a, b, c, d][k]), nor.push(...n[k]), uv.push(...t[k])
  }
  let run = 0
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length]
    const l = Math.hypot(q[0] - p[0], q[1] - p[1])
    const nr = (q[1] - p[1]) / l, ny = -(q[0] - p[0]) / l
    for (let s = 0; s < steps; s++) {
      const b0 = a0 + ((a1 - a0) * s) / steps, b1 = a0 + ((a1 - a0) * (s + 1)) / steps
      const n0 = [nr * Math.sin(b0), ny, nr * Math.cos(b0)], n1 = [nr * Math.sin(b1), ny, nr * Math.cos(b1)]
      const u0 = (b0 * p[0]) / TILE, u1 = (b1 * p[0]) / TILE, v0 = run / TILE, v1 = (run + l) / TILE
      quad(at(p, b0), at(p, b1), at(q, b1), at(q, b0), [n0, n1, n1, n0], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]])
    }
    run += l
  })
  // Flat ends
  for (const [a, dir] of [[a0, -1], [a1, 1]]) {
    const n = [dir * Math.cos(a), 0, -dir * Math.sin(a)]
    for (let i = 1; i < outline.length - 1; i++) {
      const tri = dir > 0 ? [outline[0], outline[i + 1], outline[i]] : [outline[0], outline[i], outline[i + 1]]
      for (const p of tri) pos.push(...at(p, a)), nor.push(...n), uv.push(p[0] / TILE, p[1] / TILE)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return g
}

/** Rectangle outline for sweep(), with its corners cut off. */
export const bar = (r0: number, r1: number, y0: number, y1: number, cut = 0) =>
  cut
    ? [[r0 + cut, y0], [r1 - cut, y0], [r1, y0 + cut], [r1, y1 - cut], [r1 - cut, y1], [r0 + cut, y1], [r0, y1 - cut], [r0, y0 + cut]]
    : [[r0, y0], [r1, y0], [r1, y1], [r0, y1]]

/** Round outline for sweep(). */
export const pipe = (r: number, y: number, radius: number, sides = 7) =>
  Array.from({ length: sides }, (_, i) => [r + radius * Math.cos((i / sides) * 2 * Math.PI), y + radius * Math.sin((i / sides) * 2 * Math.PI)])

export type Materials = Record<string, THREE.Material>

const unit = new THREE.BoxGeometry()
const tones = new THREE.Color()

export class Kit {
  private parts = new Map<string, THREE.BufferGeometry[]>()

  /** Adds a finished geometry. `tone` multiplies the material's colour. */
  add(material: string, geometry: THREE.BufferGeometry, tone: number | string = 1, matrix?: THREE.Matrix4) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone()
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name)
    if (matrix) g.applyMatrix4(matrix)
    if (typeof tone === 'number') tones.setRGB(tone, tone, tone)
    else tones.set(tone)
    const color = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < color.length; i += 3) tones.toArray(color, i)
    g.setAttribute('color', new THREE.BufferAttribute(color, 3))
    const list = this.parts.get(material)
    if (list) list.push(g)
    else this.parts.set(material, [g])
    return this
  }

  box(material: string, size: number[], matrix: THREE.Matrix4, tone: number | string = 1) {
    return this.add(material, flatUV(unit.toNonIndexed().scale(size[0], size[1], size[2])), tone, matrix)
  }

  build(materials: Materials, shadows = true) {
    const group = new THREE.Group()
    for (const [name, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), materials[name])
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
