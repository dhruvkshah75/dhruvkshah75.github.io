import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Kit, put } from '../kit.ts'
import { DIM, INK, MONO, PANEL, PASS, SANS, SCREEN, display, ease, prop, span, type BuildGear } from './gear.ts'

const FILES = [
  { name: 'holiday.jpg', size: '3.1 MB', time: 1.1, color: '#f2a65a' },
  { name: 'notes.pdf', size: '0.8 MB', time: 0.7, color: '#e0605c' },
  { name: 'song.flac', size: '24 MB', time: 1.7, color: '#5a8fe0' },
  { name: 'clip.mp4', size: '61 MB', time: 2.2, color: '#3fae8a' },
]
const PACKETS = 12
/** When each file sets off, one after the other. */
const STARTS = FILES.map((_, i) => 1.1 + FILES.slice(0, i).reduce((t, f) => t + f.time * 0.72, 0))

/** A terminal on a Linux machine serves files; a phone and a tablet pull them in through the air. */
export const oxidrop: BuildGear = (materials, color) => {
  const root = new THREE.Group()
  const own = { ...materials, paint: materials.paint.clone() }
  own.paint.color.copy(color)
  const accent = `#${color.getHexString()}`
  let point = 0, clock = 0
  /** How far file f has got on its way to device d, 0 to 1. */
  const got = (f: number, d: number) => (d && point === 0 ? 0 : Math.min(Math.max((clock - STARTS[f] - (d ? 0.9 : 0) - (point ? 1.2 : 0)) / FILES[f].time, 0), 1))

  // The terminal
  const at = new THREE.Vector3(-2.85, 2.85, 0), TW = 4.7, TH = 2.9
  const desk = new Kit()
  desk.add('metal', new RoundedBoxGeometry(TW + 0.3, TH + 0.3, 0.22, 2, 0.08), 1, put(at.x, at.y, at.z - 0.14))
  desk.box('paint', [TW + 0.32, 0.09, 0.24], put(at.x, at.y - TH / 2 - 0.13, at.z - 0.14), 1)
  desk.box('metal', [0.5, 0.95, 0.3], put(at.x, 0.92, -0.1), 1)
  // Its aerial
  desk.box('wire', [0.05, 0.75, 0.05], put(at.x + TW / 2 - 0.25, at.y + TH / 2 + 0.45, -0.1))
  desk.box('paint', [0.26, 0.26, 0.26], put(at.x + TW / 2 - 0.25, at.y + TH / 2 + 0.9, -0.1), 1)
  root.add(desk.build(own))
  const aerial = new THREE.Vector3(at.x + TW / 2 - 0.25, at.y + TH / 2 + 0.9, 0)
  const screen = display(TW, TH, (c, w, h) => {
    c.fillStyle = SCREEN
    c.fillRect(0, 0, w, h)
    const text = (s: string, x: number, y: number, fill: string, right = false) => {
      c.fillStyle = fill
      c.textAlign = right ? 'right' : 'left'
      c.fillText(s, x, y)
    }
    c.textBaseline = 'middle'
    c.font = `600 .19px ${MONO}`
    c.fillStyle = accent
    c.fillRect(0, 0, w, 0.36)
    text('oxidrop', 0.18, 0.19, '#0c1424')
    text('~/shared', w - 0.18, 0.19, '#0c1424', true)
    c.font = `500 .185px ${MONO}`
    FILES.forEach((f, i) => {
      const y = 0.68 + i * 0.44, p = got(i, 0)
      if (p > 0 && p < 1) {
        c.fillStyle = 'rgba(255,255,255,.09)'
        c.fillRect(0.08, y - 0.19, w - 0.16, 0.38)
      }
      text(f.name, 0.18, y, '#eef2f8')
      text(f.size, 2.42, y, DIM, true)
      c.fillStyle = 'rgba(255,255,255,.14)'
      c.fillRect(2.6, y - 0.07, 1.2, 0.14)
      c.fillStyle = p === 1 ? PASS : accent
      c.fillRect(2.6, y - 0.07, 1.2 * p, 0.14)
      text(p === 1 ? 'done' : p ? `${Math.floor(p * 100)}%` : 'ready', w - 0.18, y, p === 1 ? '#4fd8a0' : '#8fa3c4', true)
    })
    text(point ? 'phone, tablet: connected' : 'phone: connected', 0.18, h - 0.22, '#4fd8a0')
  }, 170)
  screen.mesh.position.copy(at)
  root.add(screen.mesh)

  // The devices: a phone, and on the second point a tablet too
  const devices = ([[3.15, 2.95, 1.45, 2.75], [5.35, 3.1, 2.0, 2.7]] as const).map(([x, y, w, h], d) => {
    const hold = prop(root), kit = new Kit(), middle = new THREE.Vector3(x, y, 0.1)
    kit.add('dark', new RoundedBoxGeometry(w + 0.16, h + 0.16, 0.16, 4, 0.1), 0.6, put(x, y, 0))
    kit.box('paint', [w * 0.5, 0.07, 0.18], put(x, y - h / 2 - 0.1, 0), 1)
    const face = display(w, h, (c) => {
      c.fillStyle = PANEL
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#dde7f5'
      c.fillRect(0, 0, w, 0.4)
      c.fillStyle = INK
      c.textBaseline = 'middle'
      c.textAlign = 'left'
      c.font = `700 .2px ${SANS}`
      c.fillText('shared', 0.12, 0.21)
      FILES.forEach((f, i) => {
        const y = 0.72 + i * 0.52, p = got(i, d)
        if (point === 0 && p < 1) return
        c.globalAlpha = p === 1 ? 1 : 0.35
        c.fillStyle = f.color
        c.beginPath()
        c.roundRect(0.12, y - 0.17, 0.3, 0.34, 0.05)
        c.fill()
        c.fillStyle = INK
        c.font = `600 .165px ${SANS}`
        c.fillText(f.name, 0.52, y)
        c.globalAlpha = 1
        c.fillStyle = '#cfdbec'
        if (p < 1 && p > 0) c.fillRect(0.52, y + 0.13, w - 0.66, 0.045), (c.fillStyle = accent), c.fillRect(0.52, y + 0.13, (w - 0.66) * p, 0.045)
      })
    }, 170)
    face.mesh.position.copy(middle)
    hold.group.add(kit.build(own), face.mesh)
    return { hold, face, middle, w, h }
  })

  // Files travel as packets, and as a card at each end
  const mesh = new THREE.InstancedMesh(new RoundedBoxGeometry(0.19, 0.19, 0.19, 1, 0.03), new THREE.MeshBasicMaterial(), FILES.length * PACKETS * 2 + 12)
  mesh.frustumCulled = false
  mesh.setColorAt(0, new THREE.Color())
  root.add(mesh)
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3(), axis = new THREE.Vector3(0.6, 1, 0.3).normalize()
  const spot = new THREE.Vector3(), HALF = new THREE.Vector3(0.16, 0, 0.1)
  const inks = FILES.map((f) => new THREE.Color(f.color)), ask = color.clone()

  return {
    root,
    seconds: [8, 9.5],
    mark: (k) => (k ? spot.set(6.4, 3.4, 0.1) : spot.copy(aerial).add(HALF)),
    play(k) {
      point = k
      clock = 0
    },
    update(time, dt) {
      clock += dt
      devices[0].hold.update(true, dt)
      devices[1].hold.update(point === 1, dt)
      const state = FILES.map((_, f) => [0, 1].map((d) => Math.floor(got(f, d) * 50)))
      screen.show(`${point} ${state.map((x) => x[0])}`)
      devices.forEach((d, k) => d.face.show(`${point} ${state.map((x) => x[k])}`))

      let i = 0
      const place = (scale: number, spin: number, ink: THREE.Color) => {
        q.setFromAxisAngle(axis, spin)
        mesh.setMatrixAt(i, m.compose(p, q, s.setScalar(Math.max(scale, 0.001))))
        mesh.setColorAt(i++, ink)
      }
      devices.forEach((d, k) =>
        FILES.forEach((_, f) => {
          const go = got(f, k)
          from.copy(aerial)
          to.set(d.middle.x - d.w / 2 + 0.27, d.middle.y + d.h / 2 - 0.72 - f * 0.52, 0.22)
          for (let n = 0; n < PACKETS; n++) {
            // Up out of the terminal's row, across from the aerial, down into place
            const t = go * 1.7 - (n / PACKETS) * 0.7, on = t > 0 && t < 1 && go < 1
            const rise = span(t, 0, 0.3), cross = span(t, 0.22, 1)
            p.set(at.x + TW / 2 - 0.5, at.y + TH / 2 - 0.68 - f * 0.44, 0.2).lerp(from, rise).lerp(to, cross)
            p.y += Math.sin(cross * Math.PI) * (0.75 + k * 0.35) + Math.sin(n * 2.3 + time * 4) * 0.05
            p.z += Math.sin(cross * Math.PI) * 0.6
            place(on ? 1 : 0, t * 9 + n, inks[f])
          }
        }),
      )
      // Second point: the devices ask first, and the server answers.
      for (let n = 0; n < 12; n++) {
        const d = devices[n % 2], t = (clock - 0.4 - Math.floor(n / 2) * 0.13) / 0.9
        p.set(d.middle.x, d.middle.y + d.h / 2 + 0.25, 0.1).lerp(aerial, ease(t))
        p.y += Math.sin(ease(t) * Math.PI) * (0.5 + (n % 2) * 0.35)
        place(point === 1 && t > 0 && t < 1 ? 0.75 : 0, 0, ask)
      }
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    },
  }
}
