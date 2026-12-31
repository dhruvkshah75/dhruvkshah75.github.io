// pageparse: a light moves down a crooked, scanned page. Whatever it passes, a heading, lines of text, a table, leaves
// the page and takes its place in a tidy document.
import { block, clamp, mix, part, pop, write, type Drawing, type Paper } from './kit.ts'

const LOOP = 7.4, FROM = 0.7, TO = 3.3
interface Piece { kind: 'title' | 'text' | 'cell' | 'head'; a: [number, number, number, number]; b: [number, number, number, number] }

/** Everything on the page: its place there and its place in the document, both as shares of the sheet (middle, size). */
const PIECES: Piece[] = [
  { kind: 'title', a: [-0.13, -0.38, 0.5, 0.065], b: [-0.08, -0.36, 0.56, 0.075] },
  ...[0.7, 0.66, 0.42].map((w, i): Piece => ({ kind: 'text', a: [(w - 0.74) / 2, -0.26 + i * 0.062, w, 0.028], b: [(w - 0.72) / 2 - 0.03, -0.235 + i * 0.07, w, 0.034] })),
  ...Array.from({ length: 12 }, (_, i): Piece => {
    const c = i % 3, r = Math.floor(i / 3)
    return { kind: r ? 'cell' : 'head', a: [-0.245 + c * 0.245, 0.0 + r * 0.075, 0.215, 0.05], b: [-0.255 + c * 0.255, 0.035 + r * 0.082, 0.24, 0.066] }
  }),
  ...[0.7, 0.5].map((w, i): Piece => ({ kind: 'text', a: [(w - 0.74) / 2, 0.34 + i * 0.062, w, 0.028], b: [(w - 0.72) / 2 - 0.03, 0.4 + i * 0.07, w, 0.034] })),
]

export const pageparse = (): Drawing => {
  let left = { x: 0, y: 0 }, right = { x: 0, y: 0 }, s = 0, high = 0, down = false
  return {
    fit({ w, h, em }) {
      down = h > w * 1.25
      // One above the other, both stay clear of the menu and of the names below them.
      const top = clamp(h * 0.11, 70, 110), room = h - top - em * 5.5
      s = down ? Math.min(w * 0.52, room / 2.72) : Math.min(w * 0.42, h * 0.58)
      high = s * 1.3
      left = down ? { x: w * 0.33, y: top + high * 0.53 } : { x: w * 0.25, y: h * 0.46 }
      right = down ? { x: w * 0.64, y: top + room - high * 0.5 } : { x: w * 0.74, y: h * 0.46 }
    },
    draw(paper: Paper, time) {
      const { look, em, p } = paper, t = time % LOOP, g = p.drawingContext as CanvasRenderingContext2D
      const come = pop(part(t, 0, 0.5)), leave = part(t, LOOP - 0.7, LOOP - 0.1), tilt = -0.075
      const scan = mix(-0.52, 0.52, Math.min(1, Math.max(0, (t - FROM) / (TO - FROM)))), lit = part(t, FROM - 0.2, FROM) * (1 - part(t, TO, TO + 0.25))

      // The scanned page, and the empty document
      const sheet = { x: left.x, y: left.y + (1 - come) * high * 0.25 - leave * high * 0.2 }
      p.push()
      p.translate(sheet.x, sheet.y)
      p.rotate(tilt)
      block(paper, look.paper, 0, 0, s * come * (1 - leave), high * come * (1 - leave))
      p.pop()
      block(paper, look.soft, right.x, right.y, s * 1.04, high * 1.02)

      const c = Math.cos(tilt), k = Math.sin(tilt)
      for (const { kind, a, b } of PIECES) {
        // It leaves when the light has passed it.
        const at = FROM + ((a[1] + 0.52) / 1.04) * (TO - FROM), go = part(t, at + 0.05, at + 0.85), over = part(t, at - 0.08, at + 0.05)
        const x0 = a[0] * s, y0 = a[1] * high, from = { x: sheet.x + x0 * c - y0 * k, y: sheet.y + x0 * k + y0 * c }
        const to = { x: right.x + b[0] * s, y: right.y + b[1] * high }, here = come * (go > 0 ? 1 - leave : 1 - leave)
        // A trace of it stays on the page.
        if (go > 0) {
          p.push()
          p.translate(from.x, from.y)
          p.rotate(tilt)
          block(paper, look.soft, 0, 0, a[2] * s * here * 0.96, a[3] * high * here * 0.5)
          p.pop()
        }
        const w = mix(a[2], b[2], go) * s * here, h = mix(a[3], b[3], go) * high * here, lift = Math.sin(go * Math.PI) * high * (down ? 0.05 : 0.13)
        const ink = kind === 'title' || kind === 'head' ? look.pop : go > 0.5 ? look.paper : look.ground
        const colour = over > 0.5 && go < 0.5 ? look.pop : ink === look.ground ? look.soft : ink
        block(paper, colour, mix(from.x, to.x, go), mix(from.y, to.y, go) - lift, w, h, tilt * (1 - go))
      }

      // The light
      if (lit > 0) {
        p.push()
        p.translate(sheet.x, sheet.y)
        p.rotate(tilt)
        g.globalAlpha = 0.28 * lit
        block(paper, look.pop, 0, (scan - 0.055) * high, s * 1.1, high * 0.11)
        g.globalAlpha = 1
        block(paper, look.pop, 0, scan * high, s * 1.16 * lit, Math.max(3, high * 0.014))
        p.pop()
      }
      const size = Math.min(em * 1.7, s * 0.135), under = high * 0.5 + em * (down ? 1.5 : 2.4)
      write(paper, 'scan.pdf', look.ink, left.x - s / 2, left.y + under, size, 'left', 'display')
      // It can be saved as either.
      write(paper, t > TO + 2.2 ? 'page.json' : 'page.md', look.ink, right.x - s * 0.52, right.y + under, size, 'left', 'display')
    },
  }
}
