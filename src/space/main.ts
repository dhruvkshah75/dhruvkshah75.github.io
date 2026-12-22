import '@fontsource-variable/hubot-sans/wdth.css'
import './style.css'
import { createTimeline, splitText, type Timeline } from 'animejs'
import * as THREE from 'three'
import { clock, createDeck, pace, reduced } from '../deck.ts'
import { near } from './gear/gear.ts'
import { FIRST_PROJECT, modelView, placeOf, poseFor } from './poses.ts'
import { createWorld, type Pose, type World } from './world.ts'

const $ = <T extends Element = HTMLElement>(q: string, from: ParentNode = document) => from.querySelector<T>(q)!
const $$ = <T extends Element = HTMLElement>(q: string, from: ParentNode = document) => [...from.querySelectorAll<T>(q)]
const html = document.documentElement
const pages = $$('.page')
const canvas = document.createElement('canvas')
canvas.className = 'scene'
canvas.setAttribute('aria-hidden', 'true')
document.body.prepend(canvas)

// The signs on the hardware are drawn with the web font, so it has to be here first.
await Promise.all(['600', '700', '800'].map((w) => document.fonts.load(`${w} 20px "Hubot Sans Variable"`))).catch(() => {})
let world: World
try {
  if (location.search === '?plain') throw new Error('Shown without scenes')
  world = createWorld(canvas, Math.min(innerWidth, innerHeight) < 600, matchMedia('(pointer: coarse)').matches)
} catch (error) {
  // No WebGL: the page still reads top to bottom as a plain document.
  html.classList.remove('js')
  canvas.remove()
  throw error
}
const { pose, pointer } = world
// When a tablet takes its graphics memory back, the page starts over once it is returned. If that happens again within a
// minute there is not enough of it, and the page does without scenes.
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  const last = Number(sessionStorage.getItem('lost'))
  sessionStorage.setItem('lost', String(Date.now()))
  if (Date.now() - last < 60_000) location.replace(`?plain${location.hash}`)
})
canvas.addEventListener('webglcontextrestored', () => location.reload())
const aspect = () => innerWidth / innerHeight
const tall = () => aspect() < 0.85
/** The scene for a page in this window, with a project's drawing in the space its words leave. */
function framed(page: number) {
  const [title, links, notes, facts, copy] = ['.title', '.title .links', '.notes', '.facts', '.copy'].map((q) => pages[page].querySelector<HTMLElement>(q)!)
  if (!title) return poseFor(page, aspect(), tall() && copy ? [0, 1, 0.07, copy.offsetTop / innerHeight] : undefined)
  const rem = parseFloat(getComputedStyle(html).fontSize), top = links.offsetTop + links.offsetHeight
  // Notes stand to the right of the drawing, or below it on a phone. The active one slides out 1.3rem, and its number stands out by another one.
  const room = tall() ? [0, innerWidth, top, notes.offsetTop] : [title.offsetLeft * 0.7, notes.offsetLeft - 2.9 * rem, title.offsetTop + top + 0.2 * rem, facts.offsetTop - 2.2 * rem]
  return poseFor(page, aspect(), room.map((v, i) => v / (i < 2 ? innerWidth : innerHeight)))
}

// ---- Moving between pages. Every move is one anime.js timeline over the numbers in `pose`.

let playing: Timeline | null = null
let stale = false
const CAMERA = ['x', 'y', 'z', 'yaw', 'pitch', 'view', 'fov', 'sx', 'sy', 'spin'] as const
const SKY = ['tilt', 'swing', 'turn', 'east', 'north', 'day', 'cloud', 'sunAz', 'sunEl', 'key', 'rim', 'fill', 'stars'] as const
/** Things that arrive and leave on their own time rather than with the camera. */
const GUESTS = ['word', 'ships', 'swarm'] as const
const MACHINES = ['n0', 'n1', 'n2', 'n3', 'n4', 'n5'] as const
const pick = (from: Pose, keys: readonly (keyof Pose)[]) => Object.fromEntries(keys.map((k) => [k, from[k]])) as Partial<Pose>

