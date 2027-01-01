// The change that leads to each page. Each acts out what the page is about.
import type { Colours } from '../robot/colours.ts'
import type { Hero } from '../robot/hero.ts'
import type { Shade } from '../robot/shade.ts'
import { eye } from './eye.ts'
import { lens } from './lens.ts'
import { pick } from './pick.ts'
import { plane } from './plane.ts'
import { queue } from './queue.ts'
import { race } from './race.ts'
import { scan } from './scan.ts'
import { slats } from './slats.ts'
import { sort } from './sort.ts'
import type { Plan } from './stage.ts'
import { waves } from './waves.ts'
import { zip } from './zip.ts'

export const makePlans = (hero: () => Hero | undefined, shade: Shade, colours: Colours): Record<string, Plan> => ({
  /** Into the robot's eye, made of small lights, which divide until they are a page */
  eye: { make: eye(hero, colours), seconds: 2.1, swap: 0.6, live: true },
  /** A sign of slats, one for each project */
  slats: { make: slats, seconds: 1.7, bare: true },
  /** A conveyor of tasks */
  queue: { make: queue, seconds: 2.3, bare: true },
  /** Pixels that pack themselves into a small block */
  zip: { make: zip, seconds: 2.1, bare: true },
  /** Rings of a wireless signal */
  waves: { make: waves, seconds: 1.7 },
  /** A magnifying glass with the truth in it */
  lens: { make: lens, seconds: 2.1 },
  /** Lanes that run against each other */
  race: { make: race, seconds: 1.3 },
  /** The arm, which brings the page */
  pick: { make: pick(shade), seconds: 2.7, bare: true },
  /** A light that turns a page into characters */
  scan: { make: scan, seconds: 1.8 },
  /** A merge sort */
  sort: { make: sort, seconds: 2.5, bare: true },
  /** A paper plane */
  plane: { make: plane, seconds: 2.5, swap: 0.22 },
})
