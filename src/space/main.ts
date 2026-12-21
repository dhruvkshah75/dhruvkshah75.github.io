import '@fontsource-variable/hubot-sans/wdth.css'
import './style.css'
import { createTimeline, splitText, stagger, waapi, type Timeline } from 'animejs'
import * as THREE from 'three'
import { createDeck, reduced } from '../deck.ts'
import { about, projects } from '../content.ts'
import { FIRST_PROJECT, PAGES, placeOf, poseFor, type Place } from './poses.ts'
import { EARTH_R } from './earth.ts'
import { project } from './map.ts'
import { createWorld, POLE, rest, type Pose, type World } from './world.ts'

const $ = <T extends Element = HTMLElement>(q: string, from: ParentNode = document) => from.querySelector<T>(q)!
const pages = [...document.querySelectorAll<HTMLElement>('.page')]
const canvas = document.createElement('canvas')
canvas.className = 'scene'
canvas.setAttribute('aria-hidden', 'true')
document.body.prepend(canvas)

// The signs on the hardware are drawn with the web font, so it has to be here first.
await Promise.all(['600', '700', '800'].map((w) => document.fonts.load(`${w} 20px "Hubot Sans Variable"`))).catch(() => {})
let world: World
try {
  world = createWorld(canvas, Math.min(innerWidth, innerHeight) < 600)
} catch (error) {
  // No WebGL: the page still reads top to bottom as a plain document.
  document.documentElement.classList.remove('js')
  canvas.remove()
  throw error
}
const { pose, pointer } = world
const aspect = () => innerWidth / innerHeight
const tall = () => aspect() < 0.85

// ---- Moving between pages

const next = $('.next')

let playing: Timeline | null = null
let stale = false
const only = (from: Partial<Pose>, keys: (keyof Pose)[]) => Object.fromEntries(keys.map((k) => [k, from[k]]))

/** How each place empties, and the state each one starts from when it fills again. */
const leaving: Record<Place, Partial<Pose>> = {
  orbit: { dist: 360, word: 0, earth: 0, warp: 1.3, pole: 0 },
  hole: { holeZoom: 0.06 },
  record: { recordSize: 0.02, stars: 0 },
  pole: { trail: 0, earth: 0, warp: 1.3, pole: 0 },
}
const arriving: Record<Place, Partial<Pose>> = {
  orbit: { dist: 360, word: 0, earth: 0, warp: 1.3, pole: 0 },
  hole: { holeZoom: 14, hole: 0 },
  record: { recordSize: 0.02, stars: 0 },
  pole: { trail: 0, earth: 0, pole: 0, stars: 0 },
}

let speed = 1
const play = () => (playing = createTimeline({ playbackRate: speed }))

function travel(to: number, from: number, instant: boolean) {
  const target = poseFor(to, aspect())
  next.style.setProperty('--at', String(to / PAGES.length))
  playing?.cancel()
  speed = 1
  if (instant) {
    Object.assign(pose, target)
    return Promise.resolve()
  }
  return new Promise<void>((settled) => {
    // By nine tenths of the way the ease has all but stopped; the words may come in then.
    const finish = (tl: Timeline) => tl.call(() => settled(), tl.duration * 0.9)
    if (from < 0 && to === 0) finish(opening(play(), target))
    else if (from >= 0 && placeOf(to) === placeOf(from)) finish(glide(play(), target, from >= FIRST_PROJECT && to >= FIRST_PROJECT ? 1400 : 1600))
    else {
      const begin = arriving[placeOf(to)]
      const arrive = () => {
        Object.assign(pose, target, begin)
        finish(play().add(pose, { ...only(target, Object.keys(begin) as (keyof Pose)[]), duration: 1300, ease: 'out(3)' }))
      }
      if (from < 0) arrive()
      else play().add(pose, { ...leaving[placeOf(from)], duration: 850, ease: 'in(2.6)' }).call(arrive, 850)
    }
  })
}

