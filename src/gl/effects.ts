import * as THREE from 'three'
import { AZURE, glowing, ICE, light, surface } from './surface.ts'

const SPARKS = 320

/** Hot metal thrown from a short circuit: streaks that fall, bounce, and show in the floor. */
export class Sparks {
  readonly lines: THREE.LineSegments
  private readonly pos = new Float32Array(SPARKS * 3)
  private readonly vel = new Float32Array(SPARKS * 3)
  private readonly life = new Float32Array(SPARKS)
  private readonly points = new Float32Array(SPARKS * 4 * 3)
  private readonly heat = new Float32Array(SPARKS * 4)
  private next = 0

  constructor() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.points, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aHeat', new THREE.BufferAttribute(this.heat, 1).setUsage(THREE.DynamicDrawUsage))
    this.lines = new THREE.LineSegments(
      g,
      new THREE.ShaderMaterial({
        ...glowing,
        vertexShader: 'attribute float aHeat; varying float vHeat; void main() { vHeat = aHeat; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
        fragmentShader: 'varying float vHeat; void main() { gl_FragColor = vec4(mix(vec3(1., .2, .04), vec3(1., .78, .5), smoothstep(.25, 1., vHeat)) * vHeat * 7., 1.); }',
      }),
    )
    this.lines.frustumCulled = false
    this.lines.visible = false
  }

  burst(x: number, y: number, z: number, count: number, force: number) {
    this.lines.visible = true
    for (let n = 0; n < count; n++) {
      const i = this.next++ % SPARKS
      const a = Math.random() * Math.PI * 2
      const up = Math.random()
      const f = force * (0.25 + Math.random() ** 2)
      this.pos.set([x, y, z], i * 3)
      this.vel.set([Math.cos(a) * f, up * f * 0.9 - 0.4, Math.abs(Math.sin(a)) * f * 0.8 + 0.6], i * 3)
      this.life[i] = 0.5 + Math.random() * 1.1
    }
  }

  frame(dt: number, floor: number) {
    if (!this.lines.visible) return
    let any = false
    for (let i = 0; i < SPARKS; i++) {
      const p = i * 3
      if (this.life[i] <= 0) {
        this.heat.fill(0, i * 4, i * 4 + 4)
        continue
      }
      any = true
      this.life[i] -= dt
      this.vel[p + 1] -= 11 * dt
      for (let c = 0; c < 3; c++) this.pos[p + c] += this.vel[p + c] * dt
      if (this.pos[p + 1] < floor + 0.01 && this.vel[p + 1] < 0) {
        this.pos[p + 1] = floor + 0.01
        this.vel[p + 1] *= -0.38
        this.vel[p] *= 0.6
        this.vel[p + 2] *= 0.6
      }
      const h = Math.min(1, this.life[i] * 1.6)
      const k = 0.028
      const head = [this.pos[p], this.pos[p + 1], this.pos[p + 2]]
      const tail = [head[0] - this.vel[p] * k, Math.max(floor, head[1] - this.vel[p + 1] * k), head[2] - this.vel[p + 2] * k]
      this.points.set([...head, ...tail, head[0], 2 * floor - head[1], head[2], tail[0], 2 * floor - tail[1], tail[2]], i * 12)
      this.heat.set([h, h * 0.1, h * 0.25, 0], i * 4)
    }
    this.lines.visible = any
    this.lines.geometry.attributes.position.needsUpdate = true
    this.lines.geometry.attributes.aHeat.needsUpdate = true
  }
}

const ARCS = 48

/** Votes and copies travelling between racks: a pulse of light along an arch. */
export class Arcs {
  readonly mesh: THREE.Mesh
  private readonly from: THREE.InstancedBufferAttribute
  private readonly to: THREE.InstancedBufferAttribute
  private readonly when: THREE.InstancedBufferAttribute
  private next = 0

