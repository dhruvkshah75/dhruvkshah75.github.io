import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { cadence, galloping, HIPS, PAW, paw, reach, SHIN, THIGH } from '../gait.ts'
import type { Floor } from './floor.ts'
import { clamp01, glowing, lerp, light, smooth, STRIPS, surface } from './surface.ts'

// ---------- modelling ----------

/** Paint: colour, gloss, and how tight its highlights are. */
type Coat = readonly [r: number, g: number, b: number, gloss: number, tight: number]
const SHELL: Coat = [0.5, 0.55, 0.61, 0.5, 70]
const GRAPHITE: Coat = [0.03, 0.035, 0.043, 0.42, 34]
const STEEL: Coat = [0.26, 0.29, 0.33, 0.95, 90]
const RUBBER: Coat = [0.012, 0.013, 0.016, 0.07, 8]
const GLASS: Coat = [0.004, 0.005, 0.008, 1, 420]

function coat(g: THREE.BufferGeometry, c: Coat, place?: (m: THREE.Matrix4) => void): THREE.BufferGeometry {
  let out = g.index ? g.toNonIndexed() : g
  if (place) {
    const m = new THREE.Matrix4()
    place(m)
    out = out.applyMatrix4(m)
  }
  const n = out.attributes.position.count
  const tone = new Float32Array(n * 3)
  const finish = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) {
    tone.set([c[0], c[1], c[2]], i * 3)
    finish.set([c[3], c[4]], i * 2)
  }
  out.setAttribute('aTone', new THREE.BufferAttribute(tone, 3))
  out.setAttribute('aCoat', new THREE.BufferAttribute(finish, 2))
  return out
}

/** A side profile cut from plate, with soft machined edges. Centred on z. */
function plate(points: [number, number][], thick: number, edge: number, c: Coat, z = 0): THREE.BufferGeometry {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelThickness: edge, bevelSize: edge, bevelSegments: 4, curveSegments: 10 })
  g.translate(0, 0, z - thick / 2)
  return coat(toCreasedNormals(g, 0.75), c)
}

const at = (x: number, y: number, z: number) => (m: THREE.Matrix4) => void m.setPosition(x, y, z)
const AXIS_Z = new THREE.Matrix4().makeRotationX(Math.PI / 2)
const AXIS_X = new THREE.Matrix4().makeRotationZ(Math.PI / 2)

/** A turned part lying along an axis. */
const drum = (r: number, length: number, c: Coat, axis: 'x' | 'y' | 'z', x: number, y: number, z: number, r2 = r) => {
  const g = new THREE.CylinderGeometry(r, r2, length, 28)
  if (axis !== 'y') g.applyMatrix4(axis === 'x' ? AXIS_X : AXIS_Z)
  return coat(g, c, at(x, y, z))
}
const block = (w: number, h: number, d: number, r: number, c: Coat, x: number, y: number, z: number) => coat(new RoundedBoxGeometry(w, h, d, 3, r), c, at(x, y, z))
/** A straight rod between two points. */
function rod(a: [number, number, number], b: [number, number, number], r: number, c: Coat): THREE.BufferGeometry {
  const from = new THREE.Vector3(...a)
  const to = new THREE.Vector3(...b)
  const g = new THREE.CapsuleGeometry(r, from.distanceTo(to), 5, 12)
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())
  return coat(g, c, (m) => void m.compose(from.add(to).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)))
}

const both = (make: (side: 1 | -1) => THREE.BufferGeometry[]) => [...make(1), ...make(-1)]

