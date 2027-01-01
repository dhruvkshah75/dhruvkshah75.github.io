import { mountDrawings } from '../drawings/mount.ts'
import { build } from '../shared/cuts.ts'
import { createPages } from '../shared/pages.ts'
import { colours, looks } from './colours.ts'
import { createEntrances } from './entrances.ts'
import { createHero, type Hero } from './hero.ts'
import { createLights } from './lights.ts'

const root = document.documentElement, calm = !root.classList.contains('paged')

let hero: Hero | undefined
const palette = colours(), look = looks(palette)
const draw = mountDrawings((slug) => look[slug], calm)
const lights = createLights(palette.spark), { enter, clear } = createEntrances(lights)
const { pages } = createPages({
  cuts: build, enter, leave: clear,
  turn(page) { if (!calm) lights.to(page.el.querySelector<HTMLElement>('.pin > .ground')) },
  move(pages) {
    hero?.cover(pages[0].covered)
    draw(pages)
  },
})

createHero(document.querySelector<HTMLCanvasElement>('.scene')!, document.querySelector<HTMLCanvasElement>('.rest')!, palette, calm, lights.ring)
  .then((made) => {
    hero = made
    hero.cover(pages[0].covered)
    root.classList.add('has-scene')
  })
  .catch((error) => {
    root.classList.add('no-scene')
    console.warn('The scene could not start:', error)
  })
