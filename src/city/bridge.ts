// A great suspension bridge: stepped steel towers, two main cables, a rope every few metres and a truss under the road.
// One unit is four metres. The bridge runs along x, with the middle of its main span at 0 and the sea at y = 0.
import { Matrix4 } from 'three'
import { DARK, Kit, PLAIN, type V2, type V3 } from '../ink/kit.ts'

export interface Span {
  /** Half of the main span, and how long each side span is. */
  half: number
  side: number
  tower: number
  deck: number
}
export const GREAT: Span = { half: 160, side: 88, tower: 58, deck: 17.5 }

const UPRIGHT = new Matrix4().makeRotationX(-Math.PI / 2), ACROSS = new Matrix4().makeRotationY(Math.PI / 2)
/** Half the distance between the two trusses, the cables and the legs of a tower. */
export const WIDE = 3.5

export const deckAt = (s: Span, x: number) => s.deck + 1.6 * (1 - (x / (s.half + s.side)) ** 2)
/** How high the main cable is. */
export function cableAt(s: Span, x: number) {
  const a = Math.abs(x), low = deckAt(s, 0) + 1.1
  if (a <= s.half) return low + (s.tower - low) * (a / s.half) ** 2
  const t = (a - s.half) / s.side, end = deckAt(s, s.half + s.side) + 0.6
  return s.tower + (end - s.tower) * t - 9 * t * (1 - t)
}

/** A column with this outline in x and z. */
function pillar(k: Kit, outline: V2[], y0: number, y1: number) {
  k.by(UPRIGHT, () => void k.prism(outline, y0, y1))
}
/** A rectangle with its corners stepped in twice, as the legs of the towers have them. */
const stepped = (w: number, d: number, n: number): V2[] => {
  const q = [[w, d - 2 * n], [w - n, d - 2 * n], [w - n, d - n], [w - 2 * n, d - n], [w - 2 * n, d]] as V2[]
  const flip = (p: V2[], sx: number, sy: number) => p.map(([x, y]) => [x * sx, y * sy] as V2)
  return [...flip(q, 1, 1), ...flip(q, -1, 1).reverse(), ...flip(q, -1, -1), ...flip(q, 1, -1).reverse()]
}

