// taskflow: tasks wait in a queue and run through workers, one lane each. The queue really scales: more lanes open
// as it grows and close when it is quiet. Now and then a worker breaks, and its task goes back to the front.
import { seeded } from '../shared/random.ts'
import { Queue, type Task, type Worker } from '../sim/queue.ts'
import { block, clamp, mix, pop, write, type Drawing, type Paper } from './kit.ts'

const LANES = 5

export const taskflow = (): Drawing => {
  const random = seeded(7), queue = new Queue(1, LANES, () => 1.15 + random() * 0.9)
  /** Where each task is drawn. It glides to where it should be. */
  const at = new Map<number, { x: number; y: number; s: number; back: number }>()
  /** Finished tasks on their way out. */
  const out: { x: number; y: number; age: number }[] = []
  const width = Array(LANES).fill(0) as number[]
  let box = { left: 0, top: 0, lane: 0, gap: 0, size: 0, end: 0, start: 0, foot: 0 }, next = 0.2, crash = 6.5, burst = 0, count = 0

  queue.onDone = (task, worker) => {
    out.push({ x: box.end, y: laneY(worker), age: 0 })
    at.delete(task.id)
    count = 1
  }
  const laneY = (w: Worker) => box.top + w.slot * (box.lane + box.gap) + box.lane / 2

  return {
    fit({ w, h, em }) {
      const side = clamp(w * 0.085, 20, 64), foot = em * 5.2, top = clamp(h * 0.14, 74, 130)
      const room = h - top - foot - em * 1.4, lane = room / (LANES + (LANES - 1) * 0.28)
      const size = Math.min(lane * 0.56, w * 0.088)
      box = { left: side, top, lane, gap: lane * 0.28, size, start: side + size * 2.1, end: w - side, foot }
      at.clear()
    },
    draw(paper: Paper, time, dt) {
      const { look, w, h, em } = paper, { left, top, lane, gap, size, start, end, foot } = box
      // Work comes in bursts, which is what the scaling is for.
      if (time > next) {
        burst = burst > 0 ? burst - 1 : 7
        queue.push()
        next = time + (burst > 0 ? 0.24 : 3.1)
      }
      if (time > crash) {
        const busy = queue.workers.filter((v) => v.state === 'working' && v.progress > 0.35 && v.progress < 0.8)
        if (busy.length) {
          const w = busy[Math.floor(random() * busy.length)], task = w.task!
          queue.crash(w)
          const a = at.get(task.id)
          if (a) a.back = 1
          crash = time + 9
        }
      }
      queue.step(dt)

      const k = 1 - Math.exp(-dt * 11)
      const glide = (task: Task, x: number, y: number, quick = k) => {
        let a = at.get(task.id)
        if (!a) at.set(task.id, (a = { x: left + size / 2, y: -size * 2, s: 0, back: 0 }))
        a.x += (x - a.x) * quick
        a.y += (y - a.y) * quick
        a.s += (1 - a.s) * k
        a.back = Math.max(0, a.back - dt * 1.6)
        return a
      }

      // Lanes, one for each worker
      for (let i = 0; i < LANES; i++) {
        const v = queue.workers.find((v) => v.slot === i), y = top + i * (lane + gap) + lane / 2
        const open = v ? (v.state === 'starting' ? pop(v.progress) : v.state === 'down' ? 1 : 1) : 0
        width[i] += (open - width[i]) * (1 - Math.exp(-dt * 12))
        const wide = (end - start) * clamp(width[i], 0, 1.03)
        if (wide < 2) continue
        if (v?.state === 'down') {
          // Broken: it falls into pieces and fades
          const t = v.progress
          for (let q = 0; q < 6; q++) {
            const x = start + (wide * (q + 0.5)) / 6
            block(paper, look.soft, x + (q - 2.5) * t * 9, y + t * t * lane * (0.3 + (q % 3) * 0.22), (wide / 6 - 3) * (1 - t * 0.7), lane * (1 - t), (q % 2 ? 1 : -1) * t * 0.5)
          }
          continue
        }
        block(paper, look.ink, start + wide / 2, y, wide, lane)
        // The part already worked through
        if (v?.task) block(paper, look.soft, start + (wide * v.progress) / 2, y + lane * 0.36, wide * v.progress, lane * 0.1)
        // The leader has a mark at its end, and the others pick a new one when it breaks.
        if (v?.leader) block(paper, look.pop, end + size * 0.32, y, size * 0.2, lane * 0.62)
      }

      // Tasks waiting: the front of the queue is at the bottom.
      const step = size * 1.24, base = top + LANES * lane + (LANES - 1) * gap - size / 2
      queue.waiting.forEach((task, i) => {
        const a = glide(task, left + size / 2, base - i * step)
        if (a.y > -size) block(paper, a.back ? look.pop : look.ink, a.x, a.y, size * mix(1, 1.25, a.back), undefined, a.back * 3)
      })
      for (const v of queue.workers) if (v.task) {
        const y = laneY(v), a = glide(v.task, mix(start + size * 0.75, end - size * 0.75, v.progress), y - lane * 0.04, v.progress < 0.12 ? k : 1)
        block(paper, look.pop, a.x, a.y, size)
      }
      for (const o of out) {
        o.age += dt * 2.6
        block(paper, look.pop, o.x + o.age * size, o.y, size * (1 - o.age))
      }
      while (out[0]?.age > 1) out.shift()

      count = Math.max(0, count - dt * 4)
      const line = h - foot / 2 - em * 0.6, lanes = queue.workers.filter((v) => v.state !== 'down').length
      write(paper, String(queue.finished), look.ink, left, line, em * (3.4 + count * 0.3), 'left', 'display')
      write(paper, 'tasks done', look.ink, left, line + em * 2.3, em)
      // Next to it, and clear of the corner where the button is
      const side = left + Math.max(em * 7.5, (w - left * 2) * 0.42)
      write(paper, String(lanes), look.ink, side, line, em * 3.4, 'left', 'display')
      write(paper, lanes === 1 ? 'worker' : 'workers', look.ink, side, line + em * 2.3, em)
    },
  }
}
