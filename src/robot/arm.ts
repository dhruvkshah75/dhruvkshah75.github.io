// The arm that brings the robot. A trolley carries it along a track that runs across the whole page: its gear turns on the
// track's rack, a cable chain follows it, and hoses, piston and suction cups move with the joints.
//
// It was modelled in Claude 3D Builds; scripts/arm.py makes arm.bin from that. Lengths are centimetres. In every link its
// joint is at 0, and the long ones point up from there.
import { BufferAttribute, BufferGeometry, Group, InstancedMesh, Matrix4, Mesh, Vector2, Vector3, type Object3D } from 'three'
import type { Part } from './model.ts'
import type { Shade } from './shade.ts'

export type Link = 'track' | 'pinion' | 'trolley' | 'chain' | 'shoulder' | 'upper' | 'fore' | 'wrist' | 'tool' | 'cup' | 'barrel' | 'rod'

/** The same numbers are in scripts/arm.py: the two links, from the wrist down to the cups, the cups, and the gear. */
const UPPER = 12.5, FORE = 14.5, PLATE = 5.9, CUP = 2.3, CUPS = [3.8, 2.35], GEAR = new Vector3(-6.6, -3.54, -6.9), RADIUS = 1.59155
/** How long a piece of the track is, and where the cable chain lies on it: its links, the two rows and their height. */
const PIECE = 30, CHAIN = { link: 1.4, most: 110, near: -6, far: -9.6, y: 2.65, from: 0.8, right: 11 }
/** The eyes of the piston, on the upper arm and on the forearm. */
const PISTON = [new Vector3(3, 4.5, 3.15), new Vector3(-0.45, -2.56, 3.15)]
/**
 * The places that each hose passes: out of the shoulder, in a loose bend down the back of the upper arm, through two
 * clamps, into the hand. With each comes the direction in which it does, and how far it keeps to that before and after.
 */
const HOSES: { radius: number; paint: number; way: [link: Link, at: number[], to: number[], before: number, after: number][] }[] = [
  { radius: 0.35, paint: 4, way: [['shoulder', [-3.37, -2.35, 0.9], [-0.82, -0.57, 0], 0, 3.2], ['upper', [6, 6.6, -1.7], [0, 1, -0.1], 2.6, 3.4], ['fore', [0.2, -4.7, -2.05], [1, 0.12, 0], 2.6, 2.2], ['fore', [3.46, 0.2, -2.17], [0, 1, 0], 2.4, 1.4], ['fore', [2.73, 5, -0.82], [0, 1, 0], 1.4, 2.4], ['tool', [-3.06, -4.68, -0.7], [1, 0, 0], 2.4, 0]] },
  { radius: 0.25, paint: 2, way: [['shoulder', [-3.37, -2.35, 2], [-0.82, -0.57, 0], 0, 2.8], ['upper', [5.2, 6.8, -1.4], [0, 1, -0.1], 2.6, 3.2], ['fore', [0.2, -4.1, -1.62], [1, 0.12, 0], 2.6, 2.2], ['fore', [3.46, 0.2, -1.29], [0, 1, 0], 2.2, 1.4], ['fore', [2.73, 5, 0.06], [0, 1, 0], 1.4, 2.4], ['tool', [-3.06, -4.68, 0.4], [1, 0, 0], 2.4, 0]] },
]

/** How the arm is held. anime.js moves these numbers, and everything else follows from them. */
export interface Hold {
  /** Where the trolley is on the track, and the height of the cups on the page. */
  x: number; y: number
  /** Which way the arm points, where 0 is to the right and below 0 toward the viewer, and how far it reaches there. */
  turn: number; reach: number
  /** How far the hand tips up, how much of their length the cups have, and whether the hand stays straight while the arm turns. */
  lean: number; cups: number; straight: number
  /** 0 while it carries something and has to stay level, 1 when it may also tip by itself to keep clear of the forearm. */
  free: number
  lamp: number
}

export type Arm = ReturnType<typeof createArm>