function torso(): THREE.BufferGeometry {
  return mergeGeometries([
    plate([[-0.39, -0.02], [-0.375, 0.05], [-0.33, 0.07], [0.29, 0.07], [0.35, 0.045], [0.375, -0.01], [0.355, -0.05], [0.31, -0.066], [-0.33, -0.066], [-0.375, -0.05]], 0.15, 0.02, GRAPHITE),
    // lid, stepped so its joint catches the light
    plate([[-0.335, 0.085], [-0.31, 0.112], [-0.02, 0.112], [0.0, 0.122], [0.23, 0.122], [0.295, 0.085]], 0.158, 0.011, SHELL),
    plate([[-0.27, -0.088], [0.25, -0.088], [0.22, -0.1], [-0.24, -0.1]], 0.12, 0.008, GRAPHITE),
    // sensor bar at the chest, battery hatch at the back
    block(0.028, 0.082, 0.128, 0.01, GLASS, 0.394, -0.004, 0),
    drum(0.017, 0.012, STEEL, 'x', 0.41, 0.008, 0.034),
    drum(0.017, 0.012, STEEL, 'x', 0.41, 0.008, -0.034),
    drum(0.01, 0.014, GLASS, 'x', 0.411, 0.008, 0.034),
    drum(0.01, 0.014, GLASS, 'x', 0.411, 0.008, -0.034),
    block(0.02, 0.07, 0.11, 0.008, STEEL, -0.405, 0, 0),
    // lidar
    drum(0.046, 0.016, GRAPHITE, 'y', -0.13, 0.133, 0),
    drum(0.041, 0.034, GLASS, 'y', -0.13, 0.156, 0),
    drum(0.044, 0.01, STEEL, 'y', -0.13, 0.178, 0),
    // neck
    drum(0.044, 0.026, GRAPHITE, 'y', 0.29, 0.138, 0),
    rod([0.29, 0.15, 0], [0.4, 0.262, 0], 0.027, GRAPHITE),
    rod([0.335, 0.14, 0.024], [0.415, 0.23, 0.02], 0.008, STEEL),
    rod([0.335, 0.14, -0.024], [0.415, 0.23, -0.02], 0.008, STEEL),
    drum(0.034, 0.078, STEEL, 'z', 0.4, 0.265, 0),
    ...both((s) => [
      block(0.36, 0.088, 0.016, 0.007, SHELL, -0.005, 0.012, s * 0.1),
      ...[0, 1, 2, 3, 4].map((i) => block(0.007, 0.046, 0.006, 0.002, GRAPHITE, -0.155 + i * 0.016, 0.012, s * 0.1085)),
      rod([-0.25, 0.158, s * 0.062], [0.12, 0.158, s * 0.062], 0.0075, STEEL),
      ...[-0.24, -0.02, 0.11].map((x) => rod([x, 0.12, s * 0.062], [x, 0.158, s * 0.062], 0.006, STEEL)),
      ...[0.29, -0.29].flatMap((x) => [
        drum(0.05, 0.13, GRAPHITE, 'x', x, -0.004, s * 0.118),
        drum(0.036, 0.142, STEEL, 'x', x, -0.004, s * 0.118),
        drum(0.062, 0.062, GRAPHITE, 'z', x, 0, s * 0.178),
        drum(0.066, 0.02, STEEL, 'z', x, 0, s * 0.166),
      ]),
    ]),
  ])
}

function head(): THREE.BufferGeometry {
  return mergeGeometries([
    plate([[-0.075, -0.012], [-0.08, 0.026], [-0.052, 0.054], [0.02, 0.058], [0.05, 0.044], [0.072, 0.006], [0.136, -0.012], [0.142, -0.032], [0.126, -0.046], [-0.04, -0.046]], 0.084, 0.014, SHELL),
    plate([[-0.05, -0.054], [0.125, -0.056], [0.108, -0.072], [-0.02, -0.078]], 0.07, 0.007, GRAPHITE),
    // visor
    plate([[0.02, 0.063], [0.052, 0.05], [0.079, 0.004], [0.062, -0.006], [0.028, 0.03]], 0.092, 0.011, GLASS),
    block(0.02, 0.024, 0.042, 0.008, GLASS, 0.158, -0.02, 0),
    ...both((s) => [
      drum(0.027, 0.012, GRAPHITE, 'z', -0.022, 0.006, s * 0.06),
      drum(0.017, 0.016, STEEL, 'z', -0.022, 0.006, s * 0.061),
      // ears: two swept antenna fins
      plate([[-0.034, 0], [0.026, 0], [0.012, 0.04], [-0.02, 0.098], [-0.034, 0.05]], 0.004, 0.003, GRAPHITE).applyMatrix4(
        new THREE.Matrix4().makeRotationX(s * 0.3).setPosition(-0.04, 0.062, s * 0.04),
      ),
    ]),
  ])
}

