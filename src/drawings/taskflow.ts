// taskflow: tasks come down a lane to a crew of three. One worker is enough at first, and the other two sleep. As the
// queue grows they wake up. One of them breaks down, its task goes back to the front of the queue, and another worker
// takes it over. When it gets quiet the crew goes back to sleep.
import { block, clamp, darker, lighter, mark, mix, on, part, pop, smooth, write, type Drawing, type Paper, type Point } from './kit.ts'

const LOOP = 10.7, FAIL = 3.9
/** When each worker is awake. The second is mended while nobody needs it. */
const AWAKE = [[-9, 99], [1.6, 8.9], [1.95, 8.6]]
/** Who does which task and when: it leaves the queue, is worked on, and is done, or is dropped when the worker fails. */
interface Job { task: number; worker: number; leave: number; begin: number; end: number; lost?: boolean }
const JOBS: Job[] = [
  { task: 0, worker: 0, leave: 0.95, begin: 1.4, end: 2.5 },
  { task: 1, worker: 1, leave: 2, begin: 2.45, end: 4.6, lost: true },
  { task: 2, worker: 2, leave: 2.35, begin: 2.8, end: 4.2 },
  { task: 3, worker: 0, leave: 2.75, begin: 3.2, end: 4.35 },
  { task: 4, worker: 0, leave: 4.55, begin: 5, end: 6.05 },
  { task: 1, worker: 2, leave: 5.1, begin: 5.55, end: 6.65 },
  { task: 5, worker: 0, leave: 6.2, begin: 6.65, end: 7.75 },
  { task: 6, worker: 2, leave: 6.85, begin: 7.3, end: 8.35 },
  { task: 7, worker: 0, leave: 7.95, begin: 8.4, end: 9.5 },
]
/** The dropped task is back in the queue between these two moments. */
const BACK = [FAIL + 0.35, FAIL + 1], TASKS = 8
const WORDS: [number, string][] = [[1.6, 'Queue fills'], [3.9, 'Scale up'], [5.05, 'Worker fails'], [6.75, 'Retry'], [8.5, 'Queue clears'], [9.6, 'Scale down'], [LOOP, 'All done']]

