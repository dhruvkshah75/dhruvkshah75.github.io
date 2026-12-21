import '@fontsource-variable/anybody/wdth.css'
import '@fontsource-variable/mona-sans/wdth.css'
import './style.css'
import { createTimeline, type Timeline } from 'animejs'
import type { WebGLRenderer } from 'three'
import { profiles } from '../content.ts'
import { clock, createDeck, reduced } from '../deck.ts'
import { elastic } from '../elastic.ts'
import { createRelief, plaster } from './relief.ts'
import { blinds } from './scenes/blinds.ts'
import { cfast } from './scenes/cfast.ts'
import { gamesync } from './scenes/gamesync.ts'
import { groundtruth } from './scenes/groundtruth.ts'
import { latentzip } from './scenes/latentzip.ts'
import { oxidrop } from './scenes/oxidrop.ts'
import { plain, seam } from './scenes/plain.ts'
import { taskflow } from './scenes/taskflow.ts'
import { nameWall, typeWall } from './scenes/wall.ts'
import { createStage, pointer, type Scene, type Stage } from './stage.ts'

const $ = <T extends Element = HTMLElement>(q: string, from: ParentNode = document) => from.querySelector<T>(q)!
const $$ = <T extends Element = HTMLElement>(q: string, from: ParentNode = document) => [...from.querySelectorAll<T>(q)]
const root = document.documentElement
const pages = $$('.page')
const tall = () => innerWidth / innerHeight < 0.85

const canvas = document.createElement('canvas')
canvas.className = 'scene'
canvas.setAttribute('aria-hidden', 'true')
document.body.prepend(canvas)
await Promise.all(['ultra-condensed 900', 'expanded 800', '700'].map((f) => document.fonts.load(`${f} 40px "Anybody Variable"`))).catch(() => {})

// ---- Scenes, one per page and in the same order

type Make = (renderer: WebGLRenderer, side: number, accent: string) => Scene
const projects: [Make, string][] = [[taskflow, '#ec7a41'], [latentzip, '#8e7cf0'], [oxidrop, '#3f7fe6'], [gamesync, '#46c2cf'], [groundtruth, '#dd5a83'], [cfast, '#5ac98c']]
const seamAt = { x: 0.5 }
let stage: Stage
try {
  stage = createStage(canvas)
} catch (error) {
  // No WebGL: the page still reads top to bottom as a plain document.
  root.classList.remove('js')
  canvas.remove()
  throw error
}
const { renderer, door } = stage
const skin = plaster(renderer, 1024)
const name = nameWall(createRelief(renderer, skin))
const typing = typeWall(createRelief(renderer, skin))
stage.scenes = [
  name,
  blinds(renderer),
  plain(renderer, 'dark', 0.5),
  ...projects.map(([make, accent], i) => ({ ...make(renderer, i % 2 ? -1 : 1, accent), bar: i % 2 ? 0.54 : 0.46 })),
  seam(renderer, seamAt),
  typing,
  plain(renderer, 'light', 0.5),
]
const PROJECT = 3, EXPERIENCE = 9, CONTACT = 10, END = 11
projects.forEach(([, accent], i) => {
  pages[PROJECT + i].style.setProperty('--accent', accent)
  $$('.columns li')[i].style.setProperty('--accent', accent)
  $$('.columns li')[i].style.setProperty('--i', String(i))
})

// ---- Moving between pages: the bar opens into the next page, or the page closes into a bar

const next = $('.next')
let playing: Timeline | null = null
let speed = 1

function travel(to: number, from: number, instant: boolean) {
  next.style.setProperty('--at', String((to + 1) / pages.length))
  playing?.cancel()
  speed = 1
  const arrived = () => Object.assign(door, { outside: -1, inside: to, left: 0, right: 1, reach: 1 })
  if (instant || from < 0) {
    arrived()
    name.typed = 1
    if (instant || to !== 0) return Promise.resolve()
    name.typed = 0
    return new Promise<void>((settled) => {
      playing = createTimeline().add(name, { typed: 1, duration: 3000, ease: 'linear' }, 200).call(() => settled(), 3150)
    })
  }
  return new Promise<void>((settled) => {
    const tl = (playing = createTimeline({ playbackRate: speed }))
    const slit = 0.004
    if (to > from) {
      const at = stage.scenes[from].bar
      Object.assign(door, { outside: from, inside: to, left: at - slit, right: at + slit, reach: 0.5, incoming: to, swing: 1 })
      tl.add(door, { reach: 1, duration: 260, ease: 'in(2)' }, 0)
        .add(door, { left: 0, right: 1, duration: 850, ease: 'inOut(3)' }, 220)
        .add(door, { swing: 0, duration: 1250, ease: 'out(3.4)' }, 260)
    } else {
      const at = stage.scenes[to].bar
      Object.assign(door, { outside: to, inside: from, left: 0, right: 1, reach: 1, incoming: to, swing: 1 })
      tl.add(door, { left: at - slit, right: at + slit, duration: 850, ease: 'inOut(3)' }, 0)
        .add(door, { reach: 0, duration: 240, ease: 'in(2)' }, 830)
        .add(door, { swing: 0, duration: 1200, ease: 'out(3.4)' }, 120)
    }
    tl.call(() => {
      arrived()
      settled()
    }, 1080)
  })
}