export function tower(k: Kit, s: Span, order = 0) {
  const road = deckAt(s, s.half), top = s.tower
  // Where the cross frames are, from the road up. They get closer towards the top, which makes it look even taller.
  const rise = top - road, levels = [0, 0.32, 0.58, 0.8, 1].map((t) => road + rise * t)
  const stages = [[4.4, road - 2.6, 2.05, 1.55], [road - 2.6, levels[1], 1.85, 1.38], [levels[1], levels[2], 1.66, 1.22], [levels[2], levels[3], 1.47, 1.08], [levels[3], levels[4], 1.28, 0.94]] as const
  stages.forEach(([y0, y1, w, d], i) => {
    k.use({ order: order + i * 0.12 }, () => {
      for (const z of [WIDE, -WIDE]) k.at(0, 0, z, () => {
        pillar(k, stepped(w, d, 0.2 + 0.02 * (4 - i)), y0, y1)
        // Plates: a seam every few metres, and flutes that run all the way up.
        for (let y = y0 + 1.1; y < y1 - 0.3; y += 1.1) for (const f of [1, -1]) {
          k.mark([-w + 0.5, y, f * d], [w - 0.5, y, f * d], [0, 0, f], 0.34)
          k.mark([f * w, y, -d + 0.5], [f * w, y, d - 0.5], [f, 0, 0], 0.34)
        }
        for (const t of [-0.5, 0, 0.5]) for (const f of [1, -1]) {
          k.mark([t * w, y0, f * d], [t * w, y1, f * d], [0, 0, f], 0.55)
          k.mark([f * w, y0, t * d], [f * w, y1, t * d], [f, 0, 0], 0.55)
        }
        // Each stage ends in a narrow ledge.
        pillar(k, stepped(w + 0.1, d + 0.1, 0.24), y1 - 0.3, y1)
      })
    })
  })
  // The frames between the legs, with their tall ribs and cut corners
  const inner = [1.38, 1.22, 1.08, 0.94]
  levels.slice(1).forEach((y, i) => {
    const h = 4.3 - i * 0.45, w = WIDE - inner[i] + 0.05, x = 1.02 - i * 0.1, cut = 1
    k.use({ order: order + 0.2 + i * 0.12 }, () => k.by(ACROSS, () => {
      const shape: V2[] = [[-w, y - h - cut], [-w + cut * 0.9, y - h], [w - cut * 0.9, y - h], [w, y - h - cut], [w, y], [-w, y]]
      k.prism(shape, -x, x)
      for (const f of [1, -1]) {
        const z = f * (x + 0.001), n: V3 = [0, 0, f]
        k.mark([-w, y - 0.5, z], [w, y - 0.5, z], n, 0.9)
        k.mark([-w, y - h + 0.5, z], [w, y - h + 0.5, z], n, 0.9)
        for (let r = 0; r <= 8; r++) {
          const px = -w * 0.86 + (w * 1.72 * r) / 8, peak = 0.5 + 0.35 * Math.abs(4 - r) / 4
          k.mark([px, y - h + 0.5, z], [px, y - peak, z], n, 0.75)
          if (r < 8) k.use({ shade: -0.5 }, () => k.face(f > 0
            ? [[px + 0.1, y - h + 0.7, z + 0.01], [px + w * 0.1, y - h + 0.7, z + 0.01], [px + w * 0.1, y - 0.8, z + 0.01], [px + 0.1, y - 0.8, z + 0.01]]
            : [[px + w * 0.1, y - h + 0.7, z - 0.01], [px + 0.1, y - h + 0.7, z - 0.01], [px + 0.1, y - 0.8, z - 0.01], [px + w * 0.1, y - 0.8, z - 0.01]]))
        }
      }
    }))
  })
  // Crosses below the road
  k.use({ order: order + 0.05 }, () => {
    const y0 = 5, y1 = road - 3.2, mid = (y0 + y1) / 2, z = WIDE - 1.4
    for (const [lo, hi] of [[y0, mid], [mid, y1]]) for (const f of [1, -1]) k.beam([0, lo, -z * f], [0, hi, z * f], 1, 0.8)
    for (const y of [y0, mid, y1]) k.beam([0, y, -z], [0, y, z], 1.25, 0.9)
  })
  // Saddles and lights at the top
  k.use({ order: order + 0.6 }, () => {
    for (const z of [WIDE, -WIDE]) {
      k.box(0, top, z, 2.3, 0.5, 1.5)
      k.at(0, 0, z, () => void k.prism([[-1, top + 0.5], [1, top + 0.5], [0.55, top + 1.3], [-0.55, top + 1.3]], -0.45, 0.45))
      k.at(0, top + 1.3, z, () => void k.lathe([[0.2, 0], [0.16, 0.7], [0.3, 0.75], [0.24, 1.2], [0.02, 1.4]], 8))
    }
    k.box(0, top, 0, 1.5, 0.24, WIDE * 2)
  })
  // It stands on a pier of concrete, inside a ring that keeps ships away.
  const oval = (w: number, d: number, n = 28): V2[] => Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2; return [Math.cos(t) * w, Math.sin(t) * d] as V2 })
  k.use({ order }, () => {
    pillar(k, oval(7.6, 10.4), -1, 2.1)
    pillar(k, oval(7.9, 10.7), 2.1, 2.5)
    for (let y = 0.45; y < 2; y += 0.55) { const o = oval(7.62, 10.42); o.forEach((p, i) => { const q = o[(i + 1) % o.length]; k.mark([p[0], y, p[1]], [q[0], y, q[1]], [p[0], 0, p[1]], 0.4) }) }
    for (const z of [WIDE, -WIDE]) { k.box(0, 2.5, z, 6, 1.1, 5, { taper: 0.5 }); k.box(0, 3.6, z, 4.9, 0.8, 3.9, { taper: 0.3 }) }
  })
}

