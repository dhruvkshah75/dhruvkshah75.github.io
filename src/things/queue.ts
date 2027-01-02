// taskflow: a queue. Tasks come in on a belt from the left and wait in line. Whoever is at the front goes to the next free
// worker, is worked on, and comes out on the right with a tick. When the line gets long, more workers start, and when it is
// short they stop again. One leads and has the flag. When a worker breaks down, its task goes back to the front of the line.
// What happens is decided by the small model in src/sim/queue.ts.
import { Group, Vector3, type Object3D } from 'three'
import { DARK, Kit, SOLID, type V3 } from '../ink/kit.ts'
import { Structure } from '../ink/stage.ts'
import { Queue } from '../sim/queue.ts'
import { INK, MONO, PAPER, block, screen, tick, write } from './screen.ts'
import { clamp, ease, forward, gear, ground, type MakeThing } from './thing.ts'

const BOX = 4.6, STEP = 5.7, BELT = { from: -42, to: 1.5, y: 6.2, wide: 7 }, FRONT = -2, POOL = 18
/** Where the workers stand. */
const PLACES: V3[] = [[13, 0, 10], [29.5, 0, 10], [13, 0, -15], [29.5, 0, -15]]
const BODY = { w: 11.5, h: 12.4, d: 8.6 }

function belt(k: Kit) {
  // It stands between the two rows of workers.
  const { from, to, y, wide } = BELT, long = to - from, mid = (from + to) / 2
  k.use({ shade: -0.28 }, () => k.box(mid, y - 1.1, 0, long, 1.1, wide))
  for (const f of [1, -1]) k.box(mid, y - 1.5, f * (wide / 2 + 0.35), long + 1, 1.9, 0.7)
  for (let x = from + 1; x < to; x += 1.55) for (const f of [1, -1]) k.by(forward(x, y - 0.55, f > 0 ? wide / 2 + 0.7 : -wide / 2 - 0.85), () => void k.lathe([[0.45, 0], [0.45, 0.15]], 10))
  for (let x = from + 4; x < to; x += 9) { for (const f of [1, -1]) k.box(x, 0, f * (wide / 2 - 0.2), 1, y - 1.5, 1); k.box(x, 1.6, 0, 0.6, 0.6, wide - 1) }
  for (const x of [from, to]) k.by(forward(x, y - 0.55, -wide / 2), () => void k.lathe([[0.9, 0], [0.9, wide]], 16))
}

/** A machine: tasks fall into its funnel and come out at its side. */
function machine(k: Kit) {
  const { w, h, d } = BODY
  k.box(0, 0, 0, w + 1, 0.8, d + 1)
  k.box(0, 0.8, 0, w, h - 0.8, d)
  // The funnel
  const t = 3.9, lo = 2.9, up = 2.6
  for (const [a, b] of [[[-1, 1], [1, 1]], [[1, 1], [1, -1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]]] as const) {
    const p: V3[] = [[a[0] * lo, h, a[1] * lo], [b[0] * lo, h, b[1] * lo], [b[0] * t, h + up, b[1] * t], [a[0] * t, h + up, a[1] * t]]
    k.face(p)
    k.use({ shade: -0.45 }, () => k.face([...p].reverse()))
    const n: V3 = [(a[0] + b[0]) / 2, -0.4, (a[1] + b[1]) / 2], m: V3 = [a[0] * 0.7, 0, a[1] * 0.7]
    k.edge(p[2], p[3], n, [-n[0], 0.9, -n[2]], 1.2)
    k.edge(p[0], p[3], m, [a[0] === b[0] ? a[0] : 0, 0, a[1] === b[1] ? a[1] : 0])
  }
  // The opening in front, and the slide below it
  const z = d / 2
  k.use({ mode: DARK }, () => k.face([[-2.9, 1.3, z + 0.03], [2.9, 1.3, z + 0.03], [2.9, 6.5, z + 0.03], [-2.9, 6.5, z + 0.03]]))
  k.face([[-3, 1.3, z], [-3, 0.4, z + 6.5], [3, 0.4, z + 6.5], [3, 1.3, z]])
  for (const f of [1, -1]) { k.edge([f * 3, 1.3, z], [f * 3, 0.4, z + 6.5], [0, 1, 0], [f, 0, 0], 1.2); k.face(f > 0 ? [[3, 0, z + 6.5], [3, 0, z], [3, 1.3, z], [3, 0.4, z + 6.5]] : [[-3, 0, z], [-3, 0, z + 6.5], [-3, 0.4, z + 6.5], [-3, 1.3, z]]) }
  k.face([[-3, 0, z + 6.5], [3, 0, z + 6.5], [3, 0.4, z + 6.5], [-3, 0.4, z + 6.5]])
  k.edge([-3, 0.4, z + 6.5], [3, 0.4, z + 6.5], [0, 1, 0], [0, 0, 1])
  k.mark([-w / 2, 7.2, z + 0.01], [w / 2, 7.2, z + 0.01], [0, 0, 1], 1)
  for (const f of [1, -1]) for (let i = 0; i < 4; i++) k.mark([f * 3.9, 2 + i * 0.9, z + 0.01], [f * 5.1, 2 + i * 0.9, z + 0.01], [0, 0, 1], 0.9)
}

