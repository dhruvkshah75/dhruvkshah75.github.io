// pageparse: a press with two rollers. A crooked scan goes in at the bottom and comes out as a tidy page. Then the same page
// turns into the file that is written from it.
import { Group } from 'three'
import { Kit, PICTURE, PLAIN, type V2, type V3 } from '../ink/kit.ts'
import { clean, corners, scan, text, type Picture } from '../ink/pictures.ts'
import { Structure } from '../ink/stage.ts'
import { alongX, clamp, forward, gear, ground, part, type MakeThing } from './thing.ts'

const W = 24, LONG = (W * scan.h) / scan.w, NIP = 21, SLOPE = 17, HALF = W / 2 + 2.4, LOOP = 10.5

/** One of the two plates that carry the rollers, as seen from the side. */
const plate: V2[] = [[-8.5, 0], [10.5, 0], [10.5, 2.5], [6.4, 6], [5, 12], [5, NIP + 3], [3.4, NIP + 6.4], [0, NIP + 7.4], [-3.4, NIP + 6.4], [-5, NIP + 3], [-5, 12], [-6.5, 5]]

function frame(k: Kit) {
  const hole = (x: number, y: number, r: number): V2[] => Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r] as V2 })
  for (const s of [1, -1]) k.at(s * HALF, 0, 0, () => {
    k.prism(plate.map(([x, y]): V2 => [-x, y]), -0.9, 0.9, { holes: [hole(0, 10.5, 2.6)], soft: 10 })
    for (const [x, y] of [[-7, 1.5], [7, 1.5], [0, NIP + 5.4]] as const) for (const f of [1, -1]) k.by(f > 0 ? forward(-x, y, 0.9) : forward(-x, y, -1.2), () => void k.lathe([[0.55, 0], [0.55, 0.3]], 8))
  }, Math.PI / 2)
  for (const [y, z] of [[2, 8.5], [2, -6], [NIP + 5.6, -2.2]] as const) k.by(alongX(-HALF, y, z), () => void k.lathe([[0.7, 0], [0.7, HALF * 2]], 12))
  // The board that the scan slides up on
  const a: V3 = [-W / 2 - 1, 2.2, SLOPE + 0.6], b: V3 = [W / 2 + 1, 2.2, SLOPE + 0.6], c: V3 = [W / 2 + 1, NIP - 1.6, 1.4], d: V3 = [-W / 2 - 1, NIP - 1.6, 1.4], low = (p: V3): V3 => [p[0], p[1] - 0.9, p[2] - 0.7]
  k.face([a, b, c, d])
  for (const [p, q] of [[a, b], [b, c], [c, d], [d, a]] as const) k.edge(p, q, [0, 0.7, 0.7], [0, -0.7, -0.7], 1.1)
  k.use({ shade: -0.2 }, () => { k.face([low(a), low(b), b, a]); k.face([b, low(b), low(c), c]) })
  k.edge(low(a), low(b), [0, 0, 1], [0, -1, 0])
  k.edge(low(b), low(c), [1, 0, 0], [0, -1, 0])
  k.edge(b, low(b), [0, 0, 1], [1, 0, 0])
  k.box(0, 1.6, SLOPE + 1.2, W + 3, 1.5, 1.1)
  for (const s of [1, -1]) k.beam([s * (W / 2), 0, SLOPE - 2], [s * (W / 2), 4, SLOPE - 2], 1)
}

function roller(k: Kit, r: number) {
  k.use({ shade: -0.08 }, () => void k.lathe([[0.9, -HALF - 1.6], [0.9, -W / 2 - 1], [r, -W / 2 - 0.9], [r, W / 2 + 0.9], [0.9, W / 2 + 1], [0.9, HALF + 1.6]], 34))
  for (let i = 0; i < 17; i++) { const a = (i / 17) * Math.PI * 2; k.mark([Math.cos(a) * r * 1.001, -W / 2 - 0.8, Math.sin(a) * r * 1.001], [Math.cos(a) * r * 1.001, W / 2 + 0.8, Math.sin(a) * r * 1.001], [Math.cos(a), 0, Math.sin(a)], 0.6) }
}

