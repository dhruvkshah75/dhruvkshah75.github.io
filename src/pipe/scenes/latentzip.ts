import * as THREE from 'three'
import { label } from '../../label.ts'
import { photo } from '../../photo.ts'
import { seeded } from '../../random.ts'
import type { Scene } from '../stage.ts'
import { createStudio, GlowBars, span } from '../studio.ts'

const W = 54, H = 34, N = W * H, STEP = 0.118
const LOOP = 12.500

/** A photo standing up as pins. Compressing it sinks almost all of them; what is left packs into a small block. */
export function latentzip(renderer: THREE.WebGLRenderer, side: number, accent: string): Scene {
  const studio = createStudio(renderer, 'dark', { at: [0, 0.2, 0.7], yaw: 24, pitch: 42, dist: 19.500 }, side)
  const random = seeded(9)
  const pins = new GlowBars(studio, N, [0.088, 1, 0.088], { round: 0.015, foot: 0.05, mirror: 0.16 })
  // The network, as a sheet of light held between two posts
  const deep = H * STEP + 0.3
  const posts = new GlowBars(studio, 2, [0.07, 1.8, 0.07], { foot: 0.7, mirror: 0.3 })
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(deep, 1.7).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }))
  studio.scene.add(sheet)

  // The same photo as three files, drawn to scale: JPEG 100, WebP 65, .lz 47.
  const tall = 1.9
  const sizes = [1, 0.47 / 0.72, 0.47].map((k) => k * tall)
  const files = new GlowBars(studio, 2, [0.62, 1, 0.62], { foot: 0.35 })
  const fileX = (i: number) => -1.35 + i * 1.35, fileZ = 3.05
  for (const i of [0, 1]) files.tint(i, i ? '#4a5260' : '#363d49')
  const names = ['JPEG', 'WebP', '.lz'].map((name, i) => {
    const t = label(name, 0.36, i === 2 ? accent : '#8d97a6', '700 96px "Anybody Variable", sans-serif')
    t.position.set(fileX(i), 0.02, fileZ + 0.66)
    t.rotation.x = -Math.PI / 2
    studio.scene.add(t)
    return t
  })

  const data = photo(W, H)
  const colors: THREE.Color[] = [], tallness: number[] = [], live: boolean[] = [], bend: number[] = [], packed: THREE.Vector3[] = []
  const side1 = 6
  let kept = 0
  for (let i = 0; i < N; i++) {
    const c = new THREE.Color().setRGB(data[i * 4] / 255, data[i * 4 + 1] / 255, data[i * 4 + 2] / 255, THREE.SRGBColorSpace)
    colors.push(c)
    const l = c.r * 0.3 + c.g * 0.55 + c.b * 0.15
    tallness.push(0.16 + Math.sqrt(l) * 0.95)
    const next = Math.min(i + 1, N - 1), under = Math.min(i + W, N - 1)
    const edge = Math.abs(data[i * 4] - data[next * 4]) + Math.abs(data[i * 4 + 1] - data[under * 4 + 1]) + Math.abs(data[i * 4 + 2] - data[under * 4 + 2])
    live.push(edge > 34 + random() * 60)
    bend.push(random())
    const k = kept
    packed.push(new THREE.Vector3(((k % side1) - (side1 - 1) / 2) * 0.1 + fileX(2), Math.floor(k / (side1 * side1)), ((Math.floor(k / side1) % side1) - (side1 - 1) / 2) * 0.1 + fileZ))
    if (live[i]) kept++
  }
  const layers = Math.ceil(kept / (side1 * side1)), layer = sizes[2] / layers
  const NONZERO = new THREE.Color(accent).multiplyScalar(1.5), ZERO = new THREE.Color('#151a22')
  const c = new THREE.Color(), at = new THREE.Vector3()
  let clock = 0

  return {
    tone: 'dark',
    bar: 0.5,
    resize: studio.resize,
    draw: studio.draw,
    act() {
      clock = 1.700
    },
    update(time, dt) {
      studio.look()
      clock = (clock + dt) % LOOP
      const scan = (clock - 2) / 2, rebuild = (clock - 8.7) / 2.2
      for (let i = 0; i < N; i++) {
        const u = (i % W) / W
        const read = span(scan, u, u + 0.08), colour = span(rebuild, u, u + 0.14)
        const go = 4.700 + u * 0.7 + bend[i] * 0.5, back = 8.3 + u * 1.2 + bend[i] * 0.3
        const pack = live[i] ? span(clock, go, go + 1.1) * (1 - span(clock, back, back + 1)) : 0
        const zero = read * (1 - colour)
        at.set(((i % W) - (W - 1) / 2) * STEP, 0, (Math.floor(i / W) - (H - 1) / 2) * STEP - 0.55)
        const wave = Math.sin(time * 1.3 + at.x * 1.1 + at.z * 1.6) * 0.035
        let sy = (tallness[i] + wave) * (1 - zero) + (live[i] ? 0.5 + bend[i] * 0.5 : 0.045) * zero
        if (pack > 0) {
          const p = packed[i], arc = Math.sin(pack * Math.PI)
          at.lerp(at.clone().set(p.x, p.y * layer + 0.02, p.z), pack)
          at.y += arc * (0.7 + bend[i])
          sy += (layer * 0.92 - sy) * pack
        }
        pins.put(i, at.x, at.y, at.z, { sy, sway: 1 - pack })
        pins.tint(i, c.copy(colors[i]).multiplyScalar(1.15).lerp(live[i] ? NONZERO : ZERO, zero))
      }
      pins.done()
      const line = scan > 0 && scan < 1.08 ? scan : rebuild > 0 && rebuild < 1.14 ? rebuild : -1
      sheet.visible = line >= 0
      sheet.position.set((line - 0.5) * W * STEP, 0.85, -0.55)
      for (const i of [0, 1]) {
        if (line < 0) posts.hide(i)
        else posts.put(i, sheet.position.x, 0, -0.55 + (i - 0.5) * deep, { sway: 0 })
      }
      posts.done()
      const show = span(clock, 4.4, 5.2) * (1 - span(clock, 9.4, 10.2))
      for (const i of [0, 1]) files.put(i, fileX(i), 0, fileZ, { sy: sizes[i] * show, sway: 0 })
      files.done()
      for (const n of names) n.material.opacity = show
    },
  }
}
