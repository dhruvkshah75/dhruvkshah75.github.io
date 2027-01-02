// Pictures that are made of dots: the darker a dot, the larger it is drawn. They are all on one small sheet.
import { DataTexture, NearestFilter, RedFormat } from 'three'
import { seeded } from '../shared/random.ts'
import { ink } from './ink.ts'

const WIDE = 160, HIGH = 112
const data = new Uint8Array(WIDE * HIGH)
export const sheet = new DataTexture(data, WIDE, HIGH, RedFormat)
sheet.minFilter = sheet.magFilter = NearestFilter
sheet.needsUpdate = true
ink.uSheet.value = sheet

/** A part of the sheet. Rows are counted from the bottom. */
export interface Picture { x: number; y: number; w: number; h: number }
const put = (p: Picture, x: number, y: number, dark: number) => { if (x >= 0 && y >= 0 && x < p.w && y < p.h) data[(p.y + y) * WIDE + p.x + x] = Math.round(Math.min(1, Math.max(0, dark)) * 255) }
const fill = (p: Picture, dark: (x: number, y: number) => number) => { for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) put(p, x, y, dark(x, y)) }
const box = (p: Picture, x0: number, y0: number, w: number, h: number, dark: number) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) put(p, x, y, dark) }

/** The uv of the corners of a wall that shows a picture, in the order bottom left, bottom right, top right, top left. */
export const corners = ({ x, y, w, h }: Picture) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] as const

const random = seeded(21)
const noise = (x: number, y: number) => { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s) }

/** A photo: the sun over mountains, and a lake. */
export const scene: Picture = { x: 0, y: 0, w: 40, h: 40 }
fill(scene, (x, y) => {
  const lake = 10, up = y < lake ? 2 * lake - y : y, px = x + (y < lake ? Math.sin(y * 2.1) * 0.9 : 0)
  const sun = Math.hypot(px - 28, up - 29) < 4.8
  const far = 20 + 4.4 * Math.sin(px * 0.24 + 0.6) + 2 * Math.sin(px * 0.7 + 1), near = 14 + 5.2 * Math.sin(px * 0.17 + 3.9) + 1.4 * Math.sin(px * 0.8)
  let dark = sun ? 0 : 0.1 + 0.34 * ((up - lake) / 30) ** 1.5
  if (!sun && up > 30 && Math.sin(px * 0.3 + up * 1.1) > 0.7) dark = 0.03
  if (up < far) dark = up > far - 2.6 && Math.sin(px * 1.4) > -0.5 ? 0.06 : 0.46
  if (up < near) dark = 0.92
  return y < lake ? dark * 0.72 + (Math.sin(y * 2.4 + x * 0.15) > 0.72 ? -0.22 : 0.08) : dark
})
export const sparse: Picture = { x: 42, y: 0, w: 40, h: 40 }
fill(sparse, (x, y) => (noise(x + 3, y * 1.3) > 0.88 ? 0.4 + noise(y, x) * 0.6 : 0))

/** An empty picture, for what has not been worked out yet. */
export const empty: Picture = { x: 84, y: 0, w: 40, h: 40 }

