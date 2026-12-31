// LatentZip: a photo is turned into mostly zeros, the few values left are packed into a small .lz block next to
// the bigger JPEG and WebP ones, and then it is opened again. The three heights are to scale: at the same quality
// an .lz file is 53% smaller than JPEG and 28% smaller than WebP.
import { seeded } from '../shared/random.ts'
import { block, clamp, mix, part, pop, write, type Drawing, type Paper } from './kit.ts'

const COLS = 16, ROWS = 11, KEEP = 34, PER_ROW = 4
const COUNT = [Math.round(KEEP / 0.47), Math.round(KEEP / 0.72), KEEP], NAMES = ['JPEG', 'WebP', '.lz']
const LOOP = 11

/** A sun over hills and water: which of the site's colours each tile has. */
function photo(c: number, r: number): 'paper' | 'soft' | 'pop' | 'ink' | 'deep' {
  if (Math.hypot(c - 11, (r - 3.4) * 1.05) < 2.2) return 'pop'
  if (r > 6.6 + Math.sin(c * 0.55 + 0.6) * 1.5) return r > 8.6 ? ((c + r) % 5 === 0 ? 'pop' : 'deep') : 'ink'
  if (r > 5 + Math.sin(c * 0.42 + 3) * 1.6) return 'soft'
  return r < 2.2 + Math.sin(c * 0.8) * 0.5 ? 'soft' : 'paper'
}

export const latentzip = (): Drawing => {
  const random = seeded(5)
  const tiles = Array.from({ length: COLS * ROWS }, (_, i) => ({ c: i % COLS, r: Math.floor(i / COLS), rank: -1, wait: random() }))
  // The values that are kept sit where the photo has edges.
  tiles.map((t) => ({ t, v: (photo(t.c, t.r) !== photo(t.c + 1, t.r) || photo(t.c, t.r) !== photo(t.c, t.r + 1) ? 1 : 0) + t.wait * 0.7 }))
    .sort((a, b) => b.v - a.v).slice(0, KEEP).sort((a, b) => a.t.c - b.t.c || a.t.r - b.t.r).forEach(({ t }, i) => (t.rank = i))
  let s = 0, x0 = 0, y0 = 0, u = 0, columns = [0, 0, 0], floor = 0

  /** Where the n-th piece of a stack goes. */
  const seat = (stack: number, n: number) => ({ x: columns[stack] + ((n % PER_ROW) - (PER_ROW - 1) / 2) * u, y: floor - (Math.floor(n / PER_ROW) + 0.5) * u })

  return {
    fit({ w, h, em }) {
      const tall = h > w * 0.95, side = clamp(w * 0.085, 20, 64), rows = Math.ceil(COUNT[0] / PER_ROW)
      if (tall) {
        s = Math.min((w - side * 2) / COLS, (h * 0.4) / ROWS)
        x0 = (w - s * COLS) / 2
        y0 = clamp(h * 0.13, 70, 130)
        floor = h - em * 4.6
        u = Math.min((floor - y0 - s * ROWS - em * 2.6) / rows, (w - side * 2) / 15)
        columns = [0, 1, 2].map((i) => x0 + s * COLS * ((i + 0.5) / 3))
      } else {
        s = Math.min((w * 0.44) / COLS, (h - em * 5) / ROWS)
        x0 = side
        y0 = (h - s * ROWS) / 2
        floor = Math.min(h - em * 4.4, y0 + s * ROWS)
        u = Math.min((floor - em * 2.6) / rows, (w - side * 1.6 - s * COLS) / 17)
        columns = [0, 1, 2].map((i) => mix(x0 + s * COLS + side * 0.7, w - side * 0.4, (i + 0.5) / 3))
      }
    },
    draw(paper: Paper, time) {
      const { look, em, w } = paper, t = time % LOOP
      const colour = (c: number, r: number) => { const k = photo(c, r); return k === 'deep' ? look.soft : look[k] }
      const packed = part(t, 1.5, 3.1), back = part(t, 7.5, 8.1)

      // JPEG and WebP fill up while the .lz block does, only for longer.
      for (const i of [0, 1]) for (let n = 0; n < COUNT[i]; n++) {
        const on = part(t, 3.2 + n * 0.026, 3.5 + n * 0.026) - part(t, 7.5, 7.9)
        if (on <= 0) continue
        const to = seat(i, n)
        block(paper, i ? look.soft : look.paper, to.x, to.y - (1 - on) * u * 5, u * 0.86 * clamp(on * 2))
      }
      // The photo's own tiles
      const scan = t < 7 ? mix(-2, COLS + 2, packed) : COLS + 2
      for (const tile of tiles) {
        const { c, r, rank, wait } = tile, px = x0 + (c + 0.5) * s, py = y0 + (r + 0.5) * s
        const zero = clamp((scan - c) / 1.6) * (1 - part(t, 8.3 + wait * 0.7, 8.9 + wait * 0.7))
        if (rank < 0) {
          block(paper, zero > 0.55 ? look.soft : colour(c, r), px, py, s * mix(1.02, 0.16, zero))
          continue
        }
        const go = part(t, 3.2 + rank * 0.045, 3.95 + rank * 0.045) * (1 - part(t, 7.5 + rank * 0.018, 8.3 + rank * 0.018)), to = seat(2, rank)
        const lift = Math.sin(go * Math.PI) * s * 1.6
        block(paper, zero > 0.55 || go > 0 ? look.pop : colour(c, r), mix(px, to.x, go), mix(py, to.y, go) - lift, mix(mix(s * 1.02, s * 0.62, zero), u * 0.86, go), undefined, go * Math.PI)
      }
      if (packed > 0 && packed < 1) block(paper, look.pop, x0 + clamp(scan / COLS) * COLS * s, y0 + (ROWS * s) / 2, Math.max(3, s * 0.16), ROWS * s + s)

      const named = part(t, 3.2, 3.6) * (1 - back)
      if (named > 0) NAMES.forEach((name, i) => write(paper, name, i === 2 ? look.pop : look.ink, columns[i], floor + em * 1.5 + (1 - named) * em, Math.min(em * 1.55, (columns[1] - columns[0]) * 0.36) * named, 'center', 'display'))
      const told = part(t, 5.4, 5.8) * (1 - back)
      if (told > 0) write(paper, '53% smaller than JPEG, 28% smaller than WebP', look.ink, h2(paper) ? w / 2 : (columns[0] + columns[2]) / 2, floor + em * 3.5, Math.min(em * 0.95, (h2(paper) ? w : columns[2] - columns[0]) * (h2(paper) ? 0.042 : 0.066)) * pop(told), 'center')
    },
  }
}
const h2 = ({ w, h }: Paper) => h > w * 0.95
