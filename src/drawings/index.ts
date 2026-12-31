import type { Drawing } from './kit.ts'
import { cfast } from './cfast.ts'
import { droptray } from './droptray.ts'
import { groundtruth } from './groundtruth.ts'
import { latentzip } from './latentzip.ts'
import { oxidrop } from './oxidrop.ts'
import { pageparse } from './pageparse.ts'
import { taskflow } from './taskflow.ts'

/** The drawing of each project, by its slug, and a moment that tells the story in a single picture. */
export const drawings: Record<string, { make: () => Drawing; still: number }> = {
  taskflow: { make: taskflow, still: 3.6 },
  latentzip: { make: latentzip, still: 5.9 },
  oxidrop: { make: oxidrop, still: 2.6 },
  groundtruth: { make: groundtruth, still: 3.5 },
  cfast: { make: cfast, still: 4.6 },
  droptray: { make: droptray, still: 2.6 },
  pageparse: { make: pageparse, still: 2.4 },
}
