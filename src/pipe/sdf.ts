// Distance to the nearest edge of whatever is drawn on a canvas, after Felzenszwalb and
// Huttenlocher. Negative inside the ink.

const FAR = 1e20

/** One row or column of the squared distance transform. */
function pass(grid: Float64Array, offset: number, stride: number, n: number, f: Float64Array, v: Uint16Array, z: Float64Array) {
  v[0] = 0
  z[0] = -FAR
  z[1] = FAR
  f[0] = grid[offset]
  for (let q = 1, k = 0, s = 0; q < n; q++) {
    f[q] = grid[offset + q * stride]
    do {
      const r = v[k]
      s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2
    } while (s <= z[k] && --k > -1)
    k++
    v[k] = q
    z[k] = s
    z[k + 1] = FAR
  }
  for (let q = 0, k = 0; q < n; q++) {
    while (z[k + 1] < q) k++
    const r = v[k]
    grid[offset + q * stride] = f[r] + (q - r) ** 2
  }
}

function transform(grid: Float64Array, w: number, h: number) {
  const n = Math.max(w, h)
  const f = new Float64Array(n), v = new Uint16Array(n), z = new Float64Array(n + 1)
  for (let x = 0; x < w; x++) pass(grid, x, w, h, f, v, z)
  for (let y = 0; y < h; y++) pass(grid, y * w, 1, w, f, v, z)
}

/** `alpha` is one byte per pixel, 255 is ink. Distances come back in pixels. */
export function distances(alpha: Uint8ClampedArray | Uint8Array, w: number, h: number) {
  const outside = new Float64Array(w * h), inside = new Float64Array(w * h)
  for (let i = 0; i < w * h; i++) {
    const a = alpha[i] / 255
    // Half-covered pixels put the edge part-way across them, which keeps curves smooth.
    const d = 0.5 - a
    outside[i] = a === 1 ? 0 : a === 0 ? FAR : Math.max(0, d) ** 2
    inside[i] = a === 1 ? FAR : a === 0 ? 0 : Math.max(0, -d) ** 2
  }
  transform(outside, w, h)
  transform(inside, w, h)
  const out = new Float32Array(w * h)
  for (let i = 0; i < out.length; i++) out[i] = Math.sqrt(outside[i]) - Math.sqrt(inside[i])
  return out
}
