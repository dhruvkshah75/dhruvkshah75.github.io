import { animate, cubicBezier, waapi } from 'animejs'
import type { Look } from '../drawings/kit.ts'
import { mountDrawings } from '../drawings/mount.ts'
import { pixels } from '../shared/cuts.ts'
import { createPages, type Page } from '../shared/pages.ts'
import { createHero, type Hero } from './hero.ts'

const root = document.documentElement, calm = !root.classList.contains('paged')
const arrive = cubicBezier(0.2, 0.8, 0.25, 1), align = cubicBezier(0.3, 1.2, 0.4, 1)

/**
 * One entrance for every page. The heading comes together out of four strips, the text below it follows, and the
 * plates are switched on pixel by pixel, the way the page itself was.
 */
const running = new Map<Page, { moves: { cancel(): void }[]; strips: HTMLElement[] }>()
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
/** Covers a plate with the colour of the page, and takes that away again. */
function light(plate: HTMLElement, after: number) {
  const layer = document.createElement('div')
  layer.style.cssText = 'position:absolute;inset:0;z-index:1;pointer-events:none;--bg:var(--page);--edge:var(--orange);--soft:var(--sky)'
  plate.append(layer)
  // Its edge would shine through as a hairline.
  plate.style.outline = '2px solid var(--page)'
  plate.style.outlineOffset = '-1px'
  const off = () => { layer.remove(); plate.style.outline = plate.style.outlineOffset = '' }
  const cut = pixels.right(layer), at = { t: 1 }
  cut.progress = 1
  const run = animate(at, { t: 0, duration: 520, delay: after, ease: 'linear', onUpdate: () => (cut.progress = at.t), onComplete: off })
  return { cancel() { run.pause(); off() } }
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
  for (const el of p.el.querySelectorAll<HTMLElement>('.plate, .copy > *, .names > li, .foot')) el.style.transform = el.style.opacity = ''
}
function enter(p: Page, still: boolean) {
  clear(p)
  if (still || !p.index) return
  const heading = p.el.querySelector<HTMLElement>('h2, .title')!, strips = slice(heading)
  const plates = p.el.querySelectorAll<HTMLElement>('.plate'), rest = p.el.querySelectorAll<HTMLElement>('.copy > :not(h2, .title), .names > li, .foot')
  const moves: { cancel(): void }[] = strips.map((s, i) => waapi.animate(s, { transform: [`translateX(${SHIFT[i]}em)`, 'none'], opacity: [0, 1], duration: 640 + i * 45, ease: align }))
  plates.forEach((plate, i) => moves.push(light(plate, 40 + i * 120)))
  if (rest.length) moves.push(waapi.animate(rest, { opacity: [0, 1], transform: ['translateY(14px)', 'none'], duration: 440, ease: arrive, delay: (_: unknown, i: number) => 170 + 80 * i ** 0.7 }))
  const run = { moves, strips }
  running.set(p, run)
  // The real heading takes over once the strips are in line.
  setTimeout(() => { if (running.get(p) === run) clear(p) }, 1100)
}

const type = { round: 1, most: 14, display: "800 SIZE 'Commissioner Variable'", text: "600 SIZE 'Commissioner Variable'" }
/** The colours of the drawings. The first is that of the plate they are on, see page.ts. */
const LOOKS: Record<string, Look> = {
  taskflow: { ...type, ground: '#1d22c9', ink: '#eaf1ff', soft: '#4350ea', pop: '#ff5a1f', paper: '#c3d9ff' },
  latentzip: { ...type, ground: '#9dbdff', ink: '#1d22c9', soft: '#7597f4', pop: '#ff5a1f', paper: '#eaf1ff' },
  oxidrop: { ...type, ground: '#3f4bea', ink: '#eaf1ff', soft: '#6a76f6', pop: '#ff5a1f', paper: '#c3d9ff' },
  groundtruth: { ...type, ground: '#ff5a1f', ink: '#0b0e5c', soft: '#ff8f66', pop: '#c3d9ff', paper: '#eaf1ff' },
  cfast: { ...type, ground: '#1d22c9', ink: '#eaf1ff', soft: '#4350ea', pop: '#ff5a1f', paper: '#c3d9ff' },
  droptray: { ...type, ground: '#9dbdff', ink: '#1d22c9', soft: '#7597f4', pop: '#ff5a1f', paper: '#eaf1ff' },
  pageparse: { ...type, ground: '#1d22c9', ink: '#eaf1ff', soft: '#4350ea', pop: '#ff5a1f', paper: '#eaf1ff' },
}

let hero: Hero | undefined
const draw = mountDrawings((slug) => LOOKS[slug], calm)
const { pages } = createPages({
  cuts: pixels, enter, leave: clear,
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
