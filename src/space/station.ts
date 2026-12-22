import * as THREE from 'three'
import { seeded } from '../random.ts'
import type { OnPaper, Real } from './draft.ts'
import { SANS, display } from './gear/gear.ts'
import { Kit, bar, onRing, pipe, put, shell, sweep, type Materials } from './kit.ts'
import { LIVERY } from './livery.ts'
import { occlude } from './occlude.ts'
import { blanketTextures, foilNormal, hullTextures, ribNormal, solarTexture } from './textures.ts'

export const RING_R = 12
export const MODULES = 6
/** Top of the deck inside the payload bay, where each module's machine stands. */
export const DECK = 0.5
const deg = Math.PI / 180
/** Half the angle one module covers. The rest of its 60 degrees is the joint. */
const HALF = 27.4
/** Radius of the pressure hull, and half the angle of the bay in its middle. */
const TUBE = 0.74, BAY = 17

export function stationMaterials(renderer: THREE.WebGLRenderer) {
  const plates = hullTextures(), solar = solarTexture()
  solar.repeat.set(3.2, 3.2)
  const ribs = ribNormal()
  ribs.repeat.set(3.2, 3.2)
  const lit = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o })
  const skin = { normalMap: plates.normalMap, roughnessMap: plates.roughnessMap }
  const all = {
    hull: lit({ ...blanketTextures(), color: 0xd9d8d2, roughness: 0.92, metalness: 0, normalScale: new THREE.Vector2(0.85, 0.85) }),
    metal: lit({ map: plates.map, ...skin, color: 0xa9b4c0, metalness: 0.78, roughness: 0.72 }),
    wire: lit({ color: 0xa9b4c0, metalness: 0.78, roughness: 0.5 }),
    copper: lit({ color: 0xb06f3a, metalness: 0.8, roughness: 0.55 }),
    dark: lit({ ...skin, color: 0x2f343c, metalness: 0.7, roughness: 0.85 }),
    foil: lit({ normalMap: foilNormal(renderer), color: 0xe2a24c, metalness: 1, roughness: 0.32 }),
    solar: lit({ map: solar, metalness: 0.45, roughness: 0.28, side: THREE.DoubleSide }),
    radiator: lit({ normalMap: ribs, color: 0xaeb9c4, metalness: 0.15, roughness: 0.5 }),
    paint: lit({ ...skin, color: 0xffffff, metalness: 0.15, roughness: 0.75 }),
    glass: lit({ color: 0x9fc4e8, metalness: 0.2, roughness: 0.06, transparent: true, opacity: 0.28, depthWrite: false }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.9, 1.9, 1.9) }),
    led: new THREE.MeshBasicMaterial({ vertexColors: true }),
  } satisfies Materials
  // How each one is drawn on paper; paint and lights keep their own colour.
  const plan = { hull: '#fffdf8', metal: '#dfe8f4', dark: '#9fb1cf', foil: '#f3cf8d', copper: '#f3cf8d', solar: '#a9c6ee', radiator: '#eaf5f1', glass: '#c5e2f5' }
  const relief: Record<string, number> = { hull: 0.6, metal: 0.62, dark: 0.5, radiator: 0.5, foil: 0.4 }
  for (const [name, color] of Object.entries(plan)) all[name as keyof typeof plan].userData.plan = { color, lines: name === 'solar', relief: relief[name] } satisfies OnPaper
  all.paint.userData.plan = { relief: 0.35 } satisfies OnPaper
  all.wire.userData.plan = { color: '#4a66a0', stroke: true } satisfies OnPaper
  return all
}
export type StationMaterials = ReturnType<typeof stationMaterials>

const cylinder = (r0: number, r1: number, h: number, sides = 20) => new THREE.CylinderGeometry(r0, r1, h, sides)
/** A place on the ring: `a` degrees along the module, `r` from the hub, `y` up. */
const ring = (a: number, r: number, y: number, rx = 0, ry = 0, rz = 0) => onRing(RING_R, a * deg, r, y, rx, ry, rz)
const point = (a: number, r: number, y: number) => new THREE.Vector3().setFromMatrixPosition(ring(a, r, y))
const arc = (outline: Parameters<typeof sweep>[0], a0: number, a1: number, steps = 3, smooth = false) => sweep(outline, a0 * deg, a1 * deg, steps, RING_R, smooth)
/** On the skin of the hull, `p` degrees round it (0 faces out, 90 up), standing `lift` off it. */
const skin = (a: number, p: number, lift: number) => ring(a, RING_R + Math.cos(p * deg) * (TUBE + lift), Math.sin(p * deg) * (TUBE + lift), Math.PI / 2 - p * deg)

