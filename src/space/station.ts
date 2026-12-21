import * as THREE from 'three'
import { seeded } from '../random.ts'
import { Kit, bar, onRing, pipe, sweep, type Materials } from './kit.ts'
import { foilNormal, hullTextures, solarTexture } from './textures.ts'

export const RING_R = 12
export const MODULES = 6
const deg = Math.PI / 180
/** Half the angle one module covers. The rest of its 60 degrees is the joint. */
const HALF = 27.4 * deg

export function stationMaterials() {
  const hull = hullTextures()
  const solar = solarTexture()
  solar.repeat.set(3.2, 3.2)
  const lit = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o })
  return {
    hull: lit({ ...hull, metalness: 0.08, roughness: 1, normalScale: new THREE.Vector2(0.7, 0.7) }),
    dark: lit({ normalMap: hull.normalMap, roughnessMap: hull.roughnessMap, color: 0x3a3f47, metalness: 0.75, roughness: 0.85 }),
    foil: lit({ normalMap: foilNormal(), color: 0xe0a052, metalness: 1, roughness: 0.34 }),
    solar: lit({ map: solar, metalness: 0.62, roughness: 0.3, side: THREE.DoubleSide }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(2.6, 2.6, 2.6) }),
  } satisfies Materials
}
export type StationMaterials = ReturnType<typeof stationMaterials>

const cylinder = (r0: number, r1: number, h: number, sides = 20) => new THREE.CylinderGeometry(r0, r1, h, sides)

