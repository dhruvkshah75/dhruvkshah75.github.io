import * as THREE from 'three'
import type { Scene } from '../stage.ts'
import { createStudio, GlowBars } from '../studio.ts'

const PLAYERS = 4
const TICK = 0.95

/** One solid, beating bar is what runs today. The game around it is still a drawing. */
export function gamesync(renderer: THREE.WebGLRenderer, side: number, accent: string): Scene {
  const studio = createStudio(renderer, 'dark', { at: [0, 0.5, 0.2], yaw: -26, pitch: 30, dist: 19 }, side)
  const heart = new GlowBars(studio, 1, [0.4, 2.5, 0.4], { round: 0.07, foot: 0.55, mirror: 0.32 })
  heart.tint(0, accent)

  const lines = (points: THREE.Vector3[], color: string, opacity: number) => {
    const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineDashedMaterial({ color, transparent: true, opacity, dashSize: 0.09, gapSize: 0.07 }))
    l.computeLineDistances()
    studio.scene.add(l)
    return l
  }
  // The arena, as a dashed plan
  const R = 3.3, plan: THREE.Vector3[] = []
  for (let i = -3; i <= 3; i++) {
    const k = (i / 3) * R
    plan.push(new THREE.Vector3(k, 0, -R), new THREE.Vector3(k, 0, R), new THREE.Vector3(-R, 0, k), new THREE.Vector3(R, 0, k))
  }
  lines(plan, '#7f8a9a', 0.42)
  const rings = Array.from({ length: 3 }, () => {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 120).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: accent, transparent: true, side: THREE.DoubleSide }))
    r.position.y = 0.01
    studio.scene.add(r)
    return { r, t: 9 }
  })

  const colors = ['#f0a35e', '#6db4f2', '#e58bb0', '#d9d4c8']
  const box = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.3, 1.25, 0.3).translate(0, 0.625, 0))
  const players = colors.map((color, i) => {
    const make = (opacity: number, dashed: boolean) => {
      const l = new THREE.LineSegments(box, dashed ? new THREE.LineDashedMaterial({ color, transparent: true, opacity, dashSize: 0.07, gapSize: 0.06 }) : new THREE.LineBasicMaterial({ color, transparent: true, opacity }))
      if (dashed) l.computeLineDistances()
      studio.scene.add(l)
      return l
    }
    // Where the player really is, and where the others last heard it was
    const now = make(1, false), heard = make(0.55, true)
    const wire = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.35 }))
    wire.frustumCulled = false
    studio.scene.add(wire)
    return { now, heard, wire, tick: i * 0.24, phase: i * 1.57, from: new THREE.Vector3(), to: new THREE.Vector3() }
  })
  const inputs = new GlowBars(studio, PLAYERS * 2, [0.07, 0.34, 0.07], { foot: 0.7 })
  colors.forEach((c, i) => {
    inputs.tint(i, c)
    inputs.tint(i + PLAYERS, accent)
  })
  let next = 0.6
  const v = new THREE.Vector3()
  const ping = () => (rings.reduce((a, b) => (a.t > b.t ? a : b)).t = 0)

  return {
    tone: 'dark',
    bar: 0.5,
    resize: studio.resize,
    draw: studio.draw,
    act() {
      ping()
      next = 0.35
    },
    update(time, dt) {
      studio.look()
      if ((next -= dt) < 0) {
        ping()
        next = 1.900
      }
      let beat = 0
      for (const o of rings) {
        o.t += dt
        const k = Math.min(o.t / 1.8, 1)
        o.r.scale.setScalar(0.3 + k * (2 - k) * 4.2)
        o.r.material.opacity = (1 - k) ** 2 * 0.9
        beat = Math.max(beat, Math.exp(-o.t * 5))
      }
      heart.put(0, 0, 0, 0, { sy: 1 + beat * 0.12, sx: 1 + beat * 0.12, sz: 1 + beat * 0.12, sway: 0.3 })
      heart.done()

      players.forEach((p, i) => {
        const a = time * (0.42 + i * 0.05) + p.phase, r = 1.75 + Math.sin(time * 0.6 + p.phase * 2) * 0.85
        p.now.position.set(Math.cos(a) * r * 1.2, 0, Math.sin(a) * r)
        p.now.rotation.y = -a
        p.tick += dt / TICK
        if (p.tick >= 1) {
          p.tick -= 1
          p.from.copy(p.heard.position)
          p.to.copy(p.now.position)
        }
        // The server's answer arrives half a tick later, and the others jump to it.
        const jump = Math.min(Math.max((p.tick - 0.5) / 0.12, 0), 1)
        p.heard.position.lerpVectors(p.from, p.to, jump)
        const line = p.wire.geometry.attributes.position as THREE.BufferAttribute
        line.setXYZ(0, p.now.position.x, 0.6, p.now.position.z)
        line.setXYZ(1, 0, 1.6, 0)
        line.needsUpdate = true
        // Inputs go in, positions come out.
        const inward = p.tick < 0.5, k = inward ? p.tick * 2 : p.tick * 2 - 1
        v.copy(inward ? p.now.position : p.to).multiplyScalar(inward ? 1 - k : k)
        inputs.put(i + (inward ? 0 : PLAYERS), v.x, inward ? 0.45 + k : 1.45 - k * 1.1, v.z, { sway: 0 })
        inputs.hide(i + (inward ? PLAYERS : 0))
      })
      inputs.done()
    },
  }
}
