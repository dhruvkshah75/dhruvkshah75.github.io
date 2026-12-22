import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { near } from './gear/gear.ts'
import type { OnPaper } from './draft.ts'
import { Kit, flatUV, put, wrapUV } from './kit.ts'
import { occlude } from './occlude.ts'
import { seeded } from '../random.ts'
import type { StationMaterials } from './station.ts'
import { arrayTexture, tileTexture, woundTexture } from './textures.ts'

const deg = Math.PI / 180
/** The body has eight sides. R reaches its corners, FLAT the middle of a side, WIDE is how wide a side is. */
const R = 1.24, FLAT = R * Math.cos(22.5 * deg), WIDE = 2 * R * Math.sin(22.5 * deg)
/** How tall each section is, from the top down. The first one is open at the top. */
const TALL = [0.12, 1.3, 1.04, 1.12]
/** How far apart the sections stand when it has come apart. */
const STEP = 2.3
/** Toward the camera and across the picture, as the About page looks at it: the way a section is pulled out, and what it tips over. */
const TOWARD = new THREE.Vector3(-0.79, 0, 0.61), ACROSS = new THREE.Vector3(0.61, 0, 0.79)

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const tube = (top: number, bottom: number, h: number, sides = 28, open = false) => wrapUV(new THREE.CylinderGeometry(top, bottom, h, sides, 1, open), Math.PI * (top + bottom), h)
const ball = (r: number) => wrapUV(new THREE.SphereGeometry(r, 28, 18), Math.PI * 2 * r, Math.PI * r)
const hoop = (r: number, thick: number, sides = 44) => new THREE.TorusGeometry(r, thick, 8, sides).rotateX(Math.PI / 2)
const slab = (w: number, h: number, d: number, round = 0.02) => flatUV(new RoundedBoxGeometry(w, h, d, 2, round))
/** A profile of [radius, height] pairs, from the bottom up, turned on a lathe. */
function turned(profile: number[][], sides = 40) {
  const p = profile.map(([x, y]) => new THREE.Vector2(x, y)), run = [0]
  for (let i = 1; i < p.length; i++) run.push(run[i - 1] + p[i].distanceTo(p[i - 1]))
  const g = new THREE.LatheGeometry(p, sides), uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setY(i, run[i % p.length])
  return wrapUV(g, Math.PI * 2 * Math.max(...p.map((v) => v.x)), 1)
}
/** Both faces of a thin turned wall. */
const wall = (profile: number[][], thick: number, sides = 40) => turned([...profile, ...profile.map(([x, y]) => [x - thick, y]).reverse()], sides)
/** An eight-sided slab with flat sides. */
function eight(r: number, h: number) {
  const g = new THREE.CylinderGeometry(r, r, h, 8, 1, false, 22.5 * deg).toNonIndexed()
  g.computeVertexNormals()
  return flatUV(g)
}
/** Insulation tied down along its edges: it bulges, and never evenly. */
function blanket(w: number, h: number, puff = 0.05) {
  const g = new THREE.PlaneGeometry(w, h, 12, 12), p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), held = (1 - Math.abs((2 * x) / w) ** 5) * (1 - Math.abs((2 * y) / h) ** 5)
    p.setZ(i, held * (puff + Math.sin(x * 11 + y * 7) * puff * 0.3 + Math.sin(y * 13 - x * 5) * puff * 0.25))
  }
  g.computeVertexNormals()
  return wrapUV(g, w, h)
}

/** On side k of the body, counted from the front toward +x. There, z points away from the body. */
const side = (k: number, y = 0, out = 0, x = 0) => new THREE.Matrix4().makeRotationY(k * 45 * deg).multiply(put(x, y, FLAT + out))
/** A point `r` out from the middle, `a` degrees round from the front. */
const round = (a: number, r: number, y: number) => V(Math.sin(a * deg) * r, y, Math.cos(a * deg) * r)

