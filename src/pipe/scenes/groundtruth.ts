import * as THREE from 'three'
import { seeded } from '../../random.ts'
import type { Scene } from '../stage.ts'
import { Bars, createStudio, ease, INK, PAPER, satin } from '../studio.ts'

const COLS = 13, ROWS = 7, N = COLS * ROWS, STEP = 0.52
const LOOP = 8

/** Above the floor is the world. Its reflection is what the agent believes, until the sensor passes and corrects it. */
export function groundtruth(renderer: THREE.WebGLRenderer, side: number, accent: string): Scene {
  const studio = createStudio(renderer, 'light', { at: [0, -0.25, 0], yaw: -23, pitch: 17, dist: 23 }, side, 7)
  const random = seeded(21)
  const world = new Bars(studio, N, [0.27, 1, 0.27], satin(INK), 0.03)
  const belief = new Bars(studio, N, [0.27, 1, 0.27], new THREE.MeshStandardMaterial({ roughness: 0.6 }), 0.03)
  belief.mesh.castShadow = false
  belief.mesh.scale.y = -1
  // Clear lacquer: enough to see the reflection, not enough to mistake it for the world.
  const lacquer = new THREE.Mesh(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: PAPER, transparent: true, opacity: 0.62, toneMapped: false }))
  lacquer.position.y = -0.002
  lacquer.renderOrder = 1
  studio.scene.add(lacquer)
  const gate = new Bars(studio, 2, [0.09, 2.7, 0.09], satin(accent), 0.03)
  const ray = new THREE.Mesh(new THREE.PlaneGeometry(ROWS * STEP + 0.5, 2.5).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false }))
  ray.renderOrder = 2
  studio.scene.add(ray)

  const shape = () => {
    const a = random() * 6, b = random() * 6
    return Array.from({ length: N }, (_, i) => {
      const x = (i % COLS) / COLS, z = Math.floor(i / COLS) / ROWS
      return 0.35 + (Math.sin(x * 5.5 + a) * Math.cos(z * 4 + b) * 0.5 + 0.5) * 1.35 + random() * 0.28
    })
  }
  let want = shape()
  const real = [...want], held = [...want], shown = [...want], heat = new Float32Array(N)
  const GREY = new THREE.Color('#39414f'), WRONG = new THREE.Color(accent), c = new THREE.Color()
  let clock = 2.2

  // Something moves: a handful of neighbours change height, and only the world knows.
  const change = () => {
    const cx = 1 + Math.floor(random() * (COLS - 2)), cz = 1 + Math.floor(random() * (ROWS - 2)), up = real[cz * COLS + cx] < 1.1
    want = want.map((h, i) => {
      const d = Math.hypot((i % COLS) - cx, Math.floor(i / COLS) - cz)
      return d < 2.3 ? Math.max(0.2, Math.min(2.3, h + (up ? 1 : -1) * (1.25 - d * 0.35))) : h
    })
  }

  return {
    tone: 'light',
    bar: 0.5,
    resize: studio.resize,
    draw: studio.draw,
    act() {
      change()
      clock = 0.2
    },
    update(_time, dt) {
      studio.look()
      clock += dt
      if (clock > LOOP) {
        clock = 0
        change()
        change()
      }
      const pass = (clock - 1.700) / 4.2, x = (ease(pass) - 0.5) * (COLS * STEP + 1.4), on = pass > 0 && pass < 1
      for (let i = 0; i < N; i++) {
        const px = ((i % COLS) - (COLS - 1) / 2) * STEP, pz = (Math.floor(i / COLS) - (ROWS - 1) / 2) * STEP
        real[i] += (want[i] - real[i]) * (1 - Math.exp(-6 * dt))
        if (on && Math.abs(px - x) < 0.3 && Math.abs(held[i] - want[i]) > 0.02) {
          held[i] = want[i]
          heat[i] = 1
        }
        shown[i] += (held[i] - shown[i]) * (1 - Math.exp(-7 * dt))
        heat[i] *= Math.exp(-0.9 * dt)
        world.put(i, px, 0, pz, { sy: real[i], sway: 0.5 })
        belief.put(i, px, 0, pz, { sy: shown[i], sway: 0 })
        belief.tint(i, c.copy(GREY).lerp(WRONG, Math.max(Math.min(Math.abs(held[i] - want[i]) * 2.500, 1), heat[i])))
      }
      world.done()
      belief.done()
      for (const s of [0, 1]) {
        if (on) gate.put(s, x, 0, (s - 0.5) * (ROWS * STEP + 0.55), { sway: 0 })
        else gate.hide(s)
      }
      gate.done()
      ray.visible = on
      ray.position.set(x, 1.25, 0)
    },
  }
}