  constructor() {
    const g = new THREE.InstancedBufferGeometry()
    const pos: number[] = []
    const index: number[] = []
    const n = 40
    for (let i = 0; i <= n; i++) pos.push(i / n, -1, 0, i / n, 1, 0)
    for (let i = 0; i < n; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(index)
    this.from = new THREE.InstancedBufferAttribute(new Float32Array(ARCS * 3), 3)
    this.to = new THREE.InstancedBufferAttribute(new Float32Array(ARCS * 3), 3)
    // start, duration, colour (0 ice, 1 azure)
    this.when = new THREE.InstancedBufferAttribute(new Float32Array(ARCS * 3).fill(-100), 3)
    g.setAttribute('aFrom', this.from)
    g.setAttribute('aTo', this.to)
    g.setAttribute('aWhen', this.when)
    g.instanceCount = ARCS
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        ...glowing,
        uniforms: { uTime: light.uTime, uIce: { value: ICE }, uAzure: { value: AZURE } },
        vertexShader: /* glsl */ `
attribute vec3 aFrom, aTo, aWhen;
uniform float uTime;
varying float vU, vSide, vAge, vKind;
vec3 at(float u) {
  float reach = distance(aFrom, aTo);
  return mix(aFrom, aTo, u) + vec3(0., 1., .55) * (.2 + reach * .1) * 4. * u * (1. - u);
}
void main() {
  vU = position.x; vSide = position.y; vKind = aWhen.z;
  vAge = (uTime - aWhen.x) / aWhen.y;
  vec4 p = viewMatrix * vec4(at(vU), 1.);
  vec4 q = viewMatrix * vec4(at(vU + .01), 1.);
  vec2 along = normalize(q.xy - p.xy + 1e-5);
  p.xy += vec2(-along.y, along.x) * vSide * .045;
  gl_Position = (vAge < 0. || vAge > 1.6) ? vec4(2., 2., 2., 1.) : projectionMatrix * p;
}`,
        fragmentShader: /* glsl */ `
uniform vec3 uIce, uAzure;
varying float vU, vSide, vAge, vKind;
void main() {
  float behind = vAge - vU;
  float pulse = step(0., behind) * exp(-behind * 9.) + smoothstep(.03, 0., abs(behind)) * 1.6;
  float line = step(0., behind) * .1 * (1. - smoothstep(1., 1.5, vAge));
  float core = exp(-vSide * vSide * 9.);
  gl_FragColor = vec4(mix(uIce, uAzure, vKind) * (pulse * (1. - smoothstep(1., 1.35, vAge)) + line) * core * 3., 1.);
}`,
        side: THREE.DoubleSide,
      }),
    )
    this.mesh.frustumCulled = false
  }

  send(from: THREE.Vector3, to: THREE.Vector3, seconds: number, azure: boolean) {
    const i = this.next++ % ARCS
    this.from.setXYZ(i, from.x, from.y, from.z)
    this.to.setXYZ(i, to.x, to.y, to.z)
    this.when.setXYZ(i, light.uTime.value, seconds, azure ? 1 : 0)
    this.from.needsUpdate = this.to.needsUpdate = this.when.needsUpdate = true
  }
}

const PUFFS = 34

/** Smoke from a burnt server, coloured by whatever light is on it. */
export class Smoke {
  readonly mesh: THREE.Mesh
  private readonly born: THREE.InstancedBufferAttribute
  private readonly seed: THREE.InstancedBufferAttribute
  private next = 0
  private owed = 0

