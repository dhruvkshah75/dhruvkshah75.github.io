// What every drawing is built from. A Kit collects faces, which are hatched, and lines, which are inked, at the same time:
// whoever adds a box also adds its twelve edges. Each edge knows the two faces beside it. The shader can tell from that
// whether it is part of the outline as seen from the camera (drawn strongly), a corner (drawn finely) or out of sight.
import { Box3, BufferGeometry, DynamicDrawUsage, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBuffer, InterleavedBufferAttribute, Matrix4, ShapeUtils, Sphere, Vector2, Vector3, BufferAttribute } from 'three'

export type V2 = readonly [number, number]
export type V3 = readonly [number, number, number]

/** What a surface is made of. The numbers are used in the shader, see ink.ts. */
export const PLAIN = 0, ASHLAR = 1, RUBBLE = 2, PLATE = 3, DARK = 4,
  /** Fronts of buildings: single windows, bands of them, upright fins, sheets of glass, and a net of steel. */
  GRID = 5, BANDS = 6, FINS = 7, GLASS = 8, NET = 9,
  /** Dots that make up a picture, see pictures.ts. Its uv are dots of the sheet of pictures. */
  PICTURE = 10,
  /** Nothing but ink. */
  SOLID = 11,
  /** Smooth paper, on which every line is as even as with a ruler. */
  RULED = 12

/** How a surface is drawn. */
export interface Look {
  /** Lighter above 0, darker below. */
  shade?: number
  mode?: number
  /** When it is put in its place while the drawing is being built, from 0 for the first to 1 for the last. */
  order?: number
  /** How strong its lines are. */
  weight?: number
  seed?: number
}

interface PrismOptions {
  holes?: V2[][]
  front?: boolean
  back?: boolean
  sides?: boolean
  /** How the sides are drawn, if not like the front. */
  side?: Look
  /** Corners that are less sharp than this, in degrees, count as part of a curve. */
  soft?: number
}

/** One height of a tower: how much larger its plan is there, and where. */
export interface Level { y: number; s?: number; sz?: number; turn?: number; x?: number; z?: number }

const STRIDE = 12, EDGE = 16
const CORNER = 0, CURVE = 1, MARK = 2, WIRE = 3
const UP = new Vector3(0, 1, 0)
const a = new Vector3(), b = new Vector3(), n = new Vector3(), u = new Vector3(), v = new Vector3()

/** Points on a circle, counted from angle `from` to `to`. */
export function arc(cx: number, cy: number, r: number, from: number, to: number, steps: number, ry = r): V2[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = from + ((to - from) * i) / steps
    return [cx + Math.cos(t) * r, cy + Math.sin(t) * ry] as const
  })
}

const area = (ring: readonly V2[]) => ring.reduce((sum, p, i) => { const q = ring[(i + 1) % ring.length]; return sum + p[0] * q[1] - q[0] * p[1] }, 0)

export class Kit {
  private v: number[] = []
  private i: number[] = []
  private e: number[] = []
  private m = new Matrix4()
  private look = { shade: 0, mode: PLAIN, order: 0, weight: 1, seed: 0.5 }

  /** Draws everything in `make` with this look. */
  use(look: Look, make: () => void) {
    const before = this.look
    this.look = { ...before, ...look }
    make()
    this.look = before
    return this
  }

  /** Moves everything in `make`, and turns it around the upright axis. */
  at(x: number, y: number, z: number, make: () => void, turn = 0, size = 1) {
    return this.by(new Matrix4().makeRotationY(turn).scale(new Vector3(size, size, size)).setPosition(x, y, z), make)
  }
  by(move: Matrix4, make: () => void) {
    const before = this.m
    this.m = before.clone().multiply(move)
    make()
    this.m = before
    return this
  }

  private to(p: V3) {
    return new Vector3(p[0], p[1], p[2]).applyMatrix4(this.m)
  }
  private turn(p: V3) {
    return new Vector3(p[0], p[1], p[2]).transformDirection(this.m)
  }

