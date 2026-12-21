import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Scene } from '../stage.ts'
import { Bars, createStudio, ease, INK, satin, span } from '../studio.ts'

const COLS = 4, ROWS = 6, N = COLS * ROWS
const LOOP = 7.800

/** A file standing on a laptop hops across to a phone, one bar at a time. */
export function oxidrop(renderer: THREE.WebGLRenderer, side: number, accent: string): Scene {
  const studio = createStudio(renderer, 'light', { at: [0.35, 0.5, 0.2], yaw: 27, pitch: 30, dist: 20 }, side, 7)
  const ink = satin(INK)
  const solid = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0) => {
    const mesh = new THREE.Mesh(g, m)
    mesh.position.set(x, y, z)
    mesh.rotation.set(rx, ry, 0, 'YXZ')
    mesh.castShadow = mesh.receiveShadow = true
    studio.scene.add(mesh)
    return mesh
  }
  const lap = new THREE.Vector3(-2.35, 0, -0.35), turn = 0.18
  solid(new RoundedBoxGeometry(3.3, 0.14, 2.1, 3, 0.06), ink, lap.x, 0.07, lap.z, 0, turn)
  // The screen is a row of bars leaning back together.
  const lid = new Bars(studio, 13, [0.2, 2.05, 0.08], ink, 0.03)
  const phone = new THREE.Vector3(2.75, 0, 0.75)
  solid(new RoundedBoxGeometry(1.36, 0.13, 2.5, 4, 0.06), ink, phone.x, 0.065, phone.z, 0, -0.22)
  solid(new RoundedBoxGeometry(1.2, 0.02, 2.3, 4, 0.01), satin('#2a2f38', { roughness: 0.18 }), phone.x, 0.13, phone.z, 0, -0.22)
  const bits = new Bars(studio, N, [0.2, 0.62, 0.2], satin(accent), 0.035)

  const waves = Array.from({ length: 4 }, () => {
    const w = new THREE.Mesh(new THREE.RingGeometry(0.992, 1, 160).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: INK, transparent: true }))
    w.position.set(lap.x, 0.01, lap.z)
    studio.scene.add(w)
    return w
  })
  const onLap = (i: number, out: THREE.Vector3) => out.set((i % 6) * 0.36 - 0.9, 0.14, Math.floor(i / 6) * 0.36 - 0.42).applyAxisAngle(up, turn).add(lap)
  const onPhone = (i: number, out: THREE.Vector3) => out.set((i % COLS) * 0.28 - 0.42, 0.14, Math.floor(i / COLS) * 0.35 - 0.88).applyAxisAngle(up, -0.22).add(phone)
  const up = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3()
  let clock = 0

  return {
    tone: 'light',
    bar: 0.5,
    resize: studio.resize,
    draw: studio.draw,
    act() {
      clock = clock > 4.6 ? 0 : Math.max(clock, 0.8)
    },
    update(time, dt) {
      studio.look()
      clock = (clock + dt) % LOOP
      for (let i = 0; i < 13; i++) {
        const x = (i - 6) * 0.25
        a.set(x, 0.12, -1.02).applyAxisAngle(up, turn).add(lap)
        // A ripple runs along the screen as each bar leaves.
        const lit = Math.max(0, Math.sin(clock * 5 - i * 0.55)) * span(clock, 0.8, 1.2) * (1 - span(clock, 3.8, 4.4))
        lid.put(i, a.x, a.y, a.z, { rx: -0.3, ry: turn, sy: 1 + lit * 0.05, sway: 0.25 })
      }
      lid.done()
      for (let i = 0; i < N; i++) {
        const leave = 0.8 + i * 0.12, t = Math.min(Math.max((clock - leave) / 0.95, 0), 1)
        const born = span(clock, (i % 6) * 0.04, 0.4 + (i % 6) * 0.04), gone = span(clock, 6.7 + (i % 5) * 0.05, 7.2 + (i % 5) * 0.05)
        onLap(i, a)
        onPhone(i, b)
        const crouch = Math.max(0, 1 - Math.abs(clock - leave) / 0.1) * 0.35 + Math.max(0, 1 - Math.abs(clock - leave - 0.97) / 0.1) * 0.4
        const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + (b.y - a.y) * t + 4 * t * (1 - t) * (2 + (i % 3) * 0.16)
        bits.put(i, x, y, z, { rz: -ease(t) * Math.PI * 2, ry: turn - t * 0.4, sy: born * (1 - gone) * (1 - crouch), sx: 1 + crouch * 0.3, sz: 1 + crouch * 0.3, sway: t === 0 || t === 1 ? 1 : 0 })
      }
      bits.done()
      waves.forEach((w, i) => {
        const t = (time * 0.24 + i / waves.length) % 1
        w.scale.setScalar(1.8 + t * 2.900)
        w.material.opacity = Math.sin(t * Math.PI) * 0.22
      })
    },
  }
}