/** A long exposure of the night sky, then sunrise, then the ring closes around the name. */
function opening(tl: Timeline, target: Pose) {
  Object.assign(pose, target, { word: 0, apart: 2.1, dist: target.dist * 1.75, pitch: target.pitch + 20, spin: -95, trail: 1.9, turn: 0.5, sunEl: -44, earth: 0, key: 0, rim: 0, fill: 0, pole: 0 })
  return tl
    .add(pose, { earth: 1, pole: 1.6, duration: 900, ease: 'out(2)' }, 0)
    .add(pose, { trail: 0, turn: rest.turn, duration: 2500, ease: 'inOut(3)' }, 0)
    .add(pose, { ...only(target, ['sunEl', 'key', 'rim', 'fill']), duration: 2700, ease: 'inOut(2)' }, 350)
    .add(pose, { ...only(target, ['dist', 'pitch', 'spin']), duration: 3300, ease: 'inOut(3)' }, 0)
    .add(pose, { apart: 0, duration: 1450, ease: 'in(2.6)' }, 1350)
    .add(pose, { word: 1, duration: 1500, ease: 'out(3)' }, 2050)
    .add(pose, { pole: 1, duration: 600 }, 2900)
}

function glide(tl: Timeline, target: Pose, time: number) {
  const { word, apart, ...camera } = target
  // Turn the ring whichever way is shorter.
  pose.spin -= Math.round((pose.spin - camera.spin) / 360) * 360
  tl.add(pose, { ...camera, duration: time, ease: 'inOut(3)' }, 0)
  if (word < pose.word) tl.add(pose, { word, duration: 1000, ease: 'in(1.8)' }, 0)
  else if (word > pose.word) tl.add(pose, { word, duration: 1300, ease: 'out(3)' }, time - 800)
  if (apart > pose.apart) tl.add(pose, { apart, duration: 1300, ease: 'outBack(1.6)' }, time - 900)
  else if (apart < pose.apart) tl.add(pose, { apart, duration: 900, ease: 'inOut(2)' }, 0)
  return tl
}

// ---- Text

// Everything but the headings simply comes into focus, top to bottom.
for (const page of pages) {
  const parts = page.querySelectorAll<HTMLElement>('.copy > :not(h2, .points), .points > li, .role, .intro, .star-note, .labels a, .meaning, .end > .links')
  parts.forEach((el, i) => {
    el.classList.add('rise')
    el.style.setProperty('--i', String(i))
  })
}

const titles = new Map<HTMLElement, HTMLElement[]>()
for (const h of document.querySelectorAll<HTMLElement>('h2, .closing')) titles.set(h, splitText(h, { words: { class: 'word' }, chars: { class: 'star' }, accessible: true }).chars)

function shown(page: HTMLElement) {
  if (reduced.matches) return
  // Headings come out like stars: here and there, then all of them.
  for (const [h, chars] of titles)
    if (page.contains(h)) waapi.animate(chars, { opacity: [0, 1], filter: ['blur(6px)', 'blur(0px)'], duration: 520, delay: stagger([0, 460], { from: 'random' }), ease: 'out(2)' })
}

const deck = createDeck({
  pages,
  travel,
  shown(page, i) {
    if (stale) Object.assign(pose, poseFor(i, aspect()))
    stale = false
    shown(page)
    next.setAttribute('aria-label', i < pages.length - 1 ? 'Next page' : 'Back to the start')
  },
  hurry: () => {
    speed = 3.2
    if (playing) playing.speed = speed
  },
})

/** Letters that widen near the pointer and squeeze the rest, keeping the line's length. */
function elastic(el: HTMLElement) {
  const chars = splitText(el, { words: { class: 'word' }, chars: { class: 'char' }, accessible: true }).chars as HTMLElement[]
  const width = chars.map(() => 100)
  let boxes: number[] = []
  let active = false
  const measure = () => (boxes = chars.map((c) => c.getBoundingClientRect().left + c.offsetWidth / 2))
  el.addEventListener('pointerenter', () => {
    measure()
    active = true
  })
  el.addEventListener('pointerleave', () => (active = false))
  return (x: number) => {
    const reach = innerWidth * 0.09
    let moved = false
    chars.forEach((c, i) => {
      const near = active ? Math.exp(-(((x - boxes[i]) / reach) ** 2)) : -1
      const want = near < 0 ? 100 : 78 + near * 47
      if (Math.abs(want - width[i]) < 0.2) return
      width[i] += (want - width[i]) * 0.16
      c.style.fontStretch = `${width[i].toFixed(1)}%`
      c.style.fontWeight = near < 0 ? '' : String(Math.round(560 + near * 340))
      moved = true
    })
    return moved
  }
}
const stretchRole = elastic($('.role'))

// ---- Things pinned to the scene

const v = new THREE.Vector3()
const name = $('.name')
const starNote = $('.star-note')
const labels = [...document.querySelectorAll<HTMLAnchorElement>('.labels a')]