  /** A flat face with its corners in order, as seen from the front. With `normals` it is part of something round. */
  face(points: readonly V3[], uv?: readonly V2[], normals?: readonly V3[]) {
    const P = points.map((p) => this.to(p)), { v: out, i: index, look } = this, start = out.length / STRIDE
    n.set(0, 0, 0)
    P.forEach((p, k) => {
      const q = P[(k + 1) % P.length]
      n.x += (p.y - q.y) * (p.z + q.z)
      n.y += (p.z - q.z) * (p.x + q.x)
      n.z += (p.x - q.x) * (p.y + q.y)
    })
    n.normalize()
    if (Math.abs(n.y) > 0.98) u.set(1, 0, 0)
    else u.crossVectors(UP, n).normalize()
    v.crossVectors(n, u)
    const N = normals?.map((m) => this.turn(m))
    P.forEach((p, k) => {
      const m = N ? N[k] : n
      out.push(p.x, p.y, p.z, m.x, m.y, m.z, uv ? uv[k][0] : p.dot(u), uv ? uv[k][1] : p.dot(v), look.shade, look.mode, look.seed, look.order)
      if (k > 1) index.push(start, start + k - 1, start + k)
    })
    return this
  }

  private line(p: V3, q: V3, n1: V3, n2: V3, kind: number, weight: number) {
    const A = this.to(p), B = this.to(q), N1 = this.turn(n1), N2 = this.turn(n2)
    this.e.push(A.x, A.y, A.z, B.x, B.y, B.z, N1.x, N1.y, N1.z, N2.x, N2.y, N2.z, weight * this.look.weight, kind, this.look.seed, this.look.order)
  }
  /** An edge between two faces with these normals. */
  edge(p: V3, q: V3, n1: V3, n2: V3, weight = 1) { this.line(p, q, n1, n2, CORNER, weight) }
  /** A line of a round surface. It is only drawn where it is the outline. */
  curve(p: V3, q: V3, n1: V3, n2: V3, weight = 1) { this.line(p, q, n1, n2, CURVE, weight) }
  /** A line drawn on a face. */
  mark(p: V3, q: V3, normal: V3, weight = 0.6) { this.line(p, q, normal, normal, MARK, weight) }
  /** A line in the air: a rope, a cable, a railing far away. */
  wire(p: V3, q: V3, weight = 0.8) { this.line(p, q, [0, 1, 0], [0, 1, 0], WIRE, weight) }
  wires(points: readonly V3[], weight = 0.8) {
    for (let k = 1; k < points.length; k++) this.wire(points[k - 1], points[k], weight)
  }

  /** A shape drawn in x and y, and pulled along z. */
  prism(outline: readonly V2[], z0: number, z1: number, { holes = [], front = true, back = true, sides = true, side, soft = 24 }: PrismOptions = {}) {
    const rings = [outline, ...holes].map((ring, k) => ((area(ring) > 0) === !k ? [...ring] : [...ring].reverse()))
    const flat = rings.flat()
    const { v: out, i: index, look } = this
    for (const [on, z, way] of [[front, z1, 1], [back, z0, -1]] as const) {
      if (!on) continue
      const start = out.length / STRIDE, N = this.turn([0, 0, way])
      for (const p of flat) {
        const P = this.to([p[0], p[1], z])
        out.push(P.x, P.y, P.z, N.x, N.y, N.z, p[0] * way, p[1], look.shade, look.mode, look.seed, look.order)
      }
      for (const [i, j, k] of ShapeUtils.triangulateShape(rings[0].map((p) => new Vector2(...p)), rings.slice(1).map((r) => r.map((p) => new Vector2(...p))))) {
        if (way > 0) index.push(start + i, start + j, start + k)
        else index.push(start + i, start + k, start + j)
      }
    }
    const cos = Math.cos((soft * Math.PI) / 180)
    for (const ring of rings) {
      const count = ring.length
      const ns = ring.map((p, k) => {
        const q = ring[(k + 1) % count], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1
        return [dy / l, -dx / l, 0] as V3
      })
      const smooth = ns.map((m, k) => { const w = ns[(k + count - 1) % count]; return m[0] * w[0] + m[1] * w[1] > cos })
      const mid = (k: number): V3 => {
        const m = ns[k % count], w = ns[(k + count - 1) % count], x = m[0] + w[0], y = m[1] + w[1], l = Math.hypot(x, y) || 1
        return [x / l, y / l, 0]
      }
      let s = 0
      for (let k = 0; k < count; k++) {
        const p = ring[k], q = ring[(k + 1) % count], l = Math.hypot(q[0] - p[0], q[1] - p[1])
        if (l < 1e-6) continue
        const from = smooth[k] ? mid(k) : ns[k], to = smooth[(k + 1) % count] ? mid(k + 1) : ns[k]
        if (sides) {
          const make = () => this.face(
            [[p[0], p[1], z1], [p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1]],
            Math.abs(ns[k][0]) > 0.98 ? [[z1, p[1]], [z0, p[1]], [z0, q[1]], [z1, q[1]]] : [[z1, s], [z0, s], [z0, s + l], [z1, s + l]],
            [from, from, to, to])
          if (side) this.use(side, make)
          else make()
          this.line([p[0], p[1], z0], [p[0], p[1], z1], ns[(k + count - 1) % count], ns[k], smooth[k] ? CURVE : CORNER, 1)
        }
        const other = (way: number): V3 => (sides ? ns[k] : [0, 0, -way])
        if (front) this.edge([p[0], p[1], z1], [q[0], q[1], z1], [0, 0, 1], other(1))
        if (back) this.edge([p[0], p[1], z0], [q[0], q[1], z0], [0, 0, -1], other(-1))
        s += l
      }
    }
    return this
  }

