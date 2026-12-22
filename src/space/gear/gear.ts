import * as THREE from 'three'
import type { OnPaper } from '../draft.ts'
import { DECK, RING_R, type StationMaterials } from '../station.ts'

/** The working part a module carries for its project. Lives in the module's own frame. */
export interface Gear {
  root: THREE.Group
  /** How long each of the project's points takes to act out, in seconds. */
  seconds: number[]
  /** Acts out one of the points, from its beginning. */
  play(point: number): void
  /** The part of the machine that shows a point, right now. */
  mark(point: number): THREE.Vector3
  update(time: number, dt: number): void
}
/** `lamp` is one small light all machines share, in scene coordinates. It is always there, because every material is rebuilt when the number of lights changes. */
export type BuildGear = (materials: StationMaterials, color: THREE.Color, lamp: THREE.PointLight) => Gear

/** Unlit colour; `power` above 1 makes it bloom. */
export const glow = (color: THREE.ColorRepresentation, power = 1, more: THREE.MeshBasicMaterialParameters = {}) =>
  new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), ...more })

/** A point above the deck, `a` degrees along the module and `out` from its middle line. */
export const onDeck = (a: number, y = 0, out = 0) => {
  const t = (a * Math.PI) / 180
  return new THREE.Vector3(Math.sin(t) * (RING_R + out), DECK + y, Math.cos(t) * (RING_R + out) - RING_R)
}

export const ease = (t: number) => {
  t = Math.min(Math.max(t, 0), 1)
  return t * t * (3 - 2 * t)
}
/** How far t is through the stretch from a to b, eased. */
export const span = (t: number, a: number, b: number) => ease((t - a) / (b - a))
/** Moves a toward b, quickly at first, the same at any frame rate. */
export const near = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt))

export const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace'
export const SANS = '"Hubot Sans Variable", system-ui, sans-serif'

/**
 * Everything on a display is measured in scene units, so its letters are a fraction of a pixel high before the canvas
 * enlarges them. Safari cannot set type that small. Here it is set at its true size and only then put in place.
 */
function trueType(c: CanvasRenderingContext2D, scale: number) {
  const plain = CanvasRenderingContext2D.prototype, font = Object.getOwnPropertyDescriptor(plain, 'font')!
  Object.defineProperty(c, 'font', { get: () => font.get!.call(c), set: (v: string) => font.set!.call(c, v.replace(/([\d.]+)px/, (_, size) => `${size * scale}px`)) })
  c.measureText = (text) => ({ width: plain.measureText.call(c, text).width / scale }) as TextMetrics
  c.fillText = (text, x, y, most) => {
    c.save()
    c.scale(1 / scale, 1 / scale)
    plain.fillText.call(c, text, x * scale, y * scale, ...(most === undefined ? [] : [most * scale]) as [number?])
    c.restore()
  }
}

/** A lit display, `w` by `h` units, that is redrawn only when what it shows has changed. */
export function display(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, density = 150, more: THREE.MeshBasicMaterialParameters = {}) {
  const c = document.createElement('canvas').getContext('2d')!
  c.canvas.width = Math.round(w * density)
  c.canvas.height = Math.round(h * density)
  trueType(c, density)
  const map = new THREE.CanvasTexture(c.canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, ...more }))
  let shown = ''
  /** `state` is anything that says whether the picture would be different. */
  function show(state: string | number) {
    if (`${state}` === shown) return
    shown = `${state}`
    c.setTransform(density, 0, 0, density, 0, 0)
    c.clearRect(0, 0, w, h)
    draw(c, w, h)
    map.needsUpdate = true
  }
  return { mesh, show }
}

/** Good, busy and bad, as lights. */
export const PASS = '#2bd98f', BUSY = '#ffb347', FAIL = '#ff5a4d'
/** Text and lines on a dark screen, which only terminals have here, and on a light one. */
export const LIGHT = '#e6eef8', DIM = '#8397b3', SCREEN = '#0b1220'
export const INK = '#132d6b', SOFT = '#6d80a6', PANEL = '#fbfaf5'
/** The same colours, strong enough for light screens. */
export const GOOD = '#0f9a63', WAIT = '#e08a16', BAD = '#d93b36'

