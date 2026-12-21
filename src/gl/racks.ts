import * as THREE from 'three'
import { COLS, Grid, ROWS, type Program } from '../programs.ts'
import { AZURE, EMBER, ICE, light, STRIPS, surface, type Box, type Down, type Uniforms } from './surface.ts'

/** Lights per rack in the hall, across and down its door. */
export const ACROSS = 16
export const DOWN = 56
/** Racks per row. Only the middle ones are on screen once the film is over. */
export const ROW = 28
/** Width of the lettering in lights, counting the ones hidden behind the door frames. */
const LETTERS = Math.round((ROW * ACROSS) / 0.92)

// A real rack is mostly seen through its door: a sheet of steel punched with thousands of
// small holes. So this draws the servers inside, shifted by the viewing angle, behind the mesh.
const RACK = /* glsl */ `
uniform vec3 uIce, uAzure, uEmber;

float box(vec2 p, vec2 b) { vec2 q = abs(p) - b; return max(q.x, q.y); }

/** One small status light. Never smaller than a pixel, but dimmer instead. */
float led(vec2 d, float size, float px) {
  float r = max(size, px * .6);
  return (1. - smoothstep(r * .7, r * 1.25, length(d))) * (size * size) / (r * r);
}

/** The servers behind the door. q: rack widths, x 0..1, y upwards. */
vec3 servers(vec2 q, float id, float power, float px) {
  float y = q.y * 8., u = floor(y), v = fract(y);
  float kind = hash(vec2(u * 1.7 + 3., id * 3.1 + 1.));
  float fine = 1. - smoothstep(.01, .045, px);
  float s = min(v, 1. - v);
  vec3 N = vec3(0., (v > .5 ? 1. : -1.) * smoothstep(.16, .04, s) * .8, 1.);
  float a = .06;
  vec3 glow = vec3(0.);
  float t = uTime * (1. + 5. * hash(vec2(u, id + 9.)));
  if (kind < .42) {
    // drive carriers, each with an activity light
    float x = q.x * 12., k = floor(x), b = fract(x);
    float e = min(b, 1. - b);
    a *= mix(1., mix(.3, 1.25, smoothstep(.04, .12, e)), fine);
    a *= mix(1., 1. - .75 * step(box(vec2(b - .5, v - .62), vec2(.3, .2)), 0.), fine);
    N.x += (b > .5 ? 1. : -1.) * smoothstep(.14, .04, e) * fine;
    float on = step(.42, hash(vec2(k + u * 13., floor(t + hash(vec2(k, u)) * 9.) + id)));
    glow += mix(uIce, uAzure, step(.35, hash(vec2(k, u + id)))) * led(vec2((b - .5) / 12., (v - .22) / 8.), .0075, px) * on * 9.;
  } else if (kind < .6) {
    // a switch: two rows of ports with link lights
    vec2 g = vec2(q.x * 16., v * 2.);
    vec2 k = floor(g), f = fract(g) - .5;
    a *= mix(.75, 1. - .85 * step(box(f - vec2(0., -.08), vec2(.32, .24)), 0.), fine);
    float on = step(.3, hash(vec2(k.x + k.y * 31., floor(t * 2.4 + hash(k + u) * 7.) + id + u)));
    glow += mix(uAzure, vec3(.25, 1., .62), step(.6, hash(k + id))) * led(vec2((f.x - .2) / 16., (f.y - .34) / 16.), .0055, px) * on * 8.;
  } else if (kind < .9) {
    // compute: a grille, with three lights at one end
    vec2 g = vec2(q.x * 46., v * 6.);
    g.x += .5 * mod(floor(g.y), 2.);
    float hole = 1. - smoothstep(.3, .42, length(fract(g) - .5));
    a *= mix(.6, 1. - .8 * hole * step(q.x, .82), fine);
    for (int i = 0; i < 3; i++) {
      float on = i == 0 ? 1. : step(.5, hash(vec2(floor(t * 1.7) + float(i) * 3., u + id)));
      glow += (i == 2 ? mix(uAzure, uEmber, step(.86, hash(vec2(id, u)))) : uIce) * led(vec2(q.x - .87 - float(i) * .035, (v - .5) / 8.), .0075, px) * on * 9.;
    }
  } else a *= .55;
  a *= mix(.25, 1., smoothstep(0., .07, s));
  return lit(vec3(.8, .92, 1.) * a, normalize(N), .1, 24.) + glow * power;
}

/** The door over it. m: rack widths; slope: how far the eye is off to the side. */
vec3 rack(vec2 m, float tall, vec2 slope, float id, float power, out float frame) {
  float px = max(fwidth(m.x), fwidth(m.y));
  // fine punched mesh, holes staggered like the real thing
  vec2 g = m / .0145;
  g.x += .5 * mod(floor(g.y), 2.);
  float hole = 1. - smoothstep(.36, .44, length(fract(g) - .5));
  float open = mix(hole, .46, smoothstep(.22, .55, px / .0145));
  float e = min(min(m.x, 1. - m.x), min(m.y, tall - m.y));
  frame = 1. - smoothstep(.040, .044, e);
  open *= 1. - frame;

  // steel sheet, frame and handle share one lighting pass
  float gap = smoothstep(.006, .012, e);                       // the slit between two racks
  float handle = 1. - smoothstep(-.004, .004, box(m - vec2(.915, tall * .5), vec2(.013, .2)));
  vec3 N = vec3((m.x < .5 ? -1. : 1.) * smoothstep(.02, .008, e) + (m.x - .915) * 60. * handle, 0., 1.);
  vec3 tone = mix(vec3(.020, .026, .034) * mix(1., 1.5, frame), vec3(.12, .14, .16), handle);
  open *= 1. - handle;
  vec3 door = open < .99 ? lit(tone, normalize(N), mix(.16, .7, handle), 32.) * gap : vec3(0.);

  vec3 inside = open > .01 ? servers(m - slope * .13, id, power, px) * smoothstep(.02, .06, e) : vec3(0.);
  return mix(door, inside, open);
}`