/** Flies the camera, backing away in the middle so you see where you are going. */
function fly(tl: Timeline, to: Pose, at: number, time: number, back = 1.12) {
  // Turn the ring whichever way is shorter.
  pose.spin -= Math.round((pose.spin - to.spin) / 360) * 360
  const { view, ...rest } = pick(to, CAMERA)
  tl.add(pose, { ...rest, duration: time, ease: 'inOut(3)' }, at)
  tl.add(pose, { view: [{ to: Math.max(view!, pose.view) * back, duration: time * 0.45, ease: 'inOut(2)' }, { to: view!, duration: time * 0.55, ease: 'inOut(3)' }] }, at)
}

/** Moves the planet. Over a great distance it should shrink or grow at an even pace, so its height goes by the power of five. */
function drift(tl: Timeline, to: Pose, at: number, time: number) {
  tl.add(pose, { ...pick(to, SKY), duration: time, ease: 'inOut(3)' }, at)
  const far = to.alt / pose.alt
  tl.add(pose, { alt: to.alt, duration: time, ease: far > 5 ? 'in(5)' : far < 0.2 ? 'out(5)' : 'inOut(3)' }, at)
}

/** What the last page showed goes first; what the next one shows comes in as the camera slows down. */
function swap(tl: Timeline, to: Pose, arrive: number) {
  for (const k of GUESTS) {
    if (to[k] < pose[k]) tl.add(pose, { [k]: to[k], duration: 1100, ease: 'in(1.8)' }, 0)
    else if (to[k] > pose[k]) tl.add(pose, { [k]: to[k], duration: 1900, ease: 'out(3)' }, arrive)
  }
  // On to the end the camera flies over the station and leaves it behind; on the way back it comes in from below.
  if (to.station !== pose.station) tl.add(pose, { station: to.station, duration: 2900, ease: 'inOut(2)' }, Math.max(0, arrive - (to.station ? 1900 : 3000)))
  // The satellite lets go of the station while the camera is still close, and comes apart once it is clear of it.
  // On the way back it closes up first.
  if (to.satellite !== pose.satellite) tl.add(pose, { satellite: to.satellite, duration: to.satellite ? arrive + 900 : 2700, ease: 'inOut(1.8)' }, to.satellite ? 0 : 200)
  if (to.open !== pose.open) tl.add(pose, { open: to.open, duration: to.open ? 2300 : 1100, ease: 'inOut(2)' }, to.open ? arrive + 100 : 0)
  if (to.dock !== pose.dock) tl.add(pose, { dock: to.dock, duration: to.station < pose.station ? 2700 : to.dock ? 1100 : 2400, ease: to.dock ? 'in(2)' : 'inOut(2)' }, to.dock ? 0 : arrive - 900)
  // While the ring is together it makes no difference which module is in front, so that can change unseen.
  // From one project to the next the coming module takes its place on the ring first, then the ring turns.
  if (to.clear > pose.clear) Object.assign(pose, pick(to, MACHINES))
  else if (to.clear < pose.clear) tl.call(() => Object.assign(pose, pick(to, MACHINES)), 1950)
  else {
    const going = MACHINES.filter((k) => pose[k] > to[k]), coming = MACHINES.filter((k) => to[k] > pose[k])
    if (coming.length) tl.add(pose, { ...pick(to, coming), duration: 1100, ease: 'out(3)' }, 0)
    if (going.length) tl.add(pose, { ...pick(to, going), duration: 1200, ease: 'in(2)' }, arrive)
  }
  if (to.apart !== pose.apart || to.clear !== pose.clear) tl.add(pose, { ...pick(to, ['apart', 'clear']), duration: 1900, ease: 'inOut(2)' }, to.clear > pose.clear ? arrive - 1100 : 0)
}

