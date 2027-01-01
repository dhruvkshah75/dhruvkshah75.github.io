import { cubicBezier, waapi, type WAAPIAnimation } from 'animejs'
import { mountDrawings } from '../drawings/mount.ts'
import { build } from '../shared/cuts.ts'
import { createPages, type Page } from '../shared/pages.ts'
import { colours, looks } from './colours.ts'
import { createHero, type Hero } from './hero.ts'
import { addSchemes } from './schemes.ts'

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

let hero: Hero | undefined
let palette = colours()
const look = looks(palette), drawings = mountDrawings((slug) => look[slug], calm)
const { pages, recolour } = createPages({
  cuts: build, enter, leave: clear,
  move(pages) {
    hero?.cover(pages[0].covered)
    drawings.draw(pages)
  },
})

const first = palette
createHero(document.querySelector<HTMLCanvasElement>('.scene')!, document.querySelector<HTMLCanvasElement>('.rest')!, first, calm)
  .then((made) => {
    hero = made
    // Another set may have been chosen while it was loading.
    if (palette !== first) hero.paint(palette)
    hero.cover(pages[0].covered)
    root.classList.add('has-scene')
  })
  .catch((error) => {
    root.classList.add('no-scene')
    console.warn('The scene could not start:', error)
  })

addSchemes(() => {
  palette = colours()
  // The drawings keep the same list of colours and only find other ones in it.
  for (const [slug, next] of Object.entries(looks(palette))) Object.assign(look[slug], next)
  drawings.refresh()
  recolour()
  hero?.paint(palette)
})
