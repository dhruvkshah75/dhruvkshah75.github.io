// The start page of The Curious Mind: a head built from flat layers that turn one after another.
//
// The layers are one mesh drawn in one go. Each layer only has an angle, a lift and a glow of its own, which the
// graphics card applies. The page holds still, and draws nothing, whenever the head does.
import { animate, createTimeline } from 'animejs'
import { Color, CustomBlending, EqualStencilFunc, Group, IncrementStencilOp, Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor, PerspectiveCamera, Scene, ShaderMaterial, Vector2, Vector3 } from 'three'
import { seeded } from '../shared/random.ts'
import { createLoop, createRenderer } from '../shared/render.ts'
import { loadSolids } from '../shared/solids.ts'
import file from './head.bin?url'

/** As printed by scripts/mind.mjs. */
const LAYERS = 73, BOTTOM = -1.83, PITCH = 0.057
const CHIN = Math.round((0 - BOTTOM) / PITCH)
const WALL = -1.6, LIGHT = new Vector3(0.46, -0.6, -0.7)

const vertex = /* glsl */ `
  attribute float paint;
  uniform vec2 turn[${LAYERS}]; // angle and lift of each layer
  uniform float glow[${LAYERS}];
  uniform mat4 onto;
  uniform float shadow;
  varying vec3 vNormal, vAt;
  varying float vFace, vGlow, vHeight;
  void main() {
    int layer = int(paint * .5 + .01);
    vec2 t = turn[layer];
    float c = cos(t.x), s = sin(t.x);
    vec3 p = position, n = normal;
    p.xz = vec2(c * p.x + s * p.z, c * p.z - s * p.x);
    n.xz = vec2(c * n.x + s * n.z, c * n.z - s * n.x);
    vec4 at = modelMatrix * vec4(p, 1.);
    at.y += t.y;
    if (shadow > .5) at = onto * at;
    vNormal = mat3(modelMatrix) * n;
    vAt = at.xyz;
    vFace = mod(paint, 2.);
    vGlow = glow[layer];
    vHeight = float(layer) / ${LAYERS}.;
    gl_Position = projectionMatrix * viewMatrix * at;
  }`
const fragment = /* glsl */ `
  uniform vec3 light, eye, dark, main_, high, hot, shade;
  uniform float shadow;
  varying vec3 vNormal, vAt;
  varying float vFace, vGlow, vHeight;
  void main() {
    if (shadow > .5) { gl_FragColor = vec4(shade * .17, .17); return; }
    vec3 n = normalize(vNormal), v = normalize(eye - vAt);
    float d = dot(n, light);
    vec3 c = mix(mix(dark, main_, smoothstep(-.35, .35, d)), high, smoothstep(.3, 1.05, d) * .85);
    c = mix(c, high, pow(1. - max(dot(n, v), 0.), 3.) * .25);
    c = mix(c, hot * (.72 + .28 * smoothstep(-.4, .6, d)), vGlow);
    if (vFace > .5) c = hot * (n.y > 0. ? 1. : .62);
    gl_FragColor = vec4(c, 1.);
  }`

export interface Hero {
  cover(share: number): void
}

