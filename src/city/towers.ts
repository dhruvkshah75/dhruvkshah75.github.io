// The buildings of the city. One unit is four metres, which is also the height of a floor.
import { BANDS, DARK, FINS, GLASS, GRID, Kit, NET, PLAIN, arc, type Level, type V2, type V3 } from '../ink/kit.ts'

export type Random = () => number

export const rect = (w: number, d: number): V2[] => [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]]
/** A rectangle with its corners cut off, or rounded with more steps. */
export const soft = (w: number, d: number, r: number, steps = 1): V2[] => {
  const X = w / 2 - r, Z = d / 2 - r, q = Math.PI / 2
  return [...arc(X, Z, r, 0, q, steps), ...arc(-X, Z, r, q, 2 * q, steps), ...arc(-X, -Z, r, 2 * q, 3 * q, steps), ...arc(X, -Z, r, 3 * q, 4 * q, steps)]
}
export const circle = (r: number, n = 24, rz = r): V2[] => arc(0, 0, r, 0, Math.PI * 2 * (1 - 1 / n), n - 1, rz)

/** What stands on a flat roof: a parapet, plant rooms, fans, tanks, masts. */
export function gear(k: Kit, random: Random, w: number, d: number, y: number, rich = true) {
  k.use({ mode: PLAIN, weight: 0.8 }, () => {
    const t = 0.3
    for (const f of [1, -1]) {
      k.box(0, y, f * (d / 2 - t / 2), w, 0.5, t)
      k.box(f * (w / 2 - t / 2), y, 0, t, 0.5, d - 2 * t)
    }
    const a = w * (0.3 + random() * 0.2), b = d * (0.3 + random() * 0.25), x = (random() - 0.5) * w * 0.25, z = (random() - 0.5) * d * 0.2
    const h = 1.4 + random() * 1.8
    k.box(x, y, z, a, h, b)
    for (let i = 1; i < 4; i++) k.mark([x - a / 2, y + (h * i) / 4, z + b / 2], [x + a / 2, y + (h * i) / 4, z + b / 2], [0, 0, 1], 0.6)
    if (!rich) return
    for (let i = 0; i < 3; i++) {
      const px = (random() - 0.5) * w * 0.7, pz = (random() - 0.5) * d * 0.7
      if (Math.abs(px - x) < a * 0.6 && Math.abs(pz - z) < b * 0.6) continue
      if (random() < 0.5) k.box(px, y, pz, 1 + random(), 0.5 + random() * 0.6, 0.8 + random())
      else k.at(px, y, pz, () => void k.lathe([[0.5, 0], [0.5, 0.9], [0.3, 1.1]], 8))
    }
    if (random() < 0.55) {
      const tall = 3 + random() * 6
      k.wire([x, y + h, z], [x, y + h + tall, z], 1.1)
      k.wire([x, y + h + tall * 0.55, z], [x - 0.7, y + h, z], 0.5)
      k.wire([x, y + h + tall * 0.55, z], [x + 0.7, y + h, z], 0.5)
      for (let i = 1; i < 4; i++) k.wire([x - 0.35, y + h + tall * (0.45 + i * 0.13), z], [x + 0.35, y + h + tall * (0.45 + i * 0.13), z], 0.6)
    }
  })
}

/** A glass hall at the foot of a tower, a little wider than the tower. */
const foot = (k: Kit, w: number, d: number, h: number) => k.use({ mode: FINS, seed: 0.3 }, () => {
  k.loft(rect(w, d), [{ y: 0 }, { y: h }])
  k.use({ mode: PLAIN }, () => k.box(0, h, 0, w + 0.5, 0.35, d + 0.5))
})

const STYLES = [GRID, GRID, BANDS, BANDS, FINS, GLASS, GLASS]
const any = <T>(random: Random, list: readonly T[]) => list[Math.floor(random() * list.length)]