/** The key plan stays up from the first project to the last. */
function showKey(page: number) {
  const project = page - FIRST_PROJECT, on = !!world.gears[project]
  $('.key').classList.toggle('is-on', on)
  if (on) $('.key-letter').textContent = 'ABCDEF'[project]
}

function travel(to: number, from: number, instant: boolean) {
  const target = framed(to)
  stir()
  on = -1
  pointer.on = false
  html.style.setProperty('--dir', to > from ? '-1' : '1')
  showKey(to)
  playing?.cancel()
  if (instant) {
    Object.assign(pose, target)
    return Promise.resolve()
  }
  const tl = (playing = createTimeline())
  if (from < 0) arrive(tl, to, target)
  else if (target.plan > pose.plan) draw(tl, target)
  else if (target.plan < pose.plan) build(tl, target)
  else {
    // To the Moon and back takes longer than round the ring.
    const time = placeOf(to) !== placeOf(from) ? 4300 : target.satellite !== pose.satellite || target.station !== pose.station ? 3800 : 2800, ring = target.clear > 0.5 && pose.clear > 0.5
    fly(tl, target, 0, time, ring ? 1.42 : target.station !== pose.station ? 1 : time > 3000 ? 1.3 : 1.14)
    drift(tl, target, 0, time)
    if (target.moon !== pose.moon) tl.add(pose, { moon: target.moon, duration: 2900, ease: target.moon ? 'out(2.6)' : 'in(2.2)' }, target.moon ? time - 2900 : 0)
    swap(tl, target, time - 1300)
  }
  // By the last tenth the ease has all but stopped; the words may come in then.
  return new Promise<void>((settled) => tl.call(() => settled(), tl.duration * 0.93))
}

/** Night, then sunrise, then the ring closes around the name. Any other page simply fades up. */
function arrive(tl: Timeline, to: number, target: Pose) {
  if (to !== 0) {
    Object.assign(pose, target, { light: 0 })
    return tl.add(pose, { light: 1, duration: 1400, ease: 'out(2)' })
  }
  Object.assign(pose, target, { word: 0, apart: 2.1, view: target.view * 1.75, pitch: target.pitch + 20, spin: target.spin - 95, sunEl: -26, sunAz: 40 })
  return tl
    .add(pose, { sunEl: target.sunEl, sunAz: target.sunAz, duration: 3800, ease: 'inOut(2)' }, 100)
    .add(pose, { view: target.view, pitch: target.pitch, spin: target.spin, duration: 4000, ease: 'inOut(3)' }, 0)
    .add(pose, { apart: 0, duration: 1700, ease: 'in(2.6)' }, 1650)
    .add(pose, { word: 1, duration: 1800, ease: 'out(3)' }, 2500)
}

/** Real to drawing: a sheet of paper is pulled across the scene, and the ring comes apart on it. */
function draw(tl: Timeline, target: Pose) {
  const start = pose.clear > 0.5 ? 0 : 2000
  if (start) {
    // First back to the whole station, so that you see what is being drawn.
    const whole = { ...modelView(aspect()), spin: target.spin }
    fly(tl, whole, 0, start)
    drift(tl, whole, 0, start)
    swap(tl, whole, start)
    if (pose.moon) tl.add(pose, { moon: 0, duration: 1500, ease: 'in(2)' }, 0)
  } else swap(tl, target, 1500)
  tl.add(pose, { plan: 1, duration: 2300, ease: 'inOut(1.7)' }, start ? start - 500 : 500)
  tl.add(pose, { ...pick(target, CAMERA), duration: 2300, ease: 'inOut(3)' }, start ? start + 900 : 0)
  tl.add(pose, { ...pick(target, SKY), alt: target.alt, duration: 2300, ease: 'inOut(3)' }, start ? start + 900 : 0)
  if (!start) return
  // Which piece is in front makes no difference until the others make room for it.
  tl.call(() => Object.assign(pose, pick(target, MACHINES)), start)
  tl.add(pose, { ...pick(target, ['apart', 'clear']), duration: 1700, ease: 'inOut(2.4)' }, start + 1500)
}

