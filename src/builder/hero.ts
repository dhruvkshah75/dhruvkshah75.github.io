// The start page of The Builder. The letters of the name stand on the floor, and a robot arm on a rail looks after
// them: it brings the last one, follows the cursor, and puts back any letter that gets knocked over.
//
// It is one small scene with one flat light and drawn shadows: no textures, no shadow maps, no effects. It is only
// drawn while something moves, and not at all once the next page has covered it.
import { createTimeline } from 'animejs'
import { Color, CylinderGeometry, Group, Matrix4, Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Vector3, type BufferGeometry, type Object3D } from 'three'
import { createLoop, createRenderer } from '../shared/render.ts'
import { loadSolids, type Solid } from '../shared/solids.ts'
import { fall, type Box } from './fall.ts'
import { ARM, elbow, NEAR, stand, type Point } from './reach.ts'
import file from './scene.bin?url'

/** In the order that scripts/builder.mjs numbers them. */
const PAINTS = ['#cff23f', '#4a0820', '#ffb0c6', '#1a0a14', '#ffffff', '#ffb0c6', '#d2567f'].flatMap((c) => new Color().setStyle(c, '').toArray())
const FLOOR = '#5a0825', SHADE = '#560722', FLOOR_SHADE = '#430519'

/** What scripts/builder.mjs prints: how wide each letter is and how much room it takes, in units. */
const LETTERS: Record<string, { width: number; left: number; advance: number; grips: number[] }> = {
  D: { width: 1.589, left: 0.19, advance: 1.901, grips: [-0.3] },
  H: { width: 1.559, left: 0.19, advance: 1.939, grips: [-0.54, 0.54] },
  R: { width: 1.623, left: 0.19, advance: 1.863, grips: [-0.3] },
  U: { width: 1.58, left: 0.182, advance: 1.944, grips: [-0.55, 0.55] },
  V: { width: 1.775, left: 0.042, advance: 1.859, grips: [-0.65, 0.65] },
  S: { width: 1.559, left: 0.098, advance: 1.758, grips: [0] },
  A: { width: 1.855, left: 0.034, advance: 1.918, grips: [0] },
}
const TALL = 3, TRACK = -0.1, GAP = 1.6
/** The hand takes hold this far above a letter's middle. */
const GRIP = TALL / 2 - 0.17
/** Loose letters and the arm carrying them move in front of the row. */
const LANE = 1.35
const WALL = -1.7
/** Which way the light travels. */
const LIGHT = new Vector3(0.42, -0.72, -0.62)

interface Letter extends Box {
  char: string
  home: { x: number; y: number }
  z: number
  /** home: in its place. loose: falling. rest: lying on the floor. held: in the hand. drag: on the cursor. */
  state: 'home' | 'loose' | 'rest' | 'held' | 'drag'
  /** Which of its grips the hand uses. */
  grip: number
  /** Added while it drops in, and while it wobbles under the cursor. */
  lift: number; lean: number; swing: number
  node: Group
}

const vertex = /* glsl */ `
  attribute float paint;
  uniform vec3 paints[7];
  varying vec3 vNormal, vColor, vAt;
  varying float vShine;
  void main() {
    vec4 at = modelMatrix * vec4(position, 1.);
    vNormal = mat3(modelMatrix) * normal;
    vAt = at.xyz;
    int p = int(paint + .5);
    vColor = paints[p];
    vShine = p == 3 ? 1. : p == 0 ? .22 : 0.;
    gl_Position = projectionMatrix * viewMatrix * at;
  }`
const fragment = /* glsl */ `
  uniform vec3 light, eye;
  varying vec3 vNormal, vColor, vAt;
  varying float vShine;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(eye - vAt);
    float lit = smoothstep(-.35, .7, dot(n, light));
    // In shade a colour turns toward the wine of the room and never toward black.
    vec3 c = mix(mix(vColor * vec3(.62, .5, .58), vec3(.35, .05, .16), .22), vColor, lit);
    c += vShine * pow(max(dot(n, normalize(light + v)), 0.), 38.);
    gl_FragColor = vec4(c, 1.);
  }`

