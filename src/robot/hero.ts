// The start page: the robot between the two names. It looks at the cursor, lifts its faceplate when the cursor is on
// its head, and is glad about a click. The page holds still, and draws nothing, whenever the robot does.
import { animate, createTimeline } from 'animejs'
import { PerspectiveCamera, Scene } from 'three'
import { createLoop, createRenderer, gentle } from '../shared/render.ts'
import type { Colours } from './colours.ts'
import { loadRobot } from './model.ts'
import { createRobot } from './robot.ts'
import file from './robot.bin?url'

export interface Hero {
  cover(share: number): void
  paint(colours: Colours): void
}

/** The width of the robot's shoulders and head, and how much of it a tall screen shows, in centimetres. */
const SHOULDERS = 21, HEAD = 13, ABOVE = 12.6, BELOW = 25
/** Centimetres to pixels, for each pixel of the name's size. The gap between the names is set to match in style.css. */
const SCALE = 0.0907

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

export async function createHero(canvas: HTMLCanvasElement, colours: Colours, calm: boolean): Promise<Hero> {
  const robot = createRobot(await loadRobot(file), colours), { shared, root } = robot
  const renderer = createRenderer(canvas, gentle), scene = new Scene().add(root), camera = new PerspectiveCamera(18, 1, 4, 60)
  const page = canvas.parentElement!, name = page.querySelector<HTMLElement>('.name')!, words = [...name.querySelectorAll<HTMLElement>('b')]
  const turn = new Spring(46, 11), tilt = new Spring(46, 11), gazeX = new Spring(160, 22), gazeY = new Spring(160, 22), lift = new Spring(62, 12.5)
  const state = { rise: 0, blink: 0, joy: 0, power: 1, cover: 0 }
  /** Where the middle of the head is on the page, and how many pixels a centimetre has. */
  const place = { x: 0, y: 0, unit: 10 }
  let busy = 0, spin = 0, seen = -1e9, shown = false

  function layout() {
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
    // The canvas is no larger than the robot.
    const from = Math.max(0, Math.round(place.x - SHOULDERS * place.unit)), to = Math.min(w, Math.round(place.x + SHOULDERS * place.unit))
    const end = wide ? h : Math.round(top + box.height * 0.2)
    canvas.style.cssText = `left:${from}px;width:${to - from}px;height:${end}px`
    renderer.setSize(to - from, end, false)
    camera.setViewOffset(w, h, from, 0, to - from, end)
    camera.aspect = w / h
    const tall = h / place.unit, far = tall / 2 / Math.tan((camera.fov * Math.PI) / 360), middle = (place.y - h / 2) / place.unit
    camera.position.set(0, middle + Math.sin(0.05) * far, Math.cos(0.05) * far)
    camera.lookAt(0, middle, 0)
    camera.near = far - 30
    camera.far = far + 40
    camera.updateProjectionMatrix()
    shared.eye.value.copy(camera.position)
  }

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
    root.position.y = state.rise - state.cover * 9
    return busy > 0 || moving > 0.004
  }
  /**
   * Without a graphics card the body keeps still, and while only the head moves, only what is above the shoulders is
   * drawn again. That is less than half of the work.
   */
  let drawn = ''
  function draw() {
    const now = `${canvas.width} ${canvas.height} ${root.position.y} ${place.y} ${place.unit}`, head = gentle && now === drawn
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

  /** Looks toward a spot, given as its distance from the head in pages. */
  function look(x: number, y: number) {
    turn.goal = 0.6 * Math.tanh(1.9 * x)
    tilt.goal = Math.max(-0.2, Math.min(0.28, 0.42 * y))
    gazeX.goal = Math.tanh(2.6 * x)
    gazeY.goal = -Math.tanh(2.4 * y)
  }
  const blink = () => during(animate(state, { blink: [0, 1, 0], duration: 210, ease: 'inOutSine' }))
  function cheer() {
    during(createTimeline()
      .add(state, { joy: [0, 1], duration: 160, ease: 'outQuad' })
      .add(state, { rise: [0, 1.5, 0, 0.7, 0], duration: 620, ease: 'inOutSine' }, 0)
      .add(state, { joy: 0, duration: 220, ease: 'inQuad' }, 1100))
  }

  function arrive() {
    const outward = ['100%', '-100%']
    state.rise = -44
    state.power = 0
    during(createTimeline({ defaults: { ease: 'outExpo' } })
      .add(state, { rise: 0, duration: 1000, ease: 'outBack(1.25)' }, 60)
      .add(state, { power: [0, 1, 0.25, 1], duration: 420, ease: 'linear' }, 720)
      .call(() => { look(-0.55, 0.02); seen = performance.now() }, 900)
      .add(words[0], { translateX: [outward[0], '0%'], duration: 800 }, 980)
      .call(() => { look(0.55, 0.02); seen = performance.now() }, 1500)
      .add(words[1], { translateX: [outward[1], '0%'], duration: 800 }, 1580)
      .call(() => { look(0, 0); blink() }, 2250)
      // It shows once by itself what is behind its face.
      .call(() => { shown = true; lift.goal = 1 }, 2700)
      .call(() => { shown = false; lift.goal = 0 }, 4300)
      .add({}, { duration: 100 }, 4400))
    for (const w of words) w.style.visibility = 'visible'
  }

  layout()
  robot.lift(0)
  if (calm || scrollY > innerHeight / 2) loop.still()
  else arrive()
  if (calm) page.addEventListener('click', (e) => {
    if ((e.target as Element).closest('a')) return
    lift.set(lift.value ? 0 : 1)
    loop.still()
  })
  else {
    /** The kind of pointer that was used last. Safari does not tell with a click. */
    let touched = false
    const near = (e: MouseEvent, reach: number) => {
      const box = page.getBoundingClientRect(), x = e.clientX - box.left - place.x, y = e.clientY - box.top - place.y
      return { x: x / box.width, y: y / box.height, head: Math.hypot(x, y * 1.1) < reach * place.unit }
    }
    addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || state.cover > 0.6) return
      const at = near(e, lift.goal ? HEAD + 2.5 : HEAD - 0.5)
      look(at.x, at.y)
      lift.goal = shown || (at.head && !busyArriving()) ? 1 : 0
      seen = performance.now()
      wake()
    }, { passive: true })
    document.documentElement.addEventListener('pointerleave', () => { lift.goal = 0; look(0, 0); wake() })
    addEventListener('pointerdown', (e) => { touched = e.pointerType !== 'mouse' }, { passive: true })
    page.addEventListener('click', (e) => {
      if ((e.target as Element).closest('a')) return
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
  function busyArriving() {
    return state.rise < -1
  }

  new ResizeObserver(() => {
    layout()
    loop.still()
    wake()
  }).observe(page)

  return {
    paint(colours) {
      robot.paint(colours)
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