/** An ordinary building of the city, in one of several shapes. It stands in the middle of its plot. */
export function building(k: Kit, random: Random, w: number, d: number, h: number, rich = true) {
  const kind = random(), look = { mode: any(random, STYLES), seed: random() }
  const body = (make: () => void) => void k.use(look, make)
  if (h > 9) foot(k, w + 1.4, d + 1.4, 2)
  const y = h > 9 ? 2.35 : 0
  if (kind < 0.34 || h < 14) {
    body(() => k.loft(rect(w, d), [{ y }, { y: h }]))
    gear(k, random, w, d, h, rich)
  } else if (kind < 0.52) {
    // Two or three steps
    const a = h * (0.5 + random() * 0.2), b = h * (0.8 + random() * 0.08), s = 0.8, t = 0.58
    body(() => k.loft(rect(w, d), [{ y }, { y: a }, { y: a, s }, { y: b, s }, { y: b, s: t }, { y: h, s: t }]))
    gear(k, random, w * t, d * t, h, rich)
  } else if (kind < 0.64) {
    // Rounded corners
    body(() => k.loft(soft(w, d, Math.min(w, d) * 0.3, 5), [{ y }, { y: h }]))
    k.use({ mode: PLAIN }, () => k.loft(soft(w * 0.8, d * 0.8, Math.min(w, d) * 0.24, 5), [{ y: h }, { y: h + 1.6 }]))
    gear(k, random, w * 0.5, d * 0.5, h + 1.6, rich)
  } else if (kind < 0.76) {
    // A slanting top
    const c = (random() < 0.5 ? -1 : 1) * (2.4 + random() * 4)
    body(() => {
      k.loft(rect(w, d), [{ y }, { y: h - Math.abs(c) }], { top: false })
      const lo = h - Math.abs(c), l = c > 0 ? h : lo, r = c > 0 ? lo : h, X = w / 2, Z = d / 2
      const A: V3 = [-X, lo, Z], B: V3 = [X, lo, Z], C: V3 = [X, r, Z], D: V3 = [-X, l, Z], back = (p: V3): V3 => [p[0], p[1], -Z], n: V3 = [(c / Math.hypot(c, w)), w / Math.hypot(c, w), 0]
      k.face(c > 0 ? [A, B, D] : [A, B, C], c > 0 ? [[0, lo], [w, lo], [0, l]] : [[0, lo], [w, lo], [w, r]])
      k.face(c > 0 ? [back(B), back(A), back(D)] : [back(B), back(A), back(C)])
      if (c > 0) k.face([back(A), A, D, back(D)]); else k.face([B, back(B), back(C), C])
      k.use({ mode: PLAIN }, () => k.face([D, C, back(C), back(D)]))
      k.edge(D, C, [0, 0, 1], n); k.edge(back(D), back(C), [0, 0, -1], n)
      k.edge(c > 0 ? D : C, c > 0 ? back(D) : back(C), [c > 0 ? -1 : 1, 0, 0], n)
      k.edge(c > 0 ? A : B, c > 0 ? D : C, [0, 0, 1], [c > 0 ? -1 : 1, 0, 0]); k.edge(back(c > 0 ? A : B), back(c > 0 ? D : C), [0, 0, -1], [c > 0 ? -1 : 1, 0, 0])
    })
  } else if (kind < 0.88) {
    // Two slabs that stand side by side
    const s = w * 0.47, c = h * (0.74 + random() * 0.16)
    body(() => { k.at(-w * 0.26, 0, -d * 0.06, () => k.loft(rect(s, d * 0.88), [{ y }, { y: h }])); k.at(w * 0.26, 0, d * 0.06, () => k.use({ seed: look.seed }, () => k.loft(rect(s, d * 0.88), [{ y }, { y: c }]))) })
    k.at(-w * 0.26, 0, -d * 0.06, () => gear(k, random, s, d * 0.88, h, rich))
    k.at(w * 0.26, 0, d * 0.06, () => gear(k, random, s, d * 0.88, c, false))
  } else {
    // A round one
    const r = Math.min(w, d) / 2
    body(() => k.loft(circle(r, 26), [{ y }, { y: h }]))
    k.use({ mode: PLAIN }, () => { k.loft(circle(r + 0.2, 26), [{ y: h }, { y: h + 0.5 }]); k.loft(circle(r * 0.6, 18), [{ y: h + 0.5 }, { y: h + 2.4 }]) })
    k.wire([0, h + 2.4, 0], [0, h + 7, 0], 1.1)
  }
}

