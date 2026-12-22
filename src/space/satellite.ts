import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { about } from '../content.ts'
import { SANS, display, ease, near } from './gear/gear.ts'
import { Kit, flatUV, put } from './kit.ts'
import { occlude } from './occlude.ts'
import type { StationMaterials } from './station.ts'

const W = 3.1, DEPTH = 2.3
/** How far apart the decks stand when it is open. */
const STEP = 2.3

/**
 * A satellite that is, quite literally, a stack: one deck for each part of the tech stack, with what
 * belongs there bolted on. It comes apart on the About page, and any deck can be pulled out to look at.
 */
export function createSatellite(renderer: THREE.WebGLRenderer, base: StationMaterials) {
  const root = new THREE.Group()
  const materials = { ...base, paint: base.paint.clone() }
  materials.paint.color.set('#ffffff')
  const sign = (text: string, w: number, h: number, back = '#10161d', ink = '#ffffff') => {
    const s = display(w, h, (c) => {
      c.fillStyle = back
      c.fillRect(0, 0, w, h)
      c.fillStyle = ink
      c.font = `700 ${h * 0.58}px ${SANS}`
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(text, w / 2, h * 0.54, w * 0.92)
    }, 190)
    s.show(text)
    s.mesh.material.color.setScalar(0.86)
    return s.mesh
  }

  // Every deck is a tray with a machined edge, four corner posts and fittings underneath.
  const tray = (kit: Kit, trim: string) => {
    kit.add('metal', flatUV(new RoundedBoxGeometry(W, 0.16, DEPTH, 2, 0.05)), 1)
    kit.box('paint', [W + 0.03, 0.045, DEPTH + 0.03], put(0, 0, 0), trim)
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      kit.add('dark', new THREE.CylinderGeometry(0.07, 0.07, 0.34, 14), 1.4, put(x * (W / 2 - 0.16), 0, z * (DEPTH / 2 - 0.16)))
      kit.add('foil', new THREE.CylinderGeometry(0.095, 0.095, 0.05, 14), 1, put(x * (W / 2 - 0.16), 0.12, z * (DEPTH / 2 - 0.16)))
    }
    for (let i = 0; i < 9; i++) kit.box('dark', [0.05, 0.05, 0.03], put(-W / 2 + 0.36 + i * 0.3, -0.03, DEPTH / 2 + 0.012), 1.8)
    for (let i = 0; i < 5; i++) kit.box('metal', [W - 0.5, 0.05, 0.05], put(0, -0.1, -DEPTH / 2 + 0.4 + i * 0.38), 0.7)
  }
  const [languages, databases, infrastructure, frameworks] = about.stack.map((s) => s.items)

  // Languages: six instruments, side by side, each its own colour
  const top = new Kit(), topSigns: THREE.Mesh[] = [], dyes = ['#5f7f9f', '#3a6ea5', '#38b6c8', '#e0b13c', '#c9603a', '#3d74c4']
  tray(top, '#8fcaff')
  languages.forEach((name, i) => {
    const x = (i % 3 - 1) * 0.98, z = i < 3 ? 0.52 : -0.52, h = i < 3 ? 0.46 : 0.78
    top.add('hull', flatUV(new RoundedBoxGeometry(0.86, h, 0.82, 2, 0.06)), 0.96, put(x, 0.08 + h / 2, z))
    top.box('paint', [0.87, 0.09, 0.83], put(x, 0.08 + h - 0.1, z), dyes[i])
    top.add('dark', new THREE.CylinderGeometry(0.15, 0.17, 0.08, 20), 1.1, put(x, 0.11 + h, z))
    top.add(i % 2 ? 'glass' : 'foil', new THREE.CylinderGeometry(0.11, 0.11, 0.1, 20), 1, put(x, 0.14 + h, z))
    const s = sign(name, 0.78, 0.24)
    s.position.set(x, 0.08 + (i < 3 ? 0.17 : 0.55), z + 0.416)
    topSigns.push(s)
  })

  // Databases: three tanks, the shape a database has always been drawn as
  const store = new Kit(), storeSigns: THREE.Mesh[] = [], tanks = ['#4a7fb0', '#c8453b', '#e09a35']
  tray(store, '#ffb46b')
  databases.forEach((name, i) => {
    const x = (i - 1) * 1.0, h = 1.02
    store.add('hull', new THREE.CylinderGeometry(0.42, 0.42, h, 40), 1, put(x, 0.1 + h / 2, 0.24))
    for (const y of [0.22, 0.56, 0.9]) store.add('paint', new THREE.CylinderGeometry(0.432, 0.432, 0.055, 40, 1, true), tanks[i], put(x, 0.1 + y, 0.24))
    store.add('metal', new THREE.SphereGeometry(0.42, 40, 10, 0, 7, 0, Math.PI / 2).scale(1, 0.32, 1), 1, put(x, 0.1 + h, 0.24))
    store.add('foil', new THREE.CylinderGeometry(0.07, 0.07, 0.2, 14), 1, put(x, 0.32 + h, 0.24))
    store.add('foil', new THREE.SphereGeometry(0.29, 26, 16), 1, put(x, 0.4, -0.62))
    store.add('metal', new THREE.TorusGeometry(0.295, 0.014, 6, 32).rotateX(Math.PI / 2), 1, put(x, 0.4, -0.62))
    // Bent round the tank
    const s = sign(name, 0.78, 0.23), p = (s.geometry = new THREE.PlaneGeometry(0.78, 0.23, 16, 1)).attributes.position
    for (let k = 0; k < p.count; k++) p.setXYZ(k, Math.sin(p.getX(k) / 0.44) * 0.44, p.getY(k), Math.cos(p.getX(k) / 0.44) * 0.44)
    s.position.set(x, 0.49, 0.24)
    storeSigns.push(s)
  })

  // Infrastructure: containers for Docker, and a reaction wheel with seven spokes for Kubernetes
  const hold = new Kit(), holdSigns: THREE.Mesh[] = []
  tray(hold, '#4fcbe6')
  for (const [x, y, z, c] of [[-1.05, 0.27, 0.45, '#2f86d6'], [-0.42, 0.27, 0.45, '#3f9be8'], [-1.05, 0.27, -0.1, '#2a78c2'], [-0.42, 0.27, -0.1, '#2f86d6'], [-0.75, 0.62, 0.42, '#54abf0']] as const) {
    hold.box('paint', [0.58, 0.33, 0.5], put(x, y, z), c)
    for (const k of [-0.2, -0.067, 0.067, 0.2]) hold.box('dark', [0.02, 0.3, 0.515], put(x + k, y, z), 0.9)
  }
  hold.add('dark', new THREE.CylinderGeometry(0.62, 0.68, 0.14, 40), 1.1, put(0.72, 0.15, 0.1))
  const docker = sign(infrastructure[0], 0.86, 0.22), kube = sign(infrastructure[1], 1.16, 0.22)
  docker.position.set(-0.74, 0.2, 0.78)
  kube.position.set(0.72, 0.19, 0.86)
  holdSigns.push(docker, kube)
  const wheelKit = new Kit()
  wheelKit.add('metal', new THREE.TorusGeometry(0.5, 0.062, 14, 48).rotateX(Math.PI / 2), 1)
  wheelKit.add('foil', new THREE.CylinderGeometry(0.12, 0.12, 0.17, 24), 1)
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2
    wheelKit.rod('metal', new THREE.Vector3(Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08), new THREE.Vector3(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62), 0.032, 1, 8)
    wheelKit.add('dark', new THREE.SphereGeometry(0.055, 12, 8), 1.4, put(Math.cos(a) * 0.64, 0, Math.sin(a) * 0.64))
  }

  // Frameworks: the frame that holds it all, and the wings that power it
  const frame = new Kit(), frameSigns: THREE.Mesh[] = []
  tray(frame, '#7fd39a')
  frameworks.forEach((name, i) => {
    const x = (i - 1) * 1.02
    for (const s of [-1, 1]) for (const z of [-0.6, 0.6]) frame.box('metal', [0.06, 0.78, 0.06], put(x + s * 0.42, 0.47, z), 1)
    for (const y of [0.12, 0.84]) for (const z of [-0.6, 0.6]) frame.box('metal', [0.9, 0.06, 0.06], put(x, y, z), 1)
    for (const s of [-1, 1]) for (const y of [0.12, 0.84]) frame.box('metal', [0.06, 0.06, 1.2], put(x + s * 0.42, y, 0), 0.9)
    frame.rod('metal', new THREE.Vector3(x - 0.42, 0.14, -0.6), new THREE.Vector3(x + 0.42, 0.82, -0.6), 0.02)
    frame.box(['foil', 'hull', 'dark'][i], [0.6, 0.42, 0.7], put(x, 0.4, -0.08), i === 2 ? 1.6 : 1)
    const s = sign(name, 0.86, 0.24)
    s.position.set(x, 0.48, 0.645)
    frameSigns.push(s)
  })
  for (const s of [-1, 1]) {
    frame.add('dark', new THREE.CylinderGeometry(0.09, 0.09, 0.4, 18).rotateZ(Math.PI / 2), 1.4, put(s * (W / 2 + 0.18), 0.1, 0))
    for (let i = 0; i < 3; i++) {
      const x = s * (W / 2 + 1.18 + i * 1.42)
      frame.box('solar', [1.34, 0.035, 1.85], put(x, 0.1, 0), 1)
      for (const z of [-0.94, 0.94]) frame.box('foil', [1.36, 0.05, 0.05], put(x, 0.1, z), '#d08b4a')
      frame.box('metal', [0.045, 0.07, 1.9], put(x - s * 0.7, 0.1, 0), 1)
    }
  }
  frame.add('foil', new THREE.CylinderGeometry(0.2, 0.46, 0.5, 30, 1, true), 1, put(0, -0.38, 0))

  // The dish and mast ride on the top deck.
  const curve = Array.from({ length: 10 }, (_, i) => new THREE.Vector2((i / 9) * 0.86, ((i / 9) * 0.86) ** 2 * 0.42))
  const dish = put(0, 1.62, -0.2, -0.5, 0, 0.18)
  top.add('metal', new THREE.CylinderGeometry(0.05, 0.08, 0.7, 14), 1, put(0, 1.18, -0.2))
  top.add('hull', new THREE.LatheGeometry([...curve, ...curve.map((v) => new THREE.Vector2(v.x, v.y - 0.035)).reverse()], 44), 1, dish)
  for (let i = 0; i < 3; i++) top.add('metal', new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(Math.cos(i * 2.1) * 0.6, 0.16, Math.sin(i * 2.1) * 0.6), new THREE.Vector3(0, 0.62, 0)), 1, 0.013, 5), 1, dish)
  top.add('foil', new THREE.CylinderGeometry(0.05, 0.08, 0.12, 14), 1, dish.clone().multiply(put(0, 0.62, 0)))

  const decks = ([[top, topSigns, 0.98], [store, storeSigns, 1.38], [hold, holdSigns, 0.95], [frame, frameSigns, 0.98]] as const).map(([kit, signs, tall]) => {
    const group = kit.build(materials)
    occlude(renderer, group, 0.7, 32)
    group.add(...signs)
    root.add(group)
    return { group, tall, out: 0 }
  })
  const wheel = wheelKit.build(materials)
  wheel.position.set(0.72, 0.36, 0.1)
  decks[2].group.add(wheel)
  // Guide rods between the decks while they are apart
  const rods = [-1, 1].flatMap((x) => [-1, 1].map((z) => {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 8), base.wire)
    rod.position.set(x * (W / 2 - 0.16), 0, z * (DEPTH / 2 - 0.16))
    root.add(rod)
    return rod
  }))
  root.traverse((o) => o instanceof THREE.Mesh && o.name === 'glass' && (o.castShadow = false))

  let pulled = -1
  const at = new THREE.Vector3()
  return {
    root,
    /** Which deck is pulled out toward the viewer, or -1. */
    set pulled(i: number) { pulled = i },
    /** Where the words about deck `i` should point, in scene coordinates. */
    edge: (i: number) => decks[i].group.localToWorld(at.set(W / 2 - 0.1, 0.1, DEPTH / 2)),
    update(open: number, time: number, dt: number) {
      root.rotation.set(0.02, -0.3 + Math.sin(time * 0.21) * 0.1 + (1 - ease(open)) * 1.1, Math.sin(time * 0.17) * 0.015)
      // Closed, each deck sits on the one below; open, they stand evenly apart.
      let shut = -2.0
      const levels = decks.map(() => 0)
      for (let i = decks.length - 1; i >= 0; i--) {
        const k = THREE.MathUtils.smootherstep(open, 0.08 + (3 - i) * 0.09, 0.7 + (3 - i) * 0.09)
        levels[i] = THREE.MathUtils.lerp(shut, (1.5 - i) * STEP - 0.55, k)
        shut += decks[i].tall
      }
      decks.forEach((d, i) => {
        d.out = near(d.out, pulled === i ? 1 : 0, 6, dt)
        d.group.position.set(-d.out * 0.25, levels[i] + Math.sin(time * 0.8 + i * 1.3) * 0.04 * open, d.out * 1.5)
        d.group.rotation.set(d.out * 0.28, d.out * 0.34, 0)
      })
      wheel.rotation.y = time * 0.9
      const low = levels[3], high = levels[0]
      for (const r of rods) {
        r.scale.y = Math.max(0.01, high - low)
        r.position.y = (high + low) / 2
        r.visible = open > 0.05
      }
    },
  }
}
