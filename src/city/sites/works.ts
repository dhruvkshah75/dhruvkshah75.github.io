// Experience: two towers that are still being built. Floor after floor is put on top while the cranes turn.
import { Group, Matrix4 } from 'three'
import { DARK, GLASS, Kit, RUBBLE } from '../../ink/kit.ts'
import { Plants } from '../../ink/plants.ts'
import { Structure } from '../../ink/stage.ts'
import { crane, rect } from '../towers.ts'
import { GROUND_AT, type Build } from '../world.ts'

/** So many floors are put up while one watches. */
const NEW = 7, FLOOR = 1.9

/** A floor: its slab, its columns, and the bars that hold it while it is fresh. */
function floor(k: Kit, w: number, d: number, y: number, rough: boolean) {
  k.box(0, y, 0, w, 0.34, d)
  const nx = Math.round(w / 3.4), nz = Math.round(d / 3.4)
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) if (i === 0 || j === 0 || i === nx || j === nz) k.use({ shade: -0.1, weight: 0.8 }, () => k.box((i / nx - 0.5) * (w - 1), y + 0.34, (j / nz - 0.5) * (d - 1), 0.5, FLOOR - 0.34, 0.5))
  if (!rough) return
  for (let i = 0; i < w; i += 1.1) for (const f of [1, -1]) k.wire([-w / 2 + i, y + 0.34, f * (d / 2)], [-w / 2 + i, y + 1.1, f * (d / 2)], 0.5)
  for (const f of [1, -1]) { k.wire([-w / 2, y + 1.1, f * (d / 2)], [w / 2, y + 1.1, f * (d / 2)], 0.6); k.wire([f * (w / 2), y + 1.1, -d / 2], [f * (w / 2), y + 1.1, d / 2], 0.6) }
}

interface Tower { x: number; z: number; w: number; d: number; done: number; glass: number; reach: number }