  constructor() {
    const g = new THREE.InstancedBufferGeometry()
    const quad = new THREE.PlaneGeometry(1, 1)
    g.setAttribute('position', quad.attributes.position)
    g.setAttribute('uv', quad.attributes.uv)
    g.setIndex(quad.index)
    this.born = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4).fill(-100), 4)
    this.seed = new THREE.InstancedBufferAttribute(Float32Array.from({ length: PUFFS }, Math.random), 1)
    g.setAttribute('aBorn', this.born)
    g.setAttribute('aSeed', this.seed)
    g.instanceCount = PUFFS
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: light.uTime, uBeacon: light.uBeacon, uFlash: light.uFlash, uHead: light.uHead, uAmbient: light.uAmbient },
        vertexShader: /* glsl */ `
attribute vec4 aBorn; attribute float aSeed;
uniform float uTime;
varying vec2 vUv; varying float vAge, vSeed; varying vec3 vP;
void main() {
  vUv = uv; vSeed = aSeed;
  vAge = (uTime - aBorn.w) / (2.6 + aSeed * 1.6);
  float a = clamp(vAge, 0., 1.);
  vec3 c = aBorn.xyz + vec3(sin(aSeed * 40. + a * 3.) * .35 * a, (1.5 + aSeed) * a * (1.4 - .4 * a), (.25 + aSeed * .4) * a);
  float spin = aSeed * 6.3 + a * (aSeed - .5) * 2.;
  vec2 q = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * position.xy * (.35 + 2. * a);
  vec4 v = viewMatrix * vec4(c, 1.);
  v.xy += q;
  vP = c;
  gl_Position = (vAge < 0. || vAge > 1.) ? vec4(2., 2., 2., 1.) : projectionMatrix * v;
}`,
        fragmentShader: /* glsl */ `
uniform float uTime, uAmbient; uniform vec4 uBeacon[2], uFlash, uHead;
varying vec2 vUv; varying float vAge, vSeed; varying vec3 vP;
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)), dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + 1., vec2(127.1, 311.7)))) * 43758.5);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
void main() {
  vec2 q = vUv - .5;
  float d = length(q) * 2.;
  float body = n(vUv * 3. + vSeed * 20. - vAge * .8) * .6 + n(vUv * 7. + vSeed * 9. + vAge) * .3 + n(vUv * 15. + vSeed) * .15;
  float a = smoothstep(1., .1, d + (body - .5) * .9) * smoothstep(0., .08, vAge) * pow(1. - vAge, 1.4) * .3;
  vec3 c = vec3(.05, .065, .09) * uAmbient + vec3(.012, .016, .022);
  for (int i = 0; i < 2; i++) {
    float r = uTime * 4.4 + float(i) * 2.1;
    vec3 L = vP - uBeacon[i].xyz;
    c += vec3(1., .12, .06) * uBeacon[i].w * (.1 + pow(abs(dot(normalize(L.xz + 1e-4), vec2(cos(r), sin(r)))), 9.)) / (1. + dot(L, L) * .06) * .5;
  }
  vec3 F = vP - uFlash.xyz, H = vP - uHead.xyz;
  c += vec3(1., .6, .36) * uFlash.w * .16 / (1. + dot(F, F) * .4);
  c += vec3(.7, .85, 1.) * uHead.w * .05 / (1. + dot(H, H) * .15);
  gl_FragColor = vec4(c * (.6 + .7 * body), a);
}`,
      }),
    )
    this.mesh.frustumCulled = false
  }

  /** Keep a plume going at a spot, `rate` puffs a second. */
  rise(x: number, y: number, z: number, rate: number, dt: number) {
    this.owed += rate * dt
    while (this.owed > 1) {
      this.owed -= 1
      const i = this.next++ % PUFFS
      this.born.setXYZW(i, x + (Math.random() - 0.5) * 0.4, y + (Math.random() - 0.5) * 0.3, z, light.uTime.value)
      this.born.needsUpdate = true
    }
  }
}

/** Two rotating emergency lamps on the ceiling, with their beams in the haze. */
export class Beacons {
  readonly group = new THREE.Group()
  private readonly beams: THREE.Mesh[]
  private readonly level = { value: 0 }

  constructor() {
    const beam = new THREE.CylinderGeometry(0.06, 1.5, 9, 32, 1, true).translate(0, -4.5, 0).rotateZ(Math.PI / 2)
    const material = surface({
      uniforms: { uLevel: this.level },
      fragment: /* glsl */ `
uniform float uLevel;
void main() {
  float edge = pow(clamp(abs(dot(normalize(vN), normalize(cameraPosition - vP))), 0., 1.), 1.6);
  gl_FragColor = vec4(vec3(1., .1, .04) * edge * pow(clamp(vUv.y, 0., 1.), 2.2) * uLevel * .3, 1.);
}`,
      params: { ...glowing, side: THREE.DoubleSide },
    })
    const lamp = surface({ uniforms: { uLevel: this.level }, fragment: 'uniform float uLevel; void main() { gl_FragColor = vec4(vec3(1., .1, .04) * (uLevel * 5. + .02), 1.); }' })
    this.beams = [0, 1, 2, 3].map(() => new THREE.Mesh(beam, material))
    const domes = [0, 1].map(() => new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 12), lamp))
    this.group.add(...this.beams, ...domes)
    this.group.children.forEach((c) => (c.frustumCulled = false))
  }

  layout(xs: [number, number], y: number, z: number) {
    xs.forEach((x, i) => {
      light.uBeacon.value[i].set(x, y, z, 0)
      this.beams[i * 2].position.set(x, y, z)
      this.beams[i * 2 + 1].position.set(x, y, z)
      this.group.children[4 + i].position.set(x, y, z)
    })
  }

  /** How strongly they burn, 0 = off. */
  set(level: number) {
    this.level.value = level
    this.group.visible = level > 0.001
    light.uBeacon.value.forEach((b, i) => {
      b.w = level * 5
      const a = light.uTime.value * 4.4 + i * 2.1
      this.beams[i * 2].rotation.y = -a
      this.beams[i * 2 + 1].rotation.y = -a + Math.PI
    })
  }
}