/** The road, and the truss that keeps it stiff, from x0 to x1. */
export function deck(k: Kit, s: Span, x0: number, x1: number, { step = 1.95, order = () => 0, lamps = true }: { step?: number; order?: (x: number) => number; lamps?: boolean } = {}) {
  const count = Math.round((x1 - x0) / step), d = (x1 - x0) / count, deep = 1.95
  for (let i = 0; i < count; i++) {
    const x = x0 + i * d, X = x + d, y = deckAt(s, x), Y = deckAt(s, X)
    k.use({ order: order((x + X) / 2), mode: PLAIN }, () => {
      for (const z of [WIDE, -WIDE]) {
        k.beam([x, y - 0.1, z], [X, Y - 0.1, z], 0.34, 0.34, false)
        k.beam([x, y - deep, z], [X, Y - deep, z], 0.34, 0.34, false)
        k.use({ weight: 0.75 }, () => {
          k.beam([x, y - deep, z], [x, y - 0.2, z], 0.2, 0.2, false)
          k.beam(i % 2 ? [x, y - 0.2, z] : [x, y - deep, z], i % 2 ? [X, Y - deep, z] : [X, Y - 0.2, z], 0.24, 0.24, false)
        })
        // Railing
        const r = z + Math.sign(z) * 0.55
        for (const h of [0.36, 0.62]) k.wire([x, y + 0.2 + h, r], [X, Y + 0.2 + h, r], 0.55)
        k.wire([x, y + 0.2, r], [x, y + 0.82, r], 0.55)
        k.wire([x + d / 2, (y + Y) / 2 + 0.2, r], [x + d / 2, (y + Y) / 2 + 0.82, r], 0.4)
      }
      // Cross beams, and the bracing below
      k.beam([x, y - 0.55, -WIDE], [x, y - 0.55, WIDE], 0.24, 0.7, false)
      k.beam([x, y - deep, -WIDE], [x, y - deep, WIDE], 0.2, 0.2, false)
      k.wire([x, y - deep, i % 2 ? -WIDE : WIDE], [X, Y - deep, i % 2 ? WIDE : -WIDE], 0.6)
      // The road itself
      const e = WIDE + 0.62
      k.face([[x, y + 0.16, e], [X, Y + 0.16, e], [X, Y + 0.16, -e], [x, y + 0.16, -e]])
      k.use({ shade: -0.35 }, () => k.face([[x, y - 0.06, -e], [X, Y - 0.06, -e], [X, Y - 0.06, e], [x, y - 0.06, e]]))
      for (const f of [1, -1]) {
        k.face(f > 0 ? [[x, y - 0.06, e], [X, Y - 0.06, e], [X, Y + 0.16, e], [x, y + 0.16, e]] : [[X, Y - 0.06, -e], [x, y - 0.06, -e], [x, y + 0.16, -e], [X, Y + 0.16, -e]])
        k.edge([x, y + 0.16, f * e], [X, Y + 0.16, f * e], [0, 0, f], [0, 1, 0])
        k.edge([x, y - 0.06, f * e], [X, Y - 0.06, f * e], [0, 0, f], [0, -1, 0])
        k.mark([x, y + 0.165, f * (WIDE - 0.45)], [X, Y + 0.165, f * (WIDE - 0.45)], [0, 1, 0], 0.5)
      }
      k.mark([x, y + 0.165, 0], [X, Y + 0.165, 0], [0, 1, 0], 0.45)
      for (const z of [-1.5, 1.5]) if (i % 2) k.mark([x, y + 0.165, z], [x + d * 0.7, Y + 0.165, z], [0, 1, 0], 0.4)
      if (lamps && i % 5 === 2) for (const f of [1, -1]) {
        const z = f * (WIDE - 0.3)
        k.wires([[x, y + 0.16, z], [x, y + 2.5, z], [x, y + 2.85, z - f * 0.35], [x, y + 2.9, z - f * 0.9]], 0.7)
        k.use({ weight: 0.6 }, () => k.box(x, y + 2.76, z - f * 1, 0.24, 0.16, 0.46))
      }
    })
  }
}

