// About: a tower that comes apart into four storeys, one for each part of the tech stack.
import { Group } from 'three'
import { BANDS, DARK, FINS, GLASS, Kit, PLAIN, type V2, type V3 } from '../../ink/kit.ts'
import { Structure } from '../../ink/stage.ts'
import { circle, rect, soft } from '../towers.ts'
import { GROUND_AT, type Build } from '../world.ts'

const WIDE = 22, CORNER = 4.5
/** How high each part is, from the bottom up. */
const HIGH = [13, 15, 17, 13]
/** The gap between two parts when they have come apart. */
const GAP = 8.5

/** What one sees where the tower was cut: the floor, the core with its lifts and stairs, and the columns. */
function plan(k: Kit, y: number) {
  const up: V3 = [0, 1, 0], m = (a: V2, b: V2, w = 0.7) => k.mark([a[0], y + 0.02, a[1]], [b[0], y + 0.02, b[1]], up, w)
  const loop = (ring: V2[], w = 0.7) => ring.forEach((p, i) => m(p, ring[(i + 1) % ring.length], w))
  loop(soft(WIDE - 1.1, WIDE - 1.1, CORNER - 0.5, 5), 0.6)
  for (const x of [-3.4, 0, 3.4]) for (const z of [-1, 1]) {
    k.use({ shade: -0.4 }, () => k.box(x, y, z * 2, 2.6, 0.5, 2.6))
    m([x - 1.3, z * 2 - 1.3], [x + 1.3, z * 2 + 1.3])
    m([x - 1.3, z * 2 + 1.3], [x + 1.3, z * 2 - 1.3])
  }
  for (let i = -3; i <= 3; i++) for (const f of [1, -1]) {
    k.use({ shade: -0.5, weight: 0.7 }, () => { k.box(i * 2.9, y, f * (WIDE / 2 - 1.5), 0.5, 0.6, 0.5); if (Math.abs(i) < 3) k.box(f * (WIDE / 2 - 1.5), y, i * 2.9, 0.5, 0.6, 0.5) })
    m([i * 2.9, f * (WIDE / 2 - 1.5)], [i * 2.9, f * 3.8], 0.35)
  }
}

const shell = (k: Kit, y0: number, y1: number, mode: number, seed: number, s = 1) => k.use({ mode, seed }, () => k.loft(soft(WIDE * s, WIDE * s, CORNER * s, 5), [{ y: y0 }, { y: y1 }], { soft: 30 }))
const slab = (k: Kit, y: number, more = 0.35, high = 0.4) => k.use({ mode: PLAIN }, () => k.loft(soft(WIDE + more * 2, WIDE + more * 2, CORNER + more, 5), [{ y }, { y: y + high }], { soft: 30 }))