export const taskflow = (): Drawing => {
  let lane: Point[] = [], long = 1, band = 0, card = 0, body = 0, left = 0, line = 0, floor = 0, desks: { x: number }[] = [], before = 0
  /** How far down the lane each task is, 0 to 1, in the order in which they came. */
  let far = Array(TASKS).fill(0) as number[]

  function task(paper: Paper, x: number, y: number, s: number, turn = 0) {
    if (s < 1) return
    const { p } = paper, look = { ...paper.look, most: s * 0.24 }, own = { ...paper, look }
    p.push()
    p.translate(x, y)
    p.rotate(turn)
    block(own, look.pop, 0, 0, s)
    ;[[-0.1, 0.4], [0.06, 0.4], [-0.04, 0.52]].forEach(([at, wide], i) => block(own, look.ink, at * s, (i - 1) * s * 0.22, wide * s, s * 0.1))
    p.pop()
  }

  /** One worker at its desk. `b` is how wide it is; everything else follows from that. */
  function worker(paper: Paper, i: number, t: number, time: number) {
    const { look, p } = paper, g = p.drawingContext as CanvasRenderingContext2D, b = body, { x } = desks[i]
    const light = lighter(look.ink, look.paper), dark = darker(look.ink, look.ground)
    const awake = part(t, AWAKE[i][0], AWAKE[i][0] + 0.3) * (1 - part(t, AWAKE[i][1], AWAKE[i][1] + 0.4))
    const broken = i === 1 ? part(t, FAIL, FAIL + 0.12) * (1 - part(t, AWAKE[1][1] - 0.4, AWAKE[1][1])) : 0
    const job = JOBS.find((j) => j.worker === i && t >= j.begin && t < (j.lost ? FAIL : j.end)), done = job ? (t - job.begin) / (job.end - job.begin) : 0
    const cheer = JOBS.reduce((n, j) => n + (j.worker === i && !j.lost ? part(t, j.end, j.end + 0.12) * (1 - part(t, j.end + 0.2, j.end + 0.45)) : 0), 0)
    const own = { ...paper, look: { ...look, most: b * 0.17 } }, desk = floor - b * 0.06

    // Its body, and the desk that fills up as the task gets on
    block(own, look.soft, x, desk - b * 0.27, b * 0.6, b * 0.5)
    const nod = job ? Math.sin(t * 13 + i) * b * 0.012 : 0
    p.push()
    p.translate(x, desk - b * 0.44 + (1 - awake) * b * 0.07 + broken * b * 0.05 + nod - cheer * b * 0.08)
    p.rotate((1 - awake) * (1 - broken) * (i === 1 ? -0.09 : 0.09) + broken * (0.2 + Math.sin(t * 40) * 0.05 * (1 - part(t, FAIL + 0.2, FAIL + 0.7))))
    p.translate(0, -b * 0.36)
    // The aerial lights up while it works.
    block(own, look.ink, 0, -b * 0.42, b * 0.035, b * 0.2)
    block({ ...own, look: { ...own.look, most: 99 } }, job ? look.pop : look.soft, 0, -b * 0.53, b * 0.11)
    for (const side of [-1, 1]) block(own, look.soft, side * b * 0.49, 0, b * 0.12, b * 0.26)
    block(own, light, 0, 0, b * 0.92, b * 0.7)
    block({ ...own, look: { ...own.look, most: b * 0.12 } }, dark, 0, 0, b * 0.76, b * 0.5)
    const shut = Math.max(1 - awake, (time * 0.31 + i * 0.37) % 1 > 0.965 ? 1 : 0), gaze = job ? b * 0.05 : -b * 0.03
    for (const side of [-1, 1]) {
      if (broken > 0.5) mark(paper, 'cross', look.pop, side * b * 0.17, 0, b * 0.13)
      else block({ ...own, look: { ...own.look, most: b * 0.05 } }, awake > 0.5 ? look.pop : lighter(look.soft, look.ground), side * b * 0.17, gaze * awake, b * mix(0.12, 0.17, shut), b * mix(mix(0.2, 0.11, cheer), 0.035, shut))
    }
    p.pop()
    if (awake < 0.4 && !broken) for (const k of [0, 1]) {
      const up = (time * 0.45 + k * 0.5 + i * 0.2) % 1
      g.globalAlpha = Math.sin(up * Math.PI) * (1 - awake * 2.5)
      write(paper, 'z', look.ink, x + b * (0.42 + up * 0.16), desk - b * (0.98 + up * 0.42), b * mix(0.16, 0.26, up), 'center', 'display')
      g.globalAlpha = 1
    }
    // Sparks, when it breaks
    if (i === 1) for (let k = 0; k < 9; k++) {
      const age = (t - FAIL) / (0.45 + (k % 3) * 0.12), a = (k / 9) * Math.PI * 2 + 0.4
      if (age > 0 && age < 1) block(paper, look.pop, x + Math.cos(a) * b * (0.4 + age * 0.55), desk - b * 0.8 + Math.sin(a) * b * (0.3 + age * 0.45) + age * age * b * 0.3, b * 0.07 * (1 - age), undefined, k + age * 3)
    }
    block(own, look.ink, x, desk, b * 1.06, b * 0.12)
    if (job) block(own, look.pop, x - (b * 1.06 * (1 - done)) / 2, desk, b * 1.06 * done, b * 0.12)

    // What lies on the desk, and its two hands
    const lies = JOBS.find((j) => j.worker === i && t >= j.begin && t < (j.lost ? BACK[0] : j.end + 0.45)), y = desk - b * 0.06 - card / 2
    if (lies) {
      const ready = lies.lost ? 0 : part(t, lies.end, lies.end + 0.16), gone = part(t, lies.end + 0.3, lies.end + 0.45)
      if (ready <= 0) task(paper, x, y, card)
      else {
        const s = card * 1.2 * pop(ready) * (1 - gone), rise = y - cheer * b * 0.05
        block({ ...paper, look: { ...look, most: s * 0.24 } }, look.pop, x, rise, s)
        mark(paper, 'tick', look.ink, x, rise, s * 0.48, part(t, lies.end + 0.05, lies.end + 0.18))
      }
    }
    for (const side of [-1, 1]) {
      const tap = job ? Math.max(0, Math.sin(t * 17 + (side + 1) * 1.57 + i)) * b * 0.07 : 0
      block({ ...own, look: { ...own.look, most: b * 0.06 } }, light, x + side * (card / 2 + b * 0.1), desk - b * 0.11 - tap - cheer * b * 0.2, b * 0.13)
    }
  }

  return {
    fit({ w, h, em, look }) {
      left = clamp(w * 0.085, 18, 64)
      line = h - em * 2.1
      const wide = w - left * 2, top = clamp(h * 0.105, look.roof(), 100), foot = em * 4.4, room = h - top - foot
      body = Math.min((wide / 3) * 0.82, (room * 0.5) / 1.32)
      floor = h - foot
      desks = [0, 1, 2].map((i) => ({ x: left + wide * ((i + 0.5) / 3) }))
      card = body * 0.36
      // The lane runs back and forth above them, as often as there is room for, and ends over their heads.
      const space = floor - body * 1.32 - top, rows = space / wide > 0.5 ? 3 : space / wide > 0.27 ? 2 : 1, step = space / rows
      band = Math.min(step * 0.62, wide * 0.15)
      const a = left + band / 2, b = w - left - band / 2, y = (i: number) => top + step * (i + 0.5) - step * 0.08, round = step / 2
      const points: Point[] = [[rows === 2 ? w + band : -band, y(0)]]
      for (let i = 0; i < rows; i++) {
        const way = (i + rows) % 2 ? 1 : -1, to = way > 0 ? b : a, mid = w / 2
        if (!i) points.push([mid - way * wide * 0.2, y(i)])
        if (i === rows - 1) points.push([mid, y(i)], [mid + way * wide * 0.12, y(i)])
        // A half circle leads on to the next one.
        else {
          points.push([to - way * round * 1.5, y(i)])
          for (const turn of [-90, -60, -30, 0, 30, 60, 90]) {
            const q = (turn * Math.PI) / 180
            points.push([to - way * round * (1 - Math.cos(q)), y(i) + round * (1 + Math.sin(q))])
          }
          points.push([to - way * round * 1.5, y(i + 1)])
        }
      }
      lane = smooth(points)
      long = lane.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - lane[i][0], q[1] - lane[i][1]), 0)
    },
    draw(paper: Paper, time, dt) {
      const { look, em, p } = paper, t = time % LOOP, g = p.drawingContext as CanvasRenderingContext2D
      if (t < before) far = far.map(() => 0)
      before = t

      // The lane
      const path = (to: number) => {
        g.beginPath()
        for (let i = 0; i <= lane.length * to; i++) if (lane[i]) g.lineTo(...lane[i])
        g.stroke()
      }
      g.lineJoin = 'round'
      g.lineCap = look.round ? 'round' : 'square'
      g.strokeStyle = look.soft
      g.lineWidth = band
      path(1)

      // Who still waits, in order. The task that was dropped comes first.
      const waits = (i: number) => {
        const leaves = JOBS.filter((j) => j.task === i).map((j) => j.leave)
        return i === 1 && t >= BACK[0] ? t < leaves[1] : t < leaves[0]
      }
      const queue = Array.from({ length: TASKS }, (_, i) => i).filter(waits)
      if (t >= BACK[0]) queue.sort((a, b) => Number(b === 1) - Number(a === 1) || a - b)
      const size = Math.min(band * 0.62, card * 1.15), gap = (size * 1.5) / long, end = on(lane, 1)
      queue.forEach((i, rank) => {
        if (i === 1 && t >= BACK[0] && t < BACK[1]) return void (far[i] = 1)
        if (t < i * 0.17) return
        const to = 1 - rank * gap, was = far[i]
        far[i] += clamp((to - was) * 9, -0.9, 1.15) * dt
        const [x, y] = on(lane, far[i]), moving = Math.min(1, Math.abs(to - far[i]) * 14)
        task(paper, x, y - Math.abs(Math.sin(far[i] * 60 + i)) * size * 0.13 * moving, size, Math.sin(far[i] * 60 + i) * 0.1 * moving)
      })

      for (let i = 0; i < desks.length; i++) worker(paper, i, t, time)

      // On the way to a desk, and back from the one that broke
      const top = floor - body * 0.12 - card / 2
      for (const { task: i, worker: who, leave, begin } of JOBS) if (t >= leave && t < begin) {
        const k = part(t, leave, begin), from = i === 1 && leave > FAIL ? end : on(lane, far[i])
        task(paper, mix(from[0], desks[who].x, k), mix(from[1], top, k) - Math.sin(k * Math.PI) * body * 0.5, mix(size, card, k), Math.sin(k * Math.PI) * 0.4 * Math.sign(desks[who].x - from[0]))
      }
      if (t >= BACK[0] && t < BACK[1]) {
        const k = part(t, BACK[0], BACK[1])
        task(paper, mix(desks[1].x, end[0], k), mix(top, end[1], k) - Math.sin(k * Math.PI) * body * 0.6, mix(card, size, k), -k * Math.PI * 2)
      }

      write(paper, WORDS.find(([until]) => t < until)![1], look.ink, left, line, Math.min(em * 1.9, paper.w * 0.085), 'left', 'display')
    },
  }
}
