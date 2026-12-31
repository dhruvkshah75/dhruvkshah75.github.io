// A letter that has been knocked over: a flat box that falls, bounces off the floor and comes to lie on a side.

export interface Box {
  x: number; y: number; angle: number
  vx: number; vy: number; spin: number
  /** Half its width and height. */
  w: number; h: number
  /** Seconds it has been lying still. */
  still: number
}

const GRAVITY = 34, BOUNCE = 0.22, GRIP = 0.55, STEP = 1 / 240
const TURN = Math.PI / 2

/** The angle between -PI and PI. */
export const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))

/** Moves the box on by `dt` seconds, between walls at `-side` and `side`. Returns true once it lies still, flat on one of its sides. */
export function fall(b: Box, dt: number, side: number) {
  const inertia = (4 * b.w * b.w + 4 * b.h * b.h) / 12
  for (let t = dt; t > 1e-6; t -= STEP) {
    const s = Math.min(STEP, t)
    b.vy -= GRAVITY * s
    b.x += b.vx * s
    b.y += b.vy * s
    b.angle += b.spin * s
    const wall = Math.abs(b.x) >= side
    if (wall) {
      b.x = Math.sign(b.x) * side
      if (b.vx * b.x > 0) b.vx *= -0.4
    }
    const c = Math.cos(b.angle), n = Math.sin(b.angle)
    let deep = 0
    for (const [ex, ey] of [[-b.w, -b.h], [b.w, -b.h], [b.w, b.h], [-b.w, b.h]]) {
      const rx = c * ex - n * ey, ry = n * ex + c * ey, under = -(b.y + ry)
      if (under <= 0) continue
      deep = Math.max(deep, under)
      const down = b.vy + b.spin * rx
      if (down >= 0) continue
      const push = (-(1 + (down < -2 ? BOUNCE : 0)) * down) / (1 + (rx * rx) / inertia)
      b.vy += push
      b.spin += (push * rx) / inertia
      // Against a wall the floor lets go, or a letter could lean there for ever.
      if (wall) continue
      const slip = b.vx - b.spin * ry
      const drag = Math.max(-GRIP * push, Math.min(GRIP * push, -slip / (1 + (ry * ry) / inertia)))
      b.vx += drag
      b.spin -= (drag * ry) / inertia
    }
    if (deep) {
      b.y += deep
      b.vx *= 1 - 3 * s
      b.spin *= 1 - 3 * s
      const flat = Math.round(b.angle / TURN) * TURN
      // Upside down is no use to the arm, so a letter that lands on its head topples over.
      if (Math.abs(wrap(flat)) > 3 && Math.abs(b.spin) < 1.2 && Math.abs(b.angle - flat) < 0.12) {
        b.spin = b.angle > flat ? 4.4 : -4.4
        b.vy = 4.6
      }
      const calm = Math.hypot(b.vx, b.vy) < 0.5 && Math.abs(b.spin) < 0.5 && Math.abs(b.angle - flat) < 0.06
      b.still = calm ? b.still + s : 0
      if (b.still > 0.08) {
        b.angle = wrap(flat)
        b.y = Math.abs(Math.round(flat / TURN)) % 2 ? b.w : b.h
        b.vx = b.vy = b.spin = 0
        return true
      }
    } else b.still = 0
  }
  return false
}
