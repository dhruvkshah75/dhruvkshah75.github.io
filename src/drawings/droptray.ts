// droptray: files are dropped into a small tray next to the pointer. The window behind it changes to another app, the
// tray stays where it is, and one of the files is dragged out again.
import { block, mix, part, pop, write, type Drawing, type Paper } from './kit.ts'

const LOOP = 8.2
interface Spot { x: number; y: number }

export const droptray = (): Drawing => {
  let win = { x: 0, y: 0, w: 0, h: 0 }, tray = { x: 0, y: 0, w: 0, h: 0 }, size = 0

  /** A file: a sheet with a picture, some writing, or a line of code on it. */
  function file(paper: Paper, kind: number, x: number, y: number, s: number, turn = 0) {
    if (s < 1) return
    const { look, p } = paper
    p.push()
    p.translate(x, y)
    p.rotate(turn)
    block(paper, look.pop, 0, 0, s, s * 1.2)
    if (kind === 0) {
      block(paper, look.paper, 0, s * 0.02, s * 0.72, s * 0.86)
      block(paper, look.ink, -s * 0.12, s * 0.24, s * 0.4, s * 0.3)
      block(paper, look.pop, s * 0.16, -s * 0.18, s * 0.2)
    } else for (let i = 0; i < 4; i++) block(paper, kind === 1 ? look.paper : i % 2 ? look.paper : look.ink, kind === 1 ? -s * (i === 3 ? 0.12 : 0) : (i % 2 ? 0.1 : -0.1) * s, (i - 1.5) * s * 0.24, s * (i === 3 && kind === 1 ? 0.44 : kind === 1 ? 0.68 : 0.46), s * 0.1)
    p.pop()
  }
  function pointer({ p, look }: Paper, x: number, y: number, s: number) {
    const g = p.drawingContext as CanvasRenderingContext2D
    g.beginPath()
    for (const [a, b] of [[0, 0], [0, 1], [0.24, 0.78], [0.4, 1.14], [0.57, 1.06], [0.41, 0.71], [0.72, 0.71]]) g.lineTo(x + a * s, y + b * s)
    g.closePath()
    g.lineJoin = 'round'
    g.lineWidth = s * 0.16
    g.strokeStyle = look.paper
    g.fillStyle = look.ink
    g.stroke()
    g.fill()
  }

  return {
    fit({ w, h }) {
      const wide = Math.min(w * 0.84, h * 1.15), high = Math.min(h * 0.62, wide * 0.8)
      win = { x: w * 0.47, y: Math.max(h * 0.45, Math.min(66, h * 0.17) + high / 2), w: wide, h: high }
      size = Math.min(wide * 0.13, high * 0.17)
      tray = { x: win.x + wide * 0.24, y: win.y + high * 0.47, w: size * 4.6, h: size * 1.9 }
    },
    draw(paper: Paper, time) {
      const { look, em } = paper, t = time % LOOP, { x, y, w, h } = win
      const g = paper.p.drawingContext as CanvasRenderingContext2D
      // One window goes out to the left while the other comes in from the right, and back again.
      const change = part(t, 2.9, 3.7) - part(t, 7.2, 8), reach = w * 1.25
      const top = h * 0.12
      for (const second of [false, true]) {
        const at = x + (second ? 1 - change : -change) * reach
        if (Math.abs(at - x) >= reach * 0.999) continue
        block(paper, look.ink, at, y, w, h)
        block(paper, look.paper, at, y + top / 2, w * 0.965, h - top - w * 0.035)
        for (let i = 0; i < 3; i++) block(paper, look.soft, at - w * 0.455 + i * top * 0.42, y - h / 2 + top * 0.5, top * 0.24)
        if (!second) {
          // The first app: folders, and the files that will be taken
          for (let i = 0; i < 4; i++) block(paper, look.soft, at - w * 0.375, y - h * 0.24 + i * h * 0.13, w * 0.14, h * 0.035)
          for (let i = 0; i < 3; i++) if (t > 1.05 && t < 7) block(paper, look.soft, at - w * 0.12 + i * size * 1.45, y - h * 0.17, size * 0.3)
        } else {
          // The second app: a message with a place for a file
          const over = part(t, 4.7, 5.0), full = part(t, 5.35, 5.5)
          for (let i = 0; i < 3; i++) block(paper, look.soft, at - w * (i === 2 ? 0.2 : 0.09), y - h * 0.27 + i * h * 0.075, w * (i === 2 ? 0.42 : 0.64), h * 0.032)
          g.setLineDash([size * 0.22, size * 0.16])
          g.lineWidth = Math.max(2, size * (0.07 + over * 0.05))
          g.strokeStyle = full > 0 ? look.pop : look.ink
          if (full > 0) g.setLineDash([])
          g.beginPath()
          g.roundRect(at - w * 0.41, y - h * 0.02, w * 0.4, h * 0.36, look.round ? size * 0.2 : 0)
          g.stroke()
          g.setLineDash([])
        }
      }

      // The tray opens as the files come near, and closes when it is no longer needed.
      const open = pop(part(t, 1.35, 1.75)) * (1 - part(t, 6.3, 6.6))
      if (open > 0.01) {
        block(paper, look.ink, tray.x, tray.y, tray.w * open, tray.h * open)
        block(paper, look.soft, tray.x, tray.y, (tray.w - size * 0.24) * open, (tray.h - size * 0.24) * open)
      }

      // The files, and the pointer that carries them
      const home = (i: number): Spot => ({ x: x - w * 0.12 + i * size * 1.45, y: y - h * 0.17 }), slot = (i: number): Spot => ({ x: tray.x + (i - 1) * size * 1.42, y: tray.y })
      const field = { x: x - w * 0.21, y: y + h * 0.16 }, start = { x: x + w * 0.42, y: y - h * 0.3 }
      const hand: Spot = { x: mix(mix(start.x, home(1).x, part(t, 0.3, 0.85)), slot(1).x, part(t, 1.1, 2.0)), y: mix(mix(start.y, home(1).y, part(t, 0.3, 0.85)), slot(1).y, part(t, 1.1, 2.0)) }
      const to0 = part(t, 3.9, 4.3), out = part(t, 4.45, 5.3), away = part(t, 5.7, 6.6)
      hand.x = mix(mix(mix(hand.x, slot(0).x, to0), field.x, out), start.x, away)
      hand.y = mix(mix(mix(hand.y, slot(0).y, to0), field.y, out), start.y, away)
      for (let i = 2; i >= 0; i--) {
        const near = part(t, 0.95, 1.2) * (1 - part(t, 2.0, 2.3)), go = part(t, 1.1, 2.0)
        // While they are carried they lie on top of each other under the pointer.
        const lie = { x: mix(home(i).x, slot(i).x, go), y: mix(home(i).y, slot(i).y, go) }, held = { x: hand.x + (i - 1) * size * 0.2, y: hand.y + size * 0.16 }
        let at = { x: mix(lie.x, held.x, near), y: mix(lie.y, held.y, near) }, s = size, turn = (i - 1) * 0.16 * near
        if (t < 0.4) s *= pop(part(t, i * 0.05, 0.3 + i * 0.05))
        if (i === 0 && out > 0) {
          at = { x: mix(slot(0).x, field.x, out), y: mix(slot(0).y, field.y, out) }
          s *= 1 + 0.35 * part(t, 5.2, 5.5)
          turn = -0.14 * Math.sin(out * Math.PI)
          s *= 1 - part(t, 7.1, 7.4)
        } else s *= 1 - part(t, 6.2, 6.5)
        file(paper, i, at.x, at.y, s, turn)
      }
      pointer(paper, hand.x + size * 0.1, hand.y + size * 0.18, size * 0.62)
      const word = t < 1.35 ? 'Drag' : t < 3.7 ? 'Drop' : t < 4.4 ? 'Switch app' : t < 5.4 ? 'Take one' : 'Done'
      write(paper, word, look.ink, x - w / 2, y + h * 0.5 + em * 2.2, Math.min(em * 1.9, w * 0.085), 'left', 'display')
    },
  }
}