/** The part every module shares. Local axes: x along the ring, y up, z away from the hub. */
function buildHull(materials: Materials, seed: number) {
  const random = seeded(seed)
  const kit = new Kit()
  const tone = (low = 0.86) => low + random() * (1 - low)
  const rail = (a0: number, a1: number, p: number) => {
    const r = RING_R + Math.cos(p * deg) * (TUBE + 0.13), y = Math.sin(p * deg) * (TUBE + 0.13)
    kit.add('foil', arc(pipe(r, y, 0.013, 5), a0, a1, 6), '#ffcf70')
    for (let a = a0; a <= a1 + 0.01; a += (a1 - a0) / 3) kit.box('wire', [0.02, 0.13, 0.02], skin(a, p, 0.065), 0.8)
  }

  for (const s of [-1, 1]) {
    const from = (a: number, b: number) => (s > 0 ? [a, b] : [-b, -a]) as [number, number]
    // Docking collar
    const at = (extra: number, r = RING_R, y = 0) => ring(s * (HALF + extra / RING_R / deg), r, y, 0, 0, Math.PI / 2)
    kit.add('metal', cylinder(0.56, 0.56, 0.1, 40), 0.75, at(0.04))
    kit.add('dark', cylinder(0.45, 0.45, 0.48, 40), 0.9, at(0.28))
    kit.add('metal', cylinder(0.468, 0.468, 0.06, 40), 0.9, at(0.24))
    kit.add('foil', new THREE.TorusGeometry(0.43, 0.026, 8, 40).rotateX(Math.PI / 2), 0.9, at(0.515))
    kit.add('metal', cylinder(0.41, 0.41, 0.05, 40), 0.7, at(0.5))
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * Math.PI * 2
      kit.box('dark', [0.14, 0.12, 0.1], ring(s * (HALF + 0.12 / RING_R / deg), RING_R + Math.cos(t) * 0.52, Math.sin(t) * 0.52, -t), 1.7)
    }
    // End cone in bare metal, then a length of quilted hull held by straps
    kit.add('metal', arc((t) => pipe(RING_R, 0, THREE.MathUtils.lerp(TUBE, 0.55, s > 0 ? t : 1 - t), 28), ...from(24.6, HALF), 4, true), 0.92)
    for (let i = 0; i < 10; i++) kit.box('metal', [0.42, 0.03, 0.035], skin(s * 25.9, i * 36, -0.05), 1.2)
    kit.add('hull', arc(pipe(RING_R, 0, TUBE, 32), ...from(18.6, 24.4), 8, true), tone(0.94))
    for (const a of [20.4, 22.5]) kit.add('metal', arc(pipe(RING_R, 0, TUBE + 0.012, 32), ...from(a, a + 0.22), 1, true), 0.7)
    // Frames either side of it
    for (const [a, w, r] of [[17.4, 1.1, 0.1], [24.3, 0.7, 0.07]]) {
      kit.add('metal', arc(pipe(RING_R, 0, TUBE + r, 32), ...from(a, a + w), 2, true), 0.82)
      kit.add('dark', arc(pipe(RING_R, 0, TUBE + r + 0.012, 32), ...from(a + w * 0.38, a + w * 0.62), 1, true), 1.5)
    }
    rail(...from(18.9, 23.9), 58)
    rail(...from(18.9, 23.9), 12)
    // Portholes
    for (const a of [19.5, 21.5, 23.4]) {
      kit.add('metal', cylinder(0.115, 0.13, 0.05, 24), 0.7, skin(s * a, 32, 0.01))
      kit.add('glow', cylinder(0.075, 0.075, 0.01, 24), random() < 0.3 ? '#26323f' : '#caa26c', skin(s * a, 32, 0.036))
    }
    // Attitude thrusters: four small bells on a block
    const pod = skin(s * 24.65, -22, 0.12)
    kit.box('metal', [0.2, 0.16, 0.2], pod, 0.9)
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
      kit.add('dark', new THREE.CylinderGeometry(0.03, 0.062, 0.1, 12, 1, true), 1.8, pod.clone().multiply(put(x * 0.14, 0.03, z * 0.14, -z * 1.3, 0, x * 1.3)))
    // Position lights: red to the left, green to the right
    kit.add('glow', new THREE.SphereGeometry(0.045, 12, 8), s > 0 ? '#2bff8f' : '#ff3b3b', skin(s * 24.65, 40, 0.13))
  }

  // A docking node on the end that meets the next module, with a port on top
  kit.add('hull', new THREE.SphereGeometry(0.6, 36, 22), 1, ring(30, RING_R, 0))
  for (const s of [-1, 1]) {
    kit.add('metal', cylinder(0.46, 0.5, 0.42, 36), 1, ring(30, RING_R, s * 0.62))
    kit.add('dark', cylinder(0.4, 0.4, 0.05, 36), 0.8, ring(30, RING_R, s * 0.835))
    kit.add('foil', new THREE.TorusGeometry(0.42, 0.035, 10, 44).rotateX(Math.PI / 2), 1, ring(30, RING_R, s * 0.84))
    for (let i = 0; i < 8; i++) kit.box('dark', [0.07, 0.12, 0.07], ring(30, RING_R, s * 0.66).multiply(new THREE.Matrix4().makeRotationY((i / 8) * Math.PI * 2)).multiply(put(0, 0, 0.49)), 1.8)
  }
  kit.add('metal', new THREE.TorusGeometry(0.61, 0.02, 8, 44).rotateX(Math.PI / 2), 1, ring(30, RING_R, 0))

  // The payload bay: a trough with a deck in it
  kit.add('metal', arc(shell(RING_R, 0, 142, 398, TUBE, TUBE - 0.07, 22), -BAY, BAY, 20, false), 0.95)
  kit.add('dark', arc(bar(11.42, 12.58, DECK - 0.1, DECK), -BAY, BAY, 16), 1.15)
  for (let a = -BAY + 1; a < BAY; a += 2) kit.box('metal', [0.05, 0.02, 1.06], ring(a, RING_R, DECK + 0.006), 0.5)
  for (const [r, w] of [[12.585, 0.035], [11.415, 0.035]]) kit.add('metal', arc(bar(r - w, r + w, DECK - 0.05, DECK + 0.055, 0.015), -BAY, BAY, 16), 0.95)
  for (const r of [12.5, 11.5]) kit.add('led', arc(bar(r - 0.014, r + 0.014, DECK, DECK + 0.02), -BAY + 0.6, BAY - 0.6, 14), 1)
  // Plates and hatches on the outside of the trough, either side of the name
  for (let i = 0; i < 22; i++) {
    const a = -BAY + 0.5 + random() * (BAY * 2 - 3.4), p = random() < 0.5 ? -24 - random() * 60 : 188 + random() * 50
    const w = 1.1 + random() * 1.9, h = 9 + random() * 15
    kit.add(random() < 0.16 ? 'foil' : random() < 0.4 ? 'hull' : 'metal', arc(shell(RING_R, 0, p - h, p, TUBE + 0.022 + random() * 0.016, TUBE - 0.01, 4), a, a + w, 2), tone(0.7))
  }
  // A clean white belt with a painted line above and below
  kit.add('hull', arc(shell(RING_R, 0, -17, 25, TUBE + 0.03, TUBE - 0.01, 8), -10.500, 10.500, 14, false), 1)
  for (const [p0, p1] of [[27, 32], [-24, -19]]) kit.add('paint', arc(shell(RING_R, 0, p0, p1, TUBE + 0.034, TUBE, 3), -BAY + 0.4, BAY - 0.4, 18), 1)
  // What is fitted to the belt. On `skin`, x runs along the hull, y stands out from it and z goes round it.
  const stud = (a: number, p: number, out = 0.036) => kit.add('dark', cylinder(0.011, 0.011, 0.014, 6), 2.2, skin(a, p, out))
  const plate = (material: string, a: number, p: number, size: number[], tone: number | string = 1, out = 0.034) => kit.box(material, size, skin(a, p, out), tone)
  for (let a = -10.5; a <= 10.6; a += 3.5) {
    kit.add('metal', arc(shell(RING_R, 0, -17, 25, TUBE + 0.04, TUBE, 8), a - 0.07, a + 0.07, 1), 0.75)
    for (const s of [-0.32, 0.32]) for (let p = -14; p <= 23; p += 6) if (Math.abs(a + s) < 10.5) stud(a + s, p)
  }
  for (const p of [-15.5, 23.5]) for (let a = -9.9; a < 10.3; a += 0.7) stud(a, p)
  // Two service hatches with hinges and a latch
  for (const a of [-8.75, 5.25]) {
    plate('dark', a, 4, [0.5, 0.012, 0.34], 1.5)
    plate('hull', a, 4, [0.46, 0.03, 0.3], 0.97)
    for (const x of [-0.13, 0.13]) kit.add('metal', cylinder(0.018, 0.018, 0.09, 10).rotateZ(Math.PI / 2), 0.8, skin(a, 4, 0.045).multiply(put(x, 0, -0.165)))
    kit.add('paint', cylinder(0.035, 0.035, 0.02, 18), 1, skin(a, 4, 0.055).multiply(put(0, 0, 0.09)))
    kit.box('metal', [0.09, 0.014, 0.016], skin(a, 4, 0.07).multiply(put(0, 0, 0.09)), 0.6)
  }
  // Louvres over a heat exchanger
  plate('dark', -1.75, 4, [0.56, 0.01, 0.34], 1)
  for (let i = 0; i < 8; i++) kit.box('metal', [0.52, 0.012, 0.032], skin(-1.75, 4, 0.05).multiply(put(0, 0, -0.145 + i * 0.041, 0.6)), 1.05)
  // The fixture a robot arm takes hold of: a plate, a pin on three legs, and the mark it aims at
  kit.add('dark', cylinder(0.15, 0.16, 0.016, 32), 1.6, skin(1.75, 4, 0.036)).add('metal', new THREE.TorusGeometry(0.135, 0.012, 6, 32).rotateX(Math.PI / 2), 1, skin(1.75, 4, 0.048))
  kit.add('foil', cylinder(0.014, 0.02, 0.14, 10), 1, skin(1.75, 4, 0.11))
  for (let i = 0; i < 3; i++) kit.box('metal', [0.11, 0.014, 0.022], skin(1.75, 4, 0.052).multiply(new THREE.Matrix4().makeRotationY((i * 2 * Math.PI) / 3)).multiply(put(0.06, 0, 0)), 1)
  plate('dark', 2.7, 4, [0.09, 0.02, 0.09], 0.8, 0.045)
  // Two small radiators, a junction box and the cable between them
  for (const a of [-5.25, 8.75]) {
    plate('metal', a, 4, [0.54, 0.014, 0.36], 0.8)
    for (let i = 0; i < 6; i++) plate('hull', a - 1.02 + i * 0.41, 4, [0.07, 0.026, 0.32], 0.94, 0.042)
  }
  for (const a of [-3.9, 3.95]) plate('metal', a, 12, [0.13, 0.06, 0.12], 0.9, 0.05).add('foil', cylinder(0.02, 0.02, 0.03, 10), 1, skin(a, 12, 0.09))
  // Handrails for spacewalks
  for (const [a0, a1] of [[-9.9, -7.6], [-3, -0.5], [4.1, 6.4]]) {
    const at = (a: number, out: number) => new THREE.Vector3().setFromMatrixPosition(skin(a, 19.5, out))
    kit.rod('foil', at(a0, 0.1), at(a1, 0.1), 0.014, '#ffcf70', 8)
    for (const a of [a0, a1]) kit.rod('metal', at(a, 0.02), at(a, 0.1), 0.012, 0.9, 6)
  }
  // Ribbon windows facing the hub
  kit.add('dark', arc(shell(RING_R, 0, 164, 188, TUBE + 0.02, TUBE - 0.02, 4), -BAY + 1, BAY - 1, 16), 0.45)
  for (let a = -BAY + 1.9; a < BAY - 1.7; a += 1.02) {
    if (random() < 0.26) continue
    const warm = new THREE.Color(1, 0.72 + random() * 0.14, 0.42 + random() * 0.2).multiplyScalar(0.24 + random() * 0.5)
    kit.add('glow', new THREE.BoxGeometry(0.15, 0.012, 0.13), `#${warm.getHexString()}`, skin(a, 176, 0.02))
  }
  for (let a = -BAY + 1; a <= BAY - 1 + 0.01; a += 4) kit.add('metal', arc(shell(RING_R, 0, 160, 192, TUBE + 0.045, TUBE, 5), a - 0.18, a + 0.18, 1), 0.85)
  // Pipes run the length of the hull
  for (const [p, t, mat, c] of [[-34, 0.03, 'wire', 0.9], [-41, 0.022, 'foil', 0.9], [-47, 0.03, 'dark', 1.8], [206, 0.028, 'wire', 0.9], [212, 0.02, 'foil', 0.8]] as const)
    kit.add(mat, arc(pipe(RING_R + Math.cos(p * deg) * (TUBE + 0.05), Math.sin(p * deg) * (TUBE + 0.05), t, 7), -23.5, 23.5, 24, true), c)

  // Keel: an open truss with boxes and tanks slung in it
  const low = -1.34, corners: [number, number][] = [[11.55, -0.72], [12.45, -0.72], [12, low]]
  for (const [r, y] of corners) kit.add('wire', arc(pipe(r, y, 0.03, 6), -23, 23, 18, true), 0.95)
  const bays = 13
  for (let i = 0; i <= bays; i++) {
    const a = -23 + (46 * i) / bays, b = a + 46 / bays
    const [p, q, k] = corners.map(([r, y]) => point(a, r, y)), [p2, q2, k2] = corners.map(([r, y]) => point(b, r, y))
    kit.rod('wire', p, k, 0.018, 0.9, 5).rod('wire', q, k, 0.018, 0.9, 5)
    if (i < bays) kit.rod('wire', i % 2 ? p : p2, i % 2 ? k2 : k, 0.014, 0.8, 5).rod('wire', i % 2 ? q : q2, i % 2 ? k2 : k, 0.014, 0.8, 5)
  }
  for (const a of [-17, -10.500, 4, 15.500]) {
    if (random() < 0.5) {
      kit.add('foil', new THREE.SphereGeometry(0.2, 22, 14), 0.95, ring(a, 12.02, -0.94))
      kit.add('metal', new THREE.TorusGeometry(0.205, 0.012, 6, 28), 1, ring(a, 12.02, -0.94, 0, Math.PI / 2))
    } else kit.box('hull', [0.62, 0.26, 0.5], ring(a, 12.02, -0.92), tone(0.8))
  }

  // Solar wings and radiators, sloping away from the hull like petals
  const petals = 4, span = (HALF * 1.84) / petals
  for (let i = 0; i < petals; i++) {
    const a0 = -HALF * 0.92 + i * span + 0.5, a1 = a0 + span - 1
    const radiator = (i === 1 && seed % 2 === 0) || (i === 2 && seed % 2 === 1)
    const r0 = 13.12, r1 = radiator ? 14.7 : 15.25, y = -0.24, slope = Math.tan((12 + random() * 5) * deg), drop = (r1 - r0) * slope
    const mid = (a0 + a1) / 2
    kit.add(radiator ? 'radiator' : 'solar', arc([[r0, y - 0.016], [r1, y - drop - 0.016], [r1, y - drop], [r0, y]], a0, a1, 6), radiator ? 0.95 : tone(0.9))
    for (const [r, w] of [[r0 - 0.03, 0.035], [r1 + 0.03, 0.03]]) kit.add(radiator ? 'metal' : 'copper', arc(bar(r - w, r + w, y - (r - r0) * slope - 0.03, y - (r - r0) * slope + 0.02), a0, a1, 6))
    for (const a of radiator ? [a0, mid, a1] : [a0, (a0 * 2 + a1) / 3, (a0 + a1 * 2) / 3, a1])
      kit.box('metal', [0.028, 0.03, (r1 - r0) / Math.cos(Math.atan(slope))], ring(a, (r0 + r1) / 2, y - drop / 2 + 0.005, Math.atan(slope)), 1)
    // Hinge arms back to the hull
    for (const a of [a0 + span * 0.2, a1 - span * 0.2]) {
      kit.rod('wire', point(a, 12.6, -0.36), point(a, r0, y - 0.01), 0.03, 0.9)
      kit.add('dark', cylinder(0.055, 0.055, 0.16, 14), 1.6, ring(a, r0 - 0.03, y - 0.01, 0, 0, Math.PI / 2))
    }
  }
  return kit.build(materials)
}

