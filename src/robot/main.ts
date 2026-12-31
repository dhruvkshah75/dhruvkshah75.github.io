import { cubicBezier, waapi, type WAAPIAnimation } from 'animejs'
import type { Look } from '../drawings/kit.ts'
import { mountDrawings } from '../drawings/mount.ts'
import { build } from '../shared/cuts.ts'
import { createPages, type Page } from '../shared/pages.ts'
import { createHero, type Hero } from './hero.ts'

const root = document.documentElement, calm = !root.classList.contains('paged')
const arrive = cubicBezier(0.2, 0.8, 0.25, 1)

/** One entrance for every page, the same for everything on it: it comes up into its place, one thing after the other. */
const running = new Map<Page, WAAPIAnimation[]>()
const parts = (p: Page) => p.el.querySelectorAll<HTMLElement>('.copy > *, .names > li, .plate, .foot')
function clear(p: Page) {
  for (const a of running.get(p) ?? []) a.cancel()
  running.delete(p)
  for (const el of parts(p)) el.style.transform = el.style.opacity = ''
}
function enter(p: Page, still: boolean) {
  clear(p)
  if (still || !p.index) return
  let text = 0
  running.set(p, [...parts(p)].map((el) => {
    const plate = el.classList.contains('plate')
    return waapi.animate(el, { opacity: [0, 1], transform: [`translateY(${plate ? 44 : 22}px)`, 'none'], duration: plate ? 640 : 520, ease: arrive, delay: plate ? 90 : 55 * text++ ** 0.75 })
  }))
}

const type = { round: 1, most: 14, roof: () => 26, display: "800 SIZE 'Commissioner Variable'", text: "600 SIZE 'Commissioner Variable'" }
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
  cuts: build, enter, leave: clear,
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