export const works: Build = (x) => {
  const root = new Group(), still = new Structure(), k = new Kit(), plants = new Plants(k, 4)
  const towers: Tower[] = [{ x: -17, z: -4, w: 17, d: 14, done: 13, glass: 7, reach: 17 }, { x: 15, z: -7, w: 19, d: 15, done: 23, glass: 15, reach: 21 }]
  const fresh: { s: Structure; lift: Group; jib: Group; top: number; reach: number }[] = []
  for (const t of towers) {
    const top = t.done * FLOOR
    k.at(t.x, 0, t.z, () => {
      // Glass has already been put on the lower floors.
      k.use({ mode: GLASS, seed: 0.3 + t.x * 0.01 }, () => k.loft(rect(t.w, t.d), [{ y: 0 }, { y: t.glass * FLOOR }], { top: false }))
      for (let f = t.glass; f < t.done; f++) floor(k, t.w, t.d, f * FLOOR, f > t.done - 4)
      // The core is always a few floors ahead.
      k.use({ shade: -0.16 }, () => k.box(0, 0, 0, t.w * 0.4, top + (NEW + 2) * FLOOR, t.d * 0.42))
      for (let y = t.glass * FLOOR; y < top + (NEW + 2) * FLOOR; y += FLOOR) for (const f of [1, -1]) { k.mark([-t.w * 0.2, y, f * t.d * 0.21], [t.w * 0.2, y, f * t.d * 0.21], [0, 0, f], 0.5); k.mark([f * t.w * 0.2, y, -t.d * 0.21], [f * t.w * 0.2, y, t.d * 0.21], [f, 0, 0], 0.5) }
      // A scaffold, and a lift on the outside
      const X = t.w / 2 + 0.8, steps = t.done - t.glass
      for (let i = 0; i <= steps; i++) for (let j = 0; j < 8; j++) {
        const y = t.glass * FLOOR - 2 + i * FLOOR, z = -t.d / 2 + (t.d * j) / 7
        k.wire([X, y, z], [X, y + FLOOR, z], 0.5)
        if (j < 7) { k.wire([X, y, z], [X, y, z + t.d / 7], 0.5); if ((i + j) % 3 === 0) k.wire([X, y, z], [X, y + FLOOR, z + t.d / 7], 0.4) }
      }
      for (const f of [-0.7, 0.7]) k.wire([-t.w * 0.32 + f, 0, t.d / 2 + 1], [-t.w * 0.32 + f, top + 2, t.d / 2 + 1], 0.9)
      for (let y = 0; y < top; y += 1.3) { k.wire([-t.w * 0.32 - 0.7, y, t.d / 2 + 1], [-t.w * 0.32 + 0.7, y + 1.3, t.d / 2 + 1], 0.5) }
      k.use({ shade: -0.25 }, () => k.box(-t.w * 0.32, top * 0.55, t.d / 2 + 1.7, 1.7, 2.2, 1.3))
    })
    // The floors that are put on while one looks
    const s = new Structure(), n = new Kit()
    for (let f = 0; f < NEW; f++) n.use({ order: f / (NEW - 1) }, () => floor(n, t.w, t.d, top + f * FLOOR, f > NEW - 3))
    s.part(n)
    s.position.set(t.x, 0, t.z)
    s.own.uFrom.value.set(0, 11, 0)
    s.own.uWait.value = 8
    root.add(s)
    // Its crane turns, and the hook goes up and down.
    const jib = new Group(), c = new Kit(), high = top + (NEW + 5) * FLOOR
    const mast = new Kit()
    mast.at(t.w / 2 + 2.4, 0, -2, () => { for (const a of [-0.7, 0.7]) for (const b of [-0.7, 0.7]) mast.wire([a, 0, b], [a, high, b], 1); for (let y = 0; y < high; y += 1.4) for (const f of [-0.7, 0.7]) { mast.wire([-0.7, y, f], [0.7, y + 1.4, f], 0.5); mast.wire([f, y + 1.4, -0.7], [f, y, 0.7], 0.5) } })
    s.part(mast)
    crane(c, 0, t.reach)
    still.part(c, jib)
    jib.position.set(t.x + t.w / 2 + 2.4, high, t.z - 2)
    const lift = new Group(), h = new Kit()
    h.wire([0, 0, 0], [0, 14, 0], 0.7)
    h.wire([0, 0, 0], [-1.9, -1.3, 0], 0.7)
    h.wire([0, 0, 0], [1.9, -1.3, 0], 0.7)
    h.use({ shade: -0.35 }, () => h.beam([-3, -1.5, 0], [3, -1.5, 0], 0.5, 0.6))
    still.part(h, lift)
    jib.add(lift)
    still.add(jib)
    fresh.push({ s, lift, jib, top: high, reach: t.reach })
  }
  // The ground: a fence, huts, heaps, pipes, a mixer
  for (let i = -16; i < 16; i++) { const a = i * 2.4; k.use({ shade: i % 2 ? 0 : -0.12 }, () => k.box(a + 1.2, 0, 15, 2.35, 1.6, 0.16)) }
  for (const [a, b] of [[-34, 8], [-34, 11.6]] as const) { k.box(a, 0, b, 6, 2.2, 2.6); k.use({ mode: DARK }, () => k.box(a + 1, 0.9, b + 1.31, 1.4, 0.8, 0.02)) }
  k.box(-34, 2.2, 8, 6, 2.2, 2.6)
  k.use({ mode: RUBBLE, shade: -0.1 }, () => { k.at(1, 0, 9, () => void k.lathe([[4, 0], [2.6, 1.3], [1, 2.3], [0.05, 2.7]], 14)); k.at(6, 0, 10.6, () => void k.lathe([[2.8, 0], [1.4, 1.2], [0.05, 1.7]], 12)) })
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5 - i; j++) k.by(k_(-9 + j * 1.3 + i * 0.65, 0.65 + i * 1.12, 9), () => void k.lathe([[0.62, -3], [0.62, 3]], 12))
  for (let i = -4; i < 5; i++) plants.tree(i * 9, 0, 17.4, 3.6, 0.1)
  still.part(k)
  still.plants(plants)
  root.add(still)
  root.position.set(x, GROUND_AT, -20)

  function show(t: number) {
    fresh.forEach((f, i) => {
      const round = (t * 0.085 + i * 0.37 + 0.2) % 1.25
      f.s.own.uBuild.value = Math.min(1, round)
      f.jib.rotation.y = Math.sin(t * 0.33 + i * 2.1) * 1.2 + (i ? 2.7 : 0.5)
      const u = (t * 0.22 + i * 0.5) % 1, down = u < 0.5 ? 1 - Math.cos(u * 2 * Math.PI) : 1 - Math.cos(u * 2 * Math.PI)
      f.lift.position.set(f.reach * (0.55 + 0.3 * Math.sin(t * 0.4 + i)), -7 - down * 5, 0)
      f.lift.children[0].scale.y = 1
    })
  }
  show(0)
  return {
    root,
    view: { at: [x - 1, GROUND_AT + 33, -18], wide: 88, high: 82, turn: 25, tilt: 11, far: 1.9, reach: 92, rim: 48 },
    step: (t) => show(t),
  }
}
const k_ = (x: number, y: number, z: number) => new Matrix4().makeRotationX(Math.PI / 2).setPosition(x, y, z)
