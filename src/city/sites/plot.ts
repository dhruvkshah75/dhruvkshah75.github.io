// Contact: a plot where nothing stands yet. Above it one sees what could be there, as a drawing that changes its mind.
import { Group } from 'three'
import { FINS, Kit, PLAIN, type V2, type V3 } from '../../ink/kit.ts'
import { Plants } from '../../ink/plants.ts'
import { Structure } from '../../ink/stage.ts'
import { circle, rect, soft } from '../towers.ts'
import { GROUND_AT, type Build } from '../world.ts'

const SIDE = 30, HOLD = 3.1, CHANGE = 1.1

/** Gives every line its turn by how high it is. */
const grow = (k: Kit, high: number, make: (k: Kit, level: (y: number, draw: () => void) => void) => void) => make(k, (y, draw) => void k.use({ order: Math.min(1, y / high) }, draw))

const IDEAS: [number, (k: Kit) => void][] = [
  // It turns on its way up.
  [62, (k) => grow(k, 62, (k, level) => { const p = soft(17, 17, 4, 2), n = 26; for (let i = 0; i < n; i++) level((i / n) * 62, () => k.loft(p, [{ y: (62 * i) / n, turn: (i / n) * 1.9, s: 1 - (0.25 * i) / n }, { y: (62 * (i + 1)) / n, turn: ((i + 1) / n) * 1.9, s: 1 - (0.25 * (i + 1)) / n }], { soft: 20, top: i === n - 1 })) })],
  // Boxes that were put on top of each other without much care
  [50, (k) => grow(k, 50, (k, level) => { let y = 0; for (const [w, d, h, x, z] of [[20, 16, 9, 0, 0], [15, 18, 8, 3, 1], [19, 13, 9, -2, -1], [13, 15, 8, 2, 2], [17, 11, 8, -1, 0], [10, 12, 8, 2, -1]] as const) { level(y, () => k.at(x, y, z, () => { k.loft(rect(w, d), [{ y: 0 }, { y: h }]); for (let i = 1; i < 4; i++) k.loft(rect(w, d), [{ y: (h * i) / 4 }, { y: (h * i) / 4 + 0.02 }], { top: false }) })); y += h } })],
  // A ring that one can walk through
  [46, (k) => grow(k, 46, (k, level) => { const n = 40, at = (i: number, r: number): V2 => { const t = (i / n) * Math.PI * 2 - Math.PI / 2; return [Math.cos(t) * r, 23 + Math.sin(t) * r] }; for (let i = 0; i < n; i++) { const a = at(i, 23), b = at(i + 1, 23), c = at(i + 1, 16), d = at(i, 16); level(Math.min(a[1], b[1]), () => { for (const z of [-5, 5]) { k.wire([a[0], a[1], z], [b[0], b[1], z], 1.3); k.wire([c[0], c[1], z], [d[0], d[1], z], 1.1); k.wire([a[0], a[1], z], [d[0], d[1], z], 0.6) } k.wire([a[0], a[1], -5], [a[0], a[1], 5], 0.6); k.wire([d[0], d[1], -5], [d[0], d[1], 5], 0.5) }) } })],
  // A dome over a garden
  [40, (k) => grow(k, 34, (k, level) => { const n = 11, r = 17; for (let i = 0; i < n; i++) { const y = (v: number) => 34 * Math.sin((v / n) * Math.PI * 0.5), s = (v: number) => Math.max(0.02, Math.cos((v / n) * Math.PI * 0.5)); level(y(i), () => k.loft(circle(r, 20), [{ y: y(i), s: s(i) }, { y: y(i + 1), s: s(i + 1) }], { soft: 4, top: false })) } })],
]