/** Drawing to real: the paper is drawn away while the camera goes in. */
function build(tl: Timeline, target: Pose) {
  // A single piece first goes back into the ring, still on paper; then the whole of it becomes real.
  const start = pose.clear > 0.5 ? 1900 : 0
  if (start) fly(tl, { ...modelView(aspect()), fov: 16, spin: target.spin }, 0, start + 300, 1)
  tl.add(pose, { plan: 0, duration: 2400, ease: 'inOut(1.7)' }, start && start - 100)
  if (target.moon) tl.add(pose, { moon: 1, duration: 1800, ease: 'out(2)' }, 0)
  const at = start + (start ? 1500 : 700), { view, ...rest } = pick(target, CAMERA)
  tl.add(pose, { ...rest, view: view!, duration: 2700, ease: 'inOut(3)' }, at)
  drift(tl, target, target.moon ? 0 : at, target.moon ? start + 1900 : 2700)
  swap(tl, target, at + 1600)
}

// ---- Text

// Headings unfold letter by letter, like a panel opening; everything else follows line by line.
const titles = new Map($$('h2, .closing').map((h) => [h, splitText(h, { words: { class: 'word' }, chars: { class: 'char' }, accessible: true }).chars as HTMLElement[]]))
const lines = new Map(pages.map((p) => [p, $$('.copy > :not(h2), .title > :is(.lead, .links), .facts > div, .role, .intro, .layer, .labels li, .strip, .end > .links', p)]))
for (const list of lines.values()) for (const el of list) el.classList.add('rise')
for (const el of $$('.notes li, .axis')) el.classList.add('rise')

/**
 * Plays things in one after the other, from `from` to how they normally look. They are switched on before they play: Safari
 * used to lose the last one of every row, a letter or a whole note, at the end of its animation.
 */
function reveal(all: HTMLElement[], from: Keyframe, duration: number, each: number, start = 0) {
  all.forEach((el, i) => {
    el.style.opacity = '1'
    el.animate([{ opacity: 0, ...from }, { opacity: 1, transform: 'none' }], { duration, delay: start + i * each, easing: 'cubic-bezier(.2, .9, .3, 1)', fill: 'backwards' })
  })
}
function show(page: HTMLElement) {
  if (reduced.matches) return
  const heading = [...titles].find(([h]) => page.contains(h))
  if (heading) reveal(heading[1], { transform: 'scaleX(0)' }, 620, 26)
  reveal(lines.get(page)!, { transform: 'translateY(1.1rem)' }, 760, 85, heading ? 240 : 0)
  // Notes are laid down one by one, each opening from the edge that faces the drawing.
  reveal($$('.notes li, .title .axis', page), { transform: 'perspective(70rem) rotateY(82deg)' }, 820, 170)
  // Last, a marker goes over the words that matter.
  $$('mark', page).forEach((m, i) => {
    const drawn = '100% 0.42em'
    m.style.backgroundSize = drawn
    m.animate([{ backgroundSize: '0% 0.42em' }, { backgroundSize: drawn }], { duration: 640, delay: 950 + i * 150, easing: 'ease-in-out', fill: 'backwards' })
  })
}

const next = $('.next'), nextName = $('.next-name'), index = $$('.index a')
const deck = createDeck({
  pages,
  travel,
  shown(page, i) {
    if (stale) Object.assign(pose, framed(i))
    stale = false
    const machine = world.gears[i - FIRST_PROJECT]
    if (machine) play(0, points[i].length)
    // Still scenes stand still in the middle of what they do, not before it.
    if (reduced.matches) clock.skip((time, dt) => world.update(time, dt, false))
    show(page)
    const last = i === pages.length - 1
    nextName.textContent = last ? 'Back to the start' : index[i + 1].textContent
    next.setAttribute('aria-label', last ? 'Back to the start' : `Next: ${nextName.textContent}`)
    next.classList.toggle('is-back', last)
  },
})

