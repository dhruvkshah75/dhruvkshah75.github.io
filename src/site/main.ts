import { gentle } from './device.ts'
import { createDeck } from './deck.ts'
import type { Show } from './show.ts'

const root = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)'), q = new URLSearchParams(location.search)
// The order in which the words of a page are inked
for (const page of document.querySelectorAll('.page:not(.home)')) {
  page.querySelectorAll<HTMLElement>('.text > :not(.points, .jobs), .points > li, .jobs > *, .stack > div, .places > li:not(.text), .tags b').forEach((el, i) => {
    el.classList.add('ink')
    el.style.setProperty('--i', String(Math.min(i, 9)))
  })
}

let show: Show | null = null, known = false
const weak = gentle() && !q.has('full')
const animated = () => !!show && !calm.matches && !weak
const deck = createDeck({
  travel: (from, to) => (animated() ? show!.travel(from, to) : null),
  glides: animated,
  rest: (index) => {
    show?.rest(index)
    button.hidden = !show?.moves(index) || calm.matches || weak
  },
  show: (index) => show?.words(index),
  ready: () => known,
})

const button = document.querySelector<HTMLButtonElement>('.pause')!
button.addEventListener('click', () => {
  const on = !show?.playing
  show?.play(on)
  button.textContent = on ? 'Pause' : 'Play'
})

deck.start()

/** The line below the name grows while the drawings are made. */
const line = document.querySelector<HTMLElement>('.measure')!
async function begin() {
  const made = (share: number) => line.style.setProperty('--made', share.toFixed(3))
  made(0.12)
  const { createShow } = await import('./show.ts')
  const it = await createShow(document.querySelector<HTMLCanvasElement>('.stage canvas')!, deck.pages, { still: calm.matches || weak, weak, exact: q.has('full'), made })
  show = it
  known = true
  show.words(deck.current)
  root.classList.add('drawn')
  show.rest(deck.current, true)
  button.hidden = !show.moves(deck.current) || calm.matches || weak
  deck.awake()
  let width = innerWidth, height = innerHeight, wait = 0
  addEventListener('resize', () => {
    // On a phone the height changes whenever the bars of the browser come and go.
    if (innerWidth === width && Math.abs(innerHeight - height) < 120 && width < 760) return
    width = innerWidth
    height = innerHeight
    clearTimeout(wait)
    wait = window.setTimeout(() => {
      deck.land()
      it.resize()
      it.words(deck.current)
      it.rest(deck.current)
    }, 120)
  })
  if (q.has('full')) Object.assign(window, { site: { deck, show } })
}
begin().catch((e) => {
  // Without a graphics card, or when something breaks, the words are still there.
  console.warn('The drawings are not available.', e)
  root.classList.add('plain')
  line.style.removeProperty('--made')
  known = true
  deck.awake()
})
