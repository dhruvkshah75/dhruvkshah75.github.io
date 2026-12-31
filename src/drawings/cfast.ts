// cfast: the solution is compiled and run against its samples side by side. One gives the wrong answer; it is
// fixed, and on the second run they all pass.
import { block, clamp, mix, part, pop, write, type Drawing, type Paper } from './kit.ts'

/** Made-up results, only to show the kind of thing that is reported: milliseconds and megabytes. */
const TESTS = [[31, 3.4], [46, 3.6], [62, 3.6], [28, 3.4], [184, 7.9]] as const
const WRONG = 3, RUN = 5.6, LOOP = RUN * 2 + 1.2

export const cfast = (): Drawing => {
  let side = 0, top = 0, row = 0, wide = 0
  return {
    fit({ w, h, em }) {
      side = clamp(w * 0.085, 20, 64)
      top = h > w * 0.95 ? clamp(h * 0.13, 70, 126) : em * 1.4
      wide = w - side * 2
      row = (h - top - em * 5.4 - em * 4) / TESTS.length
    },
    draw(paper: Paper, time) {
      const { look, em, h, w } = paper, t = time % LOOP, second = t >= RUN, r = second ? t - RUN : t
      const compiled = part(r, 0.1, 0.95), bar = row * 0.42, end = w - side

      // Compiling
      const head = top + em * 0.8
      write(paper, compiled < 1 ? 'Compiling' : second ? 'Running again' : 'Running', look.ink, side, head, em * 1.9, 'left', 'display')
      block(paper, look.soft, side + wide / 2, head + em * 1.7, wide, em * 0.5)
      block(paper, look.pop, side + (wide * compiled) / 2, head + em * 1.7, wide * compiled, em * 0.5)

      let passed = 0
      TESTS.forEach(([ms, mb], i) => {
        const y = top + em * 5.4 + row * i, mid = y + row * 0.52
        const took = 0.55 + (ms / 184) * 1.75, run = clamp((r - 1.05) / took), over = part(r, 1.05 + took, 1.05 + took + 0.28)
        const good = second || i !== WRONG, box = bar * 1.12, length = wide - box * 1.25
        if (over >= 1 && good) passed++
        write(paper, `Test ${i + 1}`, look.ink, side, y + em * 0.2, em)
        if (over > 0) write(paper, good ? `${ms} ms, ${mb} MB` : 'Wrong answer', good ? look.ink : look.pop, end - box * 1.25, y + em * 0.2, em, 'right')
        block(paper, look.soft, side + length / 2, mid, length, bar)
        // Not at an even speed: it starts fast and labours toward the end.
        const x = length * (1 - (1 - run) ** 1.7)
        block(paper, look.ink, side + x / 2, mid, x, bar)
        if (run > 0 && run < 1) block(paper, look.pop, side + x, mid, bar * 0.5, bar)
        if (over <= 0) return
        const shake = good ? 0 : Math.sin(r * 34) * 5 * (1 - part(r, 1.05 + took, 1.05 + took + 0.7)), cx = end - box / 2 + shake, size = box * pop(over)
        block(paper, good ? look.pop : look.paper, cx, mid, size, undefined, (1 - over) * -1.2)
        const g = paper.p.drawingContext as CanvasRenderingContext2D, q = size * 0.24
        g.strokeStyle = look.ground
        g.lineWidth = size * 0.15
        g.beginPath()
        if (good) {
          g.moveTo(cx - q, mid)
          g.lineTo(cx - q * 0.25, mid + q * 0.8)
          g.lineTo(cx + q * 1.05, mid - q * 0.8)
        } else {
          g.moveTo(cx - q, mid - q)
          g.lineTo(cx + q, mid + q)
          g.moveTo(cx + q, mid - q)
          g.lineTo(cx - q, mid + q)
        }
        g.stroke()
      })
      const done = part(r, 3.75, 4.05)
      const line = h - em * 1.9
      const long = write(paper, `${passed} of ${TESTS.length}`, passed === TESTS.length ? look.pop : look.ink, side, line, em * 2.4 * mix(1, 1.12, second ? done * (1 - part(r, 4.1, 4.5)) : 0), 'left', 'display')
      write(paper, 'passed', look.ink, side + long + em * 0.6, line + em * 0.3, em)
    },
  }
}