// ---- A project's notes: the machine acts out one after the other, and then stands still. The heading of the one it is at
// is marked, and a line leads from that note to the part of the machine that shows it.

const points = pages.map((p) => $$('.notes li', p))
let point = 0, spent = 0, held = -1
/** How many more notes the machine acts out before it stands still. */
let turns = 0
function play(k: number, more = 1) {
  const machine = world.gears[deck.index - FIRST_PROJECT]
  if (!machine) return
  point = k
  spent = 0
  turns = reduced.matches && clock.awake <= 0 ? 0 : more
  stir()
  machine.play(k)
  points[deck.index].forEach((li, i) => li.classList.toggle('is-lit', i === k))
}
for (const list of points)
  list.forEach((li, i) => {
    const hold = () => {
      held = i
      if (point !== i || !turns) play(i)
    }
    li.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && hold())
    li.addEventListener('pointerleave', () => (held = -1))
    li.addEventListener('focusin', hold)
    li.addEventListener('focusout', () => (held = -1))
    li.addEventListener('click', () => {
      clock.wake()
      play(i)
    })
  })
function act(dt: number) {
  if (!dt) return void (turns = 0) // someone who asked for less motion has seen enough
  const { seconds } = world.gears[deck.index - FIRST_PROJECT]
  if ((spent += dt) > seconds[point]) {
    if (turns > 1 && held < 0) play((point + 1) % seconds.length, turns - 1)
    else {
      turns = 0
      spent = seconds[point]
    }
  }
}

// ---- Things pinned to the scene

const v = new THREE.Vector3()
const name = $('.name')
const labels = $$<HTMLAnchorElement>('.labels a')

function pinHero() {
  const box = new THREE.Box3().setFromObject(world.letters.group)
  const a = world.toScreen(v.set(box.min.x, box.max.y, 0)), b = world.toScreen(v.set(box.max.x, box.min.y, 0))
  Object.assign(name.style, { left: `${a.x}px`, top: `${a.y}px`, width: `${b.x - a.x}px`, height: `${b.y - a.y}px` })
}

/** Lines from words to the thing they are about, drawn over the scene. */
const NS = 'http://www.w3.org/2000/svg'
const leaders = document.createElementNS(NS, 'svg')
leaders.setAttribute('class', 'leaders')
leaders.setAttribute('aria-hidden', 'true')
document.body.append(leaders)
const leader = () => {
  const path = document.createElementNS(NS, 'path'), end = document.createElementNS(NS, 'rect')
  path.setAttribute('pathLength', '1')
  end.setAttribute('width', '7')
  end.setAttribute('height', '7')
  end.style.opacity = '0'
  leaders.append(path, end)
  return {
    /** From the side of `el` to a point on screen; `drawn` is how much of the line is there. */
    draw(el: Element, to: { x: number; y: number }, drawn: number, hot: boolean) {
      const box = el.getBoundingClientRect(), left = box.left + box.width / 2 < to.x
      const x = left ? box.right + 10 : box.left - 10, y = box.top + box.height / 2, knee = x + (left ? 1 : -1) * Math.min(46, Math.abs(to.x - x) * 0.4)
      path.setAttribute('d', `M${x} ${y}H${knee}L${to.x} ${to.y}`)
      path.style.strokeDashoffset = String(1 - drawn)
      end.setAttribute('x', String(to.x - 3.5))
      end.setAttribute('y', String(to.y - 3.5))
      end.style.opacity = drawn > 0.98 ? '1' : '0'
      for (const e of [path, end]) e.classList.toggle('is-hot', hot)
    },
    hide() {
      path.setAttribute('d', '')
      end.style.opacity = '0'
    },
  }
}
const lead = Array.from({ length: 6 }, leader)