const WALL = /* glsl */ `
uniform sampler2D uText, uState;
uniform float uBokeh, uSmear;
varying float vFront, vId;
${RACK}
void main() {
  vec3 N = normalize(vN);
  if (vFront < .5) {
    float seam = smoothstep(.49, .5, abs(fract(vUv.y * 3.) - .5));
    gl_FragColor = finish(lit(vec3(.022, .028, .036) * (1. - .6 * seam), N, .12, 30.));
    return;
  }
  float id = floor(vId + .5);
  vec4 st = texelFetch(uState, ivec2(int(id), 0), 0);   // power, alarm, boot, shows the name
  vec4 el = texelFetch(uState, ivec2(int(id), 1), 0);   // leading, votes, smoke-stained
  float tall = ${(DOWN / ACROSS).toFixed(3)};
  vec2 m = vec2(vUv.x, vUv.y * tall);
  vec3 V = normalize(unmirror(cameraPosition) - unmirror(vP));
  float side = N.z > 0. ? 1. : -1.;
  vec2 slope = vec2(V.x * side, V.y) / max(abs(V.z), .16);
  float frame;
  vec3 c = rack(m, tall, slope, id, st.x * step(1., st.z), frame);

  // the lights set into the door: 16 across, 56 down, dark unless they have something to say
  vec2 cell = vec2((vUv.x - .04) / .92, (vUv.y - .012) / .976) * vec2(${ACROSS}., ${DOWN}.);
  vec2 at = floor(cell), f = fract(cell) - .5;
  if (at.x >= 0. && at.x < ${ACROSS}. && at.y >= 0. && at.y < ${DOWN}.) {
    float across = (mod(id, ${ROW}.) + .04 + (at.x + .5) / ${ACROSS}. * .92) / ${ROW}.;
    float name = texelFetch(uText, ivec2(across * ${LETTERS}., at.y), 0).r;
    float h = hash(at + id * 16. + .5);
    float b = name * (.86 + .14 * h) * st.w * st.x;
    vec3 tint = uIce;
    // starting up: a bright line climbs the door
    float row = st.z * ${DOWN + 5}.;
    if (st.z < 1.) b = max(at.y > row ? 0. : b, step(at.y, row) * smoothstep(row - 5., row, at.y));
    float error = st.y * step(.955, h) * step(.5, fract(uTime * 1.6 + h * 9.));
    if (error > b) { b = error; tint = uEmber; }
    if (at.y >= ${DOWN - 2}.) {
      float bar = max(el.x, step(at.x + .5, el.y * ${ACROSS}.) * step(.001, el.y));
      b = mix(b, 1., bar);
      tint = mix(tint, uAzure * 1.2, bar);
    }
    float px = max(fwidth(cell.x), fwidth(cell.y));
    float r = mix(.33, .5, uBokeh), soft = max(px * .7, mix(.05, .2, uBokeh));
    float d = length(vec2(max(abs(f.x) - uSmear, 0.), f.y));
    float core = mix(1. - smoothstep(r - soft, r + soft, d), .34, smoothstep(.45, 1.1, px));
    c = mix(c, c * .25, core * b);
    c += tint * b * (core * 1.35 + .1 * exp(-d * 4.));
  }
  // the lit name washing over the doors around it
  float across = (mod(id, ${ROW}.) + vUv.x) / ${ROW}.;
  c += vec3(.55, .78, 1.) * textureLod(uText, vec2(across, vUv.y), 3.6).r * st.w * st.x * .02;
  gl_FragColor = finish(c);
}`