/** The two main cables from x0 to x1, with the ropes that carry the road. */
export function cables(k: Kit, s: Span, x0: number, x1: number, { step = 3.9, order = () => 0, ropes = true }: { step?: number; order?: (x: number) => number; ropes?: boolean } = {}) {
  const count = Math.round((x1 - x0) / step), d = (x1 - x0) / count, r = 0.27
  for (const z of [WIDE, -WIDE]) {
    const ring = (x: number, n: number): V3 => {
      const e = 0.01, slope = Math.atan2(cableAt(s, x + e) - cableAt(s, x - e), 2 * e), t = (n / 6) * Math.PI * 2
      return [x - Math.sin(slope) * Math.sin(t) * r, cableAt(s, x) + Math.cos(slope) * Math.sin(t) * r, z + Math.cos(t) * r]
    }
    const way = (n: number): V3 => { const t = (n / 6) * Math.PI * 2; return [0, Math.sin(t), Math.cos(t)] }
    for (let i = 0; i < count; i++) {
      const a = x0 + i * d, b = a + d
      k.use({ order: order((a + b) / 2) }, () => {
        for (let n = 0; n < 6; n++) {
          k.face([ring(a, n + 1), ring(a, n), ring(b, n), ring(b, n + 1)], undefined, [way(n + 1), way(n), way(n), way(n + 1)])
          k.curve(ring(a, n), ring(b, n), way(n - 0.5), way(n + 0.5), 0.9)
        }
        const y = cableAt(s, a), road = deckAt(s, a) + 0.1
        if (ropes && i && y - road > 0.5) {
          for (const o of [-0.13, 0.13]) k.wire([a + o, y - r * 0.6, z], [a + o, road, z], 0.85)
          // The clamp that holds the ropes
          for (let n = 0; n < 3; n++) k.wire(ring(a - 0.2, n), ring(a - 0.2, n + 1), 0.55)
        }
      })
    }
  }
}

/** The road goes on behind the blocks, on a row of slender piers. */
export function viaduct(k: Kit, s: Span, way: number, far: number, order: (x: number) => number) {
  const from = way * (s.half + s.side), to = way * far
  deck(k, s, Math.min(from, to), Math.max(from, to), { step: 4.2, order, lamps: false })
  for (let x = s.half + s.side + 24; x < far; x += 24) k.use({ order: order(way * x) }, () => {
    const y = deckAt(s, x) - 2
    for (const z of [WIDE - 0.5, -WIDE + 0.5]) k.at(way * x, -1, z, () => void k.lathe([[1.5, 0], [1.1, 3], [0.9, y - 0.6], [1.35, y + 0.4]], 10))
    k.box(way * x, y - 1.5, 0, 2.2, 1.5, WIDE * 2 + 1.6)
    k.box(way * x, -1, 0, 5, 2.2, WIDE * 2 + 4)
  })
}

/** The heavy block that holds the ends of the cables. `way` is 1 on the right side, -1 on the left. */
export function anchorage(k: Kit, s: Span, way: number) {
  const x = way * (s.half + s.side), y = deckAt(s, x)
  k.use({ shade: 0.02 }, () => {
    for (const z of [WIDE + 0.6, -WIDE - 0.6]) {
      // Two tall slabs beside the road, stepped towards the top
      k.box(x + way * 1.5, 0, z, 7, y + 1, 3)
      k.box(x + way * 1.5, y + 1, z, 5.4, 6, 2.4)
      k.box(x + way * 1.5, y + 7, z, 4, 1.6, 1.9)
      for (const f of [1, -1]) for (let i = -2; i <= 2; i++) k.mark([x + way * 1.5 + i * 0.85, 0.5, z + f * 1.5], [x + way * 1.5 + i * 0.85, y + 0.4, z + f * 1.5], [0, 0, f], 0.6)
      for (const f of [1, -1]) k.use({ mode: DARK }, () => k.box(x + way * 1.5, y + 2, z + f * 1.2, 1.4, 3.6, 0.03))
    }
    k.box(x + way * 2, -1, 0, 11, y - 1.3, 12)
    for (let h = 1.6; h < y - 2.6; h += 1.6) for (const f of [1, -1]) k.mark([x + way * 2 - 5.5, h, f * 6.001], [x + way * 2 + 5.5, h, f * 6.001], [0, 0, f], 0.5)
  })
}
