// groundtruth: the map is not the land. A sheet lies flat with everything that one believes to know. A drone looks at what
// is really there, and the land rises out of the map behind it. The bridge on the map does not exist, so the way is drawn
// anew, over one that does.
import { Group, type Object3D } from 'three'
import { ASHLAR, Kit, PLAIN, SOLID, type V2, type V3 } from '../ink/kit.ts'
import { Structure } from '../ink/stage.ts'
import { seeded } from '../shared/random.ts'
import { clamp, ease, ground, part, type MakeThing } from './thing.ts'

const W = 62, D = 42, NX = 62, NZ = 42, SCAN = 4.8, LOOP = 14.5, FLY = 29
/** Where the river is, for every z. */
const river = (z: number) => 3 + 5 * Math.sin(z * 0.13 + 0.6)
/** The wrong bridge, which is only on the map, and the real one. */
const WRONG = 9, REAL = -11

const hump = (x: number, z: number, cx: number, cz: number, rx: number, rz: number) => Math.exp(-(((x - cx) / rx) ** 2) - ((z - cz) / rz) ** 2)
function high(x: number, z: number) {
  const hills = 12.5 * hump(x, z, -15, -9, 8.5, 7) + 7 * hump(x, z, -24, 3, 7, 8) + 10.5 * hump(x, z, 19, -10, 8, 7.5) + 6.5 * hump(x, z, 26, 5, 6, 8) + 4.5 * hump(x, z, -7, 14, 9, 6)
  const rough = Math.sin(x * 0.55 + z * 0.3) * 0.5 + Math.sin(z * 0.71 - x * 0.24) * 0.45 + Math.sin(x * 1.13 + 1) * Math.sin(z * 0.97) * 0.4
  const bed = 1 - Math.exp(-(((x - river(z)) / 4.6) ** 2)), border = clamp((W / 2 - Math.abs(x)) / 3) * clamp((D / 2 - Math.abs(z)) / 3)
  return Math.max(0, (1.5 + hills + rough * (0.5 + hills * 0.14)) * bed * border)
}
const order = (x: number) => clamp((x + W / 2) / W)
const point = (i: number, j: number): V3 => { const x = -W / 2 + (W * i) / NX, z = -D / 2 + (D * j) / NZ; return [x, high(x, z), z] }
const slope = ([x, , z]: V3): V3 => { const e = 0.4, a = high(x - e, z) - high(x + e, z), b = high(x, z - e) - high(x, z + e), l = Math.hypot(a, 2 * e, b); return [a / l, (2 * e) / l, b / l] }

function drone(k: Kit, size = 1) {
  k.at(0, 0, 0, () => {
    k.use({ shade: -0.2 }, () => k.box(0, -0.4, 0, 2.2, 0.9, 1.5, { taper: 0.25 }))
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      k.beam([x * 0.7, 0.2, z * 0.5], [x * 2.4, 0.4, z * 1.9], 0.24)
      k.at(x * 2.4, 0.4, z * 1.9, () => { k.lathe([[0.22, 0], [0.22, 0.5]], 8); k.lathe([[1.35, 0.5], [1.35, 0.6]], 18) })
    }
    k.lathe([[0.1, -1], [0.45, -0.7], [0.4, -0.4]], 10)
  }, 0, size)
}