const deck = createDeck({
  pages,
  travel,
  hurry: () => {
    speed = 3
    if (playing) playing.speed = speed
  },
  shown(_page, i) {
    if (reduced.matches) clock.skip(stage.scenes[i].update)
    next.setAttribute('aria-label', i < END ? 'Next page' : 'Back to the start')
    measureStrings()
  },
})

// ---- Text

for (const page of pages) {
  $$('.copy > :not(.points, .stack, .facts), .points > li, .stack > div, .facts > div', page).forEach((el, i) => {
    el.classList.add(page.matches('.contact') ? 'fade' : 'slot')
    el.style.setProperty('--i', String(i))
  })
  $$('.intro, .experience article, .experience-lead, .end .line, .page > .links', page).forEach((el) => el.classList.add('fade'))
}
const stretch = $$('.about h2, .project h2, .contact h2').map((h) => ({ page: pages.indexOf(h.closest<HTMLElement>('.page')!), step: elastic(h, { rest: 62, near: 118, far: 50, reach: 0.075 }) }))

// The bars between the tools are strings. Run the pointer across and they ring.
const strings = $$('.stack li + li').map((li) => {
  li.insertAdjacentHTML('afterbegin', '<svg class="string" viewBox="0 0 24 30" aria-hidden="true"><path d="M12 2V28"/></svg>')
  return { path: $<SVGPathElement>('path', li), svg: $<SVGSVGElement>('svg', li), x: 0, top: 0, bottom: 0, off: 0, vel: 0 }
})
function measureStrings() {
  for (const s of strings) {
    const r = s.svg.getBoundingClientRect()
    Object.assign(s, { x: r.left + r.width / 2, top: r.top - 6, bottom: r.bottom + 6 })
  }
}
function pluck(x0: number, x1: number, y: number) {
  for (const s of strings) if (y > s.top && y < s.bottom && (x0 - s.x) * (x1 - s.x) < 0) s.vel += Math.max(-420, Math.min(420, (x1 - x0) * 26))
}
function ring(dt: number) {
  for (const s of strings) {
    if (Math.abs(s.vel) + Math.abs(s.off) < 0.02) continue
    for (let i = 0; i < 4; i++) {
      s.vel += (-3600 * s.off - 5.5 * s.vel) * (dt / 4)
      s.off += s.vel * (dt / 4)
    }
    s.path.setAttribute('d', `M12 2Q${(12 + s.off * 2).toFixed(2)} 15 12 28`)
  }
}

// ---- The visitor's cursor

const fine = matchMedia('(hover: hover) and (pointer: fine)')
const caret = document.createElement('div')
caret.className = 'caret'
caret.hidden = true
document.body.append(caret)
const mouse = { x: 0, y: 0, line: 27, over: null as Element | null }
const box = { x: 0, y: 0, w: 3, h: 27 }

addEventListener('pointermove', (e) => {
  pointer.x = (e.clientX / innerWidth) * 2 - 1
  pointer.y = 1 - (e.clientY / innerHeight) * 2
  pointer.on = true
  if (deck.index === 1) pluck(mouse.x, e.clientX, e.clientY)
  mouse.x = e.clientX
  mouse.y = e.clientY
  if (e.pointerType !== 'mouse' || !fine.matches) return
  if (caret.hidden) {
    caret.hidden = false
    root.classList.add('has-caret')
    Object.assign(box, { x: mouse.x, y: mouse.y })
  }
  const on = e.target as Element
  const press = on.closest('a, button')
  // Over a column or a wall of text there is nothing to select, so it stays a bar.
  mouse.over = press && !press.closest('.columns') ? press : null
  const text = on.closest('p, h1, h2, h3, li, dt, dd, strong')
  mouse.line = text ? Math.min(parseFloat(getComputedStyle(text).fontSize) * 1.25, 190) : 27
})
const letGo = (e: PointerEvent) => {
  if (e.type === 'pointerleave' || e.pointerType !== 'mouse') pointer.on = false
}
addEventListener('pointerup', letGo)
addEventListener('pointercancel', letGo)
document.addEventListener('pointerleave', letGo)

