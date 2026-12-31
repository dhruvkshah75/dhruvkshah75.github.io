import type { Drawing } from './kit.ts'
import { cfast } from './cfast.ts'
import { groundtruth } from './groundtruth.ts'
import { latentzip } from './latentzip.ts'
import { oxidrop } from './oxidrop.ts'
import { taskflow } from './taskflow.ts'

/** The drawing of each project, by its slug, and a moment that tells the story in a single picture. */
export const drawings: Record<string, { make: () => Drawing; still: number }> = {
  taskflow: { make: taskflow, still: 4.4 },
  latentzip: { make: latentzip, still: 6.4 },
  oxidrop: { make: oxidrop, still: 2.6 },
  groundtruth: { make: groundtruth, still: 5 },
  cfast: { make: cfast, still: 4.6 },
}