function surface(k: Kit) {
  const grid = Array.from({ length: NX + 1 }, (_, i) => Array.from({ length: NZ + 1 }, (_, j) => point(i, j)))
  for (let i = 0; i < NX; i++) k.use({ order: order(grid[i][0][0]), shade: -0.14 }, () => {
    for (let j = 0; j < NZ; j++) {
      const c = [grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j], grid[i][j]]
      k.face(c, c.map(([x, y, z]): V2 => [x, z * 0.8 - y * 0.7]), c.map(slope))
    }
  })
  // Lines of the same height, as on a map. Each square of the grid is cut in two triangles.
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) for (const t of [[grid[i][j], grid[i + 1][j], grid[i + 1][j + 1]], [grid[i][j], grid[i + 1][j + 1], grid[i][j + 1]]]) {
    const lo = Math.min(...t.map((p) => p[1])), hi = Math.max(...t.map((p) => p[1]))
    for (let level = Math.max(1, Math.ceil(lo / 1.15)); level * 1.15 < hi; level++) {
      const y = level * 1.15, cut: V3[] = []
      for (let e = 0; e < 3; e++) { const a = t[e], b = t[(e + 1) % 3]; if ((a[1] < y) !== (b[1] < y)) { const s = (y - a[1]) / (b[1] - a[1]); cut.push([a[0] + (b[0] - a[0]) * s, y + 0.03, a[2] + (b[2] - a[2]) * s]) } }
      if (cut.length === 2) k.use({ order: order((cut[0][0] + cut[1][0]) / 2) }, () => k.mark(cut[0], cut[1], slope(cut[0]), level % 4 ? 0.8 : 1.5))
    }
  }
  // Woods on the lower slopes
  const random = seeded(17)
  for (let n = 0; n < 420; n++) {
    const x = (random() - 0.5) * (W - 7), z = (random() - 0.5) * (D - 7), y = high(x, z), up = slope([x, y, z])[1], grove = Math.sin(x * 0.31 + 2) * Math.cos(z * 0.37) + Math.sin(x * 0.13 - z * 0.21)
    if (Math.abs(x - river(z)) < 3.6 || up < 0.6 || y > 7 || grove < 0.35) continue
    const h = 1.5 + random() * 1.1, w = h * 0.3
    k.use({ order: order(x), shade: -0.5 }, () => {
      k.face([[x - w, y + h * 0.16, z + 0.02], [x + w, y + h * 0.16, z + 0.02], [x, y + h, z]])
      k.face([[x, y + h * 0.16, z + w], [x, y + h * 0.16, z - w], [x, y + h, z]])
      k.wire([x, y, z], [x, y + h * 0.2, z], 0.8)
      for (const s of [1, -1]) k.wire([x + s * w, y + h * 0.16, z + 0.03], [x, y + h, z + 0.03], 0.8)
    })
  }
  // The river, in three lines that go with it
  for (let z = -D / 2; z < D / 2 - 0.1; z += 0.7) {
    const a = river(z), b = river(z + 0.7)
    k.use({ order: order(a), shade: -0.52 }, () => k.face([[b - 1.3, 0.06, z + 0.7], [b + 1.3, 0.06, z + 0.7], [a + 1.3, 0.06, z], [a - 1.3, 0.06, z]], [[0, z * 1.6], [0.6, z * 1.6], [0.6, z * 1.6 - 1.1], [0, z * 1.6 - 1.1]]))
    for (const o of [-1.3, 1.3]) k.use({ order: order(a) }, () => k.wire([a + o, 0.1, z], [b + o, 0.1, z + 0.7], 1.5))
  }
}

/** Dashes along a way, which lie on the ground. Their turn is either that of the ground, or they follow each other. */
function dashes(k: Kit, way: readonly V2[], after: boolean) {
  const lengths = way.slice(1).map((p, i) => Math.hypot(p[0] - way[i][0], p[1] - way[i][1])), all = lengths.reduce((a, b) => a + b, 0)
  const at = (s: number): V3 => { let i = 0; while (i < lengths.length - 1 && s > lengths[i]) s -= lengths[i++]; const t = Math.min(1, s / lengths[i]), x = way[i][0] + (way[i + 1][0] - way[i][0]) * t, z = way[i][1] + (way[i + 1][1] - way[i][1]) * t; return [x, high(x, z) + 0.34, z] }
  for (let s = 0; s < all; s += 1.5) for (let n = 0; n < 2; n++) { const a = at(s + n * 0.45), b = at(Math.min(all, s + (n + 1) * 0.45)); k.use({ order: after ? s / all : order(a[0]) }, () => k.wire(a, b, 3.2)) }
  return { at, all }
}
/** Rounds the corners of a way. */
const round = (way: readonly V2[]) => { let w = [...way]; for (let n = 0; n < 2; n++) w = [w[0], ...w.slice(1).flatMap((p, i): V2[] => [[w[i][0] * 0.75 + p[0] * 0.25, w[i][1] * 0.75 + p[1] * 0.25], [w[i][0] * 0.25 + p[0] * 0.75, w[i][1] * 0.25 + p[1] * 0.75]]), w[w.length - 1]]; return w }
const BELIEF = round([[-26, 15], [-15, 16], [-6, 9], [river(WRONG), WRONG], [13, 8], [20, 12], [27, 14]])
const TRUTH = round([[-26, 15], [-15, 16], [-6.5, 7], [-5.5, -4], [-4, REAL], [river(REAL), REAL], [10.5, REAL + 1], [11.5, -1], [14, 7], [20, 12], [27, 14]])

function bridge(k: Kit, x: number, z: number) {
  k.at(x, 0, z, () => {
    k.use({ mode: ASHLAR }, () => k.prism([[-5, -0.2], [-2.7, -0.2], [-2.3, 1.1], [-1.2, 2], [0, 2.3], [1.2, 2], [2.3, 1.1], [2.7, -0.2], [5, -0.2], [5, 2.5], [0, 3.1], [-5, 2.5]], -1.5, 1.5))
    for (const f of [1, -1]) k.prism([[-5, 2.5], [0, 3.1], [5, 2.5], [5, 3.1], [0, 3.7], [-5, 3.1]], f * 1.3 - 0.2, f * 1.3 + 0.2)
  })
}
function pin(k: Kit) {
  k.use({ shade: -0.5 }, () => void k.lathe([[0.02, 0], [0.5, 1.2], [1.25, 2.7], [1.3, 3.5], [0.8, 4.4], [0.02, 4.7]], 18))
  k.use({ shade: 0.5 }, () => void k.lathe([[1.33, 3], [1.35, 3.3]], 18))
}

