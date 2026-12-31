// groundtruth: an agent follows a route on its map and looks at the ground through a lens. The bridge on the map is
// gone in reality. It crosses the bridge out, plans a new route over the other bridge, and arrives.
import { block, clamp, mark, mix, on, part, pop, smooth, write, type Drawing, type Paper, type Point } from './kit.ts'

const LOOP = 10.4
/** Places on the map, in shares of its width and height. */
const START: Point = [0.17, 0.86], GOAL: Point = [0.6, 0.13], STOP: Point = [0.3, 0.665]
const BRIDGES: Point[] = [[0.31, 0.49], [0.76, 0.47]]
const FIRST: Point[] = [START, [0.24, 0.76], STOP, BRIDGES[0], [0.36, 0.3], GOAL]
const SECOND: Point[] = [STOP, [0.42, 0.71], [0.62, 0.7], [0.74, 0.6], BRIDGES[1], [0.75, 0.3], GOAL]
const RIVER: Point[] = [[-0.02, 0.56], [0.15, 0.5], [0.31, 0.49], [0.52, 0.53], [0.76, 0.47], [0.9, 0.39], [1.02, 0.4]]
/** Things beside the way: x, y, size. They are the same on the map and in reality. */
const THINGS = [[0.1, 0.24, 1], [0.2, 0.16, 0.7], [0.88, 0.2, 0.8], [0.52, 0.36, 0.7], [0.88, 0.72, 1], [0.78, 0.84, 0.75], [0.45, 0.88, 0.8], [0.08, 0.7, 0.6]]
const WORDS: [number, string][] = [[1.3, 'Plan a route'], [3.05, 'Look'], [4.1, 'Conflict'], [5, 'Correct the map'], [6.1, 'New route'], [8.4, 'Look again'], [LOOP, 'Arrived']]

const first = smooth(FIRST), second = smooth(SECOND), river = smooth(RIVER)
/** How far along the first route the agent stops. */
const HALT = first.reduce((best, q, i) => (Math.hypot(q[0] - STOP[0], q[1] - STOP[1]) < Math.hypot(first[best][0] - STOP[0], first[best][1] - STOP[1]) ? i : best), 0) / (first.length - 1)