/** Turns on its way up. */
export function twister(k: Kit, w: number, h: number, turn: number, { mode = BANDS, seed = 0.4, steps = Math.round(h / 1.5), thin = 0.12 } = {}) {
  foot(k, w + 3, w + 3, 2)
  const plan = soft(w, w, w * 0.16, 2)
  k.use({ mode, seed }, () => k.loft(plan, Array.from({ length: steps + 1 }, (_, i) => { const t = i / steps; return { y: 2.35 + (h - 2.35) * t, turn: turn * t, s: 1 - thin * t } }), { seams: 0.5, soft: 40 }))
  k.at(0, h, 0, () => { k.use({ mode: PLAIN }, () => k.loft(plan, [{ y: 0, s: 0.7 }, { y: 1.6, s: 0.66 }])); k.wire([0, 1.6, 0], [0, 9, 0], 1.2) }, turn)
}

/** Leans in from a wide foot to a point, in a net of steel. */
export function shard(k: Kit, w: number, h: number, { mode = NET, seed = 0.2 } = {}) {
  foot(k, w + 3, w + 3, 2)
  const plan = soft(w, w, w * 0.24, 1)
  k.use({ mode, seed }, () => k.loft(plan, [{ y: 2.35 }, { y: h * 0.5, s: 0.78, turn: 0.26 }, { y: h * 0.8, s: 0.44, turn: 0.52 }, { y: h * 0.9, s: 0.24, turn: 0.6 }], { soft: 12 }))
  k.at(0, h * 0.9, 0, () => void k.lathe([[w * 0.1, 0], [w * 0.05, h * 0.06], [0.22, h * 0.07], [0.12, h * 0.24], [0.02, h * 0.25]], 8))
}

/** Three wings around a core, which end one after the other. The tallest tower there is. */
export function needle(k: Kit, h: number, seed = 0.6) {
  foot(k, 26, 26, 2)
  const wing = (long: number, wide: number): V2[] => [[-wide, 0], [-wide, long - wide], ...arc(0, long - wide, wide, Math.PI, 0, 6), [wide, 0]]
  for (let n = 0; n < 3; n++) for (let i = 0; i < 6; i++) {
    const top = h * (0.2 + 0.11 * i + 0.037 * n), low = i ? h * (0.2 + 0.11 * (i - 1) + 0.037 * n) : 2.35
    k.at(0, 0, 0, () => k.use({ mode: FINS, seed }, () => k.loft(wing(12.5 - i * 1.75, 3 - i * 0.14), [{ y: low }, { y: top }])), (n * Math.PI * 2) / 3 + 0.35)
  }
  k.use({ mode: FINS, seed }, () => k.loft(circle(3.1, 12), [{ y: 2.35 }, { y: h * 0.84 }, { y: h * 0.84, s: 0.72 }, { y: h * 0.9, s: 0.68 }]))
  k.at(0, h * 0.9, 0, () => void k.lathe([[1.5, 0], [1.2, h * 0.06], [0.7, h * 0.065], [0.45, h * 0.16], [0.22, h * 0.17], [0.06, h * 0.3]], 8))
}

/** Widest in the middle, like a bud, in a net of steel. */
export function bud(k: Kit, r: number, h: number, seed = 0.7, seams = 0) {
  const at = (t: number) => r * (0.72 + 0.42 * Math.sin(Math.PI * (0.1 + t * 0.62)) - 0.9 * Math.max(0, t - 0.62) ** 1.6 * 2.2), n = 22
  const levels: Level[] = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return { y: h * t, s: Math.max(0.03, at(t) / r) } })
  k.use({ mode: NET, seed }, () => k.loft(circle(r, 28), levels, { soft: 40, seams }))
}

/** A curved sail with a mast, as if it was about to leave. */
export function sail(k: Kit, w: number, h: number, seed = 0.35) {
  const front: V2[] = [...Array.from({ length: 19 }, (_, i) => { const t = i / 18; return [w * (0.5 - t) - w * 0.1 * 0 + w * 0.42 * Math.sin(Math.PI * t * 0.5) * (1 - t) * 1.6, h * t] as V2 }), [-w * 0.5, 0]]
  k.use({ mode: BANDS, seed }, () => k.prism(front, -4, 4, { side: { mode: GLASS, seed: seed + 0.2 }, soft: 20 }))
  k.beam([-w * 0.5 - 0.8, 0, 0], [-w * 0.5 - 0.8, h * 1.16, 0], 1, 1)
  for (let i = 1; i < 7; i++) k.beam([-w * 0.5 - 0.8, (h * i) / 7, 0], [-w * 0.5 + 0.4, (h * i) / 7, 0], 0.4)
}