/** The machined rim every section meets the next one with: bolts all the way round, and a line of paint. */
function rim(kit: Kit, y: number, trim: string) {
  kit.add('metal', eight(R + 0.035, 0.075), 0.95, put(0, y, 0))
  kit.add('paint', eight(R + 0.041, 0.018), trim, put(0, y, 0))
  for (let k = 0; k < 8; k++) for (let i = 0; i < 4; i++) kit.add('dark', new THREE.CylinderGeometry(0.02, 0.02, 0.03, 6).rotateX(Math.PI / 2), 2.4, side(k, y + (i % 2 ? 0.022 : -0.022), 0.045, (i - 1.5) * WIDE * 0.25))
}
/** Upright beams at the eight corners, with a fitting at each end. */
function posts(kit: Kit, low: number, high: number) {
  for (let k = 0; k < 8; k++) {
    const turn = new THREE.Matrix4().makeRotationY((k + 0.5) * 45 * deg)
    kit.add('metal', slab(0.085, high - low, 0.07, 0.012), 1, turn.clone().multiply(put(0, (low + high) / 2, R - 0.025)))
    for (const y of [low + 0.05, high - 0.05]) kit.add('dark', slab(0.13, 0.09, 0.05, 0.012), 1.7, turn.clone().multiply(put(0, y, R)))
  }
}
/** What lies open when the section above has been lifted off: the flange it was bolted to, stiffeners, guide pins and plugs. */
function lid(kit: Kit, y: number) {
  kit.add('metal', wall([[0.98, 0], [0.98, 0.035]], 0.05, 56), 1.1, put(0, y, 0)).add('foil', hoop(0.42, 0.02, 48), 1, put(0, y + 0.01, 0))
  kit.add('dark', tube(0.4, 0.4, 0.02, 40), 0.5, put(0, y + 0.004, 0))
  for (let k = 0; k < 8; k++) {
    const turn = new THREE.Matrix4().makeRotationY((k + 0.5) * 45 * deg)
    kit.box('metal', [0.045, 0.04, 0.5], turn.clone().multiply(put(0, y + 0.015, 0.69)), 0.9)
    if (k % 2) kit.add('foil', tube(0.022, 0.034, 0.13, 14), 1, turn.clone().multiply(put(0, y + 0.06, 1.07)))
    else kit.add('dark', slab(0.17, 0.08, 0.12, 0.012), 1.8, turn.clone().multiply(put(0.2, y + 0.035, 0.74))).add('foil', tube(0.035, 0.035, 0.03, 14), 1, turn.clone().multiply(put(0.2, y + 0.085, 0.74)))
  }
}
/** The edge of an opening in side k. */
function opening(kit: Kit, k: number, y: number, w: number, h: number) {
  for (const s of [-1, 1]) kit.add('metal', slab(w, 0.05, 0.07, 0.012), 1.05, side(k, y + s * (h / 2), 0, 0)).add('metal', slab(0.05, h, 0.07, 0.012), 1.05, side(k, y, 0, s * (w / 2)))
}