/** What each part looks like. All of them have the same outline, so that they fit together. */
const PARTS: ((k: Kit) => void)[] = [
  // What everything stands on: slanting columns around a glass hall
  (k) => {
    k.loft(soft(WIDE + 8, WIDE + 8, 6, 5), [{ y: 0 }, { y: 0.5 }, { y: 0.5, s: 0.95 }, { y: 1, s: 0.95 }, { y: 1, s: 0.9 }, { y: 1.5, s: 0.9 }], { soft: 30 })
    shell(k, 1.5, 9, GLASS, 0.31, 0.74)
    const low = circle(WIDE * 0.56, 16, WIDE * 0.56)
    for (let i = 0; i < 16; i++) for (const f of [-0.5, 0.5]) {
      const a = low[i], t = ((i + f) / 16) * Math.PI * 2
      k.use({ shade: 0.05 }, () => k.beam([a[0], 1.5, a[1]], [Math.cos(t) * WIDE * 0.47, 9.2, Math.sin(t) * WIDE * 0.47], 0.7, 0.7, false))
    }
    slab(k, 9, 0.5, 0.7)
    shell(k, 9.7, HIGH[0], BANDS, 0.2)
    plan(k, HIGH[0])
  },
  // Round floors on top of each other, like the drums that everything is kept in
  (k) => {
    slab(k, 0)
    for (let i = 0; i < 4; i++) {
      const y = 0.4 + i * 3.45
      k.use({ mode: BANDS, seed: 0.66 }, () => k.loft(circle(WIDE * 0.47, 34), [{ y }, { y: y + 2.5 }], { soft: 40 }))
      k.use({ mode: PLAIN }, () => k.loft(circle(WIDE * 0.52, 34), [{ y: y + 2.5 }, { y: y + 2.95 }], { soft: 40 }))
      k.use({ shade: -0.45 }, () => k.loft(circle(WIDE * 0.43, 30), [{ y: y + 2.95 }, { y: y + 3.45 }], { soft: 40 }))
    }
    slab(k, HIGH[1] - 0.8, 0.35, 0.8)
    plan(k, HIGH[1])
  },
  // A frame of steel with boxes that were pushed into it
  (k) => {
    slab(k, 0)
    shell(k, 0.4, HIGH[2] - 0.6, GLASS, 0.77, 0.86)
    const X = WIDE / 2 - 0.3
    for (let n = 0; n < 4; n++) k.at(0, 0, 0, () => {
      const at = (i: number, j: number): V3 => [(-X + CORNER * 0.7) + ((2 * X - CORNER * 1.4) * i) / 4, 0.4 + ((HIGH[2] - 1) * j) / 2, X]
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) k.beam(at(i + ((i + j) % 2), j), at(i + 1 - ((i + j) % 2), j + 1), 0.62, 0.62, false)
      for (const j of [0, 1, 2]) k.beam(at(0, j), at(4, j), 0.5, 0.5, false)
      for (const [i, y, d] of [[0.35, 2.1, 2.6], [1.75, 6.4, 2], [2.5, 1.4, 2.2], [0.9, 11.3, 2.4], [2.9, 9.2, 2.8]] as const) {
        const x = at(i, 0)[0]
        k.box(x + 1.7, y + n * 0.5, X - 0.6, 3.6, 2.2, d)
        for (let r = 1; r < 9; r++) k.mark([x - 0.1 + r * 0.4, y + n * 0.5 + 0.2, X - 0.6 + d / 2], [x - 0.1 + r * 0.4, y + n * 0.5 + 2, X - 0.6 + d / 2], [0, 0, 1], 0.5)
      }
    }, (n * Math.PI) / 2)
    slab(k, HIGH[2] - 0.6, 0.35, 0.6)
    plan(k, HIGH[2])
  },
  // The crown: frames that get higher to one side, around a garden and a mast
  (k) => {
    slab(k, 0)
    shell(k, 0.4, 5, FINS, 0.4)
    slab(k, 5, 0.2, 0.3)
    const ring = soft(WIDE - 0.8, WIDE - 0.8, CORNER - 0.4, 4)
    ring.forEach(([x, z], i) => {
      const top = 9.5 + (x / WIDE) * -7 - (z / WIDE) * 3, [u, w] = ring[(i + 1) % ring.length], next = 9.5 + (u / WIDE) * -7 - (w / WIDE) * 3, steps = Math.max(1, Math.round(Math.hypot(u - x, w - z) / 1.3))
      for (let s = 0; s < steps; s++) { const t = s / steps; k.beam([x + (u - x) * t, 5.3, z + (w - z) * t], [x + (u - x) * t, top + (next - top) * t, z + (w - z) * t], 0.34, 0.6, false) }
      k.beam([x, top, z], [u, next, w], 0.5, 0.5, false)
      k.beam([x, 7.2, z], [u, 7.2, w], 0.26, 0.26, false)
    })
    k.use({ mode: BANDS, seed: 0.1 }, () => k.loft(rect(7, 6), [{ y: 5.3 }, { y: 9.4 }]))
    k.use({ mode: DARK }, () => k.box(0, 6, 3.02, 1.2, 1.8, 0.05))
    k.at(0, 9.4, 0, () => void k.lathe([[1.2, 0], [1, 1.2], [0.5, 1.4], [0.34, 9], [0.16, 9.4], [0.05, 19]], 8))
  },
]

export const stack: Build = (x) => {
  const root = new Group(), parts: Structure[] = [], base = HIGH.map((_, i) => HIGH.slice(0, i).reduce((a, b) => a + b, 0))
  PARTS.forEach((make) => {
    const part = new Structure(), k = new Kit()
    make(k)
    part.part(k)
    parts.push(part)
    root.add(part)
  })
  // Fine lines along which the parts move
  const guides = new Structure(), g = new Kit(), all = HIGH.reduce((a, b) => a + b, 0) + GAP * 3
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1]]) for (let y = HIGH[0]; y < all - HIGH[3]; y += 1.5) g.wire([sx * (WIDE / 2 - 1.3), y, sz * (WIDE / 2 - 1.3)], [sx * (WIDE / 2 - 1.3), y + 0.85, sz * (WIDE / 2 - 1.3)], 0.6)
  guides.part(g)
  root.add(guides)
  root.position.set(x, GROUND_AT, -22)
  let apart = 1
  const place = (t: number) => parts.forEach((p, i) => { p.position.y = base[i] + GAP * i * apart + Math.sin(t * 0.8 + i * 1.1) * 0.16 * apart })
  const set = (v: number) => { apart = v; guides.own.uLine.value = Math.max(0, (v - 0.6) / 0.4); place(0) }
  set(1)
  return {
    root, apart: set,
    /** Where the label of each part points to. */
    anchors: () => parts.map((p, i): V3 => [x + WIDE / 2 + 0.4, GROUND_AT + p.position.y + HIGH[i] * 0.52, -22 + WIDE * 0.2]),
    view: { at: [x, GROUND_AT + (all + 8) / 2 - 2, -22], wide: 74, high: all + 14, turn: 30, tilt: 13, far: 2.6, reach: 36, rim: 15 },
    step: (t) => place(t),
  } as ReturnType<Build> & { apart(v: number): void; anchors(): V3[] }
}