function pinHero() {
  const box = new THREE.Box3().setFromObject(world.letters.group)
  const a = world.toScreen(v.set(box.min.x, box.max.y, 0)), b = world.toScreen(v.set(box.max.x, box.min.y, 0))
  Object.assign(name.style, { left: `${a.x}px`, top: `${a.y}px`, width: `${b.x - a.x}px`, height: `${b.y - a.y}px` })
  const p = world.toScreen(v.copy(POLE).multiplyScalar(300).add(world.camera.position))
  starNote.style.translate = `${p.x}px ${p.y}px`
}

// Phones get the six names as a plain list under the ring instead.
function pinLabels() {
  if (tall()) return
  const hub = world.toScreen(v.set(0, 0, 0))
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
  labels.forEach((a, i) => {
    const p = world.toScreen(world.station.modules[i].root.getWorldPosition(v))
    const dx = p.x - hub.x, dy = p.y - hub.y, d = Math.hypot(dx, dy)
    a.classList.toggle('is-left', dx < 0)
    a.style.translate = `${p.x + (dx / d) * rem * 7.4}px ${p.y + (dy / d) * rem * 7.6}px`
  })
}

// A leader line runs from one point at a time to the part of the machine that shows it.
const lead = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
lead.setAttribute('class', 'lead-line')
lead.setAttribute('aria-hidden', 'true')
lead.innerHTML = '<path pathLength="1"/><circle r="3.5"/>'
document.body.append(lead)
const line = $('path', lead), dot = $('circle', lead)
const wide = matchMedia('(min-width: 900px) and (min-aspect-ratio: 1.15)')
const points = pages.map((p) => [...p.querySelectorAll<HTMLElement>('.points li')])
for (const h of document.querySelectorAll('.points h3')) h.innerHTML = `<span>${h.innerHTML}</span>`
let lit = 0
let since = 0
let held = -1
for (const list of points)
  list.forEach((li, i) => {
    li.addEventListener('pointerenter', () => (held = i))
    li.addEventListener('pointerleave', () => (held = -1))
  })

function pinLead(machine: number, dt: number) {
  const list = points[deck.index]
  since += dt
  if (held >= 0 ? held !== lit : since > 4.6) {
    lit = held >= 0 ? held : (lit + 1) % list.length
    since = 0
  }
  list.forEach((li, i) => li.classList.toggle('is-lit', i === lit))
  const li = list[lit], word = $('h3 span', li).getBoundingClientRect(), column = li.getBoundingClientRect()
  const p = world.toScreen(world.station.modules[machine].root.localToWorld(v.copy(world.gears[machine].anchors[lit])))
  const right = p.x > column.right
  const x = right ? word.right + 14 : column.left - 14, y = word.top + word.height / 2
  line.setAttribute('d', `M${x} ${y}H${right ? Math.max(column.right + 10, x + 20) : x - 34}L${p.x} ${p.y}`)
  const drawn = Math.min(Math.max(since / 0.7, 0), 1)
  line.style.strokeDashoffset = String((1 - drawn) ** 3)
  dot.setAttribute('cx', String(p.x))
  dot.setAttribute('cy', String(p.y))
  dot.style.opacity = drawn === 1 ? '1' : '0'
}

// The footer's sky: rings of the site's own words turning around the pole star
const words = [
  about.lead,
  projects.map((p) => p.name).join('   '),
  about.stack.flatMap((s) => s.items).join('   '),
  'distributed systems   backend architecture   developer tools',
  projects.flatMap((p) => p.topics).slice(0, 14).join('   '),
  'operating systems   algorithms   database systems   distributed systems',
]
const rings = document.createElement('div')
rings.className = 'rings'
rings.setAttribute('aria-hidden', 'true')
rings.innerHTML = `<svg viewBox="-1000 -1000 2000 2000">${words
  .map((text, i) => {
    const r = 430 + i * 104, size = 25 + i * 2.5, around = 2 * Math.PI * r
    const line = `${text}   `.repeat(Math.max(1, Math.round(around / ((text.length + 3) * size * 0.56))))
    return `<g style="--k:${i}"><path id="ring${i}" d="M0 ${-r}A${r} ${r} 0 1 1 -.1 ${-r}"/><text font-size="${size}"><textPath href="#ring${i}" textLength="${(around * 0.995).toFixed(0)}" xml:space="preserve">${line}</textPath></text></g>`
  })
  .join('')}</svg>`