export const plot: Build = (x) => {
  const root = new Group(), still = new Structure(), k = new Kit(), plants = new Plants(k, 14), H = SIDE / 2
  // The plot, staked out: its corners, its middle, and the lines between
  k.use({ mode: PLAIN }, () => k.box(0, 0, 0, SIDE + 5, 0.3, SIDE + 1))
  const up: V3 = [0, 1, 0], z1 = H - 1.6
  for (let i = -6; i <= 6; i++) { const a = (i / 6) * H * 0.86; k.mark([a, 0.31, -z1], [a, 0.31, z1], up, i ? 0.45 : 0.9); if (Math.abs(a) < z1) k.mark([-H, 0.31, a], [H, 0.31, a], up, i ? 0.45 : 0.9) }
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    k.beam([sx * H, 0.3, sz * z1], [sx * H, 3.4, sz * z1], 0.3)
    k.face([[sx * H, 3.3, sz * z1], [sx * H + 1.7, 2.8, sz * z1], [sx * H, 2.3, sz * z1]])
    k.edge([sx * H, 3.3, sz * z1], [sx * H + 1.7, 2.8, sz * z1], [0, 0, 1], [0, 0, -1])
    k.edge([sx * H + 1.7, 2.8, sz * z1], [sx * H, 2.3, sz * z1], [0, 0, 1], [0, 0, -1])
  }
  for (let i = 0; i < 20; i++) { const a = -H + (SIDE * i) / 20; for (const f of [1, -1]) k.wire([a, 1.5, f * z1], [a + 0.9, 1.5, f * z1], 0.7); if (Math.abs(a) < z1) for (const f of [1, -1]) k.wire([f * H, 1.5, a], [f * H, 1.5, a + 0.9], 0.7) }
  // A level on its three legs, which looks at the plot
  k.at(21, 0, 9, () => { for (let i = 0; i < 3; i++) { const t = (i / 3) * Math.PI * 2; k.beam([Math.cos(t) * 1.3, 0, Math.sin(t) * 1.3], [0, 3.4, 0], 0.16) } k.use({ shade: -0.35 }, () => { k.box(0, 3.4, 0, 0.9, 0.9, 1.3); k.at(0, 4.3, 0, () => void k.lathe([[0.3, 0], [0.3, 0.4]], 10)) }) })
  k.at(-23.5, 0, 6, () => { k.use({ mode: FINS, seed: 0.4 }, () => k.box(0, 0.3, 0, 6.4, 2.6, 3)); k.box(0, 2.9, 0, 7, 0.3, 3.6) })
  for (let i = -5; i <= 5; i++) { if (Math.abs(i) > 1) plants.tree(i * 5.4, 0, 16.4, 4.2, 0.1); plants.tree(i * 6.4 + 2, 0, -17, 5, 0.12) }
  still.part(k)
  still.plants(plants)
  root.add(still)
  const ideas = IDEAS.map(([, make]) => {
    const s = new Structure(), i = new Kit()
    make(i)
    s.part(i)
    s.solid(false)
    s.own.uGlass.value = 1
    s.own.uFill.value = 0
    s.own.uFrom.value.set(0, 1.4, 0)
    s.own.uWait.value = 7
    s.position.y = 0.3
    root.add(s)
    return s
  })
  root.position.set(x, GROUND_AT, -19)
  function show(t: number) {
    const all = HOLD + CHANGE, n = Math.floor(t / all), u = t - n * all
    ideas.forEach((s, i) => {
      const now = i === n % ideas.length, next = i === (n + 1) % ideas.length
      // One goes from the top down while the next one is drawn from the bottom up.
      const v = now ? 1 - Math.max(0, (u - HOLD) / CHANGE) : next ? Math.max(0, (u - HOLD) / CHANGE) : 0
      s.visible = v > 0
      s.own.uBuild.value = v
      s.rotation.y = t * 0.12
    })
  }
  show(0)
  return {
    root,
    view: { at: [x, GROUND_AT + 28, -19], wide: 76, high: 72, turn: 24, tilt: 15, far: 2, reach: 61, rim: 36 },
    step: (t) => show(t),
  }
}
