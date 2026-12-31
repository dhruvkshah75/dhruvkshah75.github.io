import { cubicBezier, waapi, type WAAPIAnimation } from 'animejs'
import type { Look } from '../drawings/kit.ts'
import { mountDrawings } from '../drawings/mount.ts'
import { build } from '../shared/cuts.ts'
import { createPages, type Page } from '../shared/pages.ts'
import { createHero, type Hero } from './hero.ts'

const land = cubicBezier(0.2, 1.15, 0.4, 1), arrive = cubicBezier(0.2, 0.8, 0.25, 1)

/** One entrance for every page: the heading is set down word by word, and what stands below and beside it follows. */
const running = new Map<Page, WAAPIAnimation[]>()
const parts = (p: Page) => ({
  block: p.el.querySelectorAll<HTMLElement>('[data-sketch], .stack > div, .job'),
  words: p.el.querySelectorAll<HTMLElement>('.w > span'),
  first: p.el.querySelectorAll<HTMLElement>('.copy > .lead'),
  rest: p.el.querySelectorAll<HTMLElement>('.copy > :not(h2, h3, .lead), .names > li, .foot'),
})
function clear(p: Page) {
  for (const a of running.get(p) ?? []) a.cancel()
  running.delete(p)
  for (const list of Object.values(parts(p))) for (const el of list) el.style.transform = el.style.opacity = ''
}
function enter(p: Page, calm: boolean) {
  clear(p)
  if (calm || !p.index) return
  const { block, words, first, rest } = parts(p)
  const all = [
    waapi.animate(words, { transform: ['translateY(-112%) rotate(-5deg)', 'none'], duration: 620, ease: land, delay: (_: unknown, i: number) => 40 + 110 * i ** 0.75 }),
  ]
  if (block.length) all.push(waapi.animate(block, { opacity: [0, 1], transform: ['translateY(28px)', 'none'], duration: 520, ease: arrive, delay: (_: unknown, i: number) => 120 + i * 80 }))
  if (first.length) all.push(waapi.animate(first, { opacity: [0, 1], transform: ['translateY(18px)', 'none'], duration: 460, ease: arrive, delay: 170 }))
  if (rest.length) all.push(waapi.animate(rest, { opacity: [0, 1], transform: ['translateY(12px)', 'none'], duration: 420, ease: arrive, delay: (_: unknown, i: number) => 250 + 90 * i ** 0.7 }))
  running.set(p, all)
}

const root = document.documentElement, calm = !root.classList.contains('paged')

/** The colours of the drawings, to go with the block they are on. */
const type = { round: 0, roof: () => (innerWidth > 960 ? 76 : 18), display: "400 SIZE 'Special Gothic Condensed One'", text: "600 SIZE 'Special Gothic Variable'" }
const onRose: Look = { ...type, ground: '#ffb0c6', ink: '#6e0b2f', soft: '#f491ae', pop: '#cff23f', paper: '#fff3f7' }
const onWine: Look = { ...type, ground: '#6e0b2f', ink: '#ffe9f0', soft: '#9c2450', pop: '#cff23f', paper: '#ffb0c6' }
const onLime: Look = { ...type, ground: '#cff23f', ink: '#6e0b2f', soft: '#b2d425', pop: '#ff8fb0', paper: '#fff3f7' }
const LOOKS: Record<string, Look> = { taskflow: onRose, latentzip: onWine, oxidrop: onLime, groundtruth: onRose, cfast: onWine, droptray: onLime, pageparse: onRose }

let hero: Hero | undefined
const draw = mountDrawings((slug) => LOOKS[slug], calm)
const { pages } = createPages({
  cuts: build, enter, leave: clear,
  move(pages) {
    hero?.cover(pages[0].covered)
    draw(pages)
  },
})

// Without WebGL the name simply stays as large type.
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