const pin = document.createElementNS(NS, 'g')
pin.setAttribute('class', 'pin')
pin.innerHTML = '<path class="is-hot" pathLength="1"/><rect x="-11" y="-11" width="22" height="22"/><text y="4.8"></text>'
leaders.append(pin)
const pinAt = new THREE.Vector3(), pinWant = new THREE.Vector3()
function pinNote(front: number, dt: number) {
  const li = points[deck.index][point], root = world.station.modules[front].root
  root.localToWorld(pinWant.copy(world.gears[front].mark(point)))
  // Within one act the end of the line follows what is going on; a new act draws a new line.
  if (spent < 0.05) pinAt.copy(pinWant)
  else pinAt.lerp(pinWant, 1 - Math.exp(-9 * dt))
  const box = li.getBoundingClientRect(), to = world.toScreen(pinAt)
  const drawn = reduced.matches ? 1 : 1 - (1 - Math.min(Math.max(Math.min(spent - 0.1, since - 0.9) / 0.55, 0), 1)) ** 3
  const rem = parseFloat(getComputedStyle(html).fontSize), x = box.left - rem * 0.95, y = box.top + rem * 1.75
  const knee = Math.max(x - 60, to.x + (x - to.x) * 0.35)
  const path = $('path', pin)
  path.setAttribute('d', `M${x} ${y}H${knee}L${to.x} ${to.y}`)
  path.style.strokeDashoffset = String(1 - drawn)
  pin.style.setProperty('--ink', getComputedStyle(pages[deck.index]).getPropertyValue('--ink'))
  $('rect', pin).setAttribute('transform', `translate(${to.x} ${to.y})`)
  const text = $('text', pin)
  text.setAttribute('transform', `translate(${to.x} ${to.y})`)
  text.textContent = String(point + 1)
  for (const q of ['rect', 'text']) $(q, pin).style.opacity = drawn > 0.97 ? '1' : '0'
}

/** Is the pointer on the drawing of the machine, and not on the words around it? */
function onDrawing(front: number) {
  const root = world.station.modules[front].root, x = ((pointer.x + 1) / 2) * innerWidth, y = ((1 - pointer.y) / 2) * innerHeight
  const a = world.toScreen(root.localToWorld(v.set(-6.3, 5.2, 0))), b = world.toScreen(root.localToWorld(v.set(6.3, -1.2, 2.4)))
  return x > Math.min(a.x, b.x) && x < Math.max(a.x, b.x) && y > a.y && y < b.y && !$('.is-on').querySelector('.title:hover, .notes li:hover, .facts:hover')
}
let since = 0
const drawnAt = (i: number) => (1 - Math.min(Math.max((since - 0.35 - i * 0.09) / 0.8, 0), 1)) ** 3
function pinParts(over: number) {
  labels.forEach((a, i) => {
    a.classList.toggle('is-hot', i === over)
    if (!tall()) lead[i].draw($('strong', a), world.toScreen(world.station.modules[i].root.getWorldPosition(v)), 1 - drawnAt(i), i === over)
  })
  $('.labels').classList.toggle('is-choosing', over >= 0)
}

// The stack, beside the satellite's sections
const layers = $$('.layer')
let layer = -1
layers.forEach((el, i) => {
  for (const type of ['pointerenter', 'focus']) el.addEventListener(type, () => ((layer = i), stir()))
  for (const type of ['pointerleave', 'blur']) el.addEventListener(type, () => ((layer = -1), stir()))
})
function pinLayers() {
  world.satellite.pulled = layer
  for (const l of lead.slice(layers.length)) l.hide()
  layers.forEach((el, i) => {
    el.classList.toggle('is-hot', i === layer)
    if (tall()) return
    const p = world.toScreen(world.satellite.edge(i))
    // The words keep still while their section moves.
    if (!el.style.top || pinned !== 1) el.style.top = `${p.y - $('dt', el).offsetHeight / 2}px`
    lead[i].draw($('dt', el), p, 1 - drawnAt(i), i === layer)
  })
}