const thigh = (s: 1 | -1) =>
  mergeGeometries([
    plate([[-0.05, 0.012], [-0.036, 0.042], [0, 0.052], [0.036, 0.042], [0.05, 0.012], [0.03, -0.27], [0.012, -THIGH - 0.018], [-0.014, -THIGH - 0.018], [-0.028, -0.27]], 0.026, 0.007, GRAPHITE),
    plate([[-0.036, 0.018], [0, 0.036], [0.036, 0.018], [0.028, -0.16], [0.012, -0.236], [-0.012, -0.236], [-0.024, -0.16]], 0.01, 0.007, SHELL, s * 0.026),
    drum(0.026, 0.018, STEEL, 'z', 0, 0, s * 0.036),
    drum(0.012, 0.022, GLASS, 'z', 0, 0, s * 0.037),
    drum(0.034, 0.052, STEEL, 'z', 0, -THIGH, 0),
    drum(0.02, 0.06, GRAPHITE, 'z', 0, -THIGH, 0),
  ])

const shin = () =>
  mergeGeometries([
    drum(0.0145, SHIN - 0.03, STEEL, 'y', 0, -SHIN / 2, 0, 0.0105),
    plate([[-0.016, 0.008], [0.02, 0.008], [0.017, -0.1], [0.008, -0.15], [-0.01, -0.12]], 0.022, 0.006, SHELL),
    drum(0.018, 0.03, GRAPHITE, 'y', 0, -SHIN + 0.034, 0, 0.022),
    coat(new THREE.SphereGeometry(0.031, 22, 14), RUBBER, (m) => void m.makeScale(1.12, 0.84, 1).setPosition(0.002, -SHIN, 0)),
  ])

// ---------- materials ----------

const BODY = /* glsl */ `
varying vec3 vTone;
varying vec2 vCoat;
/** What the paint reflects: the ceiling strips, the lit wall, the beacons, a dark floor. */
vec3 around(vec3 P, vec3 R) {
  vec3 c = mix(vec3(.004, .006, .01), vec3(.02, .03, .046), smoothstep(-.3, .6, R.y)) * (.3 + .7 * uAmbient);
  if (uStripAt.y > 0. && R.y > .06) {
    vec3 q = P + R * ((uStripAt.z - P.y) / R.y);
    int i = int(floor((q.x - uStripAt.x) / uStripAt.y + .5));
    if (i >= 0 && i < ${STRIPS}) {
      float dx = abs(q.x - uStripAt.x - float(i) * uStripAt.y);
      c += vec3(.72, .88, 1.) * uStrip[i] * 3.4 * smoothstep(.8, .55, dx) * smoothstep(.34, .1, abs(q.z - uStripAt.w));
    }
  }
  if (uWall.w > .01 && R.z < -.04 && P.z > 0.) {
    vec3 q = P - R * (P.z / R.z);
    float hit = smoothstep(uWall.x + .5, uWall.x - .5, abs(q.x)) * smoothstep(uWall.y - .5, uWall.y + .2, q.y) * smoothstep(uWall.z + .5, uWall.z - .2, q.y);
    c += vec3(.8, .91, 1.) * hit * uWall.w * .8;
  }
  for (int i = 0; i < 2; i++) c += vec3(1., .1, .05) * uBeacon[i].w * .5 * pow(max(dot(R, normalize(uBeacon[i].xyz - P + 1e-4)), 0.), 40.);
  if (uDown.w > .01) c += uDownTint * uDown.w * .35 * pow(max(dot(R, normalize(uDown.xyz - P)), 0.), 60.);
  return c;
}
void main() {
  vec3 N = normalize(vN);
  vec3 c = lit(vTone, N, vCoat.x, vCoat.y);
  vec3 P = unmirror(vP), V = normalize(unmirror(cameraPosition) - P);
  if (uMirror.x > .5) N.y = -N.y;
  float facing = clamp(dot(N, V), 0., 1.);
  float F = mix(.05 + .5 * step(.9, vCoat.x) * step(.02, vTone.r), 1., pow(1. - facing, 5.));
  c += around(P, reflect(-V, N)) * F * vCoat.x * 1.7;
  gl_FragColor = finish(c);
}`