/** What stands on each module all the time, so no two look the same from outside. */
const EQUIPMENT: ((kit: Kit) => void)[] = [
  // taskflow: a stack of cargo containers and the arm that moves them
  (kit) => {
    for (const [a, y, r] of [[-22.700, 0.9, 11.84], [-20.200, 0.9, 11.84], [-22.700, 0.9, 12.2], [-20.200, 0.9, 12.2], [-21.500, 1.21, 12.02]]) {
      kit.box('paint', [0.46, 0.28, 0.32], ring(a, r, y), y > 1 ? 1 : 0.82)
      for (const x of [-0.16, 0, 0.16]) kit.box('dark', [0.02, 0.285, 0.325], ring(a, r, y).multiply(put(x, 0, 0)), 1.1)
    }
    const base = point(21, 12, 0.74), elbow = point(18.200, 12.1, 1.24), hand = point(23.700, 12.25, 1.02)
    kit.add('metal', cylinder(0.17, 0.22, 0.18, 24), 0.9, ring(21, 12, 0.78))
    kit.rod('hull', base, elbow, 0.062, 1, 14).rod('hull', elbow, hand, 0.05, 1, 14)
    for (const p of [base, elbow, hand]) kit.add('paint', new THREE.SphereGeometry(0.095, 18, 12), 1, put(p.x, p.y, p.z))
  },
  // LatentZip: an observatory dome with its shutter open, and two star trackers
  (kit) => {
    kit.add('metal', cylinder(0.46, 0.5, 0.18, 36), 0.85, ring(-21.500, 12, 0.76))
    kit.add('hull', new THREE.SphereGeometry(0.45, 36, 14, 0.42, Math.PI * 2 - 0.84, 0, Math.PI / 2), 1, ring(-21.500, 12, 0.84, 0, 0.6))
    kit.add('foil', cylinder(0.17, 0.2, 0.62, 28), 1, ring(-21.500, 12.02, 1.0, 0.75, -0.2))
    kit.add('paint', cylinder(0.475, 0.475, 0.05, 36), 1, ring(-21.500, 12, 0.86))
    for (const [a, t] of [[20, -0.35], [22.600, 0.2]]) {
      kit.box('foil', [0.34, 0.2, 0.4], ring(a, 12, 0.83), 0.95)
      kit.add('dark', new THREE.CylinderGeometry(0.15, 0.09, 0.42, 22, 1, true), 1.5, ring(a, 12, 1.1, t, 0, t * 0.6))
      kit.add('paint', new THREE.TorusGeometry(0.15, 0.018, 6, 26).rotateX(Math.PI / 2), 1, ring(a, 12, 1.1, t, 0, t * 0.6).multiply(put(0, 0.21, 0)))
    }
  },
  // oxidrop: a steerable dish and a mast of panel aerials
  (kit) => {
    const dish = ring(-21.500, 12, 1.34, 0.85, -0.35)
    const curve = Array.from({ length: 9 }, (_, i) => new THREE.Vector2((i / 8) * 0.62, ((i / 8) * 0.62) ** 2 * 0.62))
    kit.add('metal', cylinder(0.13, 0.2, 0.44, 24), 0.9, ring(-21.500, 12, 0.92))
    kit.add('hull', new THREE.LatheGeometry([...curve, ...curve.map((v) => new THREE.Vector2(v.x, v.y - 0.03)).reverse()], 44), 1, dish)
    kit.add('paint', new THREE.TorusGeometry(0.62, 0.018, 6, 48).rotateX(Math.PI / 2).translate(0, 0.238, 0), 1, dish)
    for (let i = 0; i < 3; i++) kit.add('metal', new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(Math.cos(i * 2.1) * 0.45, 0.13, Math.sin(i * 2.1) * 0.45), new THREE.Vector3(0, 0.52, 0)), 1, 0.011, 5), 1, dish)
    kit.add('foil', cylinder(0.05, 0.07, 0.1, 16), 1, dish.clone().multiply(put(0, 0.52, 0)))
    kit.rod('metal', point(21.500, 12, 0.7), point(21.500, 12, 1.95), 0.035, 1, 10)
    for (let i = 0; i < 3; i++) kit.box('paint', [0.1, 0.46, 0.05], ring(21.500, 12, 1.62, 0, (i * 2 * Math.PI) / 3).multiply(put(0, 0, 0.11)), i ? 0.9 : 1)
  },
  // gamesync: a cupola to watch the arena from, and a sensor turret
  (kit) => {
    const at = ring(-21.500, 12, 0.7)
    kit.add('metal', new THREE.CylinderGeometry(0.42, 0.52, 0.16, 6), 0.95, at.clone().multiply(put(0, 0.05, 0)))
    kit.add('glass', new THREE.CylinderGeometry(0.24, 0.42, 0.3, 6, 1, true), 1, at.clone().multiply(put(0, 0.28, 0)))
    kit.add('led', new THREE.CylinderGeometry(0.2, 0.34, 0.16, 6), 0.5, at.clone().multiply(put(0, 0.2, 0)))
    kit.add('paint', new THREE.CylinderGeometry(0.25, 0.26, 0.05, 6), 1, at.clone().multiply(put(0, 0.45, 0)))
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * Math.PI * 2
      kit.add('metal', new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(Math.sin(t) * 0.43, 0.12, Math.cos(t) * 0.43), new THREE.Vector3(Math.sin(t) * 0.25, 0.44, Math.cos(t) * 0.25)), 1, 0.022, 6), 1, at)
    }
    kit.add('dark', cylinder(0.24, 0.28, 0.2, 28), 1.3, ring(21.500, 12, 0.8))
    kit.add('hull', new THREE.SphereGeometry(0.23, 28, 16), 1, ring(21.500, 12, 1.0))
    for (const x of [-0.09, 0.09]) kit.add('dark', cylinder(0.05, 0.05, 0.14, 16), 1.2, ring(21.500, 12, 1.03, Math.PI / 2).multiply(put(x, 0.2, 0)))
    kit.add('paint', cylinder(0.236, 0.236, 0.04, 28), 1, ring(21.500, 12, 0.95))
  },
  // groundtruth: a greenhouse, and the mast its rover talks to
  (kit) => {
    const random = seeded(9), at = ring(-21.500, 12, 0.72)
    kit.box('metal', [1.12, 0.12, 0.7], at.clone().multiply(put(0, 0.02, 0)), 0.9)
    kit.box('dark', [1, 0.06, 0.58], at.clone().multiply(put(0, 0.1, 0)), '#7a4a2c')
    for (let i = 0; i < 26; i++) kit.add('hull', new THREE.IcosahedronGeometry(0.05 + random() * 0.07, 0), random() < 0.3 ? '#8fd06a' : '#3f9a4e', at.clone().multiply(put((random() - 0.5) * 0.9, 0.16 + random() * 0.09, (random() - 0.5) * 0.46, random() * 3, random() * 3)))
    kit.add('glass', new THREE.CylinderGeometry(0.33, 0.33, 1.08, 20, 1, true, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), 1, at.clone().multiply(put(0, 0.09, 0)))
    for (const x of [-0.52, -0.17, 0.17, 0.52]) kit.add('paint', new THREE.TorusGeometry(0.335, 0.016, 6, 24, Math.PI).rotateY(Math.PI / 2), 1, at.clone().multiply(put(x, 0.09, 0)))
    kit.rod('metal', point(21.500, 12, 0.7), point(21.500, 12, 1.7), 0.03, 1, 10)
    kit.box('foil', [0.3, 0.24, 0.3], ring(21.500, 12, 0.86), 1)
    kit.box('paint', [0.34, 0.13, 0.14], ring(21.500, 12, 1.74), 1)
    for (const x of [-0.1, 0.1]) kit.add('dark', cylinder(0.045, 0.045, 0.06, 16), 1.6, ring(21.500, 12.08, 1.74, Math.PI / 2).multiply(put(x, 0, 0)))
  },
  // cfast: engines and the striped tanks that feed them
  (kit) => {
    const bell = [[0.07, 0], [0.065, 0.06], [0.1, 0.17], [0.165, 0.36], [0.19, 0.46]].map(([x, y]) => new THREE.Vector2(x, y))
    for (const [a, r] of [[-22.900, 11.82], [-20.100, 11.82], [-21.500, 12.24]]) {
      kit.add('foil', new THREE.LatheGeometry([...bell, ...bell.map((v) => new THREE.Vector2(v.x - 0.014, v.y)).reverse()], 30), 0.95, ring(a, r, 0.86))
      kit.add('dark', cylinder(0.1, 0.13, 0.16, 20), 1.4, ring(a, r, 0.8))
    }
    for (const r of [11.78, 12.22]) {
      const at = ring(21.500, r, 0.9, 0, 0, Math.PI / 2)
      kit.add('hull', new THREE.CapsuleGeometry(0.17, 0.72, 10, 24), 1, at)
      for (const y of [-0.24, 0, 0.24]) kit.add('paint', cylinder(0.174, 0.174, 0.1, 24), 1, at.clone().multiply(put(0, y, 0)))
    }
  },
]

