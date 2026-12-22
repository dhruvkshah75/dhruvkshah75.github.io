import * as THREE from 'three'
import { SANS } from './gear/gear.ts'
import { Kit, put } from './kit.ts'
import { seeded } from '../random.ts'
import type { StationMaterials } from './station.ts'

/**
 * Hundreds of small satellites that find their own places and write a line together: `return 0;`, the last
 * line of a program that ran without a problem.
 */
export function createSwarm(materials: StationMaterials, count: number) {
  const random = seeded(64)
  const kit = new Kit()
  kit.box('radiator', [0.13, 0.13, 0.14], put(0, 0, 0), 1.5)
  kit.box('copper', [0.132, 0.035, 0.142], put(0, -0.03, 0), 1.1)
  for (const s of [-1, 1]) kit.box('radiator', [0.13, 0.016, 0.12], put(s * 0.135, 0, 0, 1.1), 1.35)
  const group = new THREE.Group()
  const parts = kit.build(materials, false).children.map((o) => {
    const mesh = new THREE.InstancedMesh((o as THREE.Mesh).geometry, (o as THREE.Mesh).material, count)
    mesh.frustumCulled = false
    group.add(mesh)
    return mesh
  })

  // Places along the letters, spread evenly
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  c.canvas.width = 900
  c.canvas.height = 220
  c.font = `560 170px ${SANS}`
  c.letterSpacing = '13px'
  c.textBaseline = 'middle'
  c.fillText('return', 30, 112)
  // The font's zero has a bar through it, which reads as an eight at this grain.
  c.lineWidth = 27
  c.beginPath()
  c.ellipse(755, 106, 43, 54, 0, 0, 7)
  c.stroke()
  c.fillText(';', 826, 112)
  const px = c.getImageData(0, 0, 900, 220).data, filled: [number, number][] = []
  for (let y = 0; y < 220; y += 2) for (let x = 0; x < 900; x += 2) if (px[(y * 900 + x) * 4 + 3] > 140) filled.push([x, y])
  const seats: [number, number][] = []
  let space = Math.sqrt((filled.length * 4) / count) * 1.02
  for (let i = filled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[filled[i], filled[j]] = [filled[j], filled[i]]
  }
  while (seats.length < count) {
    for (const [x, y] of filled) {
      if (seats.length >= count) break
      if (seats.every(([a, b]) => (a - x) ** 2 + (b - y) ** 2 >= space * space)) seats.push([x, y])
    }
    space *= 0.86
  }
  const all = seats.map(([x, y]) => ({
    home: new THREE.Vector3((x - 450) / 47, (110 - y) / 47, (random() - 0.5) * 0.35),
    at: new THREE.Vector3((random() - 0.5) * 60, (random() - 0.5) * 30, -20 - random() * 60),
    v: new THREE.Vector3(), late: random(), spin: random() * 7, roam: [random() * 7, 6 + random() * 12, random() * 5 - 1] as const,
  }))
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), want = new THREE.Vector3(), push = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1)
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3(), old = new THREE.Vector3()

  return {
    group,
    /** `formed` 0 to 1, `width` how much of the text's natural size fits. */
    update(formed: number, width: number, time: number, dt: number, camera: THREE.Camera, pointer: THREE.Vector2 | null) {
      group.visible = formed > 0.001
      if (!group.visible) return
      const h = Math.min(dt, 1 / 30)
      if (pointer) ray.setFromCamera(pointer, camera)
      const near = pointer && ray.ray.intersectPlane(plane, hit), speed = Math.min(hit.distanceTo(old) / Math.max(dt, 0.008), 30)
      old.copy(hit)
      all.forEach((s, i) => {
        // Until it is called, each one just circles.
        const [a, r, y] = s.roam, t = a + time * 0.12 + formed * 0.6
        const mine = THREE.MathUtils.smoothstep(formed, s.late * 0.5, s.late * 0.5 + 0.35)
        want.set(Math.cos(t) * r * 1.8, y * 1.6 + Math.sin(t * 1.3) * 2, Math.sin(t) * r - 6).lerp(push.copy(s.home).multiplyScalar(width).setY(s.home.y * width + 2.6), mine)
        want.y += Math.sin(time * 0.9 + s.home.x * 0.7) * 0.05
        s.v.addScaledVector(push.copy(want).sub(s.at), h * (6 + mine * 16)).multiplyScalar(Math.exp(-(2.4 + mine * 2.4) * h))
        if (near) {
          push.copy(s.at).sub(hit).setZ(0)
          const d = push.length(), reach = 1.7
          if (d < reach) s.v.addScaledVector(push.normalize().setZ(0.7 * ((i % 3) - 1)), (1 - d / reach) ** 2 * h * (34 + speed * 9))
        }
        s.at.addScaledVector(s.v, h)
        const loose = Math.min(s.v.length() * 0.35 + (1 - mine), 1)
        q.setFromEuler(e.set(0.25 + Math.sin(time * 0.7 + s.spin) * (0.12 + loose), Math.sin(time * 0.5 + s.spin * 2) * (0.25 + loose * 2), s.v.x * -0.09))
        m.compose(s.at, q, one.setScalar(0.98 * Math.sqrt(width)))
        for (const p of parts) p.setMatrixAt(i, m)
      })
      for (const p of parts) p.instanceMatrix.needsUpdate = true
    },
  }
}
