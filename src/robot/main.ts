import { makePlans } from '../changes/index.ts'
import { createStage } from '../changes/stage.ts'
import { mountDrawings } from '../drawings/mount.ts'
import { createPages } from '../shared/pages.ts'
import { gentle } from '../shared/render.ts'
import { colours, looks } from './colours.ts'
import { createHero, type Hero } from './hero.ts'
import { createShade } from './shade.ts'

const root = document.documentElement, calm = !root.classList.contains('paged')
const palette = colours(), look = looks(palette), shade = createShade(palette)
let hero: Hero | undefined
const plans = makePlans(() => hero, shade, palette)

/** Without a graphics card, or for somebody who asked for less motion, there is no stage: pages.ts then does without. */
function makeStage() {
  if (calm || gentle) return null
  try {
    return createStage(plans, palette, shade.shared.around, (canvas, g, x, y, w, h) => canvas.classList.contains('scene') && !!hero?.copy(g, x, y, w, h))
  } catch (error) {
    console.warn('The stage could not be set up:', error)
    return null
  }
}

const stage = makeStage(), draw = mountDrawings((slug) => look[slug], calm)
const nav = document.querySelector<HTMLElement>('.top nav')!
const { pages } = createPages({
  stage, plans,
  move(pages, still) {
    hero?.cover(pages[0].covered)
    draw(pages, still)
  },
  // The block in the menu goes to the section one is in, and up out of sight on the first page.
  arrive() {
    const link = nav.querySelector<HTMLElement>('[aria-current]')
    nav.style.setProperty('--down', link ? '1' : '0')
    if (link) {
      nav.style.setProperty('--at', `${link.offsetLeft}px`)
      nav.style.setProperty('--wide', `${link.offsetWidth}px`)
    }
  },
})

// In the list of projects one bar goes along with the cursor.
const names = document.querySelector<HTMLElement>('.names')!, bar = document.createElement('li')
bar.className = 'bar'
bar.setAttribute('aria-hidden', 'true')
names.prepend(bar)
const point = (e: Event) => {
  const row = (e.target as Element).closest?.<HTMLElement>('.names > li:not(.bar)')
  if (!row) return
  // It shows where it is first needed, and only then starts to travel.
  if (!names.classList.contains('is-on')) {
    bar.style.transition = 'none'
    names.style.setProperty('--y', `${row.offsetTop}px`)
    void bar.offsetWidth
    bar.style.transition = ''
  }
  names.classList.add('is-on')
  names.style.setProperty('--y', `${row.offsetTop}px`)
  names.style.setProperty('--tall', `${row.offsetHeight}px`)
}
const leave = () => names.classList.remove('is-on')
names.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') point(e) })
names.addEventListener('pointerleave', leave)
names.addEventListener('focusin', point)
names.addEventListener('focusout', leave)

// The logos of the tools come up to meet the cursor, the nearest the most.
const stack = document.querySelector<HTMLElement>('.stack')!, tools = [...stack.querySelectorAll<HTMLElement>('li')]
let near = 0
stack.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || calm) return
  cancelAnimationFrame(near)
  near = requestAnimationFrame(() => {
    for (const tool of tools) {
      const box = tool.getBoundingClientRect(), far = Math.hypot(e.clientX - box.left - box.height / 2, e.clientY - box.top - box.height / 2)
      tool.style.setProperty('--near', Math.max(0, 1 - far / 130).toFixed(3))
    }
  })
})
stack.addEventListener('pointerleave', () => {
  cancelAnimationFrame(near)
  for (const tool of tools) tool.style.setProperty('--near', '0')
})

createHero(document.querySelector<HTMLCanvasElement>('.scene')!, document.querySelector<HTMLCanvasElement>('.rest')!, shade, calm)
  .then((made) => {
    hero = made
    hero.cover(pages[0].covered)
    root.classList.add('has-scene')
  })
  .catch((error) => {
    root.classList.add('no-scene')
    console.warn('The scene could not start:', error)
  })

if (import.meta.env.DEV) Object.assign(window, { site: { stage, pages, plans, hero: () => hero } })