pages.at(-1)!.prepend(rings)

function pinRings() {
  const p = world.toScreen(v.copy(POLE).multiplyScalar(300).add(world.camera.position))
  rings.style.translate = `${p.x}px ${p.y}px`
  pages.at(-1)!.style.setProperty('--pole', `${p.y}px`)
}

// Home, on the night side
const goa = document.createElement('p')
goa.className = 'place-mark rise'
goa.textContent = 'Goa'
$('#about').append(goa)
const [gx, gz] = project([73.85, 15.45])
const goaOnMap = new THREE.Vector3(gx, Math.sqrt(1 - gx * gx - gz * gz), gz)
function pinGoa() {
  v.copy(goaOnMap).applyMatrix4(back.copy(world.geo).invert()).multiplyScalar(EARTH_R).add(world.center)
  const p = world.toScreen(v)
  goa.style.translate = `${p.x}px ${p.y}px`
}
const back = new THREE.Matrix4()

// ---- Input

addEventListener('pointermove', (e) => {
  pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2)
  pointerX = e.clientX
  mouse = e.pointerType === 'mouse'
})
let pointerX = 0
let mouse = false

document.addEventListener('click', (e) => {
  const on = e.target as Element
  const machine = world.gears[deck.index - FIRST_PROJECT]
  if (on.closest('.next')) deck.index === pages.length - 1 ? deck.go(0) : deck.step(1)
  else if (on.closest('.act')) machine.act()
  else if (on.closest('a, button, .copy')) return
  else if (machine) machine.act()
  else if (deck.index === 2) {
    const i = world.hover(true)
    if (i >= 0) deck.go(FIRST_PROJECT + i)
  }
})
for (const [i, a] of labels.entries()) {
  a.addEventListener('focus', () => (focused = i))
  a.addEventListener('blur', () => (focused = -1))
}
let focused = -1

// ---- Every frame

function layout() {
  world.resize()
  world.letters.layout(tall() ? 2 : 1, tall() ? 4.5 : 2.9)
  // Mid-move, the new framing waits until the move is over.
  stale = !pages[deck.index]?.classList.contains('is-on')
  if (!stale) Object.assign(pose, poseFor(deck.index, aspect()))
  pinned = -1
}
addEventListener('resize', layout)

let last = 0
let pinned = -1
let slow = 0
let frames = 0
function frame(ms: number) {
  const dt = Math.min((ms - last) / 1000, 0.1)
  last = ms
  const page = pages[deck.index]
  const settled = !!page?.classList.contains('is-on')
  const hovering = mouse && settled && (deck.index === 0 || deck.index === 2)
  const over = world.hover(hovering, focused)
  document.documentElement.style.cursor = over >= 0 && deck.index === 2 ? 'pointer' : ''
  if (deck.index === 0 && settled) {
    // While the pointer is on the name, the sky turns around its star.
    const awake = mouse && name.matches(':hover')
    pose.trail += ((awake ? 0.85 : 0) - pose.trail) * (1 - Math.exp(-dt * (awake ? 1.6 : 3)))
    pose.turn += ((awake ? 0.16 : rest.turn) - pose.turn) * (1 - Math.exp(-dt * 2))
    stretchRole(pointerX)
  }
  world.update(ms / 1000, dt)

  if (deck.index === 0 && (settled || pinned !== 0)) pinHero()
  if (deck.index === 2) {
    pinLabels()
    labels.forEach((a, i) => a.classList.toggle('is-hot', i === over))
  }
  if (deck.index === 1) pinGoa()
  if (deck.index === 11) pinRings()
  const machine = deck.index - FIRST_PROJECT
  const drawn = settled && !!world.gears[machine] && wide.matches
  lead.style.visibility = drawn ? '' : 'hidden'
  if (drawn) pinLead(machine, dt)
  else {
    lit = 0
    since = -0.9 // let the text arrive first
  }
  if (settled) pinned = deck.index

  // If this machine cannot keep up, trade sharpness for smoothness.
  if (settled && document.visibilityState === 'visible') {
    frames++
    slow += dt
    if (frames === 45) {
      if (slow / frames > 1 / 40) world.ease(0.84)
      frames = slow = 0
    }
  }
}

layout()
deck.start()
if (reduced.matches) document.documentElement.classList.add('still')
world.renderer.setAnimationLoop(frame)
if (import.meta.env.DEV) Object.assign(window, { world, deck })