export interface Hero {
  /** How much of the page the next one has covered, 0 to 1. */
  cover(share: number): void
}

export async function createHero(canvas: HTMLCanvasElement, calm: boolean): Promise<Hero> {
  const solids = await loadSolids(file)
  const renderer = createRenderer(canvas)
  const scene = new Scene(), camera = new PerspectiveCamera(20, 1, 10, 200)
  scene.matrixWorldAutoUpdate = false
  const eye = new Vector3()
  const paint = new ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: { paints: { value: PAINTS }, light: { value: LIGHT.clone().negate().normalize() }, eye: { value: eye } } })
  const flat = (colour: string) => new ShaderMaterial({
    vertexShader: 'void main() { gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform vec3 colour; void main() { gl_FragColor = vec4(colour, 1.); }',
    uniforms: { colour: { value: new Color().setStyle(colour, '') } },
  })

  // Shadows are the same shapes pressed flat onto the wall and the floor.
  const casters: { from: Mesh; onto: Matrix4; to: Mesh }[] = []
  const { x: lx, y: ly, z: lz } = LIGHT
  const onWall = new Matrix4().set(1, 0, -lx / lz, (lx / lz) * WALL, 0, 1, -ly / lz, (ly / lz) * WALL, 0, 0, 0, WALL, 0, 0, 0, 1)
  const onFloor = new Matrix4().set(1, -lx / ly, 0, 0, 0, 0, 0, 0.012, 0, -lz / ly, 1, 0, 0, 0, 0, 1)
  const wallShade = flat(SHADE), floorShade = flat(FLOOR_SHADE)
  function cast(from: Mesh, onto: Matrix4, material: ShaderMaterial) {
    const to = new Mesh(from.geometry, material)
    to.matrixAutoUpdate = false
    to.frustumCulled = false
    scene.add(to)
    casters.push({ from, onto, to })
  }
  function add(parent: Object3D, geometry: BufferGeometry, unit = 1, floor = false, wall = true) {
    const mesh = new Mesh(geometry, paint)
    mesh.scale.setScalar(unit)
    mesh.frustumCulled = false
    parent.add(mesh)
    if (wall) cast(mesh, onWall, wallShade)
    if (floor) cast(mesh, onFloor, floorShade)
    return mesh
  }
  const put = (parent: Object3D, name: string, floor = false) => add(parent, (solids[name] as Solid).geometry, solids[name].unit, floor)
  const joint = (parent: Object3D, y = 0) => {
    const g = new Group()
    g.position.y = y
    parent.add(g)
    return g
  }

  const ground = new Mesh(new PlaneGeometry(90, 14).rotateX(-Math.PI / 2).translate(0, 0, 7 + WALL), flat(FLOOR))
  scene.add(ground)

  // The arm, joint by joint
  const arm = new Group()
  scene.add(arm)
  // The rail throws no shadow: it would run right behind the text.
  const rail = add(arm, solids.rail.geometry, solids.rail.unit, false, false)
  const cart = joint(arm)
  put(cart, 'carriage')
  const column = add(cart, new CylinderGeometry(0.36, 0.36, 1, 28).translate(0, -0.5, 0))
  const neck = joint(cart)
  put(neck, 'turret')
  const upper = joint(arm)
  put(upper, 'upper')
  const forearm = joint(arm)
  put(forearm, 'forearm')
  const hand = joint(arm)
  put(hand, 'hand')
  const glint = put(hand, 'glint')
  const front = put(joint(hand, -ARM.hand), 'finger')
  const back = put(joint(hand, -ARM.hand), 'finger')
  back.scale.z *= -1

  const letters: Letter[] = [...'DHRUVSHAH'].map((char) => {
    const node = new Group()
    scene.add(node)
    put(node, char, true).position.y = -TALL / 2
    return { char, node, home: { x: 0, y: 0 }, x: 0, y: 0, angle: 0, vx: 0, vy: 0, spin: 0, w: LETTERS[char].width / 2, h: TALL / 2, still: 0, z: 0, state: 'home', grip: 0, lift: 0, lean: 0, swing: 0 }
  })

  // Where everything stands. A tall screen gets the name on two rows, one on top of the other.
  // The arm is a little smaller (`size`) where there is less room for it to fold.
  let wide = 19, side = 9, high = 11, top = 9, gap = 0, rows = 1, size = 1
  function layout() {
    const w = canvas.clientWidth, h = canvas.clientHeight, menu = document.querySelector('.top')?.clientHeight ?? 80
    renderer.setSize(w, h, false)
    rows = w / h > 1.05 ? 1 : 2
    const line = (text: Letter[], from: number, y: number) => {
      let pen = from
      for (const l of text) {
        const { left, width, advance } = LETTERS[l.char]
        l.home = { x: pen + left + width / 2, y: y + TALL / 2 }
        pen += advance + TRACK
      }
      return pen
    }
    const first = letters.slice(0, 5), last = letters.slice(5), edge = 0.19
    const center = (text: Letter[], from: number, to: number) => {
      const mid = (from + to) / 2
      for (const l of text) l.home.x -= mid
    }
    if (rows === 1) {
      const middle = line(first, 0, 0), end = line(last, middle + GAP + TRACK, 0)
      gap = middle + (GAP + TRACK) / 2 + 0.05 - (edge + end - edge) / 2
      center(letters, edge, end - edge)
      wide = Math.max((end - edge * 2) / 0.915, (w / h) * 10.4)
    } else {
      const a = line(first, 0, TALL + 0.1), b = line(last, 0, 0)
      center(first, edge, a - edge)
      center(last, edge, b - edge)
      wide = Math.max((a - edge * 2) / 0.9, (w / h) * 16)
      gap = wide * 0.23
    }
    side = wide / 2
    // The page's text lies on the floor in front of the letters, or stands above the rail on a tall screen (see
    // style.css). The arm needs all the room in between, and never has to pass the text.
    const text = canvas.parentElement!.querySelector<HTMLElement>('.intro')!, below = rows === 1
    const tall = (wide * h) / w, floor = below ? (text.offsetHeight / h) * tall : 0.055 * tall
    const far = tall / 2 / Math.tan((camera.fov * Math.PI) / 360), mid = tall / 2 - floor
    camera.aspect = w / h
    camera.position.set(0, mid + far * 0.055, far)
    camera.lookAt(0, mid, 0)
    camera.near = far - 14
    camera.far = far + 14
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    eye.copy(camera.position)
    const room = tall - floor - ((below ? menu : text.offsetTop + text.offsetHeight) / h) * tall
    size = Math.min(1.06, Math.max(0.6, below ? (room - 3.55) / 4.5 : (room - 7.1) / 5.15))
    high = Math.min(room - 1.15 * size, rows * TALL + 6.4)
    top = high - ARM.neck * size
    arm.position.y = high
    arm.scale.setScalar(size)
    rail.scale.x = (solids.rail.unit * wide * 1.5) / (18 * size)
    for (const l of letters) if (l.state === 'home') Object.assign(l, l.home)
  }

  /** Where the hand should be, and how it is held. `open` is how far its fingers are apart, 0 to 1. */
  const aim = { x: 0, y: 5, z: 0, tilt: 0, open: 1 }
  const slide = { x: 0, v: 0, down: 0 }
  const look = { x: 0, y: 0 }

  /** 0 while the elbow points right, PI while it points left. It always points to the middle of the page. */
  let swing = 0, turned = 0
  const x = new Vector3(), y = new Vector3(), z = new Vector3(), frame = new Matrix4()
  /** Hangs a part of the arm at `from` so that it points to `to`, with its front to the viewer. */
  function hang(part: Group, from: Point, to: Point) {
    part.position.set(from.x, from.y, from.z)
    y.set(from.x - to.x, from.y - to.y, from.z - to.z).normalize()
    z.set(0, 0, 1).addScaledVector(y, -y.z).normalize()
    part.quaternion.setFromRotationMatrix(frame.makeBasis(x.crossVectors(y, z), y, z))
  }

  function pose(dt: number) {
    // From here on everything is in units of the arm, seen from the middle of the rail.
    const wrist = { x: aim.x / size - Math.sin(aim.tilt) * ARM.hand, y: (aim.y - high) / size + Math.cos(aim.tilt) * ARM.hand, z: 0 }
    // The neck comes down out of the carriage when the arm is not long enough.
    const down = Math.max(0, -ARM.neck - wrist.y - (ARM.upper + ARM.forearm) * 0.96)
    slide.down += (down - slide.down) * (1 - Math.exp(-dt * 14))
    const to = wrist.x - Math.cos(swing) * stand(-ARM.neck - slide.down - wrist.y)
    slide.v += ((to - slide.x) * 210 - slide.v * 27) * Math.min(dt, 0.02)
    slide.x += slide.v * Math.min(dt, 0.02)
    if (Math.abs(wrist.x) > 1.1) turned = wrist.x > 0 ? Math.PI : 0
    swing += (turned - swing) * (1 - Math.exp(-dt * 7.5))
    const shoulder = { x: slide.x, y: -ARM.neck - slide.down, z: 0 }, bend = elbow(shoulder.x, shoulder.y, wrist.x, wrist.y, swing)
    cart.position.x = slide.x
    arm.position.z = aim.z
    neck.position.y = -slide.down
    column.scale.y = Math.max(0.001, slide.down + 0.1)
    hang(upper, shoulder, bend)
    hang(forearm, bend, wrist)
    hand.position.set(wrist.x, wrist.y, 0)
    hand.rotation.z = aim.tilt
    front.position.z = 0.25 * aim.open
    back.position.z = -0.25 * aim.open
    glint.position.set(look.x * 0.075, look.y * 0.075, 0)
  }

  const turnBy = (a: number, x: number, y: number) => ({ x: Math.cos(a) * x - Math.sin(a) * y, y: Math.sin(a) * x + Math.cos(a) * y })
  function carry(l: Letter) {
    const p = turnBy(aim.tilt, l.grip, GRIP)
    l.x = aim.x - p.x
    l.y = aim.y - p.y
    l.z = aim.z
    l.angle = aim.tilt
  }

  // The arm's work: one letter at a time
  let job: { letter: Letter; line: ReturnType<typeof createTimeline> } | null = null
  function fix(l: Letter) {
    // Of the places it can be held, the one that is highest off the floor
    l.grip = LETTERS[l.char].grips.reduce((a, b) => (turnBy(l.angle, b, GRIP).y > turnBy(l.angle, a, GRIP).y ? b : a))
    const p = turnBy(l.angle, l.grip, GRIP), at = { x: l.x + p.x, y: l.y + p.y }
    const off = { x: at.x - Math.sin(l.angle) * 1.1, y: at.y + Math.cos(l.angle) * 1.1 }
    const over = Math.min(4.1, top - (ARM.hand + NEAR) * size), home = { x: l.home.x + l.grip, y: l.home.y + GRIP }
    const time = (d: number) => 260 + 330 * Math.sqrt(Math.abs(d) / 6)
    const line = createTimeline({ defaults: { ease: 'inOutQuad' }, onComplete: () => (job = null) })
      .add(aim, { y: Math.max(aim.y, over), z: LANE, open: 1, tilt: 0, duration: 250 })
      .add(aim, { x: off.x, y: off.y, tilt: l.angle, duration: time(off.x - aim.x) + 160 })
      .add(aim, { x: at.x, y: at.y, duration: 210 })
      .add(aim, { open: 0, duration: 130, ease: 'outQuad' })
      .call(() => { l.state = 'held' }, '<<')
      .add(aim, { y: over - 0.5, tilt: 0, duration: 480 })
      .add(aim, { x: home.x, duration: time(home.x - at.x) + 120 }, '-=280')
      .add(aim, { y: home.y + 0.22, duration: 320 }, '-=300')
      .add(aim, { z: 0, duration: 220 })
      .add(aim, { y: home.y, duration: 130, ease: 'inQuad' })
      .call(() => settleHome(l))
      .add(aim, { open: 1, duration: 110 })
      .add(aim, { z: LANE, duration: 180 })
      .add(aim, { y: home.y + 1.3, duration: 220 }, '-=60')
    job = { letter: l, line }
  }
  function settleHome(l: Letter) {
    Object.assign(l, l.home, { angle: 0, z: 0, state: 'home', swing: -0.35 })
  }

  // The cursor
  const cursor = { x: 0, y: 0, seen: -1e9, over: null as Letter | null }
  let drag: { letter: Letter; dx: number; dy: number; x: number; y: number; vx: number; vy: number; moved: number } | null = null
  const ray = new Vector3()
  function at(e: PointerEvent, z: number) {
    const box = canvas.getBoundingClientRect()
    ray.set(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2, 0.5).unproject(camera).sub(camera.position)
    const t = (z - camera.position.z) / ray.z
    return { x: camera.position.x + ray.x * t, y: camera.position.y + ray.y * t }
  }
  function under(e: PointerEvent) {
    const order = [...letters].sort((a, b) => b.z - a.z)
    return order.find((l) => {
      const p = at(e, l.z + 0.37), d = turnBy(-l.angle, p.x - l.x, p.y - l.y)
      return l.state !== 'held' && Math.abs(d.x) < l.w + 0.06 && Math.abs(d.y) < l.h + 0.04
    }) ?? null
  }
  function let_go(l: Letter) {
    // The arm was on its way to this one: it has to start again.
    if (job?.letter === l) {
      job.line.pause()
      job = null
    }
  }
  function kick(l: Letter, from: number) {
    let_go(l)
    // The outer letters fall inward, where the arm can get at them.
    const way = Math.abs(l.x) > side * 0.62 ? -Math.sign(l.x) : Math.sign(l.x - from) || (Math.random() < 0.5 ? 1 : -1)
    Object.assign(l, { state: 'loose', still: 0, vx: way * (1.5 + Math.random() * 3), vy: 9.5 + Math.random() * 2.5, spin: -way * (2.6 + Math.random() * 2.4), lean: 0, swing: 0 })
  }
  if (!calm) {
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return
      Object.assign(cursor, at(e, 0), { seen: performance.now() })
      const over = drag ? null : under(e)
      if (over && over !== cursor.over && over.state === 'home') over.swing += (cursor.x > over.x ? 1 : -1) * 1.1
      cursor.over = over
      canvas.style.cursor = drag ? 'grabbing' : over ? 'grab' : ''
      if (drag) {
        const p = at(e, LANE)
        drag.moved += Math.hypot(p.x - drag.x, p.y - drag.y)
        drag.vx = p.x - drag.x
        drag.vy = p.y - drag.y
        drag.x = p.x
        drag.y = p.y
      }
      wake()
    })
    canvas.addEventListener('pointerleave', () => (cursor.seen = -1e9))
    let touched = false
    canvas.addEventListener('pointerdown', (e) => {
      touched = e.pointerType === 'touch'
      if (touched || e.button) return
      const l = under(e)
      if (!l) return
      let_go(l)
      const p = at(e, LANE)
      drag = { letter: l, dx: l.x - p.x, dy: l.y - p.y, ...p, vx: 0, vy: 0, moved: 0 }
      l.state = 'drag'
      canvas.setPointerCapture(e.pointerId)
      document.documentElement.classList.add('has-played')
      wake()
    })
    const drop = (e: PointerEvent) => {
      if (!drag) return
      const { letter: l, moved, vx, vy, x } = drag
      drag = null
      if (moved < 0.25) kick(l, x + (Math.random() - 0.5) * 0.4)
      else if (Math.hypot(l.x - l.home.x, l.y - l.home.y) < 0.55 && Math.hypot(vx, vy) < 0.12) settleHome(l)
      else Object.assign(l, { state: 'loose', still: 0, vx: Math.max(-16, Math.min(16, vx * 55)), vy: Math.max(-8, Math.min(15, vy * 55)), spin: Math.max(-6, Math.min(6, -vx * 16)) })
      canvas.releasePointerCapture?.(e.pointerId)
      wake()
    }
    canvas.addEventListener('pointerup', drop)
    canvas.addEventListener('pointercancel', drop)
    // On a touch screen a tap knocks a letter over, and a swipe still scrolls the page.
    canvas.addEventListener('click', (e) => {
      // Not every browser says what kind of pointer a click came from, so the press before it is what counts.
      const p = e as PointerEvent, l = touched ? under(p) : null
      if (!l || l.state === 'loose') return
      document.documentElement.classList.add('has-played')
      kick(l, at(p, 0).x)
      wake()
    })
  }

  /** What the arm does between jobs: rest in the gap between the two names, or follow the cursor. */
  function idle(now: number, dt: number) {
    const resting = rows === 1 ? 1.62 : rows * TALL + 1.1, clear = Math.min(rows * TALL + 0.75, top - (ARM.hand + NEAR) * size)
    const follow = now - cursor.seen < 2200 && !drag
    let x = gap, y = resting
    if (follow) {
      x = Math.max(-side + 1, Math.min(side - 1, cursor.x))
      y = Math.abs(cursor.x - gap) < 0.7 ? resting : Math.max(clear, Math.min(top - (ARM.hand + NEAR) * size, cursor.y))
    }
    // It has to come up out of the gap before it can go sideways, and be over it before it goes down.
    const inGap = Math.abs(aim.x - gap) < 0.12
    if (!inGap) y = Math.max(y, clear)
    if (aim.y < clear - 0.15 && Math.abs(x - gap) > 0.12) {
      x = gap
      y = clear + 0.3
    }
    const k = 1 - Math.exp(-dt * (follow ? 6 : 4.2))
    const lean = Math.max(-0.45, Math.min(0.45, (x - aim.x) * 0.16))
    aim.x += (x - aim.x) * k
    aim.y += (y - aim.y) * k
    aim.z += (0 - aim.z) * k
    aim.tilt += (lean - aim.tilt) * k
    aim.open += (0.55 - aim.open) * k
    return Math.abs(x - aim.x) + Math.abs(y - aim.y) + Math.abs(aim.tilt) > 0.012
  }

  let playing = !calm, covered = 0
  function step(now: number, dt: number) {
    let busy = playing || !!job || !!drag
    for (const l of letters) {
      if (l.state === 'held') carry(l)
      else if (l.state === 'loose') {
        l.z += (LANE - l.z) * (1 - Math.exp(-dt * 16))
        if (fall(l, dt, side - 0.75)) l.state = 'rest'
        busy = true
      } else if (l.state === 'drag' && drag) {
        const k = 1 - Math.exp(-dt * 26)
        l.x += (drag.x + drag.dx - l.x) * k
        l.y += (Math.max(l.h * Math.abs(Math.cos(l.angle)) + l.w * Math.abs(Math.sin(l.angle)), drag.y + drag.dy) - l.y) * k
        l.z += (LANE - l.z) * k
        l.angle += (Math.max(-0.5, Math.min(0.5, -drag.vx * 0.9)) - l.angle) * (1 - Math.exp(-dt * 9))
        drag.vx *= 0.86
        drag.vy *= 0.86
      }
      if (l.lean || l.swing) {
        l.swing += (-l.lean * 260 - l.swing * 11) * dt
        l.lean += l.swing * dt
        if (Math.abs(l.lean) < 4e-4 && Math.abs(l.swing) < 4e-3) l.lean = l.swing = 0
        else busy = true
      }
      const { node } = l
      // It wobbles on its foot, not around its middle.
      node.position.set(l.x - Math.sin(l.lean) * l.h, l.y + l.lift - (1 - Math.cos(l.lean)) * l.h, l.z)
      node.rotation.z = l.angle + l.lean
    }
    if (!playing && !job) {
      const next = letters.find((l) => l.state === 'rest')
      if (next) fix(next)
      else if (idle(now, dt)) busy = true
      if (next) busy = true
    }
    const gaze = job ? job.letter : drag ? drag.letter : now - cursor.seen < 2200 ? cursor : { x: aim.x - 1.2, y: aim.y - 0.6 }
    const gx = gaze.x - aim.x, gy = gaze.y - aim.y - 1, g = Math.max(1, Math.hypot(gx, gy))
    look.x += (gx / g - look.x) * (1 - Math.exp(-dt * 10))
    look.y += (gy / g - look.y) * (1 - Math.exp(-dt * 10))
    pose(dt)
    return busy || Math.abs(slide.v) > 0.01 || Math.abs(turned - swing) > 0.01 || now - cursor.seen < 2300
  }
  function draw() {
    scene.updateMatrixWorld(true)
    for (const { from, onto, to } of casters) {
      to.visible = from.visible
      to.matrixWorld.multiplyMatrices(onto, from.matrixWorld)
    }
    renderer.render(scene, camera)
  }

  const loop = createLoop(renderer, step, draw)
  const wake = () => { if (!calm) loop.wake() }

  layout()
  if (calm) {
    Object.assign(aim, { x: gap, y: rows === 1 ? 1.62 : rows * TALL + 1.1, open: 0.55 })
    slide.x = aim.x / size
    for (let i = 0; i < 90; i++) pose(0.02)
    for (let i = 0; i < 3; i++) step(i * 16, 0.016)
    loop.still()
  } else arrive()

  /** The letters drop into place, and the arm brings the last one. */
  function arrive() {
    const line = createTimeline({ onComplete: () => { playing = false } })
    const last = letters[8], others = letters.slice(0, 8)
    last.grip = LETTERS.H.grips[0]
    last.state = 'held'
    others.forEach((l, i) => {
      l.lift = 13
      const from = 60 + 62 * i ** 0.92
      line.add(l, { lift: [13, 0], duration: 430, ease: 'inQuad' }, from)
        .add(l, { lift: [0, 0.32], duration: 95, ease: 'outQuad' }, from + 430)
        .add(l, { lift: [0.32, 0], duration: 95, ease: 'inQuad' }, from + 525)
        .call(() => { l.swing = (i % 2 ? 1 : -1) * 0.5 }, from + 430)
    })
    const home = { x: last.home.x + last.grip, y: last.home.y + GRIP }
    Object.assign(aim, { x: side + 3.5, y: home.y + 1.6, z: LANE, tilt: -0.5, open: 0 })
    slide.x = (side + 4) / size
    swing = turned = Math.PI
    line.add(aim, { x: home.x, duration: 900, ease: 'outQuart' }, 420)
      .add(aim, { tilt: 0, duration: 760, ease: 'outBack(2.2)' }, 640)
      .add(aim, { y: home.y + 0.22, duration: 420, ease: 'inOutQuad' }, 1010)
      .add(aim, { z: 0, duration: 220, ease: 'inOutQuad' }, 1420)
      .add(aim, { y: home.y, duration: 120, ease: 'inQuad' }, 1640)
      .call(() => settleHome(last), 1760)
      .add(aim, { open: 1, duration: 110 }, 1780)
      .add(aim, { z: LANE, duration: 170, ease: 'inOutQuad' }, 1890)
      .add(aim, { y: home.y + 1.2, duration: 260, ease: 'inOutQuad' }, 1990)
    wake()
  }

  new ResizeObserver(() => {
    layout()
    loop.still()
    wake()
  }).observe(canvas)

  return {
    cover(share) {
      loop.turn(share < 1)
      if (share < 1 && covered >= 1) wake()
      covered = share
    },
  }
}
