// groundtruth: an agent walks over its map. Wherever its sensor disagrees with the map it changes its mind: the
// tile turns over, and the agent finds a new way. The route is really searched for, on what it believes.
import { seeded } from '../shared/random.ts'
import { block, clamp, mix, write, type Drawing, type Paper } from './kit.ts'

const SPEED = 2.7

export const groundtruth = (): Drawing => {
  const random = seeded(21)
  let cols = 6, rows = 8, s = 0, x0 = 0, y0 = 0
  let truth: boolean[] = [], belief: boolean[] = [], flip: number[] = [], fixed: boolean[] = []
  let from = 0, to = 0, step = 0, goal = 0, path: number[] = [], changes = 0, pause = 0, pulse: { i: number; age: number }[] = [], face = 0

  const near = (i: number) => {
    const c = i % cols, out: number[] = []
    if (c) out.push(i - 1)
    if (c < cols - 1) out.push(i + 1)
    if (i >= cols) out.push(i - cols)
    if (i < cols * (rows - 1)) out.push(i + cols)
    return out
  }
  /** The shortest way from a to b that has no walls on the given map, without a itself. */
  function route(a: number, b: number, walls: boolean[]) {
    const before = new Map([[a, a]]), line = [a]
    for (const i of line) {
      if (i === b) break
      for (const n of near(i)) if (!walls[n] && !before.has(n)) {
        before.set(n, i)
        line.push(n)
      }
    }
    if (!before.has(b)) return null
    const way: number[] = []
    for (let i = b; i !== a; i = before.get(i)!) way.unshift(i)
    return way
  }
  function begin() {
    const n = cols * rows
    from = cols * (rows - 1)
    goal = cols - 1
    for (;;) {
      truth = Array.from({ length: n }, (_, i) => i !== from && i !== goal && random() < 0.24)
      // What it remembers is partly wrong: some walls are missing and one or two were never there.
      belief = truth.map((wall, i) => (wall ? random() < 0.45 : i !== from && i !== goal && random() < 0.05))
      const real = route(from, goal, truth), thought = route(from, goal, belief)
      if (real && thought && real.length > thought.length && thought.some((i) => truth[i])) {
        path = thought
        break
      }
    }
    flip = Array(n).fill(1)
    fixed = Array(n).fill(false)
    pulse = []
    to = from
    step = 1
    changes = 0
    pause = 0.8
    sense(from)
  }
  /** Looks at the tiles around it and corrects the map where it is wrong. */
  function sense(i: number) {
    let wrong = false
    for (const n of near(i)) if (truth[n] !== belief[n]) {
      belief[n] = truth[n]
      flip[n] = 0
      fixed[n] = true
      pulse.push({ i: n, age: 0 })
      changes++
      wrong = true
    }
    if (wrong) {
      path = route(i, goal, belief) ?? []
      pause = 0.55
    }
  }
  const at = (i: number) => ({ x: x0 + ((i % cols) + 0.5) * s, y: y0 + (Math.floor(i / cols) + 0.5) * s })

  return {
    fit({ w, h, em }) {
      const tall = h > w * 0.95, side = clamp(w * 0.085, 20, 64), top = tall ? clamp(h * 0.13, 70, 126) : em * 1.6
      const c = tall ? 6 : 9, r = tall ? 8 : 6, fresh = c !== cols || r !== rows || !truth.length
      cols = c
      rows = r
      s = Math.min((w - side * 2) / cols, (h - top - em * 4.6) / rows)
      x0 = (w - s * cols) / 2
      y0 = top + Math.max(0, (h - top - em * 4.6 - s * rows) / 2)
      if (fresh) begin()
    },
    draw(paper: Paper, _time, dt) {
      const { look, em } = paper
      if (pause > 0) pause -= dt
      else if ((step += dt * SPEED) >= 1) {
        from = to
        if (from === goal) {
          if (pulse.length === 0) pause = 1.5
          step = 1
          if (goal === cols - 1) {
            // Back again, over the corrected map
            goal = cols * (rows - 1)
            path = route(from, goal, belief) ?? []
            changes = changes || 1
            pause = 1.6
          } else begin()
        } else {
          sense(from)
          if (pause <= 0) {
            to = path.shift() ?? from
            step = 0
          }
        }
      }
      const a = at(from), b = at(to), k = clamp(step), here = { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) }

      for (let i = 0; i < cols * rows; i++) {
        const { x, y } = at(i)
        flip[i] = Math.min(1, flip[i] + dt * 3.4)
        // Halfway through its turn a tile shows its other side.
        const wall = flip[i] < 0.5 ? !belief[i] : belief[i], wide = Math.abs(Math.cos(flip[i] * Math.PI))
        block(paper, wall ? look.ink : look.soft, x, y, s * 0.92 * Math.max(0.04, wide), s * 0.92)
        if (fixed[i] && flip[i] >= 1) block(paper, look.pop, x, y, s * 0.2)
      }
      // The way it means to go
      for (const i of [to, ...path]) if (i !== goal) {
        const { x, y } = at(i)
        block(paper, look.paper, x, y, s * 0.17)
      }
      const end = at(goal)
      block(paper, look.paper, end.x, end.y, s * 0.6)
      block(paper, look.ink, end.x, end.y, s * 0.26)

      const g = paper.p.drawingContext as CanvasRenderingContext2D
      for (const v of pulse) {
        const { x, y } = at(v.i), t = (v.age += dt * 1.7), r = s * mix(0.4, 1.5, t)
        g.strokeStyle = look.pop
        g.lineWidth = s * 0.14 * (1 - t)
        if (t < 1) g.strokeRect(x - r / 2, y - r / 2, r, r)
      }
      pulse = pulse.filter((v) => v.age < 1)

      // The agent: a block with an eye that looks where it is going
      const next = at(path[0] ?? to), aim = Math.atan2(next.y - here.y, next.x - here.x)
      face += Math.atan2(Math.sin(aim - face), Math.cos(aim - face)) * (1 - Math.exp(-dt * 10))
      const hop = Math.sin(k * Math.PI) * s * 0.09, ex = Math.cos(face) * s * 0.12, ey = Math.sin(face) * s * 0.12
      block(paper, look.pop, here.x, here.y - hop, s * 0.74)
      block(paper, look.ink, here.x + ex, here.y + ey - hop, s * 0.32)
      block(paper, look.paper, here.x + ex * 1.35 - s * 0.03, here.y + ey * 1.35 - s * 0.04 - hop, s * 0.1)

      const line = y0 + s * rows + em * 2.2
      const wide = write(paper, String(changes), look.ink, x0, line, em * 3, 'left', 'display')
      write(paper, changes === 1 ? 'belief revised' : 'beliefs revised', look.ink, x0 + wide + em * 0.6, line + em * 0.4, em)
    },
  }
}