// What the layers of a network make of the photo. These are real convolutions: each layer looks at the pictures of the one
// before through a small window of 3 by 3 dots, and is half as wide.
type Grid = { n: number; at(x: number, y: number): number }
const read = (p: Picture): Grid => ({ n: p.w, at: (x, y) => data[(p.y + Math.min(p.h - 1, Math.max(0, y))) * WIDE + p.x + Math.min(p.w - 1, Math.max(0, x))] / 255 })
const KERNELS: readonly (readonly number[])[] = [
  [-1, -2, -1, 0, 0, 0, 1, 2, 1], [0.11, 0.11, 0.11, 0.11, 0.12, 0.11, 0.11, 0.11, 0.11], [-1, 0, 1, -2, 0, 2, -1, 0, 1],
  [0, -1, 0, -1, 4, -1, 0, -1, 0], [2, 1, 0, 1, 0, -1, 0, -1, -2], [-0.11, -0.11, -0.11, -0.11, 1.9, -0.11, -0.11, -0.11, -0.11], [0, 1, 2, -1, 0, 1, -2, -1, 0],
]
function convolve(from: Grid, kernel: readonly number[], to: Picture) {
  const out: number[] = []
  for (let y = 0; y < to.h; y++) for (let x = 0; x < to.w; x++) {
    let sum = 0
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) sum += kernel[(2 - j) * 3 + i] * from.at(x * 2 + i - 1, y * 2 + j - 1)
    out.push(Math.abs(sum))
  }
  const most = Math.max(...out, 1e-3)
  fill(to, (x, y) => (out[y * to.w + x] / most) ** 0.8)
}
/** Three layers: 3 pictures of 20 dots, 4 of 10, and 6 of 5. */
export const maps: readonly (readonly Picture[])[] = [
  Array.from({ length: 3 }, (_, i) => ({ x: i * 20, y: 88, w: 20, h: 20 })),
  Array.from({ length: 4 }, (_, i) => ({ x: 62 + i * 10, y: 88, w: 10, h: 10 })),
  Array.from({ length: 6 }, (_, i) => ({ x: 104 + i * 5, y: 88, w: 5, h: 5 })),
]
maps[0].forEach((m, i) => convolve(read(scene), KERNELS[i], m))
maps[1].forEach((m, i) => convolve(read(maps[0][i % 3]), KERNELS[(i + 3) % 7], m))
maps[2].forEach((m, i) => convolve(read(maps[1][i % 4]), KERNELS[(i * 2 + 1) % 7], m))

/** A scanned page: crooked, uneven, and with a stain. */
export const scan: Picture = { x: 0, y: 44, w: 30, h: 42 }
/** The same page after it was read: a title, text, and a table. */
export const clean: Picture = { x: 32, y: 44, w: 30, h: 42 }
/** What is written to the file. */
export const text: Picture = { x: 64, y: 44, w: 30, h: 42 }
/** The rows are counted from the top here, as one reads. */
const row = (p: Picture, y: number) => p.h - 1 - y
const lines = [27, 24, 26, 15]
fill(scan, (x, y) => (Math.hypot(x - 23, y - 9) < 6 ? 0.16 : 0.05) + noise(x, y + 3) * 0.16)
fill(clean, () => 0)
fill(text, () => 0)
const word = (p: Picture, x0: number, y: number, wide: number, dark: () => number, tilt = 0) => { for (let x = x0; x < x0 + wide; x++) if (noise(Math.floor((x + y * 3) / 1), y) > 0.17) put(p, x, row(p, y) + Math.round((x - 15) * tilt), dark()) }
for (const [p, tilt, ink_] of [[scan, 0.07, () => 0.45 + random() * 0.45], [clean, 0, () => 0.86]] as const) {
  for (let y = 2; y < 5; y++) for (let x = 2; x < 20; x++) if (y !== 4 || p === scan) put(p, x, row(p, y) + Math.round((x - 15) * tilt), ink_())
  lines.forEach((w, i) => word(p, 2, 8 + i * 2, w - 1, ink_, tilt))
  // The table
  for (let y = 18; y <= 28; y++) for (let x = 2; x < 28; x++) if ((y - 18) % 5 === 0 || (x - 2) % 8 === 0 || x === 27) put(p, x, row(p, y) + Math.round((x - 15) * tilt), ink_())
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) word(p, 4 + c * 8, 20 + r * 5, 4, ink_, tilt)
  ;[25, 27, 22, 26, 12].forEach((w, i) => word(p, 2, 31 + i * 2, w - 1, ink_, tilt))
}
// The file: braces, and lines that are set in.
{
  const glyph = (rows: string[], x: number, y: number) => rows.forEach((r, j) => [...r].forEach((c, i) => { if (c === '#') put(text, x + i, row(text, y + j), 0.9) }))
  glyph(['.##', '#..', '#..', '.##'].map((r) => r), 2, 2)
  ;[[5, 8, 11], [5, 5, 0], [8, 6, 9], [8, 9, 6], [8, 4, 0], [11, 5, 8], [11, 7, 7], [11, 5, 4], [8, 3, 0], [5, 7, 0], [8, 8, 9], [8, 6, 11], [8, 5, 0], [5, 3, 0], [5, 9, 7]].forEach(([x, a, b], i) => { box(text, x, row(text, 7 + i * 2), a, 1, 0.9); if (b) box(text, x + a + 1, row(text, 7 + i * 2), b, 1, 0.5) })
  glyph(['##.', '..#', '..#', '##.'], 2, 37)
}