export const land: MakeThing = () => {
  const root = new Group(), still = new Structure(), k = new Kit()
  ground(k)
  k.box(0, 0, 0, W + 2, 0.7, D + 2)
  // The border of the map, with its degrees
  for (const f of [1, -1]) {
    for (let i = 0; i < 31; i++) if (i % 2) { k.use({ mode: SOLID }, () => k.box(-W / 2 + (W * (i + 0.5)) / 31, 0.7, f * (D / 2 + 0.55), W / 31, 0.02, 0.45)) }
    for (let i = 0; i < 21; i++) if (i % 2) { k.use({ mode: SOLID }, () => k.box(f * (W / 2 + 0.55), 0.7, -D / 2 + (D * (i + 0.5)) / 21, 0.45, 0.02, D / 21)) }
  }
  still.part(k)
  root.add(still)
  const rising = (make: (k: Kit) => void) => { const s = new Structure(), n = new Kit(); make(n); s.part(n); s.own.uRise.value = 1; s.own.uWait.value = 4; s.position.y = 0.72; root.add(s); return s }
  const earth = rising(surface), belief = rising((n) => void dashes(n, BELIEF, false)), mark = rising((n) => n.use({ order: order(river(WRONG)) }, () => {
    // How a bridge is drawn on a map
    for (const f of [1, -1]) { n.wire([river(WRONG) - 2.6, 0.2, WRONG + f * 1.1], [river(WRONG) + 2.6, 0.2, WRONG + f * 1.1], 2.2); for (const s of [1, -1]) n.wire([river(WRONG) + s * 2.6, 0.2, WRONG + f * 1.1], [river(WRONG) + s * 3.5, 0.2, WRONG + f * 2], 2.2) }
  }))
  // The new way appears dash by dash.
  const truth = new Structure(), t = new Kit(), way = dashes(t, TRUTH, true)
  truth.part(t)
  truth.own.uFrom.value.set(0, 0, 0)
  truth.own.uWait.value = 30
  truth.position.y = 0.72
  const real = new Structure(), r = new Kit()
  bridge(r, river(REAL), REAL)
  real.part(r)
  real.own.uFrom.value.set(0, 9, 0)
  real.position.y = 0.72
  const eye = new Structure(), e = new Kit(), fan = new Structure(), v = new Kit()
  drone(e, 1.7)
  eye.part(e)
  for (let i = 0; i <= 16; i++) v.wire([0, 0, 0], [0, -FLY + 2.6, -D / 2 + (D * i) / 16], i % 16 ? 0.45 : 1.1)
  fan.part(v)
  const walker = new Structure(), p = new Kit()
  pin(p)
  const figure: Object3D = walker.part(p)
  root.add(truth, real, eye, fan, walker)

  function show(time: number) {
    const now = time % LOOP, u = ease(now / SCAN), x = -W / 2 - 2 + (W + 4) * u, flat = part(now, LOOP - 1.5, LOOP - 0.2)
    const seen = clamp((x + W / 2 + 2) / (W + 4)) * (1 - flat)
    for (const s of [earth, belief, mark]) s.own.uBuild.value = seen
    // The bridge of the map flickers when it is looked at, and the way that led over it goes with it.
    const doubt = clamp((x - river(WRONG) + 2) / 16), gone = flat > 0.4 ? 1 : doubt < 1 ? (doubt > 0 && Math.sin(doubt * 30) > 0 ? 0.15 : 1 - doubt * 0.3) : 0
    mark.own.uLine.value = gone
    belief.own.uLine.value = flat > 0.4 ? 1 : 1 - part(now, SCAN * 0.72, SCAN * 0.9)
    real.own.uBuild.value = 1 - (1 - clamp((x - river(REAL) - 2) / 7)) ** 2
    real.visible = x > river(REAL) + 1 && flat < 0.3
    truth.own.uBuild.value = part(now, SCAN - 0.4, SCAN + 1.3)
    truth.own.uLine.value = 1 - part(flat, 0, 0.3)
    // Then somebody follows the new way.
    const go = part(now, SCAN + 1.1, SCAN + 5.2), [px, py, pz] = way.at(way.all * go)
    figure.position.set(px, 0.72 + (now < SCAN ? 0.1 + (high(px, pz) * clamp(seen * 5)) : py) * (1 - flat) + Math.abs(Math.sin(go * 40)) * 0.35 * (go > 0 && go < 1 ? 1 : 0) + (Math.abs(px - river(REAL)) < 5 && Math.abs(pz - REAL) < 1.5 ? 2.9 : 0), pz)
    eye.position.set(x, FLY + Math.sin(time * 2) * 0.4, 0)
    eye.visible = now < SCAN + 0.5 || now > LOOP - 0.5
    fan.position.set(x, FLY - 1.2, 0)
    fan.own.uLine.value = now > 0.1 && now < SCAN - 0.05 ? 1 : 0
  }
  show(0)
  return {
    root,
    view: { at: [1, 10.5, 0], wide: 80, high: 48, turn: 18, tilt: 30, far: 2.1, reach: 66, rim: 18 },
    step: (t) => show(t + 0.1),
  }
}
void PLAIN
