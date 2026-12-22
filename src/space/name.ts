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
      lift: 0,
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

  /** `pointer` is where the mouse is, if it is on the name. */
  function update(together: number, dt: number, camera: THREE.Camera, pointer: THREE.Vector2 | null) {
    group.visible = together > 0.004
    if (!group.visible) return
    if (pointer) ray.setFromCamera(pointer, camera)
    const touching = pointer && together > 0.98 && ray.ray.intersectPlane(plane, at)
    for (const l of letters) {
      // The letter under the pointer grows from the line it stands on, the ones beside it a little.
      const near = touching ? Math.max(0, 1 - (Math.hypot(l.home.x - at.x, (l.home.y - at.y) * 0.6) / (size * 0.95)) ** 2) : 0
      l.lift += (near - l.lift) * (1 - Math.exp(-16 * dt))
      const t = THREE.MathUtils.clamp((1 - together - l.late * 0.5) / (1 - 0.175), 0, 1)
      const gone = t * t * (3 - 2 * t)
      l.mesh.position.copy(l.home).addScaledVector(l.away, gone)
      const grown = l.lift * 0.1
      l.mesh.position.y += (outlines.cap / 2) * grown * size
      l.mesh.position.z += l.lift * 0.08 * size
      l.mesh.rotation.set(l.tumble.x * gone, l.tumble.y * gone, l.tumble.z * gone)
      l.mesh.scale.setScalar(size * (1 + grown))
      l.mesh.visible = gone < 0.995
    }
  }
  return { group, layout, update, material }
}