/** One half of one bay door, hung from its hinge: `s` is 1 for the outer half, -1 for the inner one. */
const DOORS = 4, HINGE = 40, SHUT = TUBE + 0.06
function buildDoor(s: 1 | -1) {
  const kit = new Kit(), w = BAY / DOORS - 0.09
  const half = (a: number, b: number) => (s > 0 ? [a, b] : [180 - b, 180 - a]) as [number, number]
  kit.add('metal', arc(shell(RING_R, 0, ...half(HINGE, 89.4), SHUT, SHUT - 0.03, 8), -w, w, 4), 1)
  kit.add('hull', arc(shell(RING_R, 0, ...half(HINGE + 22, 87), SHUT + 0.016, SHUT - 0.01, 6), -w + 0.35, w - 0.35, 4), 1)
  kit.add('paint', arc(shell(RING_R, 0, ...half(HINGE + 5, HINGE + 15), SHUT + 0.008, SHUT - 0.01, 3), -w, w, 4), 1)
  for (const a of [-w + 0.12, w - 0.12]) kit.add('metal', arc(shell(RING_R, 0, ...half(HINGE, 89.4), SHUT + 0.03, SHUT - 0.05, 8), a - 0.12, a + 0.12, 1), 0.8)
  kit.add('solar', arc(shell(RING_R, 0, ...half(HINGE + 3, 86), SHUT - 0.034, SHUT - 0.044, 6), -w + 0.3, w - 0.3, 4), 1)
  return kit
}
const hinge = (s: number) => [RING_R + s * Math.cos(HINGE * deg) * SHUT, Math.sin(HINGE * deg) * SHUT]

