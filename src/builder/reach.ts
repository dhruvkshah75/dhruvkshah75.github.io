// How the arm bends to put its hand somewhere. Everything here is measured in units of the arm's own model.

/** The lengths of the model: from the rail to the shoulder, to the elbow, to the wrist, to the tip of the hand. */
export const ARM = { neck: 0.95, upper: 3.2, forearm: 2.8, hand: 1.65 }

export interface Point { x: number; y: number; z: number }

/** The closest and the furthest that the wrist can be from the shoulder. */
export const NEAR = ARM.upper - ARM.forearm + 0.25, FAR = (ARM.upper + ARM.forearm) * 0.995

/**
 * Where the elbow is, with the shoulder at (sx, sy) and the wrist at (wx, wy). It can swing around the line between
 * them: at a `swing` of 0 it points right, at half a turn left, and in between toward the viewer.
 */
export function elbow(sx: number, sy: number, wx: number, wy: number, swing: number): Point {
  const a = ARM.upper, b = ARM.forearm, far = Math.hypot(wx - sx, wy - sy) || 1, c = Math.min(a + b, Math.max(a - b, far))
  const ux = (wx - sx) / far, uy = (wy - sy) / far, along = (a * a + c * c - b * b) / (2 * c)
  const out = Math.sqrt(Math.max(0, a * a - along * along)), side = Math.cos(swing) * out
  return { x: sx + ux * along - uy * side, y: sy + uy * along + ux * side, z: Math.sin(swing) * out }
}

/** How far the upper arm is lifted when the hand is high, measured from hanging straight down. */
const LIFT = 1.26

/**
 * How far to the side of a wrist that is `deep` below it the shoulder stands, away from the elbow. With the hand
 * high up this holds the upper arm out to the side, where a shoulder right above the hand would fold it flat.
 */
export function stand(deep: number) {
  const rest = deep - Math.cos(LIFT) * ARM.upper, room = Math.sqrt(Math.max(0, ARM.forearm ** 2 - rest * rest))
  const low = Math.min(1, Math.max(0, (deep - 3) / 1.6))
  return Math.min(0.75, Math.sin(LIFT) * ARM.upper - room) * (1 - low * low * (3 - 2 * low))
}
