// Paths of light around a black hole. In units of its radius, a ray obeys
//   u'' = 1.5 u^2 - u,   where u = 1 / r and the angle is measured around the hole.
// The camera keeps its distance, so one table indexed by the ray's starting angle and
// the angle travelled answers every pixel.

/** The camera's distance, in radii of the hole. */
export const CAMERA_R = 15
/** How far around the hole each ray is followed. */
export const TURN = Math.PI * 3.2

/** Rays that start closer to the middle than this fall in. */
export const CRITICAL = Math.asin((Math.sqrt(27) / 2) * (Math.sqrt(1 - 1 / CAMERA_R) / CAMERA_R))

/** Table position 0..1 to starting angle. Finest around the critical angle, where light circles the hole. */
export const angleAt = (x: number) => {
  const s = x * 2 - 1
  return CRITICAL + s * s * s * (s > 0 ? Math.PI - CRITICAL : CRITICAL)
}

/** Follows one ray. `out[k]` is 1/r after k steps: above 1 has fallen in, 0 has left. Returns the angle it leaves at. */
export function trace(start: number, out: Float32Array, stride = 1, offset = 0) {
  const n = out.length / stride, sub = 10, h = TURN / (n - 1) / sub
  let u = 1 / CAMERA_R
  let v = (u * Math.sqrt(1 - u)) / Math.tan(Math.max(start, 1e-5))
  const accel = (x: number) => 1.5 * x * x - x
  let end = 0
  for (let k = 0; k < n; k++) {
    out[k * stride + offset] = end ? (end > 0 ? 0 : 2) : u
    for (let i = 0; i < sub && !end; i++) {
      const k1 = accel(u), k2 = accel(u + (h / 2) * v), k3 = accel(u + (h / 2) * v + ((h * h) / 4) * k1), k4 = accel(u + h * v + ((h * h) / 2) * k2)
      const nu = u + h * v + ((h * h) / 6) * (k1 + k2 + k3)
      v += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4)
      if (nu <= 0) end = (k * sub + i + u / (u - nu)) * h
      else if (nu >= 1) end = -1
      u = nu
    }
  }
  return end > 0 ? end : 0
}
