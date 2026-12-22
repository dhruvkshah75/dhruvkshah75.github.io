import * as THREE from 'three'
import { seeded } from '../random.ts'
// Outlines of "Dhruv Shah" set in Hubot Sans (width 125, weight 800), kerned, in ems.
import outlines from './name.json' with { type: 'json' }

type Glyph = { x: number; w: number; d: (string | number)[][] }
const glyphs = outlines.glyphs as Glyph[]

function letter({ d, w }: Glyph) {
  const path = new THREE.ShapePath()
  for (const [type, ...p] of d as [string, ...number[]][]) {
    if (type === 'M') path.moveTo(p[0], p[1])
    else if (type === 'L') path.lineTo(p[0], p[1])
    else if (type === 'Q') path.quadraticCurveTo(p[0], p[1], p[2], p[3])
    else if (type === 'C') path.bezierCurveTo(p[0], p[1], p[2], p[3], p[4], p[5])
  }
  return new THREE.ExtrudeGeometry(path.toShapes(), { depth: 0.15, curveSegments: 8, bevelThickness: 0.014, bevelSize: 0.01, bevelSegments: 2 }).translate(-w / 2, -outlines.cap / 2, -0.075)
}

/** The name as nine solid letters floating in the middle of the ring. */
export function nameLetters() {
  const random = seeded(4)
  const group = new THREE.Group()
  const material = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.42, metalness: 0.05, emissive: 0xe4edf8, emissiveIntensity: 0.36 })
  const letters = glyphs.map((g, i) => {
    const mesh = new THREE.Mesh(letter(g), material)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    const a = random() * Math.PI * 2
    return {
      mesh,
      home: new THREE.Vector3(),
      off: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      rot: new THREE.Vector3(),
      spin: new THREE.Vector3(),
      // Where it goes when the name scatters: outward and past the camera, tumbling.
      away: new THREE.Vector3(Math.cos(a) * 9 + (i - 4) * 3.4, Math.sin(a) * 7 + 3, 16 + random() * 20),
      tumble: new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(7),
      late: random() * 0.35,
    }
  })
  let size = 1

  /** One line, or first name above last name on tall screens. */
  function layout(lines: 1 | 2, em: number) {
    size = em
    const rows = lines === 1 ? [letters] : [letters.slice(0, 5), letters.slice(5)]
    rows.forEach((row, r) => {
      const first = glyphs[letters.indexOf(row[0])], last = glyphs[letters.indexOf(row.at(-1)!)]
      const middle = (first.x + last.x + last.w) / 2
      row.forEach((l) => {
        const g = glyphs[letters.indexOf(l)]
        l.home.set(g.x + g.w / 2 - middle, lines === 1 ? 0 : 0.46 - r * 0.92, 0).multiplyScalar(em)
      })
    })
  }

  const ray = new THREE.Raycaster()
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)
  const at = new THREE.Vector3()
  const push = new THREE.Vector3()
  const old = new THREE.Vector3()

  function update(together: number, time: number, dt: number, camera: THREE.Camera, pointer: THREE.Vector2 | null) {
    group.visible = together > 0.004
    if (!group.visible) return
    if (pointer) ray.setFromCamera(pointer, camera)
    const touching = pointer && together > 0.98 && ray.ray.intersectPlane(plane, at)
    const speed = Math.min(at.distanceTo(old) / Math.max(dt, 0.008), 40)
    old.copy(at)
    const h = Math.min(dt, 1 / 30)
    letters.forEach((l, i) => {
      // Weightless letters: the pointer shoves them, a spring brings them home.
      if (touching) {
        push.copy(l.home).add(l.off).sub(at).setZ(0)
        const d = push.length(), reach = size * 0.85
        if (d < reach) {
          const f = (1 - d / reach) ** 2 * (6 + speed * 1.6)
          push.normalize().multiplyScalar(f)
          l.vel.x += push.x * h * 5
          l.vel.y += push.y * h * 5
          l.vel.z -= f * h * 9
          l.spin.x += -push.y * h * 5
          l.spin.y += push.x * h * 7
          l.spin.z += (i % 2 ? 1 : -1) * f * h * 0.8
        }
      }
      l.vel.addScaledVector(l.off, -26 * h).multiplyScalar(Math.exp(-3.1 * h))
      l.spin.addScaledVector(l.rot, -22 * h).multiplyScalar(Math.exp(-2.6 * h))
      l.off.addScaledVector(l.vel, h)
      l.rot.addScaledVector(l.spin, h)

      const t = THREE.MathUtils.clamp((1 - together - l.late * 0.5) / (1 - 0.175), 0, 1)
      const gone = t * t * (3 - 2 * t)
      l.mesh.position.copy(l.home).add(l.off).addScaledVector(l.away, gone)
      l.mesh.position.y += Math.sin(time * 0.7 + i * 0.9) * 0.02 * size
      l.mesh.rotation.set(l.rot.x + l.tumble.x * gone, l.rot.y + l.tumble.y * gone + Math.sin(time * 0.4 + i) * 0.02, l.rot.z + l.tumble.z * gone)
      l.mesh.scale.setScalar(size)
      l.mesh.visible = gone < 0.995
    })
  }
  return { group, layout, update, material }
}