function moveCaret(dt: number) {
  if (caret.hidden) return
  const r = mouse.over?.isConnected ? mouse.over.getBoundingClientRect() : null
  const to = r ? { x: r.left - 8, y: r.top - 3, w: r.width + 16, h: r.height + 6 } : { x: mouse.x - 1.5, y: mouse.y - mouse.line / 2, w: 3, h: mouse.line }
  const k = 1 - Math.exp(-(r ? 20 : 34) * dt)
  for (const key of ['x', 'y', 'w', 'h'] as const) box[key] += (to[key] - box[key]) * k
  if (!r) box.x = to.x // never lag behind the hand
  caret.style.transform = `translate(${box.x.toFixed(1)}px, ${box.y.toFixed(1)}px)`
  caret.style.width = `${box.w.toFixed(1)}px`
  caret.style.height = `${box.h.toFixed(1)}px`
}

// ---- Work | Study

const ask = document.createElement('div')
ask.className = 'ask fade'
ask.setAttribute('aria-hidden', 'true')
const loop = (text: string, n: number) => `<p data-repeats="${n}">${`<span>${text}&nbsp;&nbsp;&nbsp;</span>`.repeat(n)}</p>`
ask.innerHTML = `<div class="question">${loop('Who solved the most problems this week?', 4)}</div><div class="query">${loop('SELECT user, COUNT(*) FROM solves GROUP BY user ORDER BY 2 DESC', 3)}</div>`
pages[EXPERIENCE].append(ask)

/** Slides a row of repeated words to the right by `x`, wrapping where the words repeat. */
const slide = (p: HTMLElement, x: number, from = -1) => {
  const one = p.offsetWidth / Number(p.dataset.repeats)
  p.style.transform = `translateX(${((x % one) + from * one).toFixed(1)}px)`
}

// ---- The empty line

const field = $<HTMLTextAreaElement>('textarea')
const send = $<HTMLAnchorElement>('.send')
field.addEventListener('input', () => {
  const text = field.value.replace(/\s+/g, ' ')
  typing.write(text.trim() ? text : 'hello')
  send.href = text.trim() ? `${profiles.email.href}?body=${encodeURIComponent(field.value.trim())}` : profiles.email.href
  send.textContent = text.trim() ? 'Email this to me' : profiles.email.label
})
// On that page, just start typing.
addEventListener('keydown', (e) => {
  if (deck.index === CONTACT && e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) field.focus()
  if (e.key === 'Escape') field.blur()
}, true)

// ---- Footer

const linesIn = $$('.in p'), linesOut = $$('.out p')
const PACE = [1, 1.45, 0.75]
let flow = 0

document.addEventListener('click', (e) => {
  const on = e.target as Element
  if (on.closest('.next')) deck.index === END ? deck.go(0) : deck.step(1)
  else if (on.closest('.act') || !on.closest('a, button, .copy, textarea')) {
    clock.wake()
    stage.scenes[deck.index]?.act?.()
  }
})

// ---- Every frame

addEventListener('resize', () => {
  stage.resize()
  measureStrings()
})

let last = 0
let slow = 0
let frames = 0
function frame(ms: number) {
  const real = Math.min((ms - last) / 1000, 0.1), dt = clock.tick(real)
  last = ms
  stage.draw(clock.time, dt)
  moveCaret(real)
  const i = deck.index
  for (const s of stretch) if (s.page === i) s.step()
  if (i === 1) ring(Math.min(dt, 0.03))
  if (i === EXPERIENCE || door.outside === EXPERIENCE) {
    const to = pointer.on && !tall() ? 0.5 + pointer.x * 0.16 : 0.5
    seamAt.x += (to - seamAt.x) * (1 - Math.exp(-7 * dt))
    root.style.setProperty('--seam', `${(seamAt.x * 100).toFixed(2)}%`)
  }
  if (i === EXPERIENCE || i === END) {
    flow += dt * innerWidth * (0.11 + (pointer.on ? (pointer.ex + 1) * 0.07 : 0.04))
    if (i === END) {
      linesIn.forEach((p, k) => slide(p, flow * PACE[k], 0))
      linesOut.forEach((p, k) => slide(p, flow * PACE[k] + k * 90))
    } else if (!tall()) for (const p of $$('p', ask)) slide(p, flow * 0.8)
  }
  // If this machine cannot keep up, trade sharpness for smoothness.
  if (door.outside < 0 && document.visibilityState === 'visible') {
    frames++
    slow += real
    if (frames === 45) {
      if (slow / frames > 1 / 40) stage.ease(0.84)
      frames = slow = 0
    }
  }
}

stage.warm()
deck.start()
renderer.setAnimationLoop(frame)
if (import.meta.env.DEV) Object.assign(window, { stage, deck, draw: () => stage.draw(1, 0.001) })
