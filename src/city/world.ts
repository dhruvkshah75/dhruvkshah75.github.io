// The city. It lies along a shore: the water is in front of it, where z is above 0, and every page has its place on the
// waterfront. What lies between and behind is made up by chance, but the same on every visit.
import { Group, Shape, Vector2 } from 'three'
import { seeded } from '../shared/random.ts'
import { Kit, PLAIN } from '../ink/kit.ts'
import { Plants } from '../ink/plants.ts'
import { Structure, water, type Stage } from '../ink/stage.ts'
import { GREAT, anchorage, cables, deck, tower, viaduct } from './bridge.ts'
import { bud, building, crane, gatehouse, needle, sail, shard, twins, twister } from './towers.ts'
import type { View } from './view.ts'

/** How high the ground is above the water. */
export const GROUND_AT = 1.6
/** Where the three pages lie that show a place in the city. */
const PLACES = { about: 0, experience: 380, contact: 475 } as const
export const placeAt = (id: keyof typeof PLACES) => PLACES[id]

/** What stands at one of the places. */
export interface Site {
  root: Group
  view: View
  /** A different view for windows that are higher than wide. */
  tall?: Partial<View>
  /** There is water in it, which reflects. */
  wet?: boolean
  /** Called for every picture while one looks at it: seconds since one arrived, and since the last picture. */
  step?(t: number, dt: number): void
  /** One is on the way to it, or leaves it. */
  enter?(calm: boolean): void
  leave?(): void
}
export type Build = (x: number, stage: Stage) => Site

const WEST = -700, EAST = 800, CHUNK = 125, ROWS = 8
/** The railway that runs through the whole city, and how high it is. */
const RAIL = { z: -38, y: 9 }