/** Languages: the payload. Six instruments, no two alike, round the mast of the big dish. */
function payload() {
  const kit = new Kit(), top = TALL[0]
  rim(kit, 0.04, '#8fcaff')
  kit.add('tiles', eight(R - 0.02, 0.05), 0.92, put(0, top - 0.03, 0))
  for (let k = 0; k < 8; k++) kit.add('foil', slab(WIDE - 0.1, 0.05, 0.05, 0.02), 1, side(k, top - 0.02, -0.05))

  // A telescope in a gold blanket, its cover swung open
  const eye = put(-0.56, top + 0.34, 0.5, 1.2, -0.62)
  kit.add('foil', slab(0.44, 0.26, 0.5, 0.05), 1, put(-0.52, top + 0.13, 0.42, 0, -0.62))
  kit.add('foil', tube(0.2, 0.2, 0.52, 32), 1, eye)
  kit.add('black', wall([[0.215, 0.24], [0.215, 0.44]], 0.02, 36), 1, eye)
  kit.add('dark', hoop(0.206, 0.014), 2, eye.clone().multiply(put(0, 0.2, 0)))
  kit.add('lens', new THREE.SphereGeometry(0.3, 30, 8, 0, Math.PI * 2, 0, 0.7).translate(0, 0.06, 0), 1, eye)
  kit.add('silver', tube(0.215, 0.215, 0.018, 36), 1, eye.clone().multiply(put(0, 0.6, -0.27, -1.15)))
  kit.add('dark', slab(0.1, 0.06, 0.06, 0.01), 1.6, eye.clone().multiply(put(0, 0.44, -0.22)))

  // Three feed horns
  kit.add('metal', slab(0.62, 0.12, 0.24, 0.02), 0.9, put(0.12, top + 0.06, 0.74))
  for (const [i, h] of [0.3, 0.42, 0.34].entries()) {
    const at = put(-0.08 + i * 0.2, top + 0.12, 0.74, 0.12, 0, (1 - i) * 0.12)
    kit.add('foil', wall([[0.032, 0], [0.036, h * 0.3], [0.092, h * 0.95], [0.095, h]], 0.008, 26), '#ffc98f', at)
    kit.add('dark', tube(0.045, 0.045, 0.05, 16), 1.6, at)
    kit.add('dark', new THREE.CircleGeometry(0.06, 20).rotateX(-Math.PI / 2), 0.15, at.clone().multiply(put(0, h * 0.62, 0)))
  }

  // A flat antenna made of twenty small ones
  const flat = put(0.76, top + 0.31, 0.4, -0.5, -0.25, 0)
  kit.add('white', slab(0.56, 0.46, 0.05, 0.015), 1, flat)
  for (let i = 0; i < 20; i++) kit.box('foil', [0.074, 0.074, 0.012], flat.clone().multiply(put(-0.21 + (i % 5) * 0.105, -0.158 + Math.floor(i / 5) * 0.105, 0.03)), '#ffb98a')
  for (const s of [-1, 1]) kit.rod('wire', V(0.8 + s * 0.17, top, 0.26 + s * 0.04), V(0.78 + s * 0.17, top + 0.34, 0.34 + s * 0.04), 0.018, 1, 8)

  // Two star trackers looking past each other
  kit.add('dark', slab(0.3, 0.14, 0.36, 0.02), 1.5, put(-0.9, top + 0.07, -0.14))
  for (const s of [-1, 1]) {
    const at = put(-0.9, top + 0.16, -0.14 + s * 0.09, s * 0.62, 0, 0.42)
    kit.add('white', wall([[0.055, 0], [0.06, 0.1], [0.125, 0.36], [0.128, 0.38]], 0.008, 24), 1, at)
    kit.add('dark', new THREE.CircleGeometry(0.075, 20).rotateX(-Math.PI / 2), 0.1, at.clone().multiply(put(0, 0.16, 0)))
  }

  // A helix antenna on its dish-shaped foot
  const coil = new THREE.CatmullRomCurve3(Array.from({ length: 73 }, (_, i) => V(Math.cos((i / 12) * Math.PI * 2) * 0.062, i * 0.0092, Math.sin((i / 12) * Math.PI * 2) * 0.062)))
  kit.add('metal', wall([[0.03, 0.03], [0.15, 0.05], [0.16, 0.1]], 0.008, 28), 1, put(0.92, top, -0.22))
  kit.add('foil', new THREE.TubeGeometry(coil, 200, 0.011, 6), '#ffb07a', put(0.92, top + 0.07, -0.22))
  kit.rod('white', V(0.92, top, -0.22), V(0.92, top + 0.74, -0.22), 0.014, 1, 8)

  // A spectrometer with cooling fins
  kit.add('silver', slab(0.42, 0.34, 0.34, 0.03), 1, put(0.42, top + 0.17, -0.72, 0, 0.35))
  for (let i = 0; i < 7; i++) kit.box('white', [0.02, 0.24, 0.42], put(0.42, top + 0.42, -0.72, 0, 0.35).multiply(put(-0.15 + i * 0.05, 0, 0)))
  // Whip antennas at the back
  for (const x of [-0.62, 0.02]) kit.rod('wire', V(x, top, -0.98), V(x * 1.2, top + 0.95, -1.12), 0.012, 1, 6).add('white', ball(0.032), 1, put(x * 1.2, top + 0.96, -1.12))

  // The mast: three legs, and the two motors that steer the dish
  for (let i = 0; i < 3; i++) kit.rod('wire', round(60 + i * 120, 0.34, top).add(V(-0.1, 0, -0.26)), V(-0.1, top + 0.72, -0.26).add(round(60 + i * 120, 0.09, 0)), 0.026, 1, 8)
  kit.add('metal', tube(0.13, 0.13, 0.14), 0.9, put(-0.1, top + 0.78, -0.26))
  kit.add('foil', tube(0.1, 0.1, 0.12), 1, put(-0.1, top + 0.9, -0.26))
  for (const s of [-1, 1]) kit.add('metal', slab(0.05, 0.3, 0.12, 0.015), 1, put(-0.1 + s * 0.13, top + 1.05, -0.26))
  kit.add('dark', tube(0.055, 0.055, 0.36, 18).rotateZ(Math.PI / 2), 1.6, put(-0.1, top + 1.14, -0.26))
  return kit
}