/** One sixth of the ring. Local axes: x along the ring, y up, z away from the hub. */
export function buildModule(materials: Materials, seed: number) {
  const random = seeded(seed)
  const kit = new Kit()
  const ring = (a: number, r: number, y: number, rx = 0, ry = 0, rz = 0) => onRing(RING_R, a, r, y, rx, ry, rz)
  const arc = (outline: number[][], a0: number, a1: number, steps = 3) => sweep(outline, a0, a1, steps, RING_R)
  const tone = () => (random() < 0.09 ? 0.3 : random() < 0.2 ? 0.66 : 0.88 + random() * 0.12)

  // Pressure hull, seen only in the gaps between plates.
  kit.add('dark', arc(bar(11.4, 12.6, -0.46, 0.46, 0.1), -HALF, HALF, 24), 0.55)

  const sections = 10, step = (HALF * 2) / sections, gap = 0.0021
  for (let k = 0; k < sections; k++) {
    const a0 = -HALF + k * step + gap, a1 = a0 + step - gap * 2, mid = (a0 + a1) / 2
    const plate = (r0: number, r1: number, y0: number, y1: number, cut = 0.018) => {
      const material = random() < 0.035 ? 'foil' : 'hull'
      if (random() < 0.4) {
        kit.add(material, arc(bar(r0, r1, y0, y1, cut), a0, mid - gap * 0.7, 2), tone())
        kit.add(material, arc(bar(r0, r1, y0, y1, cut), mid + gap * 0.7, a1, 2), tone())
      } else kit.add(material, arc(bar(r0, r1, y0, y1, cut), a0, a1), tone())
    }
    const lift = () => random() * 0.05
    // Outside
    const strip = k % 4 === 1
    if (strip) {
      plate(12.6, 12.7 + lift(), -0.42, 0.02)
      plate(12.6, 12.7 + lift(), 0.25, 0.42)
    } else if (random() < 0.45) plate(12.6, 12.7 + lift(), -0.42, 0.42)
    else {
      plate(12.6, 12.7 + lift(), -0.42, -0.02)
      plate(12.6, 12.7 + lift(), 0.02, 0.42)
    }
    // Top and bottom
    for (const s of [1, -1]) {
      const [y0, y1] = s > 0 ? [0.46, 0.55 + lift()] : [-0.55 - lift(), -0.46]
      if (random() < 0.4) plate(11.5, 12.5, y0, y1)
      else {
        plate(11.5, 11.98, y0, y1)
        plate(12.02, 12.5, y0, y1)
      }
    }
    // Inside: two bands of plate with a deck of windows between them.
    plate(11.29 - lift() * 0.5, 11.4, 0.13, 0.42)
    plate(11.29 - lift() * 0.5, 11.4, -0.42, -0.13)
    const windows = (r: number, y: number, n: number, h: number) => {
      for (let i = 0; i < n; i++) {
        if (random() < 0.24) continue
        const warm = random()
        const c = warm < 0.8 ? new THREE.Color(1, 0.7 + random() * 0.12, 0.4 + random() * 0.16) : new THREE.Color(0.72, 0.87, 1)
        c.multiplyScalar(0.35 + random() * 0.75)
        kit.add('glow', new THREE.BoxGeometry(0.075, h, 0.02), `#${c.getHexString()}`, ring(a0 + ((i + 0.5) / n) * (a1 - a0), r, y))
      }
    }
    windows(11.395, 0.055, 9, 0.052)
    windows(11.395, -0.055, 9, 0.052)
    if (strip) windows(12.605, 0.135, 10, 0.075)
  }

  // Frames
  for (const k of [0, 3, 5, 7, 10]) {
    const a = -HALF + k * step
    kit.add('hull', arc(bar(11.2, 12.8, -0.62, 0.62, 0.16), a - 0.0052, a + 0.0052, 1), 0.72)
    kit.add('dark', arc(bar(11.16, 12.85, -0.2, 0.2, 0.03), a - 0.009, a + 0.009, 1), 1)
  }

  // Service runs along the outside
  for (const [r, y, t] of [[12.77, -0.27, 0.03], [12.79, -0.35, 0.036], [12.75, 0.36, 0.022]]) kit.add('dark', arc(pipe(r, y, t), -HALF * 0.97, HALF * 0.97, 22), 1.6)
  for (let i = 0; i < 26; i++) kit.box('hull', [0.05, 0.2, 0.09], ring((i / 25 - 0.5) * HALF * 1.9, 12.77, -0.31), 0.6)

  // Boxes, tanks and hatches, kept off the middle bay where each module carries its own gear.
  for (let i = 0; i < 54; i++) {
    const a = (random() < 0.5 ? -1 : 1) * (7 + random() * 18.5) * deg
    const top = random() < 0.6
    const w = 0.06 + random() ** 2 * 0.42, d = 0.06 + random() ** 2 * 0.3, h = 0.03 + random() ** 2 * 0.16
    const m = top ? ring(a, 11.62 + random() * 0.76, 0.57 + h / 2) : ring(a, 12.72 + h / 2, -0.16 + random() * 0.5)
    kit.box(random() < 0.3 ? 'dark' : 'hull', top ? [w, h, d] : [w, d, h], m, 0.5 + random() * 0.5)
  }
  for (const a of [-19, -16.8, 12.4]) {
    kit.add('hull', cylinder(0.13, 0.13, 0.5), 0.95, ring(a * deg, 12.86, 0.06, 0, 0, Math.PI / 2))
    for (const s of [-1, 1]) kit.add('hull', new THREE.SphereGeometry(0.13, 14, 8), 0.95, ring(a * deg + (s * 0.25) / 12.86, 12.86, 0.06))
  }
  for (const a of [-11, 20.5]) {
    kit.add('dark', cylinder(0.2, 0.22, 0.06, 24), 1.2, ring(a * deg, 12, 0.59))
    kit.add('hull', cylinder(0.15, 0.15, 0.1, 24), 0.8, ring(a * deg, 12, 0.6))
  }
  // Whip aerials and a small fixed dish
  for (const [a, h] of [[-22, 0.7], [17, 0.45], [23, 0.9]]) kit.box('dark', [0.014, h, 0.014], ring(a * deg, 12.3, 0.56 + h / 2), 2)
  kit.add('hull', new THREE.SphereGeometry(0.22, 20, 8, 0, 7, 0, 1.1), 0.95, ring(15 * deg, 12.4, 0.62, 2.4, 0.4))

  // Docking collars at both ends
  for (const s of [-1, 1]) {
    const at = (extra: number, r = RING_R, y = 0, rx = 0) => ring(s * (HALF + extra / RING_R), r, y, rx, 0, Math.PI / 2)
    kit.add('hull', cylinder(0.54, 0.54, 0.12, 32), 0.62, at(0.05))
    kit.add('dark', cylinder(0.44, 0.44, 0.34, 32), 0.9, at(0.2))
    kit.add('foil', new THREE.TorusGeometry(0.42, 0.028, 8, 32).rotateX(Math.PI / 2), 0.9, at(0.36))
    kit.add('hull', cylinder(0.4, 0.4, 0.05, 32), 0.85, at(0.36))
    for (let i = 0; i < 4; i++) {
      const t = (i / 4) * Math.PI * 2 + Math.PI / 4
      kit.box('hull', [0.2, 0.16, 0.16], ring(s * (HALF + 0.13 / RING_R), RING_R + Math.cos(t) * 0.62, Math.sin(t) * 0.48), 0.9)
    }
  }

  // A skirt of solar blankets, sloping down like an umbrella
  const blankets = 4, slope = Math.tan(13 * deg)
  for (let i = 0; i < blankets; i++) {
    const a0 = -HALF * 0.93 + (i / blankets) * HALF * 1.86 + 0.006, a1 = a0 + (HALF * 1.86) / blankets - 0.012
    const r0 = 13.05, r1 = 15.25, y = -0.12, tilt = slope + (random() - 0.5) * 0.05
    const drop = (r1 - r0) * tilt
    kit.add('solar', arc([[r0, y], [r1, y - drop], [r1, y - drop - 0.012], [r0, y - 0.012]], a0, a1, 5), 0.9 + random() * 0.2)
    kit.add('hull', arc(bar(r1, r1 + 0.05, y - drop - 0.035, y - drop + 0.025), a0, a1, 5), 0.8)
    kit.add('hull', arc(bar(r0 - 0.05, r0, y - 0.05, y + 0.03), a0, a1, 5), 0.7)
    for (const a of [a0, a1]) kit.box('hull', [0.03, 0.035, 2.3], ring(a, (r0 + r1) / 2, y - drop / 2, Math.atan(tilt)), 0.8)
    for (const s of [0.25, 0.75]) kit.box('dark', [0.05, 0.05, 0.42], ring(a0 + (a1 - a0) * s, 12.88, -0.12), 1.4)
  }
  return kit.build(materials)
}

export function createStation(materials: StationMaterials) {
  const group = new THREE.Group()
  // Two hulls, used in turn: enough variety, half the geometry.
  const hulls = [buildModule(materials, 21), buildModule(materials, 58)]
  const modules = Array.from({ length: MODULES }, (_, i) => {
    const angle = (i / MODULES) * Math.PI * 2
    const root = new THREE.Group()
    root.add(hulls[i % 2].clone())
    root.rotation.y = angle
    root.position.set(Math.sin(angle) * RING_R, 0, Math.cos(angle) * RING_R)
    group.add(root)
    return { root, angle }
  })
  return { group, modules }
}