const palette = { uIce: { value: ICE }, uAzure: { value: AZURE }, uEmber: { value: EMBER } }

/** Both rows of the server hall, drawn in one call, plus their reflection. */
export class Hall {
  readonly mesh: THREE.InstancedMesh
  readonly mirror: THREE.InstancedMesh
  readonly uniforms: Uniforms
  /** Two texels per rack: [power, alarm, boot, shows name] and [leading, votes, -, -]. */
  private readonly state = new Float32Array(ROW * 2 * 2 * 4)
  rack = 1.2
  height = 4.2
  floor = 0
  /** Width of the aisle between the two rows. */
  aisle = 2.9
  private readonly stateTexture: THREE.DataTexture
  private readonly text: THREE.DataTexture

  constructor(clip: THREE.IUniform<THREE.Vector3>) {
    this.stateTexture = new THREE.DataTexture(this.state, ROW * 2, 2, THREE.RGBAFormat, THREE.FloatType)
    this.text = new THREE.DataTexture(new Uint8Array(LETTERS * DOWN), LETTERS, DOWN, THREE.RedFormat)
    this.text.unpackAlignment = 1
    this.text.generateMipmaps = true
    this.text.minFilter = THREE.LinearMipmapLinearFilter
    this.text.magFilter = THREE.LinearFilter
    this.uniforms = { ...palette, uText: { value: this.text }, uState: { value: this.stateTexture }, uBokeh: { value: 0 }, uSmear: { value: 0 } }
    const geometry = new THREE.BoxGeometry(1, 1, 1)
    geometry.setAttribute('aId', new THREE.InstancedBufferAttribute(Float32Array.from({ length: ROW * 2 }, (_, i) => i), 1))
    const make = (mirror?: THREE.IUniform<THREE.Vector3>) => {
      const m = new THREE.InstancedMesh(
        geometry,
        surface({
          uniforms: this.uniforms,
          mirror,
          declare: 'attribute float aId; varying float vFront, vId;',
          vertex: 'vFront = step(.5, normal.z); vId = aId;',
          fragment: WALL,
        }),
        ROW * 2,
      )
      m.frustumCulled = false
      return m
    }
    this.mesh = make()
    this.mirror = make(clip)
    this.mirror.renderOrder = -2
  }

