// The start page. On a wide screen an arm brings the robot, sets it down between the two names, and folds up beside it;
// on a tall one the robot comes up by itself. Then it looks at the cursor, lifts its faceplate when the cursor is on its
// head, and is glad about a click. The page holds still, and draws nothing, whenever the robot does.
import { animate, createTimeline } from 'animejs'
import { PerspectiveCamera, Scene } from 'three'
import { createLoop, createRenderer, gentle } from '../shared/render.ts'
import { createArm, type Arm, type Hold, type Link } from './arm.ts'
import type { Colours } from './colours.ts'
import { loadParts, type Group } from './model.ts'
import { createRobot } from './robot.ts'
import { createShade } from './shade.ts'
import file from './robot.bin?url'
import armFile from './arm.bin?url'

export interface Hero {
  cover(share: number): void
  paint(colours: Colours): void
}

/** The width of the robot's shoulders and head, and how much of it a tall screen shows, in centimetres. */
const SHOULDERS = 21, HEAD = 13, ABOVE = 12.6, BELOW = 25
/** Centimetres to pixels, for each pixel of the name's size. The gap between the names is set to match in style.css. */
const SCALE = 0.0907
/** Where the arm has room. The same words are in style.css. */
const ROOM = '(min-aspect-ratio: 105/100) and (min-width: 48rem) and (min-height: 32rem)'
/** Where the cups take hold, above the middle of the head, and how far in front of it the arm hangs. */
const TOP = 9, DEPTH = 2.6

class Spring {
  value = 0
  goal = 0
  private speed = 0
  constructor(private stiff: number, private damp: number) {}
  /** Moves on by dt seconds and says how much it still moves. */
  run(dt: number) {
    for (let i = 0; i < 2; i++) {
      this.speed += ((this.goal - this.value) * this.stiff - this.speed * this.damp) * (dt / 2)
      this.value += this.speed * (dt / 2)
    }
    return Math.abs(this.speed) + Math.abs(this.goal - this.value)
  }
  set(value: number) {
    this.value = this.goal = value
    this.speed = 0
  }
}