const EYE = /* glsl */ `
uniform float uEye;
void main() {
  float d = length(vUv - .5) * 2.;
  float ring = smoothstep(.98, .86, d) * smoothstep(.56, .7, d);
  float core = smoothstep(.5, .3, d);
  if (d > 1.) discard;
  gl_FragColor = finish(vec3(.74, .9, 1.) * (ring * 3.4 + core * 5.5) * uEye + vec3(.01, .014, .02));
}`

const BEAM = /* glsl */ `
uniform float uBeam;
void main() {
  vec3 V = normalize(cameraPosition - vP);
  vec3 N = normalize(vN);
  float edge = pow(clamp(abs(dot(N, V)), 0., 1.), 1.7);
  float along = clamp(vUv.y, 0., 1.);
  float dust = .75 + .25 * sin(vP.x * 5.1 + uTime * .7) * sin(vP.y * 6.3 - uTime * .5) * sin(vP.z * 5.7);
  gl_FragColor = vec4(vec3(.7, .86, 1.) * edge * pow(along, 2.6) * dust * uBeam * .34, 1.);
}`

// ---------- the dog ----------

const RIG = { neck: new THREE.Vector3(0.4, 0.265, 0), tail: new THREE.Vector3(-0.375, 0.075, 0) }
const m0 = new THREE.Matrix4()
const m1 = new THREE.Matrix4()
const v0 = new THREE.Vector3()
const v1 = new THREE.Vector3()

export class Watchdog {
  readonly group = new THREE.Group()
  /** World position of the ground under its body, and heading (0 = facing +x). */
  x = 0
  z = 1.4
  yaw = 0
  /** Metres per second along the heading. */
  speed = 0
  /** World units per metre. */
  scale = 2
  /** 0 standing, 1 sitting. */
  sit = 0
  /** Nose down to the floor or up at something: extra body pitch, radians. */
  bow = 0
  /** How bright the eyes are, how strong their beams, how happy the tail. */
  eyes = 1
  beams = 0
  joy = 0
  /** How much of the beams shows in the air. */
  haze = 1
  floor: Floor | null = null
  /** What it is looking at, in world units. */
  readonly gaze = new THREE.Vector3(0, 0, 10)

  private stride = 0
  private lastYaw = 0
  private turning = 0
  private headYaw = 0
  private headPitch = 0
  private headRoll = 0
  private blink = 3
  private wag = 0
  private readonly eyeU = { value: 1 }
  private readonly beamU = { value: 0 }
  private readonly tailU = { value: new THREE.Vector4() }
  private readonly parts: { solid: THREE.Mesh; ghost: THREE.Mesh | null }[] = []
  private readonly root = new THREE.Matrix4()
  private readonly trunk = new THREE.Matrix4()
  private readonly skull = new THREE.Matrix4()