  layout(box: Box) {
    this.height = box.h
    this.rack = (box.h * ACROSS) / DOWN
    this.aisle = this.rack * 2.4
    this.floor = box.y - box.h / 2
    const depth = this.rack * 1.7
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const about = new THREE.Vector3(0, 1, 0)
    const size = new THREE.Vector3(this.rack, this.height, depth)
    for (let i = 0; i < ROW * 2; i++) {
      const near = i >= ROW
      const x = this.xOf(i % ROW) * (near ? -1 : 1)
      m.compose(new THREE.Vector3(x, box.y, near ? this.aisle + depth / 2 : -depth / 2), q.setFromAxisAngle(about, near ? Math.PI : 0), size)
      this.mesh.setMatrixAt(i, m)
      this.mirror.setMatrixAt(i, m)
    }
    this.mesh.instanceMatrix.needsUpdate = this.mirror.instanceMatrix.needsUpdate = true
    this.mirror.scale.y = -1
    this.mirror.position.y = 2 * this.floor
    light.uWall.value.set(this.rack * 6, this.floor + this.height * 0.3, this.floor + this.height * 0.75, light.uWall.value.w)
  }

  /** Centre of a rack in the main row. */
  xOf(i: number) {
    return (i + 0.5 - ROW / 2) * this.rack
  }

  /** The second row only exists while the camera is between the two. */
  set facing(on: boolean) {
    this.mesh.count = this.mirror.count = on ? ROW * 2 : ROW
  }

  /** Spell words across the middle `racks` racks. */
  spell(lines: string[], racks: number) {
    const w = LETTERS
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = DOWN
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    const font = (size: number) => `900 ${size}px "Sofia Sans Extra Condensed Variable"`
    ctx.letterSpacing = '1px'
    ctx.font = font(100)
    const room = (racks / ROW) * LETTERS * 0.95
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width))
    const cap = 0.68
    const size = Math.min((room / widest) * 100, (DOWN - 9) / (lines.length * cap + (lines.length - 1) * 0.14))
    ctx.font = font(size)
    ctx.textAlign = 'center'
    ctx.fillStyle = '#fff'
    const step = size * (cap + 0.14)
    const top = (DOWN - 2 - (size * cap + step * (lines.length - 1))) / 2 + 2
    lines.forEach((l, i) => ctx.fillText(l, w / 2, top + size * cap + i * step))
    const src = ctx.getImageData(0, 0, w, DOWN).data
    const out = this.text.image.data as Uint8Array
    for (let y = 0; y < DOWN; y++) for (let x = 0; x < w; x++) out[(DOWN - 1 - y) * w + x] = src[(y * w + x) * 4 + 3] > 118 ? 255 : 0
    this.text.needsUpdate = true
  }

  set(i: number, power: number, alarm: number, boot: number, name: number, leading: number, votes: number) {
    this.state.set([power, alarm, boot, name], i * 4)
    this.state.set([leading, votes, 0, 0], (ROW * 2 + i) * 4)
  }

  upload() {
    this.stateTexture.needsUpdate = true
  }
}

/** Strip lights over the aisle, with a little haze under each. They light the set for real. */
export class Ceiling {
  readonly group = new THREE.Group()
  private readonly tubes: THREE.InstancedMesh
  private readonly mirror: THREE.InstancedMesh
  private readonly haze: THREE.InstancedMesh
  private readonly on = new THREE.InstancedBufferAttribute(new Float32Array(STRIPS), 1)

  constructor(clip: THREE.IUniform<THREE.Vector3>) {
    const withLevel = <T extends THREE.BufferGeometry>(g: T) => g.setAttribute('aOn', this.on)
    const tube = withLevel(new THREE.BoxGeometry(1, 1, 1))
    const make = (mirror?: THREE.IUniform<THREE.Vector3>) =>
      new THREE.InstancedMesh(
        tube,
        surface({
          mirror,
          declare: 'attribute float aOn; varying float vOn;',
          vertex: 'vOn = aOn * step(normal.y, -.5);',
          fragment: 'varying float vOn; void main() { gl_FragColor = finish(vec3(.74, .9, 1.) * vOn * 4.2 + lit(vec3(.03), normalize(vN), .1, 20.)); }',
        }),
        STRIPS,
      )
    this.tubes = make()
    this.mirror = make(clip)
    this.mirror.renderOrder = -2
    this.haze = new THREE.InstancedMesh(
      withLevel(new THREE.PlaneGeometry(1, 1)),
      surface({
        declare: 'attribute float aOn; varying float vOn;',
        vertex: 'vOn = aOn;',
        fragment: /* glsl */ `
varying float vOn;
void main() {
  float x = (vUv.x - .5) * 2., y = clamp(vUv.y, 0., 1.);
  float beam = smoothstep(1., .0, abs(x) / mix(1., .5, y)) * pow(y, 1.5);
  gl_FragColor = vec4(vec3(.5, .72, 1.) * beam * vOn * .05, 1.);
}`,
        params: { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide },
      }),
      STRIPS,
    )
    for (const m of [this.tubes, this.mirror, this.haze]) m.frustumCulled = false
    this.group.add(this.tubes, this.mirror, this.haze)
  }

