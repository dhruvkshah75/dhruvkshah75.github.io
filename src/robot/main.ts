import { cubicBezier, waapi, type WAAPIAnimation } from 'animejs'
import type { Look } from '../drawings/kit.ts'
import { mountDrawings } from '../drawings/mount.ts'
import * as cuts from '../shared/cuts.ts'
import { createPages, type Page } from '../shared/pages.ts'
import { createHero, type Hero } from './hero.ts'

const root = document.documentElement, calm = !root.classList.contains('paged')
const arrive = cubicBezier(0.2, 0.8, 0.25, 1), align = cubicBezier(0.3, 1.2, 0.4, 1)

/**
 * One entrance for each page. The heading comes together out of four strips,
 * the plates slide in from both sides, and the text is simply there with them.
 */
const running = new Map<Page, { moves: WAAPIAnimation[]; strips: HTMLElement[] }>()
const STRIPS = 4, SHIFT = [-0.9, 0.6, -0.45, 1.05]

function slice(el: HTMLElement) {
  const strips = Array.from({ length: STRIPS }, (_, i) => {
    const strip = document.createElement('span')
    strip.textContent = el.textContent
    strip.ariaHidden = 'true'
    // A little over the edges, so no letter is cut off where the lines are set tight
    strip.style.cssText = `position:absolute;inset:0;color:var(--ink);clip-path:inset(${i ? (i / STRIPS) * 100 : -20}% -60% ${i < STRIPS - 1 ? (1 - (i + 1) / STRIPS) * 100 : -20}% -60%)`
    return strip
  })
  el.style.position = 'relative'
  el.style.color = 'transparent'
  el.append(...strips)
  return strips
}
function clear(p: Page) {
  const run = running.get(p)
  if (!run) return
  running.delete(p)
  for (const m of run.moves) m.cancel()
  for (const s of run.strips) {
    if (s.parentElement) s.parentElement.style.color = ''
    s.remove()
  }
  for (const el of p.el.querySelectorAll<HTMLElement>('.plate, .copy > *, .foot')) el.style.transform = el.style.opacity = ''
}
function enter(p: Page, still: boolean) {
  clear(p)
  if (still || !p.index) return
  const heading = p.el.querySelector<HTMLElement>('h2')!, strips = slice(heading)
  const plates = p.el.querySelectorAll<HTMLElement>('.plate, .foot'), rest = p.el.querySelectorAll<HTMLElement>('.body > .copy > :not(h2)')
  const moves = strips.map((s, i) => waapi.animate(s, { transform: [`translateX(${SHIFT[i]}em)`, 'none'], opacity: [0, 1], duration: 640 + i * 45, ease: align }))
  if (plates.length) moves.push(waapi.animate(plates, { transform: [(_: unknown, i: number) => `translateX(${i % 2 ? 70 : -70}%)`, 'none'], opacity: [0, 1], duration: 620, ease: arrive, delay: (_: unknown, i: number) => 60 + i * 70 }))
  if (rest.length) moves.push(waapi.animate(rest, { opacity: [0, 1], transform: ['translateY(14px)', 'none'], duration: 440, ease: arrive, delay: (_: unknown, i: number) => 170 + 80 * i ** 0.7 }))
  const run = { moves, strips }
  running.set(p, run)
  // The real heading takes over once the strips are in line.
  setTimeout(() => { if (running.get(p) === run) clear(p) }, 1100)
}

const type = { round: 1, most: 14, display: "800 SIZE 'Commissioner Variable'", text: "600 SIZE 'Commissioner Variable'" }
const LOOKS: Record<string, Look> = {
  taskflow: { ...type, ground: '#eaf1ff', ink: '#1d22c9', soft: '#b7ccff', pop: '#ff5a1f', paper: '#ffffff' },
  latentzip: { ...type, ground: '#9dbdff', ink: '#1d22c9', soft: '#7597f4', pop: '#ff5a1f', paper: '#eaf1ff' },
  oxidrop: { ...type, ground: '#3f4bea', ink: '#eaf1ff', soft: '#6a76f6', pop: '#ff5a1f', paper: '#c3d9ff' },
  groundtruth: { ...type, ground: '#ff5a1f', ink: '#0b0e5c', soft: '#ff8f66', pop: '#c3d9ff', paper: '#eaf1ff' },
  cfast: { ...type, ground: '#1d22c9', ink: '#eaf1ff', soft: '#4350ea', pop: '#ff5a1f', paper: '#c3d9ff' },
  droptray: { ...type, ground: '#9dbdff', ink: '#1d22c9', soft: '#7597f4', pop: '#ff5a1f', paper: '#eaf1ff' },
  pageparse: { ...type, ground: '#0b0e5c', ink: '#c3d9ff', soft: '#2c3199', pop: '#ff5a1f', paper: '#eaf1ff' },
}

let hero: Hero | undefined
const layers = [...document.querySelectorAll<HTMLElement>('.layer')]
const draw = mountDrawings((slug) => LOOKS[slug], calm, (holder) => {
  // The layers lie over each other, so what counts is how much of one the next has not covered yet.
  const next = layers[layers.indexOf(holder.closest<HTMLElement>('.layer')!) + 1], box = holder.getBoundingClientRect()
  const shown = Math.min(box.bottom, innerHeight, next?.getBoundingClientRect().top ?? innerHeight) - Math.max(box.top, 0)
  return shown / box.height
})

/** A layer that is taller than the room between the tabs scrolls up to its end before the next one covers it. */
function fit() {
  layers.forEach((layer, i) => {
    layer.style.removeProperty('--top')
    const rest = (layers.length - 1 - i) * layer.previousElementSibling!.clientHeight, under = parseFloat(getComputedStyle(layer).top)
    const end = innerHeight - rest - layer.offsetHeight
    if (end < under) layer.style.setProperty('--top', `${end}px`)
  })
}
if (!calm) {
  const watch = new ResizeObserver(fit)
  for (const layer of layers) watch.observe(layer)
  addEventListener('resize', fit)
}

const { pages } = createPages({
  cuts, enter, leave: clear,
  move(pages) {
    hero?.cover(pages[0].covered)
    draw(pages)
  },
})

createHero(document.querySelector<HTMLCanvasElement>('.scene')!, calm)
  .then((made) => {
    hero = made
    hero.cover(pages[0].covered)
    root.classList.add('has-scene')
  })
  .catch((error) => {
    root.classList.add('no-scene')
    console.warn('The scene could not start:', error)
  })
