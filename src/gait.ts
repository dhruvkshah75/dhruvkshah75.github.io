// How the watchdog's legs move. Kept free of any rendering so it can be tested.
// Metres, seconds, radians. Forward is +x, up is +y.

/** Thigh and shin length, and the height of a paw's centre when it is on the ground. */
export const THIGH = 0.3
export const SHIN = 0.31
export const PAW = 0.026
/** Hip positions on the body: front left, front right, rear left, rear right. */
export const HIPS = [
  { x: 0.29, z: -0.232 },
  { x: 0.29, z: 0.232 },
  { x: -0.29, z: -0.232 },
  { x: -0.29, z: 0.232 },
] as const

const TROT = [0, 0.5, 0.5, 0]
const GALLOP = [0.58, 0.46, 0.1, 0]

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/** 0 at a trot, 1 at a full gallop. */
export const galloping = (speed: number) => {
  const t = clamp01((speed - 1.9) / 1.3)
  return t * t * (3 - 2 * t)
}

/** Strides per second. */
export const cadence = (speed: number) => mix(1.5 + Math.min(speed, 2) * 0.55, 2.75, galloping(speed))

/** Where a paw is relative to its hip's spot on the ground, for a point in the stride. */
export function paw(leg: number, stride: number, speed: number): { x: number; y: number; down: boolean } {
  const g = galloping(speed)
  const duty = mix(0.56, 0.3, g)
  const phase = (((stride + mix(TROT[leg], GALLOP[leg], g)) % 1) + 1) % 1
  // During contact the paw must travel back exactly as fast as the body moves forward.
  const reach = (Math.abs(speed) / cadence(speed)) * duty
  const dir = Math.sign(speed) || 1
  if (phase < duty) return { x: reach * (0.5 - phase / duty) * dir, y: 0, down: true }
  const u = (phase - duty) / (1 - duty)
  const e = u * u * (3 - 2 * u)
  const lift = clamp01(Math.abs(speed) * 4) * mix(0.075, 0.13, g)
  return { x: reach * (e - 0.5) * dir, y: lift * Math.sin(Math.PI * u) ** 0.9, down: false }
}

/** Two-bone reach. Angles are measured from straight down, forward positive; knees bend back. */
export function reach(dx: number, dy: number): { thigh: number; shin: number } {
  const d = Math.min(Math.max(Math.hypot(dx, dy), Math.abs(THIGH - SHIN) + 0.02), THIGH + SHIN - 0.004)
  const line = Math.atan2(dx, -dy)
  const open = Math.acos((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d))
  const thigh = line - open
  const kx = THIGH * Math.sin(thigh)
  const ky = -THIGH * Math.cos(thigh)
  return { thigh, shin: Math.atan2(d * Math.sin(line) - kx, -(-d * Math.cos(line) - ky)) }
}