  layout(hall: Hall) {
    const m = new THREE.Matrix4()
    const gap = hall.rack * 2.4
    const y = hall.floor + hall.height * 1.2
    light.uStripAt.value.set((-(STRIPS - 1) / 2) * gap, gap, y, hall.aisle / 2)
    const turn = new THREE.Matrix4().makeRotationY(Math.PI / 2)
    for (let i = 0; i < STRIPS; i++) {
      const x = (i - (STRIPS - 1) / 2) * gap
      m.makeScale(hall.rack * 1.15, 0.05, 0.2).setPosition(x, y, hall.aisle / 2)
      this.tubes.setMatrixAt(i, m)
      this.mirror.setMatrixAt(i, m)
      m.makeScale(hall.aisle, hall.height * 1.2, 1).premultiply(turn).setPosition(x, y - hall.height * 0.6, hall.aisle / 2)
      this.haze.setMatrixAt(i, m)
    }
    for (const mesh of [this.tubes, this.mirror, this.haze]) mesh.instanceMatrix.needsUpdate = true
    this.mirror.scale.y = -1
    this.mirror.position.y = 2 * hall.floor
  }

  xOf(i: number) {
    return light.uStripAt.value.x + i * light.uStripAt.value.y
  }

  set(level: (i: number) => number) {
    for (let i = 0; i < STRIPS; i++) {
      const v = level(i)
      light.uStrip.value[i] = v
      this.on.setX(i, v)
    }
    this.on.needsUpdate = true
  }

  set visible(on: boolean) {
    this.group.visible = on
    if (!on) light.uStrip.value.fill(0)
  }
}

const PANEL = /* glsl */ `
uniform sampler2D uLights;
uniform float uPower;
varying float vFront;
${RACK}
void main() {
  if (vFront < .5) {
    gl_FragColor = finish(lit(vec3(.024, .031, .04), normalize(vN), .14, 30.));
    return;
  }
  // one black glass panel over two racks, lights behind the glass
  vec2 uv = (vUv - vec2(.028, .024)) / vec2(.944, .952);
  vec2 cell = uv * vec2(${COLS}., ${ROWS}.);
  vec2 e = min(vUv, 1. - vUv) * vec2(1., 1.28);
  float edge = min(e.x, e.y);
  vec3 N = normalize(vec3((vUv.x < .5 ? -1. : 1.) * smoothstep(.012, .002, e.x), (vUv.y < .5 ? -1. : 1.) * smoothstep(.012, .002, e.y), 1.));
  float bezel = 1. - smoothstep(.018, .021, edge);
  vec3 c = mix(lit(vec3(.006, .008, .011), N, .035, 90.), lit(vec3(.05, .06, .072), N, .5, 50.), bezel);
  if (uv.x > 0. && uv.x < 1. && uv.y > 0. && uv.y < 1.) {
    vec2 f = fract(cell) - .5;
    float px = max(fwidth(cell.x), fwidth(cell.y));
    float d = length(f), soft = max(px * .7, .05);
    float core = mix(1. - smoothstep(.36 - soft, .36 + soft, d), .4, smoothstep(.45, 1.1, px));
    vec3 on = pow(texelFetch(uLights, ivec2(cell), 0).rgb, vec3(2.2));
    float start = smoothstep(uv.y - .04, uv.y, uPower * 1.08);
    c += (on * (core * 2.3 + .2 * exp(-d * 4.)) + vec3(.0035, .005, .007) * core) * start;
    c += vec3(.5, .8, 1.) * smoothstep(.02, 0., abs(uv.y - uPower * 1.08)) * step(uPower, .999) * core;
  }
  gl_FragColor = finish(c);
}`