/** The dish itself, looking up along y, so that it can be steered. */
function reflector() {
  const kit = new Kit(), reach = 0.92, bowl = (r: number) => r * r * 0.36
  const curve = Array.from({ length: 15 }, (_, i) => [0.001 + (i / 14) * reach, bowl((i / 14) * reach)])
  kit.add('white', turned([...curve.map(([r, y]) => [r, y - 0.022]), ...curve.reverse()], 72), 1)
  kit.add('metal', hoop(reach, 0.016, 72), 1, put(0, bowl(reach) - 0.01, 0))
  // Ribs and rings behind it
  for (const r of [0.3, 0.62]) kit.add('metal', hoop(r, 0.013, 56), 0.9, put(0, bowl(r) - 0.075, 0))
  for (let i = 0; i < 12; i++) {
    const a = i * 30, on = (r: number, d: number) => round(a, r, bowl(r) - d)
    kit.rod('metal', on(0.08, 0.12), on(0.3, 0.075), 0.011).rod('metal', on(0.3, 0.075), on(0.62, 0.075), 0.011).rod('metal', on(0.62, 0.075), on(0.9, 0.03), 0.011)
  }
  // Panel joints on its face
  for (let i = 0; i < 12; i++) for (const [p, q] of [[0.14, 0.5], [0.5, 0.9]]) kit.rod('dark', round(i * 30 + 15, p, bowl(p) + 0.001), round(i * 30 + 15, q, bowl(q) + 0.001), 0.0035, 2.2, 4)
  for (const r of [0.34, 0.64]) kit.add('dark', hoop(r, 0.0035, 64), 2.2, put(0, bowl(r) + 0.002, 0))
  kit.add('dark', tube(0.15, 0.12, 0.12), 1.5, put(0, -0.08, 0))
  // Feed horn, and the small mirror on four legs that sends the beam into it
  kit.add('foil', wall([[0.05, 0], [0.055, 0.12], [0.085, 0.24]], 0.008, 28), '#ffc98f')
  for (let i = 0; i < 4; i++) kit.rod('wire', round(i * 90 + 45, 0.62, bowl(0.62)), round(i * 90 + 45, 0.1, 0.68), 0.012, 1, 6)
  kit.add('white', turned([[0.001, 0.61], [0.07, 0.625], [0.14, 0.665], [0.14, 0.69], [0.001, 0.7]], 32), 1)
  return kit
}

/** Databases: the tank bay. Three big tanks round the central tube, each made its own way. */
function tanks() {
  const kit = new Kit(), h = TALL[1], middle = h / 2
  rim(kit, 0.04, '#ffb46b')
  rim(kit, h - 0.04, '#ffb46b')
  posts(kit, 0.07, h - 0.07)
  kit.add('dark', tube(0.27, 0.27, h - 0.1, 36), 1.3, put(0, middle, 0))
  lid(kit, h)
  // Bracing across the sides that face away
  for (const k of [2, 3, 4, 5, 6]) for (const s of [-1, 1]) kit.rod('wire', round((k - s * 0.46) * 45, R - 0.05, 0.12), round((k + s * 0.46) * 45, R - 0.05, h - 0.12), 0.017, 1, 6)
  const dome = Array.from({ length: 9 }, (_, i) => [Math.cos((i / 8) * Math.PI * 0.5) * 0.415 + 0.001, 0.24 + Math.sin((i / 8) * Math.PI * 0.5) * 0.31])
  const shape = [...dome.map(([r, y]) => [r, -y]).reverse(), ...dome]
  for (const [i, [skin, band]] of ([['foil', '#4f8fd0'], ['wound', '#d8574a'], ['silver', '#e8a23c']] as const).entries()) {
    const at = new THREE.Matrix4().makeRotationY((i * 120 - 45) * deg).multiply(put(0, middle, 0.665))
    kit.add(skin, turned(shape, 44), 1, at)
    for (const y of [-0.21, 0.21]) kit.add('metal', tube(0.423, 0.423, 0.055, 44, true), 1, at.clone().multiply(put(0, y, 0)))
    kit.add('paint', tube(0.421, 0.421, 0.05, 44, true), band, at)
    // Straps down its sides to the floor and the ceiling
    for (const s of [-1, 1]) for (const x of [-0.3, 0.3]) kit.rod('wire', V(x, s * 0.21, 0.3).applyMatrix4(at), V(x * 1.25, s * (middle - 0.07), 0.24).applyMatrix4(at), 0.016, 1, 6)
    for (const s of [-1, 1]) kit.add('metal', tube(0.055, 0.075, 0.09, 18), 1, at.clone().multiply(put(0, s * 0.575, 0, s < 0 ? Math.PI : 0)))
    // The line that feeds from it
    const run = new THREE.CatmullRomCurve3([V(0, 0.6, 0), V(0, 0.62, -0.16), V(0.02, 0.5, -0.33), V(0.02, 0.3, -0.375)])
    kit.add('wire', new THREE.TubeGeometry(run, 14, 0.018, 7), '#e9c08a', at)
    // Helium bottles in the gaps, to push what is in the tanks out of them
    const gap = new THREE.Matrix4().makeRotationY((i * 120 + 15) * deg)
    kit.add('metal', ball(0.165), '#e6cf9c', gap.clone().multiply(put(0, 0.27, 0.86)))
    kit.add('dark', hoop(0.168, 0.011, 32), 2, gap.clone().multiply(put(0, 0.27, 0.86)))
    kit.rod('wire', V(0, 0.43, 0.86).applyMatrix4(gap), V(0, 0.8, 0.5).applyMatrix4(gap), 0.012, '#e9c08a', 6)
    // Valves
    kit.add('dark', slab(0.2, 0.2, 0.1), 1.5, gap.clone().multiply(put(0, 0.86, 0.47)))
    for (const x of [-0.05, 0.05]) kit.add('foil', tube(0.024, 0.024, 0.09, 12).rotateX(Math.PI / 2), 1, gap.clone().multiply(put(x, 0.88, 0.55)))
  }
  kit.add('wire', hoop(0.42, 0.015, 48), '#e9c08a', put(0, h - 0.15, 0))
  return kit
}

