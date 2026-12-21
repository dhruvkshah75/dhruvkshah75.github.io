import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { seeded } from '../../random.ts'
import { Queue, type Worker } from '../../sim/queue.ts'
import { Kit, flatUV, put } from '../kit.ts'
import { dial, ease, glow, onHull, span, type BuildGear } from './gear.ts'

const AMBER = new THREE.Color(1.7, 0.86, 0.26)
const GREEN = new THREE.Color(0.28, 1.45, 0.75)
const RED = new THREE.Color(2.4, 0.22, 0.12)
const WHITE = new THREE.Color(1.1, 1.4, 1.7)

/** Tasks queue up as canisters; tugs fetch them, run them on a pad, and put crashed work back in line. */
export const taskflow: BuildGear = (materials) => {
  const root = new THREE.Group()
  const random = seeded(8)
  const pads = [-19, -9.5, 0, 9.5, 19].map((d) => onHull(d, 0.68))

  const deck = new Kit()
  for (const [i, d] of [-19, -9.5, 0, 9.5, 19].entries()) {
    const p = pads[i], turn = (d * Math.PI) / 180
    deck.add('hull', new THREE.CylinderGeometry(0.68, 0.76, 0.12, 40), 0.8, put(p.x, p.y - 0.05, p.z))
    deck.add('dark', new THREE.CylinderGeometry(0.46, 0.46, 0.14, 40), 1.1, put(p.x, p.y - 0.05, p.z))
    for (const s of [-1, 1]) deck.box('hull', [0.1, 0.24, 1.3], put(p.x + s * 0.8 * Math.cos(turn), p.y - 0.02, p.z - s * 0.8 * Math.sin(turn), 0, turn), 0.6)
  }
  root.add(deck.build(materials))
  const dials = pads.map((p) => {
    const d = dial(0.5, 0.6)
    d.mesh.position.copy(p).setY(p.y + 0.035)
    root.add(d.mesh)
    return d
  })

  // The tug
  const tug = new Kit()
  tug.add('hull', flatUV(new RoundedBoxGeometry(0.78, 0.42, 0.6, 2, 0.13)), 1)
  tug.add('dark', new RoundedBoxGeometry(0.6, 0.2, 0.08, 1, 0.03), 0.5, put(0, 0.02, 0.29))
  for (const s of [-1, 1]) {
    tug.add('foil', new THREE.CylinderGeometry(0.1, 0.12, 0.5, 14), 0.8, put(s * 0.48, 0, -0.02, Math.PI / 2))
    tug.add('dark', new THREE.CylinderGeometry(0.12, 0.075, 0.12, 14, 1, true), 1.5, put(s * 0.48, 0, -0.32, Math.PI / 2))
    tug.box('hull', [0.05, 0.34, 0.07], put(s * 0.27, -0.33, 0, 0, 0, s * 0.16), 0.7)
    tug.box('dark', [0.13, 0.05, 0.1], put(s * 0.24, -0.5, 0), 1.6)
  }
  tug.box('dark', [0.012, 0.3, 0.012], put(-0.2, 0.34, -0.1), 2)
  const tugBody = tug.build(materials)
  const eye = new THREE.BoxGeometry(0.34, 0.05, 0.02)
  const halo = new THREE.TorusGeometry(0.3, 0.018, 8, 40).rotateX(Math.PI / 2)

  // The canister
  const can = new Kit()
  can.add('hull', new THREE.CylinderGeometry(0.27, 0.27, 0.46, 8), 0.85)
  can.add('dark', new THREE.CylinderGeometry(0.29, 0.29, 0.08, 8), 1.4, put(0, 0.17, 0))
  can.add('dark', new THREE.CylinderGeometry(0.29, 0.29, 0.08, 8), 1.4, put(0, -0.17, 0))
  can.add('glow', new THREE.CylinderGeometry(0.275, 0.275, 0.05, 8, 1, true), '#c98a4a')
  const canBody = can.build(materials)

  const queue = new Queue(2, 5, () => 3.4 + random() * 1.6)
  type Tug = { body: THREE.Group; eye: THREE.MeshBasicMaterial; halo: THREE.Mesh; at: THREE.Vector3; drift: THREE.Vector3; spin: THREE.Vector3; gone: number; slot: number; down: boolean }
  const tugs = new Map<number, Tug>()
  const cans = new Map<number, { body: THREE.Object3D; at: THREE.Vector3; sink: number }>()
  const haloMaterial = glow('#cfe6ff', 2)
  const head = new THREE.Vector3(5.1, 2.5, 0.5)
  const line = (i: number, out: THREE.Vector3) => out.set(head.x + i * 0.62, head.y + i * 0.3 + Math.sin(i * 0.8) * 0.06, head.z - i * 0.62)

  function addTug(w: Worker) {
    const body = tugBody.clone()
    const light = glow(WHITE)
    const e = new THREE.Mesh(eye, light)
    e.position.set(0, 0.03, 0.335)
    const h = new THREE.Mesh(halo, haloMaterial)
    h.position.y = 0.42
    body.add(e, h)
    root.add(body)
    const t: Tug = { body, eye: light, halo: h, at: pads[w.slot].clone(), drift: new THREE.Vector3(), spin: new THREE.Vector3(), gone: 0, slot: w.slot, down: false }
    tugs.set(w.id, t)
    return t
  }
  function addCan(id: number) {
    const body = canBody.clone()
    root.add(body)
    const c = { body, at: line(cans.size + 3, new THREE.Vector3()), sink: 0 }
    cans.set(id, c)
    return c
  }

  queue.onDone = (task) => {
    const c = cans.get(task.id)
    if (c) root.remove(c.body)
    cans.delete(task.id)
  }
  queue.push(5)
  let wave = 4
  const want = new THREE.Vector3()
  const pad = new THREE.Vector3()

  return {
    root,
    anchors: [head.clone().add(new THREE.Vector3(0.7, 0.5, -0.5)), pads[3].clone().setY(1.75), pads[0].clone().setY(1.75)],
    act() {
      const w = queue.crash()
      const t = w && tugs.get(w.id)
      if (!t) return
      t.down = true
      t.drift.set((random() - 0.7) * 1.2, 0.5 + random() * 0.6, 1.1 + random())
      t.spin.set(random() * 3 - 1.5, random() * 3 - 1.5, 2 + random() * 2)
    },
    update(time, dt) {
      wave -= dt
      if (wave < 0) {
        if (queue.waiting.length < 7) queue.push(3 + Math.floor(random() * 4))
        wave = 5.5 + random() * 3
      }
      queue.step(dt)

      for (const d of dials) d.uniforms.uP.value = Math.max(0, d.uniforms.uP.value - dt * 3)
      const seen = new Set<number>()
      for (const w of queue.workers) {
        seen.add(w.id)
        const t = tugs.get(w.id) ?? addTug(w)
        t.halo.visible = w.leader
        t.halo.rotation.y = time
        if (w.state === 'down') continue
        pad.copy(pads[w.slot])
        const p = w.progress
        let speed = 6
        if (w.state === 'starting') want.copy(pad).setY(pad.y + 1.15 * ease(p) - 0.2)
        else if (w.state === 'idle') want.copy(pad).setY(pad.y + 1.15 + Math.sin(time * 1.3 + w.slot) * 0.05)
        else {
          const c = cans.get(w.task!.id) ?? addCan(w.task!.id)
          const out = span(p, 0, 0.2), back = span(p, 0.24, 0.48), landed = p > 0.5
          want.copy(pad).setY(pad.y + 1.3).lerp(head, out - back)
          want.y += Math.sin((out - back) * Math.PI) * 0.7 + (out - back) * 0.55 - span(p, 0.44, 0.52) * 0.38
          speed = 9
          if (p > 0.2) {
            if (landed) c.at.lerp(want.clone().copy(pad).setY(pad.y + 0.27 - span(p, 0.92, 1) * 0.8), 1 - Math.exp(-9 * dt))
            else c.at.lerp(t.at.clone().setY(t.at.y - 0.62), 1 - Math.exp(-16 * dt))
          }
          if (landed) {
            const d = dials[w.slot].uniforms
            d.uP.value = Math.min(1, (p - 0.5) / 0.4)
            d.uColor.value.copy(p > 0.9 ? GREEN : AMBER)
          }
        }
        t.at.lerp(want, 1 - Math.exp(-speed * dt))
        // Lean into the direction of travel
        const lean = want.sub(t.at)
        t.body.rotation.set(THREE.MathUtils.clamp(lean.z * 0.5, -0.5, 0.5), Math.sin(time * 0.4 + w.slot) * 0.12 + 0.25, THREE.MathUtils.clamp(-lean.x * 0.35, -0.5, 0.5))
        t.eye.color.copy(w.state === 'working' ? (p > 0.9 ? GREEN : AMBER) : WHITE)
        t.body.position.copy(t.at)
        t.body.scale.setScalar(w.state === 'starting' ? 0.3 + 0.7 * ease(p) : 1)
      }
      for (const [id, t] of tugs) {
        if (t.down) {
          t.at.addScaledVector(t.drift, dt)
          t.body.position.copy(t.at)
          t.body.rotation.x += t.spin.x * dt
          t.body.rotation.y += t.spin.y * dt
          t.body.rotation.z += t.spin.z * dt
          t.eye.color.copy(RED).multiplyScalar(Math.sin(time * 31) * Math.sin(time * 17) > 0 ? 1 : 0.1)
        }
        if (seen.has(id)) continue
        // Off shift: back down the hatch, or lost to space.
        t.gone += dt
        if (!t.down) t.body.position.lerpVectors(t.at, pads[t.slot], ease(t.gone / 0.8))
        t.body.scale.setScalar(Math.max(0.001, 1 - t.gone / 0.8))
        if (t.gone > 0.8) {
          root.remove(t.body)
          tugs.delete(id)
        }
      }
      queue.waiting.forEach((task, i) => {
        const c = cans.get(task.id) ?? addCan(task.id)
        c.at.lerp(line(i, want), 1 - Math.exp(-3.2 * dt))
      })
      for (const [id, c] of cans) {
        c.body.position.copy(c.at)
        c.body.rotation.set(Math.sin(time * 0.6 + id) * 0.1, id + time * 0.12, Math.cos(time * 0.5 + id * 2) * 0.1)
      }
    },
  }
}