export async function createHero(canvas: HTMLCanvasElement, calm: boolean): Promise<Hero> {
  const { head } = await loadSolids(file)
  const renderer = createRenderer(canvas)
  const scene = new Scene(), camera = new PerspectiveCamera(17, 1, 4, 60), stand = new Group()
  const turn = Array.from({ length: LAYERS }, () => new Vector2()), glow = new Float32Array(LAYERS), eye = new Vector3()
  const { x: lx, y: ly, z: lz } = LIGHT
  const onto = new Matrix4().set(1, 0, -lx / lz, (lx / lz) * WALL, 0, 1, -ly / lz, (ly / lz) * WALL, 0, 0, 0, WALL, 0, 0, 0, 1)
  const colour = (c: string) => ({ value: new Color().setStyle(c, '') })
  const shared = {
    turn: { value: turn }, glow: { value: glow }, onto: { value: onto }, eye: { value: eye }, light: { value: LIGHT.clone().negate().normalize() },
    dark: colour('#0d1180'), main_: colour('#2a31dd'), high: colour('#7f97ff'), hot: colour('#ff5a1f'), shade: colour('#1d22c9'),
  }
  // The upper faces alone throw the same shadow as the whole layers.
  const faces = head.geometry.clone(), corners = head.geometry.index!.array, kind = head.geometry.getAttribute('paint')
  faces.setIndex(Array.from(corners).filter((_, i) => kind.getX(corners[i - (i % 3)]) % 2 === 1))
  for (const shadow of [1, 0]) {
    const material = new ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: { ...shared, shadow: { value: shadow } } })
    // The shadow lets the name shine through. The stencil makes sure each spot is darkened only once.
    if (shadow) Object.assign(material, { depthWrite: false, depthTest: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, stencilWrite: true, stencilFunc: EqualStencilFunc, stencilRef: 0, stencilZPass: IncrementStencilOp })
    const mesh = new Mesh(shadow ? faces : head.geometry, material)
    mesh.renderOrder = shadow ? -1 : 0
    mesh.scale.setScalar(head.unit)
    mesh.frustumCulled = false
    stand.add(mesh)
  }
  scene.add(stand)

  // Everything that moves the layers
  const random = seeded(4)
  /** How far each layer is from its place before the head comes together. */
  const astray = Array.from({ length: LAYERS }, () => (random() < 0.5 ? -1 : 1) * (0.7 + random() * 2.4))
  const state = { apart: calm ? 0 : 1, spin: 0, look: 0, tilt: 0, cover: 0 }
  const lead = { look: calm ? -0.42 : 0, v: 0, tilt: 0, goal: calm ? -0.42 : 0, goalTilt: 0 }
  /** The last second of the head's turning. Each layer repeats it a little later than the one below. */
  const past = new Float32Array(128)
  let now = 0, tick = 0, seen = -1e9, before = new Float32Array(LAYERS)

  const page = canvas.parentElement!
  function layout() {
    const w = page.clientWidth, h = canvas.clientHeight
    // On a wide screen the neck reaches the bottom of the page. On a tall one the head stands on the name.
    const wide = w / h > 1.05, tall = wide ? 3.92 : Math.max(3.9, (2.35 * h) / w)
    // The crown keeps clear of the menu if they would meet.
    const menu = document.querySelector('.top')?.clientHeight ?? 80, links = document.querySelector('.top nav')?.getBoundingClientRect().left ?? w
    const meet = links < w / 2 + (0.95 * h) / tall, above = meet ? (menu * 1.02 * tall) / h : 0.22
    const far = tall / 2 / Math.tan((camera.fov * Math.PI) / 360), mid = 2.33 + above - tall / 2, up = 0.17
    // The canvas is only as wide as the head, its scattered layers and its shadow need.
    const unit = h / tall, from = wide ? Math.max(0, Math.round(w / 2 - 1.45 * unit)) : 0, to = wide ? Math.min(w, Math.round(w / 2 + 2.75 * unit)) : w
    canvas.style.left = `${from}px`
    canvas.style.width = `${to - from}px`
    renderer.setSize(to - from, h, false)
    camera.setViewOffset(w, h, from, 0, to - from, h)
    camera.aspect = w / h
    camera.position.set(0, mid + Math.sin(up) * far, Math.cos(up) * far)
    camera.lookAt(0, mid, 0)
    camera.near = far - 4
    camera.far = far + 6
    camera.updateProjectionMatrix()
    eye.copy(camera.position)
    page.style.setProperty('--neck', `${(1.02 / tall) * h}px`)
  }

  const slot = (tick: number) => ((tick % 128) + 128) % 128
  function pose(dt: number) {
    lead.v += ((lead.goal - lead.look) * 34 - lead.v * 9.5) * dt
    lead.look += lead.v * dt
    lead.tilt += (lead.goalTilt - lead.tilt) * (1 - Math.exp(-dt * 5))
    // On a slow machine several ticks pass between two pictures, and all of them have to be written.
    for (const end = Math.round(now * 60); tick < end; ) past[slot(++tick)] = lead.look
    let moving = Math.abs(lead.v) + Math.abs(lead.goal - lead.look) + Math.abs(lead.goalTilt - lead.tilt)
    for (let i = 0; i < LAYERS; i++) {
      const along = i / (LAYERS - 1)
      // The shoulders stay where they are, the neck twists, and the head turns, the crown last.
      const follow = Math.min(1, Math.max(0, i / CHIN)) ** 1.5
      const look = past[slot(tick - Math.round(Math.max(0, i - CHIN) * 0.45))] * follow
      const apart = Math.min(1, Math.max(0, state.apart * 1.9 - (1 - along) * 0.9)), loose = apart * apart * (3 - 2 * apart)
      const spin = Math.min(1, Math.max(0, state.spin * 1.7 - along * 0.7)), round = spin * spin * (3 - 2 * spin) * Math.PI * 2
      const angle = look + astray[i] * loose + round + state.cover * (i - LAYERS / 2) * 0.075
      const speed = Math.abs(angle - before[i]) / Math.max(dt, 0.008)
      before[i] = angle
      // A layer that moves fast glows, and stands off a little from the one below.
      const hot = Math.min(1, Math.max(0, (speed > 60 ? 0 : speed - 1.5) / 5.5))
      glow[i] += (hot - glow[i]) * (1 - Math.exp(-dt * (hot > glow[i] ? 26 : 6)))
      if (glow[i] < 0.004 || calm) glow[i] = 0
      moving += glow[i] * 0.2
      turn[i].set(angle, (loose * 0.012 + state.cover * 0.02) * (i - CHIN))
    }
    stand.rotation.x = lead.tilt
    return moving
  }

  let playing = !calm, nextThought = 0
  function step(time: number, dt: number) {
    now += dt
    if (time - seen > 4000 && !calm) {
      lead.goal = -0.42
      lead.goalTilt = 0
    }
    const moving = pose(dt)
    return playing || moving > 0.004 || time - seen < 4100
  }
  const loop = createLoop(renderer, step, () => renderer.render(scene, camera))
  const wake = () => { if (!calm) loop.wake() }

  /** One full turn that runs up through the layers. */
  function think() {
    if (playing) return
    playing = true
    animate(state, { spin: [0, 1], duration: 2100, ease: 'inOutSine', onComplete: () => { state.spin = 0; before = before.map((a) => a - Math.PI * 2); playing = false } })
    wake()
  }

  layout()
  if (calm) {
    past.fill(lead.look)
    for (let i = 0; i < 3; i++) step(i * 16, 0.016)
    loop.still()
  } else {
    createTimeline({ onComplete: () => { playing = false; lead.goal = seen > 0 ? lead.goal : -0.42; wake() } })
      .add(state, { apart: [1, 0], duration: 2300, ease: 'inOutSine' }, 120)
    addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || state.cover >= 1) return
      const box = page.getBoundingClientRect()
      lead.goal = Math.max(-1.05, Math.min(1.05, ((e.clientX - box.left) / box.width - 0.5) * 2.3))
      lead.goalTilt = Math.max(-0.1, Math.min(0.16, ((e.clientY - box.top) / box.height - 0.36) * 0.3))
      seen = performance.now()
      if (!playing || state.apart < 0.5) wake()
    }, { passive: true })
    page.addEventListener('click', (e) => {
      if ((e.target as Element).closest('a')) return
      document.documentElement.classList.add('has-played')
      think()
    })
    // Now and then a thought goes through it by itself.
    nextThought = window.setInterval(() => { if (state.cover < 1 && !document.hidden && performance.now() - seen > 6000) think() }, 11000)
    wake()
  }

  new ResizeObserver(() => {
    layout()
    loop.still()
    wake()
  }).observe(page)
  addEventListener('pagehide', () => clearInterval(nextThought))

  return {
    cover(share) {
      loop.turn(share < 1)
      if (share === state.cover) return
      state.cover = share
      if (share < 1) wake()
    },
  }
}