/** Infrastructure: the bus. Computers, power, the wheels that turn it, and the wings that feed it all. */
function bus() {
  const kit = new Kit(), h = TALL[2], middle = h / 2, random = seeded(3), high = h - 0.2
  rim(kit, 0.04, '#4fcbe6')
  rim(kit, h - 0.04, '#4fcbe6')
  posts(kit, 0.07, h - 0.07)
  lid(kit, h)
  // Walls behind the two open bays, solid sides elsewhere
  kit.add('dark', eight(R - 0.34, h - 0.1), 0.55, put(0, middle, 0))
  for (const k of [1, 2, 3, 4, 5, 6]) kit.add('dark', slab(WIDE, h - 0.12, 0.1, 0.01), 0.8, side(k, middle, -0.1))
  for (const k of [0, 7]) for (const x of [-0.48, 0.48]) kit.add('dark', slab(0.03, h - 0.12, 0.34, 0.01), 0.7, side(k, middle, -0.17, x * WIDE))

  // The bay with the big reaction wheel. The wheel itself turns, so it is not part of this.
  opening(kit, 7, middle, WIDE - 0.1, high)
  kit.add('metal', hoop(0.375, 0.022, 52), 0.9, side(7, middle, -0.16).multiply(put(0, 0, 0, Math.PI / 2)))
  for (let i = 0; i < 3; i++) kit.rod('metal', V(0, 0, 0).applyMatrix4(side(7, middle, -0.24)), V(Math.sin(i * 120 * deg) * 0.4, Math.cos(i * 120 * deg) * 0.4, 0).applyMatrix4(side(7, middle, -0.2)), 0.024, 0.8, 8)
  for (const [x, y] of [[-0.34, -0.33], [0.34, -0.33], [-0.34, 0.33], [0.34, 0.33]]) kit.add('foil', tube(0.035, 0.035, 0.08, 14).rotateX(Math.PI / 2), 1, side(7, middle + y, -0.1, x))

  // Next to it, computers in their rack, ribbed to shed heat
  opening(kit, 0, middle, WIDE - 0.1, high)
  kit.add('metal', slab(WIDE - 0.12, 0.03, 0.3, 0.008), 0.9, side(0, middle, -0.16))
  for (let i = 0; i < 6; i++) {
    const at = side(0, middle + (i < 3 ? 0.2 : -0.2), -0.14, ((i % 3) - 1) * 0.262)
    kit.add('paint', slab(0.24, 0.32, 0.26, 0.015), ['#2f7fd0', '#3f97e6', '#2a70ba', '#3a8fdc', '#2768b0', '#4aa3ee'][i], at)
    for (let f = 0; f < 5; f++) kit.box('paint', [0.012, 0.27, 0.02], at.clone().multiply(put(-0.08 + f * 0.04, 0.0, 0.135)), '#1f5a9c')
    kit.add('dark', tube(0.022, 0.022, 0.05, 12).rotateX(Math.PI / 2), 2, at.clone().multiply(put(-0.06, -0.115, 0.15)))
    kit.box('glow', [0.02, 0.012, 0.01], at.clone().multiply(put(0.07, 0.125, 0.135)), random() < 0.3 ? '#ffb347' : '#46e08f')
  }

  // A radiator of mirror tiles over its heat pipes
  kit.add('tiles', slab(WIDE - 0.1, high, 0.035, 0.008), 1, side(1, middle, 0.035))
  for (const x of [-1, 1]) for (const y of [-1, 1]) kit.add('dark', tube(0.018, 0.018, 0.02, 10).rotateX(Math.PI / 2), 2, side(1, middle + y * 0.36, 0.058, x * 0.37))
  for (const y of [0.18, 0.5, 0.82]) kit.add('metal', tube(0.02, 0.02, WIDE - 0.02, 10).rotateZ(Math.PI / 2), 0.9, side(1, y * h, 0.005))

  // Gold blankets, taped and buttoned down, and a shutter that opens when it gets warm inside
  for (const k of [3, 5]) {
    kit.add('foil', blanket(WIDE - 0.08, h - 0.16), 1, side(k, middle, -0.045))
    for (const y of [-0.2, 0.2]) kit.box('foil', [WIDE - 0.08, 0.022, 0.012], side(k, middle + y, 0.012), '#ffdfae')
    for (let i = 0; i < 6; i++) kit.add('metal', tube(0.018, 0.018, 0.014, 10).rotateX(Math.PI / 2), 1, side(k, middle + (i < 3 ? 0.3 : -0.3), 0.004, ((i % 3) - 1) * 0.28))
  }
  for (let i = 0; i < 9; i++) kit.box('silver', [WIDE - 0.16, 0.085, 0.012], side(4, 0.17 + i * 0.088, 0.0).multiply(put(0, 0, 0, 0.5)))
  // Handrails for whoever comes to service it, a sun sensor and two patch antennas on the corners
  for (const a of [-67.5, 22.5]) {
    kit.rod('wire', round(a, R + 0.08, 0.24), round(a, R + 0.08, h - 0.24), 0.014, '#ffcf4a', 8)
    for (const y of [0.24, h - 0.24]) kit.rod('wire', round(a, R, y), round(a, R + 0.08, y), 0.012, '#ffcf4a', 6)
  }
  for (const a of [67.5, 157.5]) kit.add('white', tube(0.075, 0.075, 0.03, 24).rotateX(Math.PI / 2), 1, new THREE.Matrix4().makeRotationY(a * deg).multiply(put(0, h - 0.3, R + 0.03)))

  // The wings. Each is built flat with its cells facing up, then turned to the sun as one on its drive.
  for (const s of [-1, 1]) {
    const turn = new THREE.Matrix4().makeTranslation(0, middle, 0).multiply(new THREE.Matrix4().makeRotationX(50 * deg))
    const on = (x: number, y: number, z: number, rz = 0) => turn.clone().multiply(put(s * x, y, z, 0, 0, rz))
    const at = (x: number, y: number, z: number) => V(s * x, y, z).applyMatrix4(turn)
    kit.add('foil', blanket(WIDE - 0.08, h - 0.16, 0.035), 1, side(s * 2, middle, -0.045))
    kit.add('metal', tube(0.27, 0.27, 0.05, 36).rotateZ(Math.PI / 2), 0.95, on(FLAT + 0.02, 0, 0))
    for (let i = 0; i < 10; i++) kit.add('dark', new THREE.CylinderGeometry(0.018, 0.018, 0.02, 6).rotateZ(Math.PI / 2), 2.2, on(FLAT + 0.05, Math.cos(i * 36 * deg) * 0.225, Math.sin(i * 36 * deg) * 0.225))
    kit.add('dark', tube(0.15, 0.15, 0.22, 28).rotateZ(Math.PI / 2), 1.3, on(FLAT + 0.13, 0, 0))
    kit.add('foil', tube(0.165, 0.165, 0.05, 28).rotateZ(Math.PI / 2), 1, on(FLAT + 0.2, 0, 0))
    // Yoke
    const root = FLAT + 0.66
    for (const z of [-1, 1]) kit.rod('wire', at(FLAT + 0.22, 0, z * 0.08), at(root, 0, z * 0.68), 0.028, 1, 8)
    kit.rod('wire', at(root, 0, -0.9), at(root, 0, 0.9), 0.026, 1, 8)
    kit.rod('wire', at(FLAT + 0.45, 0, -0.38), at(FLAT + 0.45, 0, 0.38), 0.018, 1, 6)
    for (let i = 0; i < 3; i++) {
      const x = root + 0.48 + i * 0.91, bend = (random() - 0.5) * 0.035
      kit.add('dark', slab(0.86, 0.03, 1.89, 0.008), 1.2, on(x, 0, 0, bend))
      kit.add('cells', new THREE.PlaneGeometry(0.84, 1.87).rotateX(-Math.PI / 2), 0.9 + random() * 0.1, on(x, 0.0165, 0, bend))
      // Behind the cells: amber film, stiffeners, and the cable that brings the power home
      kit.box('paint', [0.8, 0.006, 1.83], on(x, -0.0165, 0, bend), '#b8743c')
      for (const z of [-0.6, 0, 0.6]) kit.box('dark', [0.84, 0.03, 0.035], on(x, -0.032, z, bend), 1.4)
      kit.box('wire', [0.88, 0.014, 0.05], on(x, -0.05, 0.3), 0.7)
      for (const z of [-0.62, 0.62]) {
        kit.add('metal', new THREE.CylinderGeometry(0.024, 0.024, 0.16, 10).rotateX(Math.PI / 2), 1, on(x - 0.455, 0, z))
        kit.add('foil', tube(0.03, 0.03, 0.012, 14), 1, on(x + 0.2, 0.024, z, bend))
      }
    }
  }
  return kit
}