/** A double rack whose front is a running program. */
export class Panel {
  readonly mesh: THREE.Mesh
  readonly mirror: THREE.Mesh
  readonly power = { value: 0 }
  readonly program: Program
  private readonly grid = new Grid()
  private readonly texture: THREE.DataTexture
  private wait: number

  constructor(program: Program, clip: THREE.IUniform<THREE.Vector3>, down: Down, stagger: number) {
    this.program = program
    this.wait = stagger
    for (let k = 0; k < 40; k++) program.tick(this.grid)
    this.texture = new THREE.DataTexture(this.grid.data as Uint8Array<ArrayBuffer>, COLS, ROWS)
    this.texture.needsUpdate = true
    const geometry = new THREE.BoxGeometry(1, 1, 1)
    const make = (mirror?: THREE.IUniform<THREE.Vector3>) =>
      new THREE.Mesh(
        geometry,
        surface({
          uniforms: { ...palette, uLights: { value: this.texture }, uPower: this.power },
          mirror,
          down,
          declare: 'varying float vFront;',
          vertex: 'vFront = step(.5, normal.z);',
          fragment: PANEL,
        }),
      )
    this.mesh = make()
    this.mirror = make(clip)
    this.mirror.renderOrder = -2
  }

  layout(box: Box, floor: number) {
    this.mesh.scale.set(box.w, box.h, 2.4)
    this.mesh.position.set(box.x, box.y, -1.2)
    this.mirror.scale.set(box.w, -box.h, 2.4)
    this.mirror.position.set(box.x, 2 * floor - box.y, -1.2)
  }

  frame(dt: number, calm: boolean) {
    this.power.value = Math.min(1, this.power.value + dt / 0.9)
    if (calm || (this.wait -= dt) > 0) return
    this.wait = 0.1
    this.program.tick(this.grid)
    this.texture.needsUpdate = true
  }

  poke(u: number, v: number) {
    this.program.poke(u * COLS, v * ROWS)
    this.program.tick(this.grid)
    this.texture.needsUpdate = true
  }
}

/** Racks standing further back in the dark, for depth. */
export function backRow(clip: THREE.IUniform<THREE.Vector3>, down: Down, count: number) {
  /** Where the words are, left and right edge, in world units. */
  const quiet = { value: new THREE.Vector2(99, 99) }
  const fragment = /* glsl */ `
varying float vFront, vId;
uniform vec2 uQuiet;
${RACK}
void main() {
  // behind the words the room goes dark, so they stay easy to read
  float hush = mix(1., .07, smoothstep(uQuiet.x - 1.6, uQuiet.x, vP.x) * smoothstep(uQuiet.y + 1.6, uQuiet.y, vP.x));
  if (hush < .12) { gl_FragColor = finish(vec3(.0011, .0016, .0026) * (1. + vUv.y)); return; }
  if (vFront < .5) { gl_FragColor = finish(lit(vec3(.016, .021, .028), normalize(vN), .08, 24.) * hush); return; }
  float frame;
  vec3 V = normalize(cameraPosition - vP);
  gl_FragColor = finish(rack(vec2(vUv.x, vUv.y * 3.5), 3.5, V.xy / max(V.z, .2), floor(vId), 1., frame) * hush);
}`
  const geometry = new THREE.BoxGeometry(1, 1, 1)
  geometry.setAttribute('aId', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count }, () => Math.random() * 90), 1))
  const make = (mirror?: THREE.IUniform<THREE.Vector3>) => {
    const m = new THREE.InstancedMesh(
      geometry,
      surface({
        uniforms: { ...palette, uQuiet: quiet },
        mirror,
        down,
        declare: 'attribute float aId; varying float vFront, vId;',
        vertex: 'vFront = step(.5, normal.z); vId = aId;',
        fragment,
      }),
      count,
    )
    m.frustumCulled = false
    return m
  }
  const mesh = make()
  const mirror = make(clip)
  mirror.renderOrder = -2
  mirror.scale.y = -1
  return { mesh, mirror, quiet }
}