export function createArm(parts: Record<Link, Part>, { live, hose }: Pick<Shade, 'live' | 'hose'>) {
  const power = { value: 0 }, flank = new Vector3()
  const root = new Group(), ride = new Group()
  const solid = (name: Link, parent: Object3D) => {
    const mesh = new Mesh(parts[name].geometry, live(parts[name].unit, power))
    mesh.frustumCulled = false
    parent.add(mesh)
    return mesh
  }
  const many = (name: Link, count: number) => {
    const mesh = new InstancedMesh(parts[name].geometry, live(parts[name].unit, power), count)
    mesh.frustumCulled = false
    root.add(mesh)
    return mesh
  }
  const joint = (name: Link, parent: Object3D) => {
    const g = new Group()
    g.name = name
    parent.add(g)
    solid(name, g)
    return g
  }
  const track = many('track', 12), chain = many('chain', CHAIN.most)
  /** Where the cable chain is fixed: beyond the left edge. */
  let anchor = -60
  const trolley = joint('trolley', ride), gear = joint('pinion', trolley), shoulder = joint('shoulder', ride)
  const upper = joint('upper', shoulder), fore = joint('fore', upper), wrist = joint('wrist', fore), tool = joint('tool', wrist), barrel = joint('barrel', upper), rod = joint('rod', upper)
  const cups = [-1, 1].flatMap((x) => [-1, 1].map((z) => {
    const g = joint('cup', tool)
    g.position.set(x * CUPS[0], -PLATE, z * CUPS[1])
    return g
  }))
  root.add(ride)
  gear.position.copy(GEAR)
  fore.position.y = UPPER
  wrist.position.y = FORE
  barrel.position.copy(PISTON[0])

  const links: Partial<Record<Link, Object3D>> = { shoulder, upper, fore, tool }
  const hoses = HOSES.map(({ radius, paint, way }) => {
    const material = hose(paint, radius, flank, way.map(([, , , before, after]) => new Vector2(before, after))), mesh = new Mesh(cord(way.length - 1, 9), material)
    mesh.frustumCulled = false
    return { mesh, size: material.uniforms.size, way: way.map(([link, at, to]) => ({ link: links[link]!, at: new Vector3(...at), to: new Vector3(...to).normalize() })), to: material.uniforms as Record<'place' | 'way', { value: Vector3[] }> }
  })

  const m = new Matrix4(), v = new Vector3(), hand = new Vector3()
  return {
    root,
    /** The hoses are worked out on the page itself, so they stand beside the arm. */
    hoses: hoses.map((h) => h.mesh),
    /** Lays out the track for a page that is so wide. */
    fit(wide: number) {
      track.count = Math.min(12, Math.ceil(wide / PIECE / 2) * 2 + 1)
      for (let i = 0; i < track.count; i++) track.setMatrixAt(i, m.makeTranslation((i - (track.count - 1) / 2) * PIECE, 0, 0))
      track.instanceMatrix.needsUpdate = true
      anchor = -wide / 2 - 2
      chain.count = Math.min(CHAIN.most, Math.round((2 * CHAIN.right + 7 - anchor) / CHAIN.link))
    },
    /** Puts everything in its place and returns where the middle of the cups is. */
    set(to: Hold) {
      const size = root.scale.x, x = (to.x - root.position.x) / size
      ride.position.x = x
      gear.rotation.z = (x + GEAR.x) / RADIUS
      power.value = to.lamp

      // Shoulder, elbow and wrist: the elbow hangs on the side away from where the arm points.
      const long = PLATE + CUP * to.cups, low = (root.position.y - to.y) / size - long, lean = to.lean + to.free * Math.min(0.24, Math.max(0, 6 - low) * 0.09)
      const out = to.reach - Math.sin(lean) * long, down = (to.y - root.position.y) / size + Math.cos(lean) * long
      const far = Math.min(UPPER + FORE - 0.05, Math.hypot(out, down))
      const a = Math.atan2(down, out) - Math.acos((UPPER * UPPER + far * far - FORE * FORE) / (2 * UPPER * far)), b = Math.acos((UPPER * UPPER + FORE * FORE - far * far) / (2 * UPPER * FORE))
      shoulder.rotation.y = to.turn
      upper.rotation.z = a - Math.PI / 2
      fore.rotation.z = Math.PI - b
      wrist.rotation.z = b - a - Math.PI / 2 + lean
      tool.rotation.y = -to.turn * to.straight
      for (const c of cups) c.scale.y = to.cups

      // The piston reaches from the upper arm to the end of the forearm behind the elbow.
      v.copy(PISTON[1]).applyAxisAngle(AXIS, fore.rotation.z)
      v.y += UPPER
      rod.position.copy(v)
      v.sub(PISTON[0])
      barrel.rotation.z = -Math.atan2(v.x, v.y)
      rod.rotation.z = barrel.rotation.z + Math.PI

      // The cable chain: to the right from the trolley, round in a half circle, and back to its fixed end.
      const from = x + CHAIN.from, r = (CHAIN.near - CHAIN.far) / 2, round = Math.PI * r, end = (chain.count * CHAIN.link - round + from + anchor) / 2
      for (let i = 0; i < chain.count; i++) {
        const s = (i + 0.5) * CHAIN.link, t = (s - (end - from)) / r
        if (t < 0) m.makeTranslation(from + s, CHAIN.y, CHAIN.near)
        else if (t < Math.PI) m.makeRotationY(t).setPosition(end + Math.sin(t) * r, CHAIN.y, CHAIN.far + r + Math.cos(t) * r)
        else m.makeTranslation(end - (t - Math.PI) * r, CHAIN.y, CHAIN.far)
        chain.setMatrixAt(i, m)
      }
      chain.instanceMatrix.needsUpdate = true

      root.updateMatrixWorld(true)
      flank.set(Math.sin(to.turn), 0, Math.cos(to.turn))
      for (const hose of hoses) {
        hose.size.value = size
        hose.way.forEach(({ link, at, to }, i) => {
          hose.to.place.value[i].copy(at).applyMatrix4(link.matrixWorld)
          hose.to.way.value[i].copy(to).transformDirection(link.matrixWorld)
        })
      }
      return hand.set(0, -PLATE - CUP * to.cups, 0).applyMatrix4(tool.matrixWorld)
    },
  }
}

const AXIS = new Vector3(0, 0, 1)

/** The mesh of a hose: `along` runs from 0 to the number of spans between its places, and shade.ts bends it. */
function cord(spans: number, sides: number) {
  const steps = spans * 14, along = new Float32Array((steps + 1) * (sides + 1)), around = new Float32Array(along.length * 2), corners: number[] = []
  for (let i = 0; i <= steps; i++) for (let k = 0; k <= sides; k++) {
    const at = i * (sides + 1) + k, a = (k / sides) * Math.PI * 2
    along[at] = i / 14
    around.set([Math.cos(a), Math.sin(a)], at * 2)
    if (i < steps && k < sides) corners.push(at, at + sides + 1, at + 1, at + 1, at + sides + 1, at + sides + 2)
  }
  const g = new BufferGeometry()
  // three.js counts the points by their places.
  g.setAttribute('position', new BufferAttribute(new Float32Array(along.length * 3), 3))
  g.setAttribute('along', new BufferAttribute(along, 1))
  g.setAttribute('around', new BufferAttribute(around, 2))
  g.setIndex(corners)
  return g
}