export const groundtruth = (): Drawing => {
  let x0 = 0, y0 = 0, mw = 0, mh = 0, u = 0, left = 0, line = 0, face = -1.2
  const px = (q: Point) => ({ x: (q[0] - 0.5) * mw, y: (q[1] - 0.5) * mh })
  const along = (way: Point[], t: number) => px(on(way, t))
  function trace(g: CanvasRenderingContext2D, way: Point[], from: number, to: number) {
    if (to - from < 0.004) return
    g.beginPath()
    for (let t = from; t < to; t += 0.012) { const q = along(way, t); g.lineTo(q.x, q.y) }
    const q = along(way, to)
    g.lineTo(q.x, q.y)
    g.stroke()
  }
  /** The land and its bridges: with `real` as they are, and otherwise as the agent remembers them. `cut` is how far the first bridge is taken off the map. */
  function land(paper: Paper, real: boolean) {
    const { look, p } = paper, g = p.drawingContext as CanvasRenderingContext2D
    g.lineCap = 'butt'
    g.lineJoin = 'round'
    g.strokeStyle = look.soft
    g.lineWidth = u * 0.16
    trace(g, river, 0, 1)
    for (const [x, y, s] of THINGS) { const q = px([x, y]); block(paper, real ? look.ground : look.soft, q.x, q.y, u * 0.062 * s) }
  }
  function bridges(paper: Paper, real: boolean, cut: number) {
    const { look, p } = paper, ink = real ? look.paper : look.ink
    BRIDGES.forEach((b, i) => {
      const { x, y } = px(b), long = u * 0.27, wide = u * 0.11, broken = real && i === 0
      p.push()
      p.translate(x, y)
      p.rotate(i ? -0.18 : 0.04)
      if (broken) {
        // Only its two ends still stand, and a plank floats away.
        for (const end of [-1, 1]) block(paper, ink, 0, end * long * 0.4, wide, long * 0.2)
        block(paper, ink, wide * 0.5, long * 0.05, wide * 0.8, long * 0.09, 0.7)
      } else {
        const fade = i ? 0 : cut
        block(paper, fade > 0.5 ? look.soft : ink, 0, 0, wide, long)
        for (let k = 1; k < 6; k++) block(paper, real ? look.ink : look.paper, 0, (k / 6 - 0.5) * long, wide * 0.72, long * 0.035)
      }
      p.pop()
    })
  }

  return {
    fit({ w, h, em, look }) {
      left = clamp(w * 0.085, 18, 64)
      line = h - em * 2.1
      const top = clamp(h * 0.105, look.roof(), 100), room = h - top - em * 4.2
      mw = w - left * 2
      mh = Math.min(room, mw * 1.32)
      u = Math.min(mw, mh * 1.05)
      x0 = w / 2
      y0 = top + room / 2
    },
    draw(paper: Paper, time, dt) {
      const { look, em, p } = paper, t = time % LOOP, g = p.drawingContext as CanvasRenderingContext2D
      const come = time < LOOP ? pop(part(t, 0, 0.45)) : 1, over = part(t, LOOP - 0.55, LOOP - 0.05)

      // Where the agent is
      const walk = part(t, 1.35, 2.9) * HALT, again = part(t, 6.15, 8.4)
      const here = again > 0 ? along(second, again) : along(first, walk), next = again > 0 ? along(second, again + 0.03) : along(first, walk + 0.03)
      const aim = Math.atan2(next.y - here.y, next.x - here.x)
      if (again < 0.98) face += Math.atan2(Math.sin(aim - face), Math.cos(aim - face)) * (1 - Math.exp(-dt * 9))
      const clash = part(t, 2.95, 3.2) * (1 - part(t, 3.9, 4.1)), cut = part(t, 4.15, 4.5)

      p.push()
      p.translate(x0, y0)
      p.rotate(-0.025)
      p.scale(come)

      // The map as the agent has it
      block(paper, look.paper, 0, 0, mw, mh)
      g.save()
      g.beginPath()
      g.roundRect(-mw / 2, -mh / 2, mw, mh, look.round ? look.most ?? 14 : 0)
      g.clip()
      g.strokeStyle = look.soft
      g.lineWidth = 1
      g.globalAlpha = 0.45
      g.beginPath()
      for (let i = 1; i < 5; i++) {
        g.moveTo((i / 5 - 0.5) * mw, -mh / 2)
        g.lineTo((i / 5 - 0.5) * mw, mh / 2)
        g.moveTo(-mw / 2, (i / 5 - 0.5) * mh)
        g.lineTo(mw / 2, (i / 5 - 0.5) * mh)
      }
      g.stroke()
      g.globalAlpha = 1
      land(paper, false)
      g.restore()

      // The route: planned, taken back as far as the agent has come, and planned anew
      g.strokeStyle = look.ink
      g.lineWidth = u * 0.017
      g.setLineDash([u * 0.034, u * 0.022])
      g.globalAlpha = 1 - over
      // Behind it stays a thin line, so its whole way can be seen at the end.
      const planned = g.getLineDash()
      g.setLineDash([])
      g.lineWidth = u * 0.008
      trace(g, first, 0, walk)
      trace(g, second, 0, again)
      g.setLineDash(planned)
      g.lineWidth = u * 0.017
      trace(g, first, again > 0 ? HALT : walk, mix(HALT, 1, 1 - part(t, 4.5, 5)) * part(t, 0.45, 1.2))
      trace(g, second, again, part(t, 5, 5.9))
      g.globalAlpha = 1
      g.setLineDash([])
      bridges(paper, false, cut * (1 - over))
      const bad = px(BRIDGES[0])
      mark(paper, 'cross', look.ink, bad.x, bad.y, u * 0.15, part(t, 4.25, 4.65) * (1 - over))

      // The start, and the flag at the end of the way
      const from = px(START), goal = px(GOAL), glad = pop(part(t, 8.4, 8.75)), pole = u * 0.15
      block(paper, look.ink, from.x, from.y, u * 0.05)
      block(paper, look.ink, goal.x, goal.y - pole / 2, u * 0.016, pole)
      block(paper, look.ink, goal.x, goal.y, u * 0.06, u * 0.02)
      g.fillStyle = look.pop
      g.strokeStyle = look.ink
      g.lineWidth = u * 0.01
      g.beginPath()
      const wave = Math.sin(time * 5) * u * 0.008 * glad, tip = u * mix(0.1, 0.13, glad)
      g.moveTo(goal.x + u * 0.008, goal.y - pole)
      g.lineTo(goal.x + tip, goal.y - pole + u * 0.036 + wave)
      g.lineTo(goal.x + u * 0.008, goal.y - pole + u * 0.076)
      g.closePath()
      g.fill()
      g.stroke()

      // What it really sees: the same land under its lens
      const held = pop(part(t, 1.1, 1.4)) * (1 - part(t, 3.85, 4.15)) + pop(part(t, 6, 6.3)) * (1 - part(t, 7.75, 8.15))
      const lens = u * 0.175 * held * (1 + clash * 0.13), size = u * 0.075 * (1 - over)
      // It is held a little ahead, and right over the place where the bridge should be.
      const above = part(t, 2.45, 3) * (1 - part(t, 4.2, 4.3)), eye = { x: mix(here.x, bad.x, above), y: mix(here.y - u * 0.07, bad.y, above) }
      if (lens > 1) {
        const grip = Math.PI * 0.27
        p.push()
        p.translate(eye.x + Math.cos(grip) * lens * 1.42, eye.y + Math.sin(grip) * lens * 1.42)
        block(paper, look.ink, 0, 0, lens * 0.9, lens * 0.24, grip)
        p.pop()
        g.save()
        g.beginPath()
        g.arc(eye.x, eye.y, lens, 0, Math.PI * 2)
        g.fillStyle = look.ink
        g.fill()
        g.clip()
        land(paper, true)
        bridges(paper, true, 0)
        g.restore()
        g.beginPath()
        g.arc(eye.x, eye.y, lens, 0, Math.PI * 2)
        g.strokeStyle = look.ink
        g.lineWidth = u * 0.028
        g.stroke()
        g.strokeStyle = look.pop
        g.lineWidth = u * mix(0.01, 0.022, clash * (0.6 + 0.4 * Math.sin(t * 16)))
        g.stroke()
      }

      // The agent: a block with an eye that looks where it is going
      const hop = again > 0 && again < 1 || (walk > 0 && walk < HALT) ? Math.abs(Math.sin(t * 9)) * u * 0.008 : glad * (1 - part(t, 8.75, 9.2)) * u * 0.03
      const ex = Math.cos(face) * size * 0.17, ey = Math.sin(face) * size * 0.17, y = here.y - hop
      block(paper, look.ink, here.x, y, size * 1.24)
      block(paper, look.pop, here.x, y, size)
      block(paper, look.ink, here.x + ex, y + ey, size * 0.42)
      p.pop()

      write(paper, WORDS.find(([until]) => t < until)![1], look.ink, left, line, Math.min(em * 1.9, paper.w * 0.085), 'left', 'display')
    },
  }
}
