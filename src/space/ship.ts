import * as THREE from 'three'
import { SANS, display } from './gear/gear.ts'
import { Kit, flatUV, put } from './kit.ts'
import { occlude } from './occlude.ts'
import type { StationMaterials } from './station.ts'

/** A visiting spacecraft, nose down with its docking ring at y = 0 and its trunk above. About 3.6 tall. */
export function createShip(renderer: THREE.WebGLRenderer, base: StationMaterials, name: string, color: string, upsideDown = false) {
  const materials = { ...base, paint: base.paint.clone(), led: base.led.clone() }
  materials.paint.color.set(color)
  const kit = new Kit()
  const lathe = (points: number[][]) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 56)
  // Docking ring with three guide petals
  kit.add('metal', new THREE.TorusGeometry(0.42, 0.045, 12, 48).rotateX(Math.PI / 2), 1, put(0, 0.06, 0))
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5
    kit.add('metal', flatUV(new THREE.BoxGeometry(0.26, 0.2, 0.03).toNonIndexed()), 1, new THREE.Matrix4().makeRotationY(a).multiply(put(0, -0.05, 0.36, -0.42)))
  }
  kit.add('dark', lathe([[0.4, 0.06], [0.46, 0.12], [0.46, 0.3], [0.54, 0.34]]), 1.1)
  // Capsule
  kit.add('hull', lathe([[0.54, 0.34], [0.6, 0.38], [0.76, 0.78], [0.9, 1.2], [0.985, 1.55], [1.0, 1.66]]), 1.04)
  kit.add('paint', lathe([[0.948, 1.36], [0.972, 1.36], [0.99, 1.46], [0.966, 1.46]]), 1)
  kit.add('dark', lathe([[1.0, 1.66], [1.03, 1.68], [1.03, 1.78], [0.98, 1.8]]), 1)
  const on = (deg: number, y: number, out: number) => {
    // On the slope of the cone
    const r = THREE.MathUtils.lerp(0.62, 0.985, (y - 0.42) / 1.13) + out
    return new THREE.Matrix4().makeRotationY((deg * Math.PI) / 180).multiply(put(0, y, r, 0.32))
  }
  for (const d of [-38, 38, 142, 218]) {
    kit.add('dark', new THREE.CylinderGeometry(0.16, 0.18, 0.03, 26).scale(1, 1, 1.25).rotateX(Math.PI / 2), 0.7, on(d, 0.98, 0.005))
    kit.add('glass', new THREE.CylinderGeometry(0.125, 0.125, 0.02, 26).scale(1, 1, 1.25).rotateX(Math.PI / 2), 1, on(d, 0.98, 0.025))
  }
  kit.add('metal', flatUV(new THREE.BoxGeometry(0.5, 0.62, 0.03).toNonIndexed()), 1, on(0, 0.96, 0.0))
  kit.add('dark', new THREE.CylinderGeometry(0.1, 0.1, 0.03, 24).rotateX(Math.PI / 2), 1, on(0, 1.06, 0.02))
  // Thruster pods, four round the shoulder
  for (const d of [68, 112, 248, 292]) {
    kit.add('dark', new THREE.SphereGeometry(0.2, 20, 12).scale(0.75, 1.5, 0.34), 0.9, on(d, 1.12, 0))
    for (const y of [0.98, 1.24]) kit.add('metal', new THREE.CylinderGeometry(0.05, 0.05, 0.05, 14).rotateX(Math.PI / 2), 0.5, on(d, y, 0.06))
  }
  // Trunk: bright skin toward us, solar cells round the back, four fins
  const wall = (from: number, sweep: number, r: number) => new THREE.CylinderGeometry(r, r, 1.6, 40, 1, true, from, sweep)
  const front = upsideDown ? Math.PI : 0
  kit.add('hull', wall(front - 1.25, 2.5, 0.985), 1, put(0, 2.6, 0))
  kit.add('solar', wall(front + 1.25, Math.PI * 2 - 2.5, 0.985), 1, put(0, 2.6, 0))
  kit.add('dark', new THREE.CylinderGeometry(0.955, 0.955, 1.6, 40, 1, true).scale(-1, 1, 1), 0.6, put(0, 2.6, 0))
  kit.add('dark', new THREE.CircleGeometry(0.96, 40).rotateX(-Math.PI / 2), 0.7, put(0, 2.3, 0))
  for (const y of [1.84, 3.38]) kit.add('metal', new THREE.TorusGeometry(0.985, 0.03, 8, 56).rotateX(Math.PI / 2), 1, put(0, y, 0))
  kit.add('paint', wall(front - 1.25, 2.5, 0.992).scale(1, 0.05, 1), 1, put(0, 3.18, 0))
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2
    const fin = new THREE.Shape([[0.98, 1.95], [1.42, 2.75], [1.42, 3.36], [0.98, 3.36]].map(([x, y]) => new THREE.Vector2(x, y)))
    kit.add('hull', flatUV(new THREE.ExtrudeGeometry(fin, { depth: 0.05, bevelEnabled: false }).translate(0, 0, -0.025)), 1, new THREE.Matrix4().makeRotationY(a))
    kit.add('paint', flatUV(new THREE.BoxGeometry(0.03, 0.62, 0.06).toNonIndexed()), 1, new THREE.Matrix4().makeRotationY(a).multiply(put(1.42, 3.05, 0)))
  }
  const root = kit.build(materials)
  occlude(renderer, root, 0.6, 32)
  root.traverse((o) => o instanceof THREE.Mesh && o.name === 'glass' && (o.castShadow = false))

  // Its name, bent round the trunk
  const w = 1.72, h = 0.46, R = 0.994
  const plate = display(w, h, (c) => {
    c.fillStyle = '#1c2430'
    c.font = `750 ${h * 0.62}px ${SANS}`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(name, w / 2, h * 0.52, w)
  }, 220)
  plate.show(name)
  // On a ship that hangs below the ring the name is painted the other way up, so it still reads.
  const g = new THREE.PlaneGeometry(w, h, 24, 1), p = g.attributes.position, s = upsideDown ? -1 : 1
  for (let i = 0; i < p.count; i++) p.setXYZ(i, Math.sin((s * p.getX(i)) / R) * R, s * p.getY(i) + 2.62, s * Math.cos(p.getX(i) / R) * R)
  g.computeVertexNormals()
  root.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: plate.mesh.material.map, transparent: true, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2 })))

  // Puffs from the thrusters, one per side
  const puff = new THREE.ConeGeometry(0.16, 0.9, 14, 1, true).translate(0, -0.45, 0).rotateZ(Math.PI / 2)
  const jets = [0, Math.PI / 2, Math.PI, -Math.PI / 2].map((a) => {
    const jet = new THREE.Mesh(puff, new THREE.MeshBasicMaterial({ color: 0xdcecff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }))
    jet.position.set(Math.cos(a) * 0.98, 1.12, -Math.sin(a) * 0.98)
    jet.rotation.y = a
    root.add(jet)
    return jet
  })
  return {
    root,
    /** Fires the thrusters that would push it toward (x, z). */
    thrust(x: number, z: number) {
      const push = [-x, z, x, -z]
      jets.forEach((j, i) => {
        j.material.opacity = Math.min(Math.max(push[i], 0), 1) * 0.5
        j.visible = j.material.opacity > 0.01
      })
    },
  }
}
