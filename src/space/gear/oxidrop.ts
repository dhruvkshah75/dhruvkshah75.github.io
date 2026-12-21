import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Kit, put } from '../kit.ts'
import { ease, glow, onHull, span, type BuildGear } from './gear.ts'

const COLS = 4, ROWS = 7, N = COLS * ROWS
const LOOP = 8.5

/** A file leaves the deck in pieces, crosses on the dish's beam, and lands on the phone. */
export const oxidrop: BuildGear = (materials) => {
  const root = new THREE.Group()
  const base = onHull(-14)
  const phoneAt = new THREE.Vector3(3.7, 4.5, 0.5)
  const dishAt = new THREE.Vector3(base.x, 2.35, base.z)

  const kit = new Kit()
  kit.add('hull', new THREE.CylinderGeometry(0.95, 1.05, 0.16, 48), 0.8, put(base.x, 0.68, base.z))
  kit.add('dark', new THREE.CylinderGeometry(0.42, 0.55, 0.7, 32), 1.2, put(base.x, 1.05, base.z))
  kit.add('hull', new THREE.CylinderGeometry(0.34, 0.34, 0.66, 32), 0.75, put(base.x, 1.55, base.z))
  const tray = onHull(6, 0.7)
  kit.box('hull', [2.1, 0.14, 1.35], put(tray.x, tray.y - 0.06, tray.z, 0, 0.1), 0.72)
  kit.box('dark', [1.86, 0.1, 1.1], put(tray.x, tray.y, tray.z, 0, 0.1), 0.6)
  for (const s of [-1, 1]) kit.box('hull', [0.09, 0.36, 1.35], put(tray.x + s * 1.05, tray.y + 0.05, tray.z - s * 0.1, 0, 0.1), 0.9)
  root.add(kit.build(materials))

  // Dish: a paraboloid with ribs behind it and a feed horn on three legs. Opens along +y.
  const f = 0.95, R = 1.75
  const curve = (r: number) => (r * r) / (4 * f)
  const front = Array.from({ length: 20 }, (_, i) => new THREE.Vector2((i / 19) * R, curve((i / 19) * R)))
  const shell = [...front, new THREE.Vector2(R + 0.03, curve(R) - 0.02), ...front.map((v) => new THREE.Vector2(v.x, v.y - 0.06)).reverse()]
  const dish = new Kit()
  dish.add('hull', new THREE.LatheGeometry(shell, 64), 0.95)
  dish.add('foil', new THREE.TorusGeometry(R, 0.03, 8, 72).rotateX(Math.PI / 2), 0.9, put(0, curve(R), 0))
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    const rib = new THREE.Shape([new THREE.Vector2(0.1, -0.34), ...front.filter((_, k) => k > 1).map((v) => new THREE.Vector2(v.x, v.y - 0.05))])
    dish.add('dark', new THREE.ExtrudeGeometry(rib, { depth: 0.03, bevelEnabled: false }).translate(0, 0, -0.015).rotateY(a), 1.3)
  }
  dish.add('dark', new THREE.CylinderGeometry(0.3, 0.2, 0.34, 24), 1.2, put(0, -0.25, 0))
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2, foot = new THREE.Vector3(Math.cos(a) * R * 0.72, curve(R * 0.72), Math.sin(a) * R * 0.72), tip = new THREE.Vector3(0, f + 0.32, 0)
    const leg = new THREE.TubeGeometry(new THREE.LineCurve3(foot, tip), 1, 0.018, 6)
    dish.add('hull', leg, 0.7)
  }
  dish.add('foil', new THREE.CylinderGeometry(0.09, 0.15, 0.3, 24), 0.95, put(0, f + 0.24, 0))
  dish.add('dark', new THREE.CylinderGeometry(0.16, 0.16, 0.05, 24), 1.2, put(0, f + 0.41, 0))
  const head = dish.build(materials)
  head.position.copy(dishAt)
  const aim = phoneAt.clone().sub(dishAt).normalize()
  const aimed = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), aim)
  root.add(head)

  // The phone, with little wings so it can keep station
  const phone = new Kit()
  phone.add('dark', new RoundedBoxGeometry(1.24, 2.3, 0.14, 4, 0.07), 0.8)
  phone.add('hull', new RoundedBoxGeometry(1.29, 2.35, 0.08, 4, 0.04), 0.7)
  phone.box('hull', [2.9, 0.05, 0.05], put(0, 0, -0.08), 0.8)
  for (const s of [-1, 1]) {
    phone.box('solar', [0.95, 1.25, 0.025], put(s * 1.36, 0, -0.08), 1.2)
    for (const y of [-0.64, 0.64]) phone.box('hull', [1, 0.035, 0.045], put(s * 1.36, y, -0.08), 0.8)
  }
  const handset = phone.build(materials)
  handset.position.copy(phoneAt)
  root.add(handset)
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.12), glow('#0b1420', 1))
  glass.position.z = 0.074
  const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.05).translate(0.46, 0, 0), glow('#9fd4ff', 1.1))
  bar.position.set(-0.46, -0.93, 0.078)
  handset.add(glass, bar)

  // Wavefronts running up the beam
  const waves = Array.from({ length: 6 }, () => {
    const w = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 72), glow('#86c5ff', 1, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
    w.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), aim)
    root.add(w)
    return w
  })

  const bits = new THREE.InstancedMesh(new RoundedBoxGeometry(0.2, 0.2, 0.2, 1, 0.03), new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.2 }), N)
  bits.castShadow = true
  bits.frustumCulled = false
  root.add(bits)
  const palettes = [['#ffb46b', '#ff8f5a', '#ffd9a6'], ['#8fc7ff', '#5f9bff', '#cfe6ff'], ['#9be3c0', '#58c39a', '#d9f7e8']].map((p) => p.map((c) => new THREE.Color(c)))
  let clock = 0, file = 0
  const from = new THREE.Vector3(), to = new THREE.Vector3(), feed = new THREE.Vector3(), pos = new THREE.Vector3(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), flat = new THREE.Quaternion(), s = new THREE.Vector3(), spin = new THREE.Vector3(1, 0.7, 0.3).normalize()

  return {
    root,
    anchors: [new THREE.Vector3(dishAt.x + 0.5, dishAt.y + 1.4, dishAt.z), phoneAt.clone().add(new THREE.Vector3(-0.6, 0.9, 0))],
    act() {
      if (clock > 5) {
        clock = 0
        file++
      } else clock = Math.max(clock, 1.1)
    },
    update(time, dt) {
      clock += dt
      if (clock > LOOP) {
        clock = 0
        file++
      }
      head.quaternion.copy(aimed)
      head.rotateX(Math.sin(time * 0.5) * 0.03)
      handset.position.y = phoneAt.y + Math.sin(time * 0.6) * 0.08
      handset.rotation.set(-0.05 + Math.sin(time * 0.43) * 0.05, -0.32 + Math.sin(time * 0.37) * 0.07, Math.sin(time * 0.5) * 0.04)
      handset.updateMatrix()
      feed.set(0, f + 0.3, 0).applyQuaternion(head.quaternion).add(head.position)
      const colors = palettes[file % palettes.length]
      let landed = 0
      for (let i = 0; i < N; i++) {
        const col = i % COLS, row = Math.floor(i / COLS)
        const leave = 1.1 + i * 0.095
        const appear = span(clock, 0.1 + (i % 7) * 0.05, 0.55 + (i % 7) * 0.05), rise = span(clock, leave, leave + 0.75), cross = ease((clock - leave - 0.75) / 1.05)
        if (cross >= 1) landed++
        const fade = span(clock, 7.6, 8.3)
        // Stacked on the tray, seven wide
        from.set(tray.x + ((i % 7) - 3) * 0.245, tray.y + 0.16 + Math.floor(i / 14) * 0.23, tray.z + (Math.floor(i / 7) % 2 ? 0.2 : -0.2))
        to.set((col - (COLS - 1) / 2) * 0.24, 0.84 - row * 0.262, 0.13).applyMatrix4(handset.matrix)
        pos.copy(from).lerp(feed, rise)
        pos.y += Math.sin(rise * Math.PI) * 0.55
        pos.lerp(to, cross)
        const swirl = Math.sin(cross * Math.PI) * 0.34, turn = i * 0.9 + time * 3
        pos.y += Math.cos(turn) * swirl
        pos.z += Math.sin(turn) * swirl
        flat.identity().slerp(handset.quaternion, cross)
        q.setFromAxisAngle(spin, (rise - cross) * 5 + Math.sin(cross * Math.PI) * 3).multiply(flat)
        const k = appear * (1 - fade)
        s.set(k, k, k * (1 - cross * 0.75)).max(new THREE.Vector3(0.001, 0.001, 0.001))
        bits.setMatrixAt(i, m.compose(pos, q, s))
        bits.setColorAt(i, colors[(i * 7) % 3])
      }
      bits.instanceMatrix.needsUpdate = true
      bits.instanceColor!.needsUpdate = true
      const sending = span(clock, 1.5, 2) * (1 - span(clock, 5.4, 6))
      bar.scale.x = Math.max(0.001, (landed / N) * (1 - span(clock, 7.6, 8.3)))
      waves.forEach((w, i) => {
        const t = (time * 0.42 + i / waves.length) % 1
        w.position.lerpVectors(feed, phoneAt, t)
        w.scale.setScalar(0.16 + t * 0.62)
        w.material.opacity = Math.sin(t * Math.PI) * (0.16 + sending * 0.5)
      })
    },
  }
}
