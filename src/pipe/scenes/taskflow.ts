import * as THREE from 'three'
import { seeded } from '../../random.ts'
import { Queue } from '../../sim/queue.ts'
import type { Scene } from '../stage.ts'
import { Bars, createStudio, ease, fall, INK, satin, span } from '../studio.ts'

const SLOTS = 5
const TASKS = 26
const MARKS = 30

/** Workers are pairs of bars. A task drops between them and sinks as it runs. */
export function taskflow(renderer: THREE.WebGLRenderer, side: number, accent: string): Scene {
  const studio = createStudio(renderer, 'light', { at: [0.15, 0.35, 1.3], yaw: -30, pitch: 31, dist: 22 }, side, 8)
  const random = seeded(3)
  const posts = new Bars(studio, SLOTS * 2, [0.36, 2.15, 0.62], satin(INK), 0.05)
  const lintel = new Bars(studio, 1, [1.36, 0.24, 0.62], satin(accent), 0.05)
  const tasks = new Bars(studio, TASKS, [0.22, 1.02, 0.4], satin(accent), 0.05)
  const marks = new Bars(studio, MARKS, [0.1, 0.05, 0.92], satin(INK), 0.02)

  const queue = new Queue(2, SLOTS, () => 2.5 + random() * 1.3)
  const slotX = (i: number) => -2.700 + i * 1.62
  const lineAt = (i: number, out: THREE.Vector3) => out.set(-3.1 + i * 0.46, 0, 2.15)
  const seen = new Map<number, { at: THREE.Vector3; hop: number }>()
  const wrecks = new Map<number, number>()
  let done = 0, popped = 0, wave = 1, crown = new THREE.Vector3(0, 6, 0), leader = -1, crownDrop = 0
  queue.push(6)
  queue.onDone = (task) => {
    seen.delete(task.id)
    done++
    popped = 0
  }
  const want = new THREE.Vector3()

  return {
    tone: 'light',
    bar: 0.5,
    resize: studio.resize,
    draw: studio.draw,
    act() {
      const w = queue.crash()
      if (w) wrecks.set(w.id, 0)
    },
    update(time, dt) {
      studio.look()
      if ((wave -= dt) < 0) {
        if (queue.waiting.length < 11) queue.push(4 + Math.floor(random() * 5))
        wave = 5 + random() * 2.500
      }
      queue.step(dt)
      popped += dt

      for (let i = 0; i < SLOTS * 2; i++) posts.hide(i)
      let n = 0
      const draw = (at: THREE.Vector3, lean = 0, sy = 1) => n < TASKS && tasks.put(n++, at.x, at.y, at.z, { rz: lean, sy })
      let led = false
      for (const w of queue.workers) {
        const x = slotX(w.slot), p = w.progress
        if (w.state === 'down') {
          // It splits, falls both ways, and sinks out of sight.
          const t = p * 2.6
          for (const s of [-1, 1]) {
            const a = fall(t / 0.75) * (Math.PI / 2)
            posts.put(w.slot * 2 + (s > 0 ? 1 : 0), x + s * (0.5 + Math.sin(a) * 0.2), -span(t, 1.6, 2.5) * 0.5, 0, { rz: -s * a, sway: 0 })
          }
          continue
        }
        const up = w.state === 'starting' ? ease(p) : 1
        for (const s of [-1, 1]) posts.put(w.slot * 2 + (s > 0 ? 1 : 0), x + s * 0.5, (up - 1) * 2.3, 0, { sway: 0.35 })
        if (w.leader) {
          led = true
          if (leader !== w.id) {
            leader = w.id
            crownDrop = 0
          }
          crown.set(x, 2.15 + (1 - fall((crownDrop += dt) / 0.6)) * 3, 0)
        }
        if (!w.task) continue
        const t = seen.get(w.task.id) ?? { at: lineAt(0, new THREE.Vector3()), hop: 0 }
        seen.set(w.task.id, t)
        // Hop over the posts, then drop slowly through the gap.
        const fly = span(p, 0, 0.17), from = lineAt(0, want)
        if (p < 0.17) t.at.set(from.x + (x - from.x) * fly, Math.sin(fly * Math.PI) * 2.3 + fly * 1.25, from.z * (1 - fly))
        else t.at.set(x, 1.25 - ((p - 0.17) / 0.83) * 2.3, 0)
        draw(t.at, p < 0.17 ? Math.sin(fly * Math.PI) * -0.35 : 0)
      }
      queue.waiting.forEach((task, i) => {
        let t = seen.get(task.id)
        if (!t) seen.set(task.id, (t = { at: lineAt(i + 9, new THREE.Vector3()), hop: 0 }))
        lineAt(i, want)
        const left = want.distanceTo(t.at)
        t.at.lerp(want, 1 - Math.exp(-7 * dt))
        // Shuffling forward in line, each with a little skip
        const skip = Math.min(left, 0.5)
        draw(t.at.clone().setY(t.at.y + Math.abs(Math.sin(left * 7)) * skip * 0.4), -skip * 0.25)
      })
      while (n < TASKS) tasks.hide(n++)
      if (led) lintel.put(0, crown.x, crown.y, crown.z, { sway: 0 })
      else lintel.hide(0)

      // Finished work is kept as a tally, five to a bundle.
      const count = done % (MARKS + 1)
      for (let i = 0; i < MARKS; i++) {
        if (i >= count) {
          marks.hide(i)
          continue
        }
        const group = Math.floor(i / 5), k = i % 5
        const pop = i === count - 1 ? ease(popped / 0.3) : 1
        const x = -3 + group * 1.22 + (k < 4 ? k * 0.21 : 0.315)
        marks.put(i, x, 0, 3.75, { ry: k < 4 ? 0 : 0.86, sz: (k < 4 ? 1 : 1.22) * pop, sway: 0 })
        marks.tint(i, i === count - 1 && popped < 0.8 ? accent : INK)
      }
      posts.done()
      tasks.done()
      lintel.done()
      marks.done()
      void time
    },
  }
}