export async function createHero(canvas: HTMLCanvasElement, rest: HTMLCanvasElement, colours: Colours, calm: boolean, ring: (x: number, y: number, until?: number) => void): Promise<Hero> {
  const room = matchMedia(ROOM), shade = createShade(colours, !matchMedia('(max-aspect-ratio: 105/100)').matches), { shared } = shade
  const loadArm = () => loadParts<Link>(armFile).then((parts) => createArm(parts, shade))
  const [parts, early] = await Promise.all([loadParts<Group>(file), room.matches ? loadArm() : null])
  const robot = createRobot(parts, shade), { root } = robot
  const renderer = createRenderer(canvas, gentle), scene = new Scene().add(root), camera = new PerspectiveCamera(18, 1, 4, 60)
  const page = canvas.parentElement!, name = page.querySelector<HTMLElement>('.name')!, words = [...name.querySelectorAll<HTMLElement>('b')]
  const turn = new Spring(46, 11), tilt = new Spring(46, 11), gazeX = new Spring(160, 22), gazeY = new Spring(160, 22), lift = new Spring(62, 12.5)
  const state = { rise: 0, blink: 0, joy: 0, power: 1, cover: 0 }
  /** Where the middle of the head is on the page, how many pixels a centimetre has, and half the width of the page. */
  const place = { x: 0, y: 0, unit: 10, half: 50 }
  let busy = 0, spin = 0, seen = -1e9, shown = false

  let arm: Arm | null = null
  /** The arm is moving and is drawn with the robot. Otherwise a picture of it hangs behind the robot and costs nothing. */
  let at_work = false
  /** It holds the robot, which swings from it a little. */
  let held = false
  const sway = new Spring(52, 4.2), hold: Hold = { x: 0, y: 0, turn: 0, reach: 10, lean: 0, cups: 1, straight: 0, free: 1, lamp: 0 }
  let speed = 0, was = 0
  function addArm(made: Arm) {
    arm = made
    scene.add(arm.root, ...arm.hoses)
  }
  if (early) addArm(early)

  function layout(whole = at_work) {
    const w = page.clientWidth, h = page.clientHeight, box = name.getBoundingClientRect(), top = box.top - page.getBoundingClientRect().top
    const wide = getComputedStyle(name).display === 'grid', menu = document.querySelector('.top')?.clientHeight ?? 80
    if (wide) {
      place.unit = parseFloat(getComputedStyle(name).fontSize) * SCALE
      place.y = top + box.height / 2
    } else {
      place.unit = Math.min(w / (2 * SHOULDERS * 0.76), (top - menu) / (ABOVE + BELOW))
      place.y = Math.max(menu + ABOVE * place.unit, top - BELOW * place.unit)
    }
    place.x = w / 2
    place.half = w / 2 / place.unit
    // The canvas is no larger than the robot, unless the arm is at work.
    const from = whole ? 0 : Math.max(0, Math.round(place.x - SHOULDERS * place.unit)), to = whole ? w : Math.min(w, Math.round(place.x + SHOULDERS * place.unit))
    /** On a tall screen the sheet with the name covers it from there on (grounds.css). */
    const end = wide ? h : Math.round(top - 0.55 * parseFloat(getComputedStyle(document.documentElement).fontSize))
    // While it is carried in, the robot passes before the words as well.
    canvas.style.cssText = `left:${from}px;width:${to - from}px;height:${end}px;z-index:${whole ? 3 : 1}`
    renderer.setSize(to - from, end, false)
    const tall = h / place.unit, far = tall / 2 / Math.tan((camera.fov * Math.PI) / 360), middle = (place.y - h / 2) / place.unit
    camera.setViewOffset(w, h, from, 0, to - from, end)
    camera.aspect = w / h
    camera.position.set(0, middle + Math.sin(0.05) * far, Math.cos(0.05) * far)
    camera.lookAt(0, middle, 0)
    camera.near = far - 36
    camera.far = far + 40
    camera.updateProjectionMatrix()
    shared.eye.value.copy(camera.position)
    if (arm && wide) {
      // The track runs just below the menu. Where there is less room under it, the arm is smaller.
      const line = menu * 0.82 + 3.4 * place.unit, height = middle + Math.tan(Math.atan(((1 - (2 * line) / h) * tall) / 2 / far) - 0.05) * (camera.position.z - DEPTH) + Math.sin(0.05) * far
      arm.root.position.set(0, height, DEPTH)
      arm.root.scale.setScalar(Math.min(1, Math.max(0.6, (height - TOP) / 15.4)))
      arm.fit(((place.half * 2) / arm.root.scale.x) * 1.12)
    }
  }

  /** The two holds that matter: when it sets the robot down, and at rest above the first name. */
  const size = () => arm!.root.scale.x
  const down = (): Hold => ({ x: -7.6 * size(), y: TOP, turn: Math.atan2(-(-0.5 - DEPTH), 7.6 * size()), reach: Math.hypot(7.6, (-0.5 - DEPTH) / size()), lean: 0, cups: 1, straight: 1, free: 0, lamp: 1 })
  const folded = (): Hold => ({ x: -34.5, y: 8.4, turn: 0.12, reach: 11, lean: -0.16, cups: 1, straight: 1, free: 1, lamp: 0.55 })

  function step(time: number, dt: number) {
    if (time - seen > 5000) look(0, 0)
    let moving = turn.run(dt) + tilt.run(dt) + gazeX.run(dt) + gazeY.run(dt) + lift.run(dt) * 0.3
    const up = Math.min(1.03, lift.value)
    if (up > 0.02 && !calm) {
      spin += dt * 9 * Math.min(1, up)
      // The fan keeps turning, unless that is a lot of work for the machine.
      if (!gentle) moving += lift.goal
    }
    robot.look(turn.value, tilt.value + state.cover * 0.2, gentle ? 0 : 0.16)
    robot.gaze(gazeX.value, gazeY.value)
    shared.blink.value = state.blink
    shared.joy.value = state.joy
    shared.power.value = shared.heart.value = state.power
    robot.lift(up < 0.004 && !lift.goal ? 0 : up)
    robot.spin(spin)
    root.position.set(0, state.rise - state.cover * 9, 0)
    root.rotation.set(0, 0, 0)
    if (arm && at_work) {
      const hand = arm.set(hold)
      if (held) {
        // The robot is heavy: it lags behind when the trolley speeds up, and swings on when it slows down.
        const now = (hand.x - was) / dt
        if (dt > 0.001) sway.goal = Math.max(-0.1, Math.min(0.1, (speed - now) / dt / 1100))
        was = hand.x
        speed = now
        sway.run(dt)
        root.rotation.set(0, (0.1 - hold.turn) * 0.12, sway.value)
        root.position.set(hand.x + Math.sin(sway.value) * TOP, hand.y - Math.cos(sway.value) * TOP, hand.z + 0.5)
      }
    }
    return busy > 0 || moving > 0.004
  }
  /**
   * Without a graphics card the body keeps still, and while only the head moves, only what is above the shoulders is
   * drawn again. That is less than half of the work.
   */
  let drawn = ''
  function draw() {
    const now = `${canvas.width} ${canvas.height} ${root.position.y} ${place.y} ${place.unit}`, head = gentle && !at_work && now === drawn
    renderer.setScissorTest(head)
    if (head) renderer.setScissor(0, canvas.clientHeight - place.y - 17.4 * place.unit, canvas.clientWidth, canvas.clientHeight)
    renderer.render(scene, camera)
    drawn = now
  }
  const loop = createLoop(renderer, step, draw, { coarse: 0.75, pause: 40 })
  const wake = () => { if (!calm) loop.wake() }
  /** Keeps the pictures coming while something from anime.js runs. */
  const during = <T extends { then(f: () => void): unknown }>(run: T) => {
    busy++
    run.then(() => { busy-- })
    wake()
    return run
  }

  /** The arm has nothing more to do: one sharp picture of it stays behind the robot, and from now on only the robot is drawn. */
  function park() {
    at_work = held = false
    if (!arm) return
    const fits = room.matches, ratio = renderer.getPixelRatio()
    rest.hidden = !fits
    if (fits) {
      Object.assign(hold, folded())
      renderer.setPixelRatio(gentle ? 2 : ratio)
      layout(true)
      root.visible = false
      show(true)
      arm.set(hold)
      renderer.setScissorTest(false)
      renderer.render(scene, camera)
      // Nothing of it is below the name.
      const k = renderer.getPixelRatio(), high = Math.round((place.y - 4 * place.unit) * k)
      rest.width = canvas.width
      rest.height = high
      rest.style.height = `${high / k}px`
      rest.getContext('2d')!.drawImage(canvas, 0, 0, canvas.width, high, 0, 0, canvas.width, high)
      renderer.setPixelRatio(ratio)
    }
    root.visible = true
    show(false)
    layout()
    drawn = ''
    // At once: a canvas of a new size is empty, and the robot would be gone for a moment.
    draw()
  }
  function show(on: boolean) {
    for (const part of [arm!.root, ...arm!.hoses]) part.visible = on
  }

  /** Looks toward a spot, given as its distance from the head in pages. */
  function look(x: number, y: number) {
    turn.goal = 0.6 * Math.tanh(1.9 * x)
    tilt.goal = Math.max(-0.2, Math.min(0.28, 0.42 * y))
    gazeX.goal = Math.tanh(2.6 * x)
    gazeY.goal = -Math.tanh(2.4 * y)
  }
  const glance = (x: number, y: number) => () => { look(x, y); seen = performance.now() }
  const blink = () => during(animate(state, { blink: [0, 1, 0], duration: 210, ease: 'inOutSine' }))
  function cheer() {
    during(createTimeline()
      .add(state, { joy: [0, 1], duration: 160, ease: 'outQuad' })
      .add(state, { rise: [0, 1.5, 0, 0.7, 0], duration: 620, ease: 'inOutSine' }, 0)
      .add(state, { joy: 0, duration: 220, ease: 'inQuad' }, 1100))
  }

  /** The robot comes up by itself, and its name from behind its head. */
  function arrive() {
    const outward = ['100%', '-100%']
    state.rise = -44
    state.power = 0
    during(createTimeline({ defaults: { ease: 'outExpo' } })
      .add(state, { rise: 0, duration: 1000, ease: 'outBack(1.25)' }, 60)
      .add(state, { power: [0, 1, 0.25, 1], duration: 420, ease: 'linear' }, 720)
      .call(() => ring(place.x, place.y, 40), 760)
      .call(glance(-0.55, 0.02), 900)
      .add(words[0], { translateX: [outward[0], '0%'], duration: 800 }, 980)
      .call(glance(0.55, 0.02), 1500)
      .add(words[1], { translateX: [outward[1], '0%'], duration: 800 }, 1580)
      .call(() => { look(0, 0); blink() }, 2250)
      // It shows once by itself what is behind its face.
      .call(() => { shown = true; lift.goal = 1 }, 2700)
      .call(() => { shown = false; lift.goal = 0 }, 4300)
      .add({}, { duration: 100 }, 4400))
    for (const w of words) w.style.visibility = 'visible'
  }

  /** The arm brings it, switched off, from beyond the left edge. */
  function deliver() {
    const end = down(), home = folded(), from = -(place.half * 1.06 + SHOULDERS + 2)
    /** It carries the robot as high as it can without touching its own forearm. */
    const high = Math.min(3.4, Math.max(1.6, arm!.root.position.y - TOP - 14 * size()))
    Object.assign(hold, end, { x: from, y: TOP + high, turn: -1.7, reach: 19, cups: 0.8 })
    held = true
    state.power = 0
    was = from
    during(createTimeline({ defaults: { ease: 'inOut(2)' } })
      .add(hold, { x: [from, end.x], duration: 1950, ease: 'out(2.1)' }, 0)
      .add(hold, { turn: end.turn, reach: end.reach, duration: 1700, ease: 'inOutSine' }, 150)
      .add(hold, { y: TOP, duration: 420, ease: 'inQuad' }, 1830)
      // It stands. The names feel it.
      .call(() => { held = false; sway.set(0); ring(place.x, place.y + 12 * place.unit, 62) }, 2250)
      .add(state, { rise: [0, -0.35, 0], duration: 240, ease: 'outSine' }, 2250)
      .add(words, { translateY: ['0em', '-.045em', '0em'], duration: 300, ease: 'outSine' }, 2270)
      // The cups let go.
      .add(hold, { cups: [0.8, 1.1, 1], duration: 280, ease: 'outSine' }, 2400)
      .add(hold, { y: TOP + 3, free: 1, duration: 280, ease: 'outCubic' }, 2430)
      .add(state, { power: [0, 1, 0.25, 1], duration: 420, ease: 'linear' }, 2460)
      .call(() => ring(place.x, place.y, 40), 2700)
      .call(glance(-0.3, -0.3), 2760)
      .add(hold, { x: home.x, turn: home.turn, lean: home.lean, duration: 1380 }, 2600)
      // It reaches out while it rises over the aerial.
      .add(hold, { reach: home.reach, duration: 420, ease: 'inOutSine' }, 2600)
      .add(hold, { y: TOP + 4.6, duration: 400, ease: 'inOutSine' }, 2720)
      .add(hold, { y: home.y, duration: 800 }, 3180)
      .call(() => { look(0, 0); blink() }, 3700)
      .add(hold, { lamp: home.lamp, duration: 260, ease: 'linear' }, 4000)
      .call(park, 4300)
      .call(() => { shown = true; lift.goal = 1 }, 4650)
      .call(() => { shown = false; lift.goal = 0 }, 6250)
      .add({}, { duration: 100 }, 6350))
  }

  robot.lift(0)
  const still = calm || scrollY > innerHeight / 2
  at_work = !!arm && !still
  layout()
  if (still) {
    park()
    loop.still()
  } else if (arm) deliver()
  else arrive()
  if (calm) page.addEventListener('click', (e) => {
    if ((e.target as Element).closest('a')) return
    lift.set(lift.value ? 0 : 1)
    loop.still()
  })
  else {
    /** The kind of pointer that was used last. Safari does not tell with a click. */
    let touched = false
    /** While it arrives, it does not listen. */
    const away = () => at_work || state.rise < -1
    const near = (e: MouseEvent, reach: number) => {
      const box = page.getBoundingClientRect(), x = e.clientX - box.left - place.x, y = e.clientY - box.top - place.y
      return { x: x / box.width, y: y / box.height, head: Math.hypot(x, y * 1.1) < reach * place.unit }
    }
    addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || state.cover > 0.6 || away()) return
      const at = near(e, lift.goal ? HEAD + 2.5 : HEAD - 0.5)
      look(at.x, at.y)
      lift.goal = shown || at.head ? 1 : 0
      seen = performance.now()
      wake()
    }, { passive: true })
    document.documentElement.addEventListener('pointerleave', () => { if (!away()) { lift.goal = 0; look(0, 0); wake() } })
    addEventListener('pointerdown', (e) => { touched = e.pointerType !== 'mouse' }, { passive: true })
    page.addEventListener('click', (e) => {
      if ((e.target as Element).closest('a') || away()) return
      const at = near(e, HEAD)
      seen = performance.now()
      if (!touched || !at.head) {
        if (touched) look(at.x, at.y)
        return cheer()
      }
      lift.goal = lift.goal ? 0 : 1
      look(0, 0)
      wake()
    })
    // It blinks now and then. A machine without a graphics card is spared that.
    if (!gentle) setInterval(() => { if (state.cover < 0.5 && !document.hidden && !busy && !lift.goal) blink() }, 5200)
  }

  new ResizeObserver(() => {
    if (at_work) layout()
    else {
      layout()
      park()
      if (!arm && room.matches) loadArm().then((made) => { addArm(made); park(); loop.still(); wake() })
    }
    loop.still()
    wake()
  }).observe(page)

  return {
    paint(colours) {
      shade.paint(colours)
      if (!at_work) park()
      drawn = ''
      if (state.cover < 1) loop.still()
      wake()
    },
    cover(share) {
      loop.turn(share < 1)
      if (share === state.cover) return
      state.cover = share
      if (share > 0.3) lift.goal = 0
      if (share < 1) wake()
    },
  }
}