/** Builds it piece by piece. Between two of them the browser can do something else. */
export async function createCity(stage: Stage, pause: () => Promise<void>) {
  const all = new Group(), chunks: Structure[] = []
  const taken: [number, number, number][] = []
  /** Nothing else is built around a place: so far to each side, and so far back. */
  const ROOM = { about: [41, -46], experience: [41, -46], contact: [36, -50] } as const
  const free = (x: number, z: number) => !(Object.keys(PLACES) as (keyof typeof PLACES)[]).some((id) => Math.abs(x - PLACES[id]) < ROOM[id][0] && z > ROOM[id][1])

  /** The well-known towers that stand further back. */
  const famous: [number, number, number, (k: Kit) => void][] = [
    [-452, -74, 15, (k) => shard(k, 19, 92)], [-372, -84, 13, (k) => twister(k, 14, 96, 1.7)], [-272, -88, 20, (k) => twins(k, 6.4, 98, 24)],
    [-146, -92, 12, (k) => bud(k, 9, 58)], [-52, -96, 14, (k) => gatehouse(k, 20, 9, 92)], [56, -104, 20, (k) => needle(k, 150)],
    [146, -84, 13, (k) => twister(k, 13, 84, -1.3)], [240, -92, 15, (k) => shard(k, 18, 108)], [334, -86, 14, (k) => sail(k, 20, 70)],
    [428, -84, 12, (k) => bud(k, 8.4, 52)], [526, -94, 14, (k) => gatehouse(k, 18, 8, 76)], [-560, -80, 13, (k) => twister(k, 13, 70, 1.1)],
  ]
  for (const [x, z, r] of famous) taken.push([x, z, r])

  for (let from = WEST; from < EAST; from += CHUNK) {
    await pause()
    const random = seeded(Math.round(from * 7 + 13)), k = new Kit(), houses = new Kit(), plants = new Plants(k, from + 900), to = from + CHUNK
    k.use({ mode: PLAIN }, () => {
      k.face([[from, GROUND_AT, 0], [to, GROUND_AT, 0], [to, GROUND_AT, -260], [from, GROUND_AT, -260]])
      // The quay: a wall with a seam every few metres, and a railing
      k.use({ shade: -0.12 }, () => k.face([[from, -1.5, 0], [to, -1.5, 0], [to, GROUND_AT, 0], [from, GROUND_AT, 0]]))
      k.edge([from, GROUND_AT, 0], [to, GROUND_AT, 0], [0, 0, 1], [0, 1, 0], 1.3)
      k.mark([from, GROUND_AT - 0.5, 0.01], [to, GROUND_AT - 0.5, 0.01], [0, 0, 1], 0.6)
      for (let x = from; x < to; x += 5) k.mark([x, -0.2, 0.01], [x, GROUND_AT - 0.5, 0.01], [0, 0, 1], 0.5)
      for (const y of [0.45, 0.85]) k.wire([from, GROUND_AT + y, -0.5], [to, GROUND_AT + y, -0.5], 0.45)
      for (let x = from; x < to; x += 2.5) k.wire([x, GROUND_AT, -0.5], [x, GROUND_AT + 0.85, -0.5], 0.4)
      // Streets along the shore
      for (const z of [-5.2, -8.4]) k.mark([from, GROUND_AT + 0.01, z], [to, GROUND_AT + 0.01, z], [0, 1, 0], 0.5)
      for (let x = from; x < to; x += 3) k.mark([x, GROUND_AT + 0.01, -6.8], [x + 1.4, GROUND_AT + 0.01, -6.8], [0, 1, 0], 0.4)
      for (let x = from + random() * 4; x < to; x += 5 + random() * 12) {
        const z = random() < 0.5 ? -6 : -7.7
        k.use({ weight: 0.5 }, () => { k.box(x, GROUND_AT + 0.08, z, 1.15, 0.24, 0.48); k.use({ shade: -0.5 }, () => k.box(x - 0.05, GROUND_AT + 0.32, z, 0.6, 0.18, 0.4, { taper: 0.06 })) })
      }
    })
    // The railway: a slim deck on round piers
    k.use({ mode: PLAIN }, () => {
      const top = GROUND_AT + RAIL.y
      k.box((from + to) / 2, top - 1.3, RAIL.z, CHUNK, 1.3, 3.4)
      k.use({ shade: -0.1 }, () => k.box((from + to) / 2, top - 2.1, RAIL.z, CHUNK, 0.8, 1.8))
      for (const f of [1, -1]) k.box((from + to) / 2, top, RAIL.z + f * 1.62, CHUNK, 0.5, 0.16)
      for (let x = Math.ceil(from / 15.625) * 15.625; x < to; x += 15.625) k.at(x, GROUND_AT, RAIL.z, () => { k.lathe([[0.95, 0], [0.8, 1.2], [0.8, RAIL.y - 3.4], [1.5, RAIL.y - 2.1]], 12) })
      for (let x = from; x < to; x += 3.9) k.mark([x, top - 1.2, RAIL.z + 1.701], [x, top + 0.4, RAIL.z + 1.701], [0, 0, 1], 0.4)
    })
    for (const [x, z, , make] of famous) if (x >= from && x < to) houses.use({ order: 0.35 + random() * 0.65 }, () => houses.at(x, GROUND_AT, z, () => make(houses), 0.2))
    for (let row = 0; row < ROWS; row++) {
      for (let x = from + random() * 5; x < to; x += 12.5 + random() * 5.5) {
        const z = (row ? -33 - row * 20 : -18) - random() * 5, w = 8.5 + random() * 5, d = 9 + random() * 5
        if (!free(x, z) || taken.some(([a, b, r]) => Math.hypot(a - x, (b - z) * 1.15) < r + 6) || Math.abs(z - RAIL.z) < d / 2 + 2.6) continue
        // Lower in front, higher in the middle of the city, and a few that stand out.
        const middle = Math.exp(-(((x - 20) / 330) ** 2)), depth = Math.min(1, (row + 1) / 4)
        const h = 7 + random() * 9 + middle * depth * (13 + random() * 34) * (random() < 0.18 ? 1.5 : 1)
        houses.use({ order: random() * 0.8 }, () => {
          houses.at(x, GROUND_AT, z, () => building(houses, random, w, d, h, row < 3), (random() - 0.5) * 0.1)
          if (random() < 0.02) houses.at(x, GROUND_AT + h, z, () => crane(houses, 7, 11, random() * 6))
        })
      }
    }
    for (let x = from + 1; x < to; x += 3 + random() * 2.6) {
      if (random() < 0.82) plants.tree(x, GROUND_AT, -2.4 - random() * 1.6, 3.4 + random() * 1.7, 0.1)
      else plants.palm(x, GROUND_AT, -2.6, 5.4 + random() * 2)
      if (random() < 0.55) plants.tree(x + 1, GROUND_AT, -10.6 - random() * 2.4, 3.6 + random() * 2, 0.12)
    }
    const ground = new Structure(), chunk = new Structure()
    ground.part(k)
    ground.plants(plants)
    chunk.part(houses)
    chunk.own.uFrom.value.set(0, -190, 0)
    chunk.own.uWait.value = 1.1
    chunks.push(chunk)
    all.add(ground, chunk)
  }
  await pause()
  // A great bridge in front of it, which one only sees at the very end. It is built from its two towers outwards.
  const bridge = new Structure(), b = new Kit(), s = GREAT, end = s.half + s.side, order = (x: number) => Math.min(1, 0.3 + (0.7 * Math.abs(Math.abs(x) - s.half)) / s.half)
  for (const way of [1, -1]) { b.at(way * s.half, 0, 0, () => tower(b, s)); anchorage(b, s, way); viaduct(b, s, way, 760, (x) => Math.min(1, 0.55 + Math.abs(x) / 1700)) }
  deck(b, s, -end, end, { order })
  for (const [x0, x1] of [[-end, -s.half], [-s.half, s.half], [s.half, end]] as const) cables(b, s, x0, x1, { order })
  bridge.part(b)
  bridge.own.uFrom.value.set(0, -90, 0)
  bridge.own.uWait.value = 1.5
  bridge.position.set(60, 0, 130)
  bridge.rotation.y = 0.13
  bridge.visible = false
  all.add(bridge)

  const wet = { value: 1 }, sea = water(new Shape([[-1500, 0], [1500, 0], [1500, 1300], [-1500, 1300]].map(([x, y]) => new Vector2(x, y))), wet)
  all.add(sea)
  stage.scene.add(all)
  return {
    all,
    bridge,
    /** How much of it has risen out of the ground, and of the bridge out of the water, from 0 to 1. */
    rise(much: number) { for (const c of [...chunks, bridge]) c.own.uBuild.value = much },
    /** How much ink its water has. */
    fade(much: number) { wet.value = much },
  }
}