/** The wheel in its bay, facing z. */
function wheel() {
  const kit = new Kit()
  kit.add('metal', new THREE.TorusGeometry(0.3, 0.05, 14, 56), 1.1)
  kit.add('foil', tube(0.085, 0.085, 0.13, 24).rotateX(Math.PI / 2), 1)
  kit.add('dark', tube(0.045, 0.045, 0.15, 6).rotateX(Math.PI / 2), 2)
  for (let i = 0; i < 7; i++) kit.rod('metal', V(0, 0, 0), V(Math.sin((i / 7) * Math.PI * 2) * 0.29, Math.cos((i / 7) * Math.PI * 2) * 0.29, 0), 0.022, 1, 10)
  return kit
}

/** Frameworks: what carries everything else. A ring of struts, the engine inside it, a thruster pod on each corner. */
function frame() {
  const kit = new Kit(), h = TALL[3]
  rim(kit, h - 0.04, '#7fd39a')
  kit.add('dark', eight(R - 0.05, 0.03), 0.8, put(0, h - 0.09, 0))
  lid(kit, h)
  // The adapter: the ring it was launched on, and the one it docks with
  kit.add('metal', wall([[0.67, 0], [0.67, 0.1], [0.64, 0.14]], 0.05, 56), 1)
  kit.add('foil', hoop(0.655, 0.022, 56), 1, put(0, 0.01, 0))
  for (let i = 0; i < 24; i++) kit.add('dark', new THREE.CylinderGeometry(0.018, 0.018, 0.02, 6).rotateX(Math.PI / 2), 2.4, new THREE.Matrix4().makeRotationY(i * 15 * deg).multiply(put(0, 0.055, 0.675)))
  for (let k = 0; k < 8; k++) {
    const up = round((k + 0.5) * 45, R - 0.07, h - 0.1)
    for (const t of [k, k + 1]) kit.rod('wire', round(t * 45, 0.655, 0.13), up, 0.034, 1, 12)
    kit.add('foil', ball(0.06), 1, put(up.x, up.y, up.z)).add('foil', slab(0.13, 0.09, 0.08), 1, new THREE.Matrix4().makeRotationY(k * 45 * deg).multiply(put(0, 0.15, 0.65)))
  }
  // The engine's own tank, in black and gold
  kit.add('foil', tube(0.86, 0.66, 0.42, 48, true), 1, put(0, 0.78, 0))
  kit.add('black', tube(0.66, 0.4, 0.4, 48, true), 1.2, put(0, 0.37, 0))
  for (const [y, r] of [[0.98, 0.862], [0.575, 0.668], [0.18, 0.41]]) kit.add('metal', hoop(r, 0.016, 56), 1, put(0, y, 0))
  // Its bell, browned by heat
  const bell = [[0.29, -0.47], [0.268, -0.4], [0.205, -0.26], [0.13, -0.12], [0.082, -0.03], [0.076, 0.02], [0.1, 0.1]]
  kit.add('metal', turned(bell, 44), '#b98a63')
  kit.add('dark', turned(bell.map(([x, y]) => [x - 0.012, y]).reverse(), 44), '#8a5f42')
  for (const [y, r] of [[-0.465, 0.29], [-0.33, 0.243], [-0.19, 0.172]]) kit.add('metal', hoop(r, 0.009, 44), 0.9, put(0, y, 0))
  for (let i = 0; i < 4; i++) kit.rod('wire', round(i * 90, 0.13, -0.08), round(i * 90 + 20, 0.4, 0.16), 0.014, 0.9, 6)
  // Titanium bottles between the struts, and the lines that join them
  for (const a of [0, 90, 180, 270]) {
    const p = round(a, 0.82, 0.42)
    kit.add('metal', ball(0.15), '#cfd6de', put(p.x, p.y, p.z)).add('paint', hoop(0.152, 0.012, 32), '#e8622c', put(p.x, p.y, p.z))
    kit.rod('wire', p, round(a, 0.8, 0.72), 0.013, '#e9c08a', 6)
  }
  kit.add('wire', hoop(0.8, 0.014, 60), '#e9c08a', put(0, 0.72, 0))
  // Four thruster pods
  for (const k of [1, 3, 5, 7]) {
    const at = side(k, 0.66, 0.03)
    kit.add('metal', slab(0.12, 0.32, 0.14), 0.95, at.clone().multiply(put(0, 0.12, -0.05)))
    kit.add('white', slab(0.24, 0.24, 0.2, 0.03), 1, at.clone().multiply(put(0, 0, 0.09)))
    kit.add('paint', slab(0.245, 0.05, 0.205, 0.01), '#e8622c', at.clone().multiply(put(0, 0.07, 0.09)))
    for (const [x, y, z, rx, rz] of [[0, -0.16, 0.09, Math.PI, 0], [0, 0.17, 0.09, 0, 0], [-0.17, 0, 0.09, 0, Math.PI / 2], [0.17, 0, 0.09, 0, -Math.PI / 2], [0, 0, 0.23, Math.PI / 2, 0]])
      kit.add('dark', wall([[0.022, -0.05], [0.03, 0], [0.055, 0.06]], 0.006, 18), 2, at.clone().multiply(put(x, y, z, rx, 0, rz)))
  }
  return kit
}

