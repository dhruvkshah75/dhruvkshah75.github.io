// LatentZip: a neural network. A photo goes in at the top left. Each layer makes its pictures smaller and finds something
// else in them, until only one small block is left. That is the file. From it the lower row builds everything up again, back
// to the same photo.
import { Group, Vector3 } from 'three'
import { Kit, PICTURE, type V3 } from '../ink/kit.ts'
import { corners, empty, maps, scene, sparse, type Picture } from '../ink/pictures.ts'
import { Structure } from '../ink/stage.ts'
import { clamp, click, ground, part, type MakeThing } from './thing.ts'

/** How the plates are turned towards the viewer, and the height of the middle of both rows. */
const TURN = -0.62, UPPER = 38.5, LOWER = 11.5, LOOP = 9.4
/** Where a layer stands, how large its plates are, how many there are, and what they show. */
const LAYERS: readonly { x: number; size: number; show: readonly Picture[] }[] = [
  { x: -27.5, size: 20, show: [scene] },
  { x: -8, size: 13, show: maps[0] },
  { x: 7.2, size: 8.6, show: maps[1] },
  { x: 18.4, size: 5.2, show: maps[2] },
]
const BLOCK = 29.5, out = new Vector3(Math.sin(TURN), 0, Math.cos(TURN)), side = new Vector3(Math.cos(TURN), 0, -Math.sin(TURN))

export const network: MakeThing = () => {
  const root = new Group(), still = new Structure(), k = new Kit()
  ground(k)
  const rows: { s: Structure; at: Group }[][] = []
  for (const [row, y] of [UPPER, LOWER].entries()) {
    const list: { s: Structure; at: Group }[] = []
    LAYERS.forEach((l, i) => {
      const s = new Structure(), m = new Kit(), at = new Group(), h = l.size / 2, gap = i ? 1.35 : 0
      l.show.forEach((p, n) => {
        const z = (l.show.length - 1) * gap * 0.5 - n * gap
        m.box(0, -h, z - 0.2, l.size, l.size, 0.36, { bottom: true })
        // Until the wave has come to a layer, its plates are empty.
        const now = row || i ? { ...empty, x: empty.x + p.x - l.show[0].x, w: p.w, h: p.h } : p, f = h - 0.34
        m.use({ mode: PICTURE, seed: 0 }, () => m.face([[-f, -f, z], [f, -f, z], [f, f, z], [-f, f, z]], corners(now)))
      })
      s.part(m, at)
      s.add(at)
      at.position.set(l.x, y, 0)
      at.rotation.y = TURN
      root.add(s)
      list.push({ s, at })
    })
    rows.push(list)
    // Lines from the corners of one layer to the next, and from a small window in it to a single dot
    const corner = (i: number, sx: number, sy: number, front: boolean): V3 => {
      const l = LAYERS[i], h = l.size / 2, z = ((l.show.length - 1) * 1.35 * 0.5 + 0.1) * (front ? 1 : -1)
      return [l.x + side.x * sx * h + out.x * z, y + sy * h, side.z * sx * h + out.z * z]
    }
    for (let i = 0; i < LAYERS.length - 1; i++) {
      for (const [sx, sy] of [[1, 1], [1, -1]] as const) k.wire(corner(i, sx, sy, false), corner(i + 1, -1, sy, true), 0.7)
      const w = 0.2, to = corner(i + 1, 0.15, 0.1, true)
      const win = [[0.3, 0.05], [0.3 + w * 2, 0.05], [0.3 + w * 2, 0.05 + w * 2], [0.3, 0.05 + w * 2]].map(([a, b]) => corner(i, a, b, true))
      win.forEach((p, n) => { k.wire(p, win[(n + 1) % 4], 1.6); k.wire(p, to, 0.85) })
    }
    for (const sy of [1, -1]) k.wire(corner(3, 1, sy, false), [BLOCK - 1.6, y + sy * 1.5, 1], 0.7)
  }
  // Which way it goes: to the right above, down at the end, and back to the left below
  const arrow = (from: V3, to: V3) => { const d = new Vector3(to[0] - from[0], to[1] - from[1], 0).normalize(), t = 1.1; k.wire(from, to, 1.5); for (const s of [1, -1]) k.wire(to, [to[0] - d.x * t - s * d.y * t * 0.7, to[1] - d.y * t + s * d.x * t * 0.7, to[2]], 1.5) }
  for (const [a, b] of [[-16.6, -14.2], [0.6, 2.6], [12.4, 14.2], [22.6, 24.6]]) { arrow([a, UPPER - 9.4, 4], [b, UPPER - 9.4, 4]); arrow([b, LOWER + 9.4, 4], [a, LOWER + 9.4, 4]) }
  still.part(k)
  root.add(still)
  // The file: one small, dense block
  const block = new Structure(), b = new Kit(), cube = new Group()
  b.use({ shade: -0.12, weight: 1.3 }, () => b.box(0, -1.9, 0, 3.8, 3.8, 3.8, { bottom: true }))
  const f = 1.7, cells = { ...sparse, w: 6, h: 6 }
  b.use({ mode: PICTURE, seed: 0 }, () => { b.face([[-f, -f, 1.92], [f, -f, 1.92], [f, f, 1.92], [-f, f, 1.92]], corners(cells)); b.face([[-1.92, -f, -f], [-1.92, -f, f], [-1.92, f, f], [-1.92, f, -f]], corners({ ...cells, x: cells.x + 9 })) })
  block.part(b, cube)
  block.add(cube)
  root.add(block)

  // Every plate shows its own picture, but a layer has only one place to look for "the other one". So they are all taken from
  // one strip of the sheet, see pictures.ts.
  rows.forEach((list, row) => list.forEach(({ s }, i) => { const p = LAYERS[i].show[0]; if (row || i) s.own.uOther.value.set(p.x - empty.x, p.y - empty.y) }))

  function show(time: number) {
    const now = time % LOOP, away = part(now, LOOP - 0.8, LOOP - 0.1)
    rows.forEach((list, row) => list.forEach(({ s, at }, i) => {
      if (!row && !i) { const go = part(now, 0.15, 0.4) - part(now, 0.45, 0.8); at.scale.setScalar(1 + go * 0.04); return }
      // First from left to right in the upper row, then from right to left in the lower one
      const start = row ? 3.9 + (3 - i) * 0.5 : 0.35 + i * 0.5, on = clamp((now - start) / 0.42), pop = Math.sin(clamp((now - start) / 0.4) * Math.PI)
      s.own.uMix.value = on * (1 - away)
      at.scale.setScalar(1 + pop * 0.08)
    }))
    const born = click((now - 2.3) / 0.35), down = part(now, 2.85, 3.75), u = 1 - down
    cube.scale.setScalar(Math.max(0.001, born * (1 - away)))
    cube.position.set(u * u * BLOCK + 2 * u * down * (BLOCK + 6) + down * down * BLOCK, u * UPPER + down * LOWER, 2 + Math.sin(down * Math.PI) * 5)
    cube.rotation.y = -0.42 - down * Math.PI * 2
  }
  show(6)
  return {
    root,
    labels: (): V3[] => [[LAYERS[0].x, UPPER + 12.4, 0], [BLOCK, (UPPER + LOWER) / 2 + 1.5, 2], [LAYERS[0].x, LOWER + 12.4, 0]],
    view: { at: [-0.5, 25, 0], wide: 73, high: 56, turn: 3, tilt: 7, far: 2.6, reach: 70, rim: 16 },
    step: (t) => show(t),
  }
}