// The ship you are reading about lets go of its port for a moment; pointing at a way to get in touch docks the visitor.
$$('.job').forEach((el, i) => {
  el.addEventListener('pointerenter', () => ((world.called = i), el.classList.add('is-hot'), stir(1500)))
  el.addEventListener('pointerleave', () => ((world.called = -1), el.classList.remove('is-hot'), stir(1500)))
})
for (const a of $$('.contact .link')) {
  for (const type of ['pointerenter', 'focus']) a.addEventListener(type, () => ((world.contact = true), stir(1500)))
  for (const type of ['pointerleave', 'blur']) a.addEventListener(type, () => ((world.contact = false), stir(1500)))
}

// ---- Input

/** What the mouse is on: a letter of the name, a piece of the ring, the machine, the swarm. Only that reacts, and only then is anything drawn. */
let mouse = false, on = -1
function pointAt(what: number, ms = 800) {
  if (what < 0 && on < 0) return
  // The name and the swarm follow the pointer, a piece or a machine only has to know that it is meant.
  if (what !== on || deck.index === 0 || deck.index === pages.length - 1) stir(ms)
  if (what >= 0 && on < 0 && world.gears[deck.index - FIRST_PROJECT] && !turns && !reduced.matches) play((point + 1) % points[deck.index].length)
  on = what
}
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return
  mouse = true
  pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2)
  if (deck.busy) return
  const at = deck.index, front = at - FIRST_PROJECT
  if (at === 0) pointAt(name.contains(e.target as Node) ? 0 : -1, 500)
  else if (at === 2) pointAt(world.hover(true))
  else if (world.gears[front]) pointAt(onDrawing(front) ? front : -1)
  else if (at === pages.length - 1) pointAt(Math.abs(pointer.y - 0.3) < 0.35 ? 0 : -1, 1600)
  pointer.on = on >= 0
})
document.addEventListener('pointerleave', () => {
  mouse = pointer.on = false
  pointAt(-1)
})

document.addEventListener('click', (e) => {
  const el = e.target as Element
  if (el.closest('.next')) deck.index === pages.length - 1 ? deck.go(0) : deck.step(1)
  else if (el.closest('a, button, .title, .notes, .facts, .key, .copy') || deck.busy) return
  else if (world.gears[deck.index - FIRST_PROJECT]) play((point + 1) % points[deck.index].length)
  else if (deck.index === 2) {
    const i = world.hover(true)
    if (i >= 0) deck.go(FIRST_PROJECT + i)
  }
})
/** A label under the pointer or in focus stands for its module. */
let named = -1
labels.forEach((a, i) => {
  for (const type of ['pointerenter', 'focus']) a.addEventListener(type, () => ((named = i), stir()))
  for (const type of ['pointerleave', 'blur']) a.addEventListener(type, () => ((named = -1), stir()))
})

// ---- Every frame

/** What stays on screen all the time turns from white to ink exactly where the edge of the paper passes it. */
const chrome = [$('.brand'), ...$$('.top nav a'), $('.index'), next].map((el) => ({ el, at: 0, paper: false }))
const themeColor = $<HTMLMetaElement>('meta[name=theme-color]')
function ink() {
  const front = -0.03 + 1.25 * pose.plan
  // The shade behind the menu is for space, not for paper.
  $('.top').style.setProperty('--shade', String(1 - Math.min(1, pose.plan * 4)))
  for (const c of chrome) {
    const paper = pose.plan > 0 && c.at < front
    if (paper !== c.paper) c.el.classList.toggle('is-paper', (c.paper = paper))
  }
  const color = pose.plan > 0.5 ? '#cddff0' : '#000000'
  if (themeColor.content !== color) themeColor.content = color
}