interface Job { mesh: Object3D; label: ReturnType<typeof screen>; at: Vector3; from: Vector3; go: number; bow: number; to: Vector3; id: number; state: 'free' | 'line' | 'hop' | 'in' | 'out' }

export const queue: MakeThing = () => {
  const root = new Group(), still = new Structure(), k = new Kit()
  ground(k)
  k.at(0, 0, -2, () => belt(k))
  still.part(k)
  root.add(still)

  // The workers. One that is not running is only a plan of itself.
  const kBody = new Kit(), kGear = new Kit(), kLamp = new Kit(), kFlag = new Kit()
  machine(kBody)
  kGear.use({ shade: 0.1 }, () => gear(kGear, 2.1, 14, 0.5))
  kLamp.lathe([[0.9, 0], [0.9, 0.3], [0.7, 0.4], [0.7, 1.3], [0.05, 1.7]], 12)
  kFlag.beam([0, 0, 0], [0, 8, 0], 0.3)
  kFlag.use({ mode: SOLID }, () => { kFlag.face([[0.15, 7.9, 0], [5, 6.3, 0], [0.15, 4.7, 0]]); kFlag.face([[0.15, 4.7, -0.02], [5, 6.3, -0.02], [0.15, 7.9, -0.02]]) })
  const made = new Map<Kit, Group>()
  const workers = PLACES.map((p) => {
    const s = new Structure(), add = (kit: Kit, into: Group) => { const g = made.get(kit); if (g) s.share(g, into); else made.set(kit, s.part(kit, into)) }
    const all = new Group(), wheel = new Group(), flag = new Group(), lamp = new Group()
    add(kBody, all)
    add(kGear, wheel)
    add(kFlag, flag)
    add(kLamp, lamp)
    wheel.position.set(-3, 9.8, BODY.d / 2 + 0.05)
    flag.position.set(-BODY.w / 2 + 0.7, BODY.h, -BODY.d / 2 + 0.7)
    lamp.position.set(BODY.w / 2 - 1.3, BODY.h, BODY.d / 2 - 1.3)
    // How far it has got
    const bar = screen(s.own, 4.6, 1.7, (c) => { block(c, 0, 0, 4.6, 1.7, 0.2); block(c, 0.2, 0.2, 4.2, 1.3, 0.1, PAPER); block(c, 0.4, 0.4, 3.8 * level.at, 0.9, 0.05) }, 40), level = { at: 0 }
    bar.mesh.position.set(2.3, 9.8, BODY.d / 2 + 0.06)
    bar.show('0')
    all.add(wheel, flag, lamp, bar.mesh)
    all.position.set(...p)
    s.add(all)
    root.add(s)
    return { s, all, wheel, flag, lamp, bar, level, ink: 0, turn: 0, job: -1 }
  })

  // The tasks. Each is a box with its number, and with a tick when it is done.
  const parcels = new Structure(), kBox = new Kit(), jobs: Job[] = []
  kBox.use({ shade: 0.06, weight: 1.2 }, () => kBox.box(0, 0, 0, BOX, BOX, BOX))
  for (const f of [1, -1]) kBox.mark([-BOX / 2, BOX + 0.005, f * 0.45], [BOX / 2, BOX + 0.005, f * 0.45], [0, 1, 0], 0.9)
  let first: Group | undefined
  for (let i = 0; i < POOL; i++) {
    const mesh = new Group()
    if (first) parcels.share(first, mesh)
    else first = parcels.part(kBox, mesh)
    const label = screen(parcels.own, BOX - 0.3, BOX - 0.3, (c) => {
      const s = BOX - 0.3
      if (jobs[i].state === 'out') { block(c, 0, 0, s, s, 0.3); tick(c, s / 2, s / 2, s * 0.5, PAPER); return }
      write(c, 'task', s / 2, 1.55, 1.15, { align: 'center', font: MONO, weight: 600 })
      write(c, String(jobs[i].id), s / 2, 3.5, 2.05, { align: 'center', font: MONO, weight: 700, colour: INK })
    }, 34)
    label.mesh.position.set(0, BOX / 2, BOX / 2 + 0.02)
    mesh.add(label.mesh)
    mesh.visible = false
    parcels.add(mesh)
    jobs.push({ mesh, label, at: new Vector3(), from: new Vector3(), to: new Vector3(), go: 1, bow: 0, id: 0, state: 'free' })
  }
  root.add(parcels)

  let model = new Queue(1, 4, () => 2.6), clock = 0, next = 0, crashed = 0
  const job = (id: number) => jobs.find((j) => j.id === id && j.state !== 'free' && j.state !== 'out')
  const spot = (i: number) => new Vector3(FRONT - i * STEP, BELT.y, -2)
  const funnel = (slot: number) => new Vector3(PLACES[slot][0], BODY.h + 0.4, PLACES[slot][2])

  function arrive() {
    const j = jobs.find((j) => j.state === 'free')
    if (!j) return
    model.push()
    j.id = model.waiting[model.waiting.length - 1].id
    j.state = 'line'
    j.at.copy(spot(Math.max(model.waiting.length + 1, 7.4)))
    j.label.show(`${j.id}`)
  }
  function hop(j: Job, to: Vector3, bow: number, state: Job['state']) { j.from.copy(j.at); j.to.copy(to); j.go = 0; j.bow = bow; j.state = state }

  function restart() {
    model = new Queue(1, 4, () => 2.6)
    model.onDone = (task, worker) => {
      const j = job(task.id), p = PLACES[worker.slot]
      if (!j) return
      j.state = 'out'
      j.at.set(p[0], 1.2, p[2] + 1)
      j.go = 0
      j.label.forget()
      j.label.show(`done ${j.id}`)
    }
    for (const j of jobs) { j.state = 'free'; j.mesh.visible = false }
    clock = next = crashed = 0
    for (const w of workers) { w.ink = 0; w.job = -1 }
    for (let i = 0; i < 4; i++) arrive()
    model.waiting.forEach((t, i) => job(t.id)!.at.copy(spot(i)))
  }

  function step(dt: number) {
    clock += dt
    // First a few, then a rush, then a few again.
    const round = clock % 20, every = round < 7 ? 0.62 : round < 13 ? 1.1 : 2.1
    next += dt
    // There is always somebody in line.
    if ((next > every && model.waiting.length < 7) || model.waiting.length < 2) { next = 0; arrive() }
    if (round > 9 && round < 9.1 && crashed !== Math.floor(clock / 20) + 1) {
      const w = model.workers.filter((w) => w.state === 'working' && w.progress > 0.25 && !w.leader)[0], id = w?.task?.id
      if (w && id !== undefined) { crashed = Math.floor(clock / 20) + 1; model.crash(w); const j = job(id); if (j) { j.at.copy(funnel(w.slot)); hop(j, spot(0), 9, 'line') } }
    }
    model.step(dt)
    workers.forEach((v, slot) => {
      const w = model.workers.find((w) => w.slot === slot), on = w && w.state !== 'down' ? 1 : 0
      v.ink += Math.sign(on - v.ink) * Math.min(Math.abs(on - v.ink), dt * 3.4)
      if (w?.state === 'working' && w.task!.id !== v.job) { v.job = w.task!.id; const j = job(v.job); if (j) hop(j, funnel(slot), 8, 'hop') }
      if (w?.state !== 'working') v.job = -1
      v.turn += w?.state === 'working' ? dt * 3.2 : 0
      v.s.own.uFill.value = v.ink
      v.s.own.uGlass.value = 1 - v.ink
      v.s.solid(v.ink > 0.05)
      v.s.own.uLine.value = 0.55 + 0.45 * v.ink
      v.bar.mesh.visible = v.ink > 0.5
      v.wheel.rotation.z = -v.turn
      v.flag.visible = !!w?.leader
      v.lamp.scale.y = 1 + (w?.state === 'working' ? 0.18 * Math.sin(clock * 12) : 0)
      v.level.at = w?.state === 'working' ? clamp(w.progress) : 0
      v.bar.show(String(Math.round(v.level.at * 24)))
      v.all.rotation.z = w?.state === 'down' ? Math.sin(w.progress * 50) * 0.03 * (1 - w.progress) : 0
    })
    for (const j of jobs) {
      if (j.state === 'free') { j.mesh.visible = false; continue }
      j.mesh.visible = true
      j.mesh.scale.setScalar(1)
      if (j.go < 1 && j.state !== 'out') {
        // In a bow through the air
        j.go = Math.min(1, j.go + dt * 2.1)
        const u = ease(j.go)
        j.at.lerpVectors(j.from, j.to, u)
        j.at.y += Math.sin(Math.PI * u) * j.bow
        if (j.state === 'hop' && j.go >= 1) j.state = 'in'
      } else if (j.state === 'line') {
        const i = model.waiting.findIndex((t) => t.id === j.id)
        if (i >= 0) j.at.x += (spot(i).x - j.at.x) * Math.min(1, dt * 6)
        j.at.y = BELT.y
        j.at.z = -2
      } else if (j.state === 'in') {
        // It sinks into the funnel.
        j.at.y -= dt * 11
        if (j.at.y < 3) j.mesh.visible = false
      } else if (j.state === 'out') {
        j.go += dt * 0.62
        const u = clamp(j.go / 0.34)
        j.mesh.position.set(0, 0, 0)
        j.at.z += dt * 27 * (1 - u)
        j.at.y = 1.3 - 0.7 * u
        j.mesh.scale.setScalar(1 - ease((j.go - 0.72) / 0.28))
        if (j.go >= 1) { j.state = 'free'; j.mesh.visible = false }
      }
      j.mesh.position.copy(j.at)
    }
  }
  restart()
  for (let i = 0; i < 45; i++) step(1 / 30)
  return {
    root,
    labels: () => [[-22, 14.5, -2], [21, 24, -15]],
    forget() { for (const j of jobs) { const was = j.state; j.label.forget(); if (was !== 'free') j.label.show(was === 'out' ? `done ${j.id}` : `${j.id}`) } },
    enter() { restart(); for (let i = 0; i < 45; i++) step(1 / 30) },
    view: { at: [-1.5, 6.5, -1], wide: 78, high: 50, turn: 20, tilt: 27, far: 2.4, reach: 60, rim: 15 },
    step: (_, dt) => step(dt),
  }
}
