// How the arm bends to put its hand somewhere. All angles are in radians, measured from hanging straight down,
// and positive toward the right of the screen.

/** Lengths of the model in units of the scene, before `SCALE`. They come from the 3D Build. */
export const ARM = { neck: 0.95, upper: 3.2, forearm: 2.8, hand: 1.65 }
export const SCALE = 1.06

export interface Bend { shoulder: number; elbow: number; wrist: number }

/**
 * Joint angles that hold the hand at (x, y), tilted by `tilt`, with the shoulder at (sx, sy). The elbow points right,
 * away from the text.
 * Each angle is relative to the part before it. Out of reach, the arm stretches as far as it goes.
 */
export function reach(sx: number, sy: number, x: number, y: number, tilt: number): Bend {
  const a = ARM.upper * SCALE, b = ARM.forearm * SCALE, h = ARM.hand * SCALE
  const wx = x - Math.sin(tilt) * h, wy = y + Math.cos(tilt) * h
  const far = Math.min(a + b - 1e-3, Math.max(Math.abs(a - b) + 0.35, Math.hypot(wx - sx, wy - sy)))
  const line = Math.atan2(wx - sx, sy - wy)
  const shoulder = line + Math.acos((a * a + far * far - b * b) / (2 * a * far))
  const elbow = Math.acos((a * a + b * b - far * far) / (2 * a * b)) - Math.PI
  return { shoulder, elbow, wrist: tilt - shoulder - elbow }
}

/** Where the hand ends up for the given angles: the other way round, to check `reach`. */
export function handAt(sx: number, sy: number, { shoulder, elbow, wrist }: Bend) {
  let x = sx, y = sy, angle = 0
  for (const [turn, length] of [[shoulder, ARM.upper], [elbow, ARM.forearm], [wrist, ARM.hand]]) {
    angle += turn
    x += Math.sin(angle) * length * SCALE
    y -= Math.cos(angle) * length * SCALE
  }
  return { x, y, tilt: angle }
}

/** Where along the rail the shoulder should be to reach (x, y) comfortably from height `sy`. */
export function stand(sy: number, x: number, y: number, tilt: number, wide: number) {
  const h = ARM.hand * SCALE, wx = x - Math.sin(tilt) * h, wy = y + Math.cos(tilt) * h
  const most = (ARM.upper + ARM.forearm) * SCALE * 0.985
  const room = Math.sqrt(Math.max(0, most * most - (sy - wy) ** 2))
  // Further in from the right edge, so the elbow stays on the screen
  const back = 0.15 + Math.max(0, wx / wide) * 5
  return wx - Math.min(back, room * 0.9)
}