function layout() {
  // Where the words of a page begin, for the shade they stand on
  for (const p of pages) p.style.setProperty('--words', `${$('.copy', p)?.offsetTop ?? 0}px`)
  world.resize()
  world.letters.layout(tall() ? 2 : 1, tall() ? 4.5 : 2.9)
  // Mid-move, the new framing waits until the move is over.
  stale = !pages[deck.index]?.classList.contains('is-on')
  if (!stale) Object.assign(pose, framed(deck.index))
  for (const c of chrome) {
    const b = c.el.getBoundingClientRect()
    c.at = ((b.left + b.width / 2) / innerWidth) * 0.94 + (1 - (b.top + b.height / 2) / innerHeight) * 0.06
  }
  pinned = -1
  stir(100)
}
addEventListener('resize', layout)
document.addEventListener('visibilitychange', () => document.hidden || stir(50))

/** The line under the way to the next page fills as you scroll. */
let pulling = false
function showPull() {
  const pull = Math.max(0, deck.pull)
  next.style.setProperty('--pull', pull.toFixed(3))
  pulling = pull > 0.004
  if (pulling) requestAnimationFrame(showPull)
}
for (const type of ['wheel', 'touchmove']) addEventListener(type, () => pulling || showPull(), { passive: true })

// ---- Drawing. The scene is only drawn while it changes: during a move, while a machine is at work, and for a moment after
// something was pointed at. A few last pictures are added up into one fine one, and then nothing runs at all.

let running = false, until = 0, rested = 0, flow = 1
/** Something is about to change: draw for at least so many milliseconds. */
function stir(ms = 800) {
  until = Math.max(until, performance.now() + ms)
  if (running) return
  running = true
  last = performance.now() - 16
  world.renderer.setAnimationLoop(frame)
}

let last = 0
let pinned = -1
// What a machine cannot keep up with on the move says nothing about a page at rest, and the other way round.
const atRest = pace((less) => world.ease(less)), onTheMove = pace((less) => world.ease(less))
function frame(ms: number) {
  const at = deck.index, settled = !!pages[at]?.classList.contains('is-on')
  const front = at - FIRST_PROJECT, machine = world.gears[front], acting = settled && !!machine && turns > 0
  // A move gets up to some seventy pictures a second, also on screens that ask for twice as many. Thirty do for a machine at work.
  const due = acting && ms > until ? 31 : 12.5
  if (ms - last < due) return
  const gap = (ms - last) / 1000
  last = ms
  // What sways or turns by itself winds down once a page has opened.
  flow = settled && !acting ? near(flow, 0, 3.5, gap) : 1
  const dt = clock.tick(Math.min(gap, 0.1), flow)
  since = settled ? since + (reduced.matches ? 1 : dt) : 0
  const busy = !settled || acting || ms < until || since < 2.2 || (flow > 0.02 && !reduced.matches) || (at === pages.length - 1 && since < 4)
  rested = busy ? 0 : rested + 1
  // On the drawing of the ring one piece turns real; on a project's own page the machine does.
  const over = machine ? world.hover(false, settled && mouse && on >= 0 ? front : -1) : world.hover(mouse && settled && at === 2, settled && at === 2 ? named : -1)
  html.style.cursor = over >= 0 ? 'pointer' : ''
  if (acting) act(dt)
  // Before drawing: a change of resolution empties the canvas.
  world.settled = settled
  if (acting) atRest(gap, due / 1000)
  else if (!settled && ms > 3000) onTheMove(gap)
  world.update(clock.time, rested ? 0 : dt, true, rested)
  ink()

  if (at === 0 && (settled || pinned !== 0)) pinHero()
  if (at === 2 && settled) pinParts(over)
  else if (at === 1 && settled) pinLayers()
  else for (const l of lead) l.hide()
  const pointing = settled && !!machine && !tall()
  pin.style.display = pointing ? '' : 'none'
  if (pointing) pinNote(front, dt)
  if (settled) pinned = at
  if (rested >= (pose.plan === 1 ? 1 : 16)) {
    running = false
    world.renderer.setAnimationLoop(null)
  }
}

layout()
// Every shader is built before the curtain goes up, so no page has to stop and wait for one.
world.warm()
deck.start()
if (reduced.matches) html.classList.add('still')
if (import.meta.env.DEV) Object.assign(window, { world, deck })