/** What a draughtsman adds: centre lines, the axis letters at their ends, joints and the overall size. */
function buildNotes() {
  const notes = new THREE.Group(), points: THREE.Vector3[] = [], INK = '#2d4a86'
  const at = (a: number, r: number, y = 0) => new THREE.Vector3(Math.sin(a * deg) * r, y, Math.cos(a * deg) * r)
  const dash = (from: THREE.Vector3, to: THREE.Vector3, pattern: number[]) => {
    const run = to.clone().sub(from), l = run.length()
    run.normalize()
    for (let t = 0, k = 0; t < l; t += pattern[k++ % pattern.length]) if (k % 2 === 0) points.push(from.clone().addScaledVector(run, t), from.clone().addScaledVector(run, Math.min(t + pattern[k % pattern.length], l)))
  }
  const written = (text: string, w: number, size: number, box = false) => {
    const d = display(w, size * 1.5, (c, w, h) => {
      if (box) {
        c.fillStyle = '#fbfaf5'
        c.fillRect(0, 0, w, h)
        c.strokeStyle = INK
        c.lineWidth = 0.09
        c.strokeRect(0.045, 0.045, w - 0.09, h - 0.09)
      }
      c.fillStyle = INK
      c.font = `680 ${size}px ${SANS}`
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(text, w / 2, h * 0.53)
    }, 60, { transparent: !box })
    d.show(text)
    return d.mesh
  }
  for (let i = 0; i < MODULES; i++) {
    const a = i * 60
    dash(at(a, 1.4), at(a, 18.9), [1.1, 0.22, 0.2, 0.22])
    dash(at(a + 30, 9.6), at(a + 30, 17.6), [0.42, 0.3])
    const letter = written('ABCDEF'[i], 1.35, 0.9, true)
    letter.position.copy(at(a, 19.3))
    letter.userData.letter = true
    notes.add(letter)
  }
  for (const s of [-1, 1]) points.push(new THREE.Vector3(-0.8, 0, s * 0), new THREE.Vector3(0.8, 0, 0), new THREE.Vector3(0, 0, -0.8), new THREE.Vector3(0, 0, 0.8))
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.75 }))
  notes.add(lines)
  notes.visible = false
  return notes
}