/** A small engraved plate, for the few things that need a name. */
export function plate(text: string, size = 0.3) {
  const measure = document.createElement('canvas').getContext('2d')!
  measure.font = `650 100px ${SANS}`
  const w = (measure.measureText(text).width / 100) * size * 0.62 + size * 0.7
  const d = display(w, size, (c) => {
    c.fillStyle = '#141b26'
    c.fillRect(0, 0, w, size)
    c.fillStyle = LIGHT
    c.font = `650 ${size * 0.62}px ${SANS}`
    c.textBaseline = 'middle'
    c.fillText(text, size * 0.35, size * 0.54)
  }, 260 / Math.max(size * 3, 0.9))
  d.show('drawn')
  return d.mesh
}

/** Props that come up out of the bay when they are needed and sink back when they are not. */
export function prop(root: THREE.Object3D) {
  const group = new THREE.Group()
  root.add(group)
  let level = 0
  return {
    group,
    get level() { return level },
    update(on: boolean, dt: number) {
      level = near(level, on ? 1 : 0, on ? 4.5 : 7, dt)
      group.visible = level > 0.01
      group.position.y = (level - 1) * 1.6
      group.scale.setScalar(0.45 + 0.55 * level)
    },
  }
}

/** Something not built yet, as a hologram: box edges in dashes of light. */
export function planned(boxes: { at: THREE.Vector3; size: [number, number, number]; tilt?: number }[], dash = 0.13, space = 0.09) {
  const points: THREE.Vector3[] = [], turn = new THREE.Vector3(1, 0, 0)
  for (const { at, size: [w, h, d], tilt = 0 } of boxes) {
    const g = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)), p = g.attributes.position
    for (let i = 0; i < p.count; i += 2) {
      const [a, b] = [i, i + 1].map((k) => new THREE.Vector3().fromBufferAttribute(p, k).applyAxisAngle(turn, tilt).add(at))
      const run = b.clone().sub(a), l = run.length()
      run.normalize()
      for (let t = 0; t < l; t += dash + space) points.push(a.clone().addScaledVector(run, t), a.clone().addScaledVector(run, Math.min(t + dash, l)))
    }
    g.dispose()
  }
  const light = new THREE.LineBasicMaterial({ color: new THREE.Color('#6fd4ff').multiplyScalar(1.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
  light.userData.plan = { color: INK } satisfies OnPaper
  return new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), light)
}

/** Short-lived sparks. */
export function sparks(count = 90, size = 0.07) {
  const at = new Float32Array(count * 3), color = new Float32Array(count * 3)
  const all = Array.from({ length: count }, () => ({ v: new THREE.Vector3(), life: 0, tint: new THREE.Color() }))
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3))
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ size, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
  points.frustumCulled = false
  let next = 0
  return {
    points,
    burst(from: THREE.Vector3, n: number, speed: number, tint: THREE.ColorRepresentation = BUSY) {
      for (let i = 0; i < n; i++) {
        const k = next++ % count, s = all[k]
        from.toArray(at, k * 3)
        s.v.randomDirection().multiplyScalar(speed * (0.35 + Math.random()))
        s.life = 0.5 + Math.random() * 0.8
        s.tint.set(tint)
      }
    },
    update(dt: number) {
      all.forEach((s, i) => {
        s.life -= dt
        const k = Math.max(s.life, 0)
        for (let j = 0; j < 3; j++) at[i * 3 + j] += s.v.getComponent(j) * dt
        color.set([s.tint.r * k * 3, s.tint.g * k * k * 3, s.tint.b * k * k * k * 3], i * 3)
      })
      geometry.attributes.position.needsUpdate = true
      geometry.attributes.color.needsUpdate = true
    },
  }
}