/** A slab with an opening near its top. */
export function gatehouse(k: Kit, w: number, d: number, h: number, seed = 0.5) {
  foot(k, w + 3, d + 3, 2)
  const X = w / 2, hole: V2[] = [[-X * 0.46, h * 0.72], [X * 0.46, h * 0.72], [X * 0.62, h * 0.93], [-X * 0.62, h * 0.93]]
  k.use({ mode: GLASS, seed }, () => k.prism([[-X, 2.35], [X, 2.35], [X * 0.9, h], [-X * 0.9, h]], -d / 2, d / 2, { holes: [hole], side: { mode: FINS, seed } }))
}

/** Twins, joined by a bridge in the air. */
export function twins(k: Kit, r: number, h: number, apart: number, seed = 0.45) {
  const star: V2[] = Array.from({ length: 32 }, (_, i) => { const t = (i / 32) * Math.PI * 2, q = r * (i % 4 === 0 ? 1.08 : i % 4 === 2 ? 0.9 : 0.98); return [Math.cos(t) * q, Math.sin(t) * q] as V2 })
  for (const f of [1, -1]) k.at((f * apart) / 2, 0, 0, () => {
    k.use({ mode: BANDS, seed }, () => k.loft(star, [{ y: 0 }, { y: h * 0.6 }, { y: h * 0.6, s: 0.9 }, { y: h * 0.74, s: 0.9 }, { y: h * 0.74, s: 0.74 }, { y: h * 0.84, s: 0.72 }, { y: h * 0.84, s: 0.52 }, { y: h * 0.9, s: 0.46 }, { y: h * 0.94, s: 0.2 }], { soft: 8 }))
    k.at(0, h * 0.94, 0, () => void k.lathe([[r * 0.2, 0], [r * 0.12, h * 0.03], [0.5, h * 0.035], [0.5, h * 0.05], [0.2, h * 0.055], [0.05, h * 0.17]], 8))
  })
  const y = h * 0.42, half = apart / 2 - r * 0.9
  k.use({ mode: BANDS, seed: 0.1 }, () => k.box(0, y, 0, half * 2, 2, 2.2))
  k.use({ mode: PLAIN }, () => { k.box(0, y + 2, 0, half * 2 + 0.4, 0.3, 2.6); k.box(0, y - 0.3, 0, half * 2 + 0.4, 0.3, 2.6) })
  for (const f of [1, -1]) k.beam([0, y - 0.3, 0], [f * (half + 0.6), y - h * 0.16, 0], 0.5)
}

/** A lattice crane on top of something that is being built. */
export function crane(k: Kit, h: number, reach: number, turn = 0) {
  const lattice = (from: V3, to: V3, w: number, step: number) => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]), n = Math.max(2, Math.round(long / step)), up = Math.abs(to[1] - from[1]) > long * 0.7
    const at = (i: number, a: number, b: number): V3 => { const t = i / n, p = from.map((v, j) => v + (to[j] - v) * t); return up ? [p[0] + a * w, p[1], p[2] + b * w] : [p[0], p[1] + (a + 1) * w * 0.8, p[2] + b * w] }
    for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const) k.wire(at(0, a, b), at(n, a, b), 0.9)
    for (let i = 0; i < n; i++) for (const b of [-1, 1]) { k.wire(at(i, i % 2 ? 1 : -1, b), at(i + 1, i % 2 ? -1 : 1, b), 0.55); k.wire(at(i, b, i % 2 ? 1 : -1), at(i + 1, b, i % 2 ? -1 : 1), 0.45) }
  }
  lattice([0, 0, 0], [0, h, 0], 0.5, 1.2)
  k.at(0, h, 0, () => {
    k.box(0, 0, 0, 1.5, 1.2, 1.5)
    lattice([0, 1.2, 0], [reach, 1.2, 0], 0.4, 1.3)
    lattice([0, 1.2, 0], [-reach * 0.32, 1.2, 0], 0.4, 1.3)
    k.beam([0, 1.2, 0], [0, 5.4, 0], 0.3)
    for (const x of [reach * 0.45, reach * 0.85, -reach * 0.3]) k.wire([0, 5.4, 0], [x, 1.9, 0], 0.7)
    k.use({ shade: -0.3 }, () => k.box(-reach * 0.28, -0.6, 0, 1.8, 1.8, 1.1))
    k.use({ mode: DARK }, () => k.box(0.9, -0.1, 0.9, 1, 1, 0.8))
  }, turn)
}