export function createStation(renderer: THREE.WebGLRenderer, materials: StationMaterials) {
  const group = new THREE.Group()
  // Two hulls, used in turn, each with its own project's equipment and colours on top.
  const hulls = [buildHull(materials, 21), buildHull(materials, 58)]
  for (const h of hulls) occlude(renderer, h)
  const modules = Array.from({ length: MODULES }, (_, i) => {
    const angle = (i / MODULES) * Math.PI * 2
    const own = { ...materials, paint: materials.paint.clone(), led: materials.led.clone() }
    own.paint.color.set(LIVERY[i])
    own.led.color.set(LIVERY[i]).multiplyScalar(2.2)
    const root = new THREE.Group()
    const kit = new Kit()
    EQUIPMENT[i](kit)
    const equipment = kit.build(own)
    occlude(renderer, equipment, 0.6, 24)
    root.add(hulls[i % 2].clone(), equipment)
    root.traverse((o) => {
      if (o instanceof THREE.Mesh && (o.name === 'paint' || o.name === 'led')) o.material = own[o.name as 'paint' | 'led']
      if (o instanceof THREE.Mesh && o.name === 'glass') o.castShadow = false
    })
    root.rotation.y = angle
    root.position.set(Math.sin(angle) * RING_R, 0, Math.cos(angle) * RING_R)
    group.add(root)
    return { root, angle, materials: own }
  })

  // All the bay doors of the ring at once: every door is one instance of the same two halves.
  const doors = ([1, -1] as const).flatMap((s) =>
    buildDoor(s).build(materials).children.map((o) => {
      const part = o as THREE.Mesh, [r, y] = hinge(s)
      part.geometry.translate(0, -y, -(r - RING_R))
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, MODULES * DOORS)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false
      if (part.name === 'paint') for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, new THREE.Color(LIVERY[Math.floor(i / DOORS)]))
      group.add(mesh)
      return { mesh, s, r, y }
    }),
  )
  const notes = buildNotes()
  group.add(notes)
  const m = new THREE.Matrix4(), turn = new THREE.Matrix4(), away = new THREE.Matrix4().makeTranslation(0, 0, -RING_R)
  let first = 0
  /** Puts the doors where their modules are. `open` holds how far each module's bay is open, 0 to 1. */
  function hang(open: ArrayLike<number>) {
    modules.forEach(({ root }, i) => {
      root.updateMatrix()
      // The doors of the module in front come first in the list, so they can be drawn without the others.
      const place = (i - first + MODULES) % MODULES
      for (let k = 0; k < DOORS; k++) {
        // One after the other, from the middle out
        const late = Math.abs(k - 1.5) * 0.16
        const t = THREE.MathUtils.smootherstep(open[i], late, late + 0.68)
        const a = (-BAY + (BAY / DOORS) * (2 * k + 1)) * deg
        for (const d of doors) {
          m.copy(root.matrix).multiply(away).multiply(turn.makeRotationY(a)).multiply(turn.makeTranslation(0, d.y, d.r)).multiply(turn.makeRotationX(d.s * t * 1.95))
          d.mesh.setMatrixAt(place * DOORS + k, m)
        }
      }
    })
    for (const d of doors) d.mesh.instanceMatrix.needsUpdate = true
  }
  const tint = new THREE.Color()
  return {
    group, modules, hang, notes,
    /** Module `i` on its own: what it is made of, and a way to leave out the doors of the others. */
    alone(i: number): Real {
      if (first !== i) {
        first = i
        for (const { mesh } of doors)
          if (mesh.instanceColor) {
            for (let k = 0; k < mesh.count; k++) mesh.setColorAt(k, tint.set(LIVERY[(Math.floor(k / DOORS) + first) % MODULES]))
            mesh.instanceColor.needsUpdate = true
          }
      }
      return {
        parts: [modules[i].root, ...doors.map((d) => d.mesh)],
        only(on) {
          for (const { mesh } of doors) mesh.count = on ? DOORS : MODULES * DOORS
        },
      }
    },
  }
}