  constructor(clip: THREE.IUniform<THREE.Vector3>) {
    const paint = (mirror?: THREE.IUniform<THREE.Vector3>, vertex = '', declare = '') =>
      surface({
        mirror,
        uniforms: { uTail: this.tailU },
        declare: `attribute vec3 aTone; attribute vec2 aCoat; varying vec3 vTone; varying vec2 vCoat; ${declare}`,
        vertex: `vTone = aTone; vCoat = aCoat; ${vertex}`,
        fragment: BODY,
      })
    const solid = paint()
    const ghost = paint(clip)
    const add = (g: THREE.BufferGeometry, a: THREE.Material = solid, b: THREE.Material | null = ghost) => {
      const pair = { solid: new THREE.Mesh(g, a), ghost: b ? new THREE.Mesh(g, b) : null }
      for (const m of [pair.solid, pair.ghost]) {
        if (!m) continue
        m.matrixAutoUpdate = false
        m.frustumCulled = false
        this.group.add(m)
      }
      if (pair.ghost) pair.ghost.renderOrder = -2
      this.parts.push(pair)
    }
    // the order here is the order pose() fills in
    add(torso())
    add(head())
    const thighs = { '-1': thigh(-1), '1': thigh(1) }
    const lower = shin()
    for (const h of HIPS) add(thighs[h.z > 0 ? '1' : '-1'])
    for (let i = 0; i < 4; i++) add(lower)

    // tail: a whip antenna that bends with its own momentum
    const bend = `
float u = clamp(position.y / .3, 0., 1.);
vec3 p = position;
p.x -= u * u * (.12 + uTail.y); p.z += u * u * uTail.x; p.y -= u * u * .05;
w = m * vec4(p, 1.);`
    const whip = mergeGeometries([drum(0.0075, 0.3, GRAPHITE, 'y', 0, 0.15, 0, 0.011), coat(new THREE.SphereGeometry(0.014, 14, 10), GLASS, at(0, 0.3, 0))])
    add(whip, paint(undefined, bend, 'uniform vec4 uTail;'), paint(clip, bend, 'uniform vec4 uTail;'))

    // eyes, chest name plate, beams
    const eyeMaterial = (mirror?: THREE.IUniform<THREE.Vector3>) => surface({ mirror, uniforms: { uEye: this.eyeU }, fragment: EYE, params: { side: THREE.DoubleSide } })
    const eye = new THREE.CircleGeometry(0.0175, 28)
    const eyes = mergeGeometries(
      [1, -1].map((s) => eye.clone().applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2).premultiply(new THREE.Matrix4().makeRotationZ(0.5)).setPosition(0.0855, 0.038, s * 0.0285))),
    )
    add(eyes, eyeMaterial(), eyeMaterial(clip))

    const beam = new THREE.CylinderGeometry(0.02, 1.05, 5.4, 40, 1, true).translate(0, -2.7, 0)
    const beams = mergeGeometries(
      [1, -1].map((s) => beam.clone().applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI / 2 - 0.04).setPosition(0.09, 0.036, s * 0.0285))),
    )
    add(beams, surface({ uniforms: { uBeam: this.beamU }, fragment: BEAM, params: { ...glowing, side: THREE.DoubleSide } }), null)

    const label = this.label()
    const decal = mergeGeometries([
      new THREE.PlaneGeometry(0.2, 0.05).translate(0.055, 0.012, 0.1088),
      new THREE.PlaneGeometry(0.2, 0.05).rotateY(Math.PI).translate(0.055, 0.012, -0.1088),
    ])
    add(
      decal,
      surface({
        uniforms: { uLabel: { value: label } },
        fragment: 'uniform sampler2D uLabel; void main() { float a = texture2D(uLabel, vUv).a; if (a < .4) discard; gl_FragColor = finish(lit(vec3(.03, .035, .045), normalize(vN), .2, 30.)); }',
      }),
      null,
    )
  }

  private label(): THREE.CanvasTexture {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 128
    const ctx = c.getContext('2d')!
    ctx.font = '800 104px "Sofia Sans Extra Condensed Variable"'
    ctx.letterSpacing = '6px'
    ctx.textBaseline = 'middle'
    ctx.fillText('WATCHDOG', 6, 70)
    ctx.fillRect(404, 26, 10, 78)
    ctx.fillText('01', 432, 70)
    const t = new THREE.CanvasTexture(c)
    t.anisotropy = 8
    return t
  }

  // ---- getting about ----

  /** Walk or run to a spot, then turn to a heading. Returns true once it is there and facing it. */
  goTo(x: number, z: number, heading: number, dt: number, rush = false): boolean {
    const dx = (x - this.x) / this.scale
    const dz = (z - this.z) / this.scale
    const far = Math.hypot(dx, dz)
    const there = far < 0.06
    const want = there ? heading : Math.atan2(-dz, dx)
    let turn = (((want - this.yaw + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) - Math.PI
    if (Math.abs(turn) < 0.01) turn = 0
    if ((there && !turn) || this.sit > 0.25) {
      this.speed = lerp(this.speed, 0, Math.min(1, dt * 10))
      return there && !turn
    }
    this.yaw += Math.sign(turn) * Math.min(Math.abs(turn), dt * (rush ? 7 : 4.6))
    const top = rush ? 4.4 : far > 2.4 ? 2.6 : 1.35
    const goal = there ? 0 : Math.min(top, Math.sqrt(far * 5)) * Math.max(0, Math.cos(turn)) ** 2
    this.speed += Math.max(-dt * 9, Math.min(dt * (rush ? 7 : 3.4), goal - this.speed))
    this.x += Math.cos(this.yaw) * this.speed * dt * this.scale
    this.z -= Math.sin(this.yaw) * this.speed * dt * this.scale
    return false
  }

  /** Work out every joint for this instant and place all the parts. */
  pose(dt: number, t: number) {
    const { scale } = this
    const ground = this.floor?.y ?? 0
    const swing = (((this.yaw - this.lastYaw + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) - Math.PI
    this.lastYaw = this.yaw
    if (dt) this.turning = lerp(this.turning, Math.min(4, Math.abs(swing) / dt), Math.min(1, dt * 10))
    // turning on the spot still takes steps
    const pace = Math.max(Math.abs(this.speed), this.turning * 0.16)
    const speed = this.speed || 0
    this.stride = (this.stride + dt * cadence(pace)) % 1
    if (pace < 0.03) this.stride = lerp(this.stride, 0, Math.min(1, dt * 6))
    const g = galloping(pace)
    const moving = clamp01(pace * 2)
    const beat = this.stride * Math.PI * 2

    // ---- body ----
    const s = smooth(0, 1, this.sit)
    const breathe = Math.sin(t * 1.9) * 0.0035 * (1 - moving)
    const height = lerp(lerp(0.475, 0.44, g), 0.335, s) + breathe + Math.sin(beat * 2) * 0.008 * moving * (1 - g) + Math.sin(beat + 0.6) * 0.045 * g
    const pitch = s * 0.5 + this.bow * (1 - s) + Math.sin(beat + 2.2) * 0.15 * g + Math.sin(beat * 2 + 1) * 0.012 * moving * (1 - g)
    const roll = Math.sin(beat) * 0.03 * moving * (1 - g)

    this.root.makeRotationY(this.yaw).scale(v0.setScalar(scale)).setPosition(this.x, ground, this.z)
    this.trunk.copy(this.root).multiply(m0.makeTranslation(-0.05 * s, height, 0)).multiply(m0.makeRotationZ(pitch)).multiply(m0.makeRotationX(roll))
    this.put(0, this.trunk)

    // ---- head: turn towards whatever has its attention ----
    v0.copy(this.gaze)
    m0.copy(this.trunk).invert()
    v0.applyMatrix4(m0).sub(RIG.neck).normalize()
    const k = Math.min(1, dt * 7)
    const aside = Math.atan2(-v0.z, v0.x)
    this.headYaw = lerp(this.headYaw, Math.max(-1.35, Math.min(1.35, aside)), k)
    this.headPitch = lerp(this.headPitch, Math.max(-0.75, Math.min(0.8, Math.asin(Math.max(-1, Math.min(1, v0.y))))), k)
    this.headRoll = lerp(this.headRoll, Math.sin(t * 0.43) > 0.72 ? 0.22 * s : 0, Math.min(1, dt * 4))
    this.skull
      .copy(this.trunk)
      .multiply(m0.makeTranslation(RIG.neck.x, RIG.neck.y, RIG.neck.z))
      .multiply(m0.makeRotationY(this.headYaw))
      .multiply(m0.makeRotationZ(this.headPitch))
      .multiply(m0.makeRotationX(this.headRoll))
      .multiply(m0.makeTranslation(0.045, 0.018, 0))
    this.put(1, this.skull)

    // ---- legs: from the paw up ----
    HIPS.forEach((hip, i) => {
      const step = paw(i, this.stride, pace * (Math.sign(speed) || 1))
      const front = hip.x > 0
      const hx = -0.05 * s + hip.x * Math.cos(pitch)
      const hy = height + hip.x * Math.sin(pitch)
      const hz = hip.z
      // sitting, the hind paws come forward under the body and the front ones stay put
      const rest = front ? lerp(0, 0.02, s) : lerp(0, 0.16, s)
      const fx = hip.x + rest + step.x * moving
      const fy = PAW + step.y
      const bend = reach(fx - hx, fy - hy)
      m1.copy(this.root).multiply(m0.makeTranslation(hx, hy, hz))
      this.put(2 + i, m0.makeRotationZ(bend.thigh).premultiply(m1))
      const kx = hx + THIGH * Math.sin(bend.thigh)
      const ky = hy - THIGH * Math.cos(bend.thigh)
      m1.copy(this.root).multiply(m0.makeTranslation(kx, ky, hz))
      this.put(6 + i, m0.makeRotationZ(bend.shin).premultiply(m1))
      if (this.floor) {
        v1.set(fx, 0, hz).applyMatrix4(this.root)
        this.floor.feet.value[i].set(v1.x, v1.z, Math.max(0, 1 - step.y * 14))
      }
    })

    // ---- tail, eyes, beams ----
    this.wag += dt * lerp(5, 17, this.joy)
    this.tailU.value.set(Math.sin(this.wag) * lerp(0.03, 0.15, this.joy) - clamp01(this.turning) * 0.05 * Math.sign(swing), 0.02 + pace * 0.02, 0, 0)
    this.put(10, m1.copy(this.trunk).multiply(m0.makeTranslation(RIG.tail.x, RIG.tail.y, 0)).multiply(m0.makeRotationZ(0.42)))
    this.blink -= dt
    if (this.blink < -0.13) this.blink = 1.8 + Math.random() * 3.6
    this.eyeU.value = this.eyes * (this.blink < 0 ? 0.08 : 1)
    this.beamU.value = this.beams * this.haze
    this.put(11, this.skull)
    this.put(12, this.skull)
    this.parts[12].solid.visible = this.beams > 0.01
    this.put(13, this.trunk)

    const e = this.skull.elements
    v0.set(0.1, 0.036, 0).applyMatrix4(this.skull)
    light.uHead.value.set(v0.x, v0.y, v0.z, this.beams * 7)
    light.uHeadDir.value.set(e[0], e[1], e[2]).normalize()
    if (this.floor) this.floor.body.value.set(this.x, this.z, 0.42 * scale, 1)
  }

  /** Centre of its back, in world units: for the camera to follow and the cursor to find. */
  middle(out: THREE.Vector3): THREE.Vector3 {
    return out.set(this.x, (this.floor?.y ?? 0) + 0.5 * this.scale, this.z)
  }

  private put(i: number, m: THREE.Matrix4) {
    const { solid, ghost } = this.parts[i]
    solid.matrix.copy(m)
    solid.matrixWorldNeedsUpdate = true
    if (!ghost) return
    const y = 2 * (this.floor?.y ?? 0)
    ghost.matrix.set(1, 0, 0, 0, 0, -1, 0, y, 0, 0, 1, 0, 0, 0, 0, 1).multiply(m)
    ghost.matrixWorldNeedsUpdate = true
  }

  set visible(on: boolean) {
    this.group.visible = on
    if (!on) light.uHead.value.w = 0
  }
}