export const press: MakeThing = () => {
  const root = new Group(), still = new Structure(), k = new Kit()
  ground(k)
  frame(k)
  still.part(k)
  const moving = new Structure(), r1 = new Kit(), wheelKit = new Kit(), rollers: Group[] = []
  roller(r1, 2.7)
  const one = moving.part(r1, new Group())
  for (const z of [2.75, -2.75]) { const g = new Group(), turn = new Group(); g.rotation.z = -Math.PI / 2; g.position.set(0, NIP, z); g.add(turn); if (rollers.length) moving.share(one, turn); else turn.add(one); moving.add(g); rollers.push(turn) }
  // Wheels on the right side, and a large one that one turns by hand
  const wheel = (r: number, teeth: number, y: number, z: number, out: number) => { const g = new Kit(), at = new Group(), turn = new Group(); gear(g, r, teeth, 1); moving.part(g, turn); at.rotation.y = Math.PI / 2; at.position.set(HALF + 1 + out, y, z); at.add(turn); moving.add(at); return turn }
  const wheels = [[wheel(2.95, 18, NIP, 2.75, 0), 1], [wheel(2.95, 18, NIP, -2.75, 0), -1], [wheel(5.4, 32, NIP - 7.9, 0.3, 0), -18 / 32]] as const
  const hand = new Group(), turn = new Group()
  for (const r of [7.4, 6.4]) { const n = 40; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, o = r > 7 ? 1 : -1; for (const z of [0, 1.1]) wheelKit.edge([Math.cos(a) * r, Math.sin(a) * r, z], [Math.cos(b) * r, Math.sin(b) * r, z], [0, 0, z ? 1 : -1], [Math.cos(a) * o, Math.sin(a) * o, 0]); wheelKit.face(o > 0 ? [[Math.cos(a) * r, Math.sin(a) * r, 1.1], [Math.cos(a) * r, Math.sin(a) * r, 0], [Math.cos(b) * r, Math.sin(b) * r, 0], [Math.cos(b) * r, Math.sin(b) * r, 1.1]] : [[Math.cos(a) * r, Math.sin(a) * r, 0], [Math.cos(a) * r, Math.sin(a) * r, 1.1], [Math.cos(b) * r, Math.sin(b) * r, 1.1], [Math.cos(b) * r, Math.sin(b) * r, 0]]); if (o > 0) for (const z of [0, 1.1]) { const q = 6.4, f: V3[] = [[Math.cos(a) * q, Math.sin(a) * q, z], [Math.cos(a) * r, Math.sin(a) * r, z], [Math.cos(b) * r, Math.sin(b) * r, z], [Math.cos(b) * q, Math.sin(b) * q, z]]; wheelKit.face(z ? f : f.reverse()) } } }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832; wheelKit.beam([Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0.55], [Math.cos(a) * 6.5, Math.sin(a) * 6.5, 0.55], 0.8, 0.7, false) }
  wheelKit.by(forward(0, 0, -1), () => void wheelKit.lathe([[1.5, 0], [1.5, 2.6], [1, 2.9]], 18))
  wheelKit.by(forward(4.6, 4.6, 1.1), () => void wheelKit.lathe([[0.5, 0], [0.5, 0.7], [0.95, 0.9], [0.8, 3.6], [0.4, 3.8]], 12))
  moving.part(wheelKit, turn)
  hand.add(turn)
  hand.rotation.y = Math.PI / 2
  hand.position.set(HALF + 3.4, NIP - 7.9, 0.3)
  moving.add(hand)
  root.add(still, moving)
  const paper = new Structure(), live = paper.live(paper, 60), kit = new Kit()
  paper.own.uOther.value.set(text.x - clean.x, text.y - clean.y)
  root.add(paper)

  /** Where the paper is, for a length along its way. 0 is between the rollers, less is on the board, more is above them. */
  const at = (s: number): readonly [number, number] => {
    if (s <= 0) { const l = Math.hypot(SLOPE - 1, NIP - 3); return [NIP + (s / l) * (NIP - 3) + 0.12, -(s / l) * (SLOPE - 1) + 0.1] }
    const bend = s / 34
    return [NIP + s * (1 - bend * bend * 0.07), -0.1 - bend * bend * 6.5]
  }
  function draw(lead: number) {
    kit.clear()
    const strip = (from: number, to: number, p: Picture) => {
      const n = Math.max(1, Math.ceil((to - from) / 4))
      for (let i = 0; i < n; i++) {
        // Measured from the upper edge of the page downwards
        const a = from + ((to - from) * i) / n, b = from + ((to - from) * (i + 1)) / n, [ya, za] = at(lead - a), [yb, zb] = at(lead - b), v = (s: number) => p.y + p.h * (1 - s / LONG), X = W / 2
        kit.use({ mode: PICTURE, seed: 0 }, () => kit.face([[-X, yb, zb], [X, yb, zb], [X, ya, za], [-X, ya, za]], [[p.x, v(b)], [p.x + p.w, v(b)], [p.x + p.w, v(a)], [p.x, v(a)]]))
        kit.use({ shade: -0.1 }, () => kit.face([[X, yb, zb - 0.1], [-X, yb, zb - 0.1], [-X, ya, za - 0.1], [X, ya, za - 0.1]]))
        for (const s of [1, -1]) kit.wire([s * X, yb, zb], [s * X, ya, za], 1.3)
      }
    }
    const top = clamp(lead / LONG) * LONG
    if (lead < LONG) strip(Math.max(0, top), LONG, scan)
    if (lead > 0) strip(0, top, clean)
    for (const s of [0, LONG]) { const [y, z] = at(lead - s); kit.wire([-W / 2, y, z], [W / 2, y, z], 1.3) }
    live.draw(kit)
  }
  void corners
  function show(time: number) {
    const now = time % LOOP, feed = part(now, 0.5, 4.6), lead = -0.5 + (LONG + 1.5) * feed, leave = part(now, 9.1, 9.9), fresh = part(now, 9.9, LOOP)
    draw(now > 9.9 ? -0.5 - 30 * (1 - fresh) : lead + leave * 46)
    const spin = (Math.floor(time / LOOP) * (LONG + 1.5) + lead) / 2.7
    rollers[0].rotation.y = spin
    rollers[1].rotation.y = -spin
    for (const [w, speed] of wheels) w.rotation.z = -spin * speed
    turn.rotation.z = (spin * 18) / 32
    paper.own.uMix.value = now < 9.1 ? part(now, 5.9, 6.9) : now > 9.9 ? 0 : 1
  }
  show(0)
  return {
    root,
    view: { at: [1.5, 27, 2], wide: 54, high: 60, turn: 24, tilt: 13, far: 2.3, reach: 54, rim: 18 },
    step: (t) => show(t),
  }
}
void PLAIN