  /** A tower over this plan, drawn in x and z. At every level the plan can be larger, smaller, moved or turned. */
  loft(plan: readonly V2[], levels: readonly Level[], { soft = 24, top = true, seams = 0, lid }: { soft?: number; top?: boolean; seams?: number; lid?: Look } = {}) {
    const ring = area(plan) > 0 ? [...plan].reverse() : [...plan], count = ring.length, cos = Math.cos((soft * Math.PI) / 180)
    const along = [0]
    ring.forEach((p, k) => { const q = ring[(k + 1) % count]; along.push(along[k] + Math.hypot(q[0] - p[0], q[1] - p[1])) })
    const at = ({ y, s = 1, sz = s, turn = 0, x = 0, z = 0 }: Level) => {
      const c = Math.cos(turn), d = Math.sin(turn)
      return ring.map(([px, pz]) => { const u = px * s, w = pz * sz; return [x + u * c + w * d, y, z - u * d + w * c] as V3 })
    }
    const rows = levels.map(at)
    for (let j = 1; j < rows.length; j++) {
      const lo = rows[j - 1], hi = rows[j], y0 = levels[j - 1].y, y1 = levels[j].y
      const ns = lo.map((p, k): V3 => {
        const q = lo[(k + 1) % count], r = hi[k]
        a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2])
        b.set(r[0] - p[0], r[1] - p[1], r[2] - p[2])
        // Where a level is only a point, the other end says where the wall looks.
        if (a.lengthSq() < 1e-9) { const t = hi[(k + 1) % count]; a.set(t[0] - r[0], t[1] - r[1], t[2] - r[2]) }
        a.cross(b).normalize()
        return [a.x, a.y, a.z]
      })
      const level = y1 - y0 < 1e-4
      for (let k = 0; k < count; k++) {
        const q = (k + 1) % count, w = (k + count - 1) % count, m = ns[k], dot = (p: V3, r: V3) => p[0] * r[0] + p[1] * r[1] + p[2] * r[2]
        const mix = (p: V3, r: V3): V3 => { const x = p[0] + r[0], y = p[1] + r[1], z = p[2] + r[2], l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l] }
        const before = dot(ns[w], m) > cos, after = dot(ns[q], m) > cos
        if (level) {
          // A ledge, where the tower steps back.
          this.use(lid ?? { mode: PLAIN }, () => this.face([lo[k], lo[q], hi[q], hi[k]]))
        } else {
          const from = before ? mix(ns[w], m) : m, to = after ? mix(ns[q], m) : m
          this.face([lo[k], lo[q], hi[q], hi[k]], [[along[k], y0], [along[k + 1], y0], [along[k + 1], y1], [along[k], y1]], [from, to, to, from])
          this.line(lo[k], hi[k], ns[w], m, before ? CURVE : CORNER, 1)
        }
        const next = j + 1 < rows.length
        if (!next) this.edge(hi[k], hi[q], m, [0, 1, 0])
        else if (level || levels[j + 1].y - y1 < 1e-4) this.edge(hi[k], hi[q], m, level ? m : [0, 1, 0])
        else if (seams) this.mark(hi[k], hi[q], m, seams)
      }
    }
    if (top) {
      const last = rows[rows.length - 1], flat = ring.map(([x, z]) => new Vector2(x, -z))
      const back = this.look
      this.look = { ...back, mode: PLAIN, ...lid }
      // The plan may have corners that point inwards, so it is cut into triangles.
      for (const [i, j, k] of ShapeUtils.triangulateShape(flat, [])) this.face([last[i], last[j], last[k]])
      this.look = back
    }
    return this
  }

  /** A box that stands on y, in the middle of x and z. `taper` is how much narrower it is at the top. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, { taper = 0, taperZ = taper, top = true, bottom = false, side }: { taper?: number; taperZ?: number; top?: boolean; bottom?: boolean; side?: Look } = {}) {
    const X = w / 2, Z = d / 2, X1 = X - taper, Z1 = Z - taperZ
    const lo: V3[] = [[x - X, y, z + Z], [x + X, y, z + Z], [x + X, y, z - Z], [x - X, y, z - Z]]
    const hi: V3[] = [[x - X1, y + h, z + Z1], [x + X1, y + h, z + Z1], [x + X1, y + h, z - Z1], [x - X1, y + h, z - Z1]]
    const ns: V3[] = [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]]
    for (let k = 0; k < 4; k++) {
      const q = (k + 1) % 4, make = () => this.face([lo[k], lo[q], hi[q], hi[k]])
      if (side && k % 2) this.use(side, make)
      else make()
      this.edge(lo[k], hi[k], ns[(k + 3) % 4], ns[k])
      this.edge(hi[k], hi[q], ns[k], top ? [0, 1, 0] : [-ns[k][0], 0, -ns[k][2]])
      this.edge(lo[k], lo[q], ns[k], [0, -1, 0])
    }
    if (top) this.face(hi)
    if (bottom) this.face([lo[3], lo[2], lo[1], lo[0]])
    return this
  }

  /** A bar from one point to another. */
  beam(from: V3, to: V3, w: number, h = w, ends = true) {
    a.set(...from)
    b.set(...to)
    const long = b.distanceTo(a), z = b.clone().sub(a).normalize()
    const x = new Vector3().crossVectors(Math.abs(z.y) > 0.99 ? new Vector3(0, 0, -1) : UP, z).normalize(), y = new Vector3().crossVectors(z, x)
    const c = new Vector3(...from)
    return this.by(new Matrix4().makeBasis(x, y, z).setPosition(c), () => {
      const X = w / 2, Y = h / 2
      this.prism([[-X, -Y], [X, -Y], [X, Y], [-X, Y]], 0, long, { front: ends, back: ends })
    })
  }

  /** A shape that is turned around the upright axis. The profile goes from the bottom to the top as [radius, height]. */
  lathe(profile: readonly V2[], sides = 20, { from = 0, to = Math.PI * 2, soft = 24 } = {}) {
    const cos = Math.cos((soft * Math.PI) / 180), whole = to - from > 6.28
    const at = (k: number) => from + ((to - from) * k) / sides
    const bands = profile.slice(1).map((q, j) => {
      const p = profile[j], dr = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dr, dy) || 1
      return [dy / l, -dr / l] as const
    })
    const point = (j: number, t: number): V3 => [Math.cos(t) * profile[j][0], profile[j][1], Math.sin(t) * profile[j][0]]
    const normal = (j: number, t: number): V3 => [Math.cos(t) * bands[j][0], bands[j][1], Math.sin(t) * bands[j][0]]
    const blend = (j: number, k: number): readonly [number, number] => {
      const p = bands[j], q = bands[k]
      if (!q || p[0] * q[0] + p[1] * q[1] < cos) return p
      const x = p[0] + q[0], y = p[1] + q[1], l = Math.hypot(x, y)
      return [x / l, y / l]
    }
    let s = 0
    bands.forEach((_, j) => {
      const l = Math.hypot(profile[j + 1][0] - profile[j][0], profile[j + 1][1] - profile[j][1]), r = Math.max(profile[j][0], profile[j + 1][0])
      const lo = blend(j, j - 1), hi = blend(j, j + 1)
      const round = (m: readonly [number, number], t: number): V3 => [Math.cos(t) * m[0], m[1], Math.sin(t) * m[0]]
      for (let k = 0; k < sides; k++) {
        const t = at(k), t2 = at(k + 1), half = (t + t2) / 2
        // Seen from outside, the angle runs from left to right when it gets smaller.
        this.face([point(j, t2), point(j, t), point(j + 1, t), point(j + 1, t2)], [[-t2 * r, s], [-t * r, s], [-t * r, s + l], [-t2 * r, s + l]],
          [round(lo, t2), round(lo, t), round(hi, t), round(hi, t2)])
        if (whole || k) this.curve(point(j, t), point(j + 1, t), normal(j, t - (t2 - t) / 2), normal(j, half))
        if (!j) this.edge(point(0, t), point(0, t2), normal(0, half), [0, -1, 0])
        const next = bands[j + 1]
        if (next) {
          const soft = bands[j][0] * next[0] + bands[j][1] * next[1] >= cos
          this.line(point(j + 1, t), point(j + 1, t2), normal(j, half), normal(j + 1, half), soft ? CURVE : CORNER, 1)
        } else if (profile[j + 1][0] > 1e-3) this.edge(point(j + 1, t), point(j + 1, t2), normal(j, half), [0, 1, 0])
      }
      s += l
    })
    return this
  }

  /** Starts again from nothing. */
  clear() {
    this.v.length = this.i.length = this.e.length = 0
    return this
  }
  /** Empty geometry with room for so many corners and lines, for things that change all the time. */
  static room(count: number) {
    const g = new BufferGeometry(), data = new InterleavedBuffer(new Float32Array(count * 4 * STRIDE), STRIDE)
    data.setUsage(DynamicDrawUsage)
    Kit.describe(g, data)
    g.setIndex(new BufferAttribute(new Uint16Array(count * 6), 1).setUsage(DynamicDrawUsage))
    return g
  }
  static roomForLines(count: number) {
    const g = Kit.strip(new InstancedInterleavedBuffer(new Float32Array(count * 2 * EDGE), EDGE).setUsage(DynamicDrawUsage) as InstancedInterleavedBuffer)
    g.instanceCount = 0
    return g
  }
  /** Puts what was collected into such geometry. */
  fill(faces: BufferGeometry, lines: InstancedBufferGeometry) {
    const data = (faces.getAttribute('position') as InterleavedBufferAttribute).data, index = faces.getIndex()!
    data.array.set(this.v)
    data.needsUpdate = true
    index.array.set(this.i)
    index.needsUpdate = true
    faces.setDrawRange(0, this.i.length)
    const pens = (lines.getAttribute('a') as InterleavedBufferAttribute).data
    pens.array.set(this.e)
    pens.needsUpdate = true
    lines.instanceCount = this.lines
  }

  get lines() { return this.e.length / EDGE }
  get triangles() { return this.i.length / 3 }

  faces() {
    const g = new BufferGeometry(), data = new InterleavedBuffer(new Float32Array(this.v), STRIDE), box = new Box3(), sphere = new Sphere()
    Kit.describe(g, data)
    const count = this.v.length / STRIDE
    g.setIndex(new BufferAttribute(count > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1))
    for (let k = 0; k < count; k++) box.expandByPoint(a.set(this.v[k * STRIDE], this.v[k * STRIDE + 1], this.v[k * STRIDE + 2]))
    for (let k = 0; k < this.e.length; k += EDGE) box.expandByPoint(a.set(this.e[k], this.e[k + 1], this.e[k + 2])).expandByPoint(a.set(this.e[k + 3], this.e[k + 4], this.e[k + 5]))
    g.boundingBox = box
    g.boundingSphere = box.getBoundingSphere(sphere)
    return g
  }

  private static describe(g: BufferGeometry, data: InterleavedBuffer) {
    g.setAttribute('position', new InterleavedBufferAttribute(data, 3, 0))
    g.setAttribute('normal', new InterleavedBufferAttribute(data, 3, 3))
    g.setAttribute('uv', new InterleavedBufferAttribute(data, 2, 6))
    g.setAttribute('info', new InterleavedBufferAttribute(data, 4, 8))
  }
  private static strip(data: InstancedInterleavedBuffer) {
    const g = new InstancedBufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    g.setAttribute('a', new InterleavedBufferAttribute(data, 3, 0))
    g.setAttribute('b', new InterleavedBufferAttribute(data, 3, 3))
    g.setAttribute('na', new InterleavedBufferAttribute(data, 3, 6))
    g.setAttribute('nb', new InterleavedBufferAttribute(data, 3, 9))
    g.setAttribute('pen', new InterleavedBufferAttribute(data, 4, 12))
    return g
  }

  /** The lines, each as a copy of one small strip. */
  edges(bounds?: Sphere | null) {
    const g = Kit.strip(new InstancedInterleavedBuffer(new Float32Array(this.e), EDGE))
    g.instanceCount = this.lines
    if (bounds) g.boundingSphere = bounds
    return g
  }
}
