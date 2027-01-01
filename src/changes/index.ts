// The change that leads to each page.
import type { Colours } from '../robot/colours.ts'
import type { Hero } from '../robot/hero.ts'
import type { Shade } from '../robot/shade.ts'
import { deal } from './deal.ts'
import { eye } from './eye.ts'
import { pick } from './pick.ts'
import { plane } from './plane.ts'
import { sort } from './sort.ts'
import type { Plan } from './stage.ts'

export const makePlans = (hero: () => Hero | undefined, shade: Shade, colours: Colours): Record<string, Plan> => ({
  /** Into the robot's eye, made of small lights, which divide until they are a page */
  eye: { make: eye(hero, colours), seconds: 2.1, swap: 0.6, live: true },
  /** His tools become a stack of cards, and it deals one for each project */
  deal: { make: deal, seconds: 2.3, bare: 0.07 },
  /** The arm, which brings the page of each project */
  pick: { make: pick(shade), seconds: 2.7, bare: 0.2 },
  /** A merge sort */
  sort: { make: sort, seconds: 2.5, bare: 0.2 },
  /** A paper plane */
  plane: { make: plane, seconds: 2.5, swap: 0.22 },
})