/**
 * The satellite. Whole, it is docked to the station; on the About page it flies free and comes apart into four
 * sections, one for each part of the tech stack. y = 0 is the ring it docks with.
 */
export function createSatellite(renderer: THREE.WebGLRenderer, base: StationMaterials) {
  const root = new THREE.Group()
  const like = (m: THREE.MeshStandardMaterial, color: number, roughness: number, plan: OnPaper) => {
    const c = m.clone()
    c.color.set(color)
    c.roughness = roughness
    c.userData.plan = plan
    return c
  }
  const skin = (map: THREE.Texture, metalness: number, roughness: number, plan: OnPaper) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, map, metalness, roughness, side: THREE.DoubleSide })
    m.userData.plan = plan
    return m
  }
  const materials = {
    ...base,
    paint: like(base.paint, 0xffffff, 0.75, {}),
    // Insulation comes in gold, black and silver.
    black: like(base.foil, 0x30333c, 0.42, { color: '#93a3c2' }),
    silver: like(base.foil, 0xd3dae2, 0.34, { color: '#e9f0f8' }),
    white: like(base.wire, 0x9a9fa8, 0.62, { color: '#ffffff' }),
    lens: like(base.wire, 0x2a4c9c, 0.08, { color: '#5f86c8' }),
    cells: skin(arrayTexture(), 0.55, 0.34, { color: '#a9c6ee', lines: true }),
    tiles: skin(tileTexture(), 0.25, 0.3, { color: '#f4f9fd' }),
    wound: skin(woundTexture(), 0.2, 0.42, { color: '#e3b78c' }),
  }
  materials.white.metalness = 0.05
  materials.cells.color.set(0x5a7599)
  materials.tiles.map!.repeat.setScalar(5)
  materials.lens.metalness = 1

  const sections = [payload, tanks, bus, frame].map((build) => {
    const group = build().build(materials)
    occlude(renderer, group, 0.72, 36)
    root.add(group)
    return { group, out: 0 }
  })
  const dish = reflector().build(materials), spinner = wheel().build(materials)
  occlude(renderer, dish, 0.5, 24)
  dish.position.set(-0.1, TALL[0] + 1.24, -0.26)
  sections[0].group.add(dish)
  const bay = new THREE.Group().add(spinner)
  bay.applyMatrix4(side(7, TALL[2] / 2, -0.12))
  sections[2].group.add(bay)

  let pulled = -1
  const at = new THREE.Vector3()
  return {
    root,
    /** Which section is pulled out toward the viewer, or -1. */
    set pulled(i: number) { pulled = i },
    /** Where the words about section `i` should point, in scene coordinates. */
    edge: (i: number) => sections[i].group.localToWorld(at.copy(round(48, R, i ? TALL[i] / 2 : 0.06))),
    /** `still` keeps it from moving on its own, for the drawing. */
    update(open: number, time: number, dt: number, still: boolean) {
      let shut = 0
      for (let i = sections.length - 1; i >= 0; i--) {
        const s = sections[i], k = THREE.MathUtils.smootherstep(open, 0.04 + (3 - i) * 0.08, 0.72 + (3 - i) * 0.08)
        s.out = near(s.out, pulled === i ? 1 : 0, 6, dt)
        // Closed, each section sits on the one below; open, they stand evenly apart.
        s.group.position.copy(TOWARD).multiplyScalar(s.out * 2.4).setY(THREE.MathUtils.lerp(shut, (3 - i) * STEP - 0.6, k) + Math.sin(time * 0.8 + i * 1.3) * 0.04 * open)
        s.group.quaternion.setFromAxisAngle(ACROSS, s.out * 0.26)
        shut += TALL[i]
      }
      if (still) return
      spinner.rotation.z = -time * 0.9
      dish.rotation.set(0.72 + Math.sin(time * 0.23) * 0.07, Math.sin(time * 0.17) * 0.35 - 0.15, 0, 'YXZ')
    },
  }
}
