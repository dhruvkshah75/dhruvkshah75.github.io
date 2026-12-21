import '@fontsource-variable/sofia-sans-extra-condensed'
import '@fontsource-variable/sofia-sans'
import './styles.css'
import type { World } from './gl/world.ts'

declare global {
  interface Window {
    __started?: boolean
    __world?: World
  }
}

const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s)!
const $$ = <T extends Element = HTMLElement>(s: string) => [...document.querySelectorAll<T>(s)]
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

const root = document.documentElement
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

const loader = {
  el: $('[data-loader]'),
  set(done: number) {
    this.el.style.setProperty('--p', String(done))
    $('[data-loader-text]').textContent = `Waking the watchdog, ${Math.round(done * 100)}%`
  },
  async out() {
    this.el.classList.add('is-out')
    await wait(calm ? 0 : 700)
    root.classList.remove('is-loading')
    this.el.remove()
  },
}

/** Old addresses such as /projects/taskflow become a place on the page. */
function landing(): string {
  const last = location.pathname.split('/').filter(Boolean).pop()?.toLowerCase()
  if (last && document.getElementById(last)) {
    history.replaceState(null, '', `/#${last}`)
    document.getElementById(last)!.scrollIntoView({ behavior: 'instant' })
  }
  return location.hash
}

function listen(world: World) {
  const curtain = (up: boolean) => root.classList.toggle('is-filming', !up)
  const subtitle = $('[data-subtitle]')
  world.film.onLine = (text) => {
    if (text) subtitle.textContent = text
    subtitle.classList.toggle('is-on', !!text)
  }
  world.film.onEnd = () => {
    curtain(true)
    world.handOver()
  }
  const skip = () => world.film.skip()
  $('[data-skip]').addEventListener('click', skip)
  addEventListener('scroll', () => scrollY > 24 && skip(), { passive: true })
  $('[data-replay]').addEventListener('click', () => {
    scrollTo({ top: 0, behavior: 'instant' })
    curtain(false)
    world.film.start()
  })

  document.addEventListener('click', (e) => {
    if (!(e.target as Element).closest('a, button')) world.strike(e.clientX, e.clientY)
  })
  $('[data-crash]').addEventListener('click', () => world.crash('leader'))
  world.onStatus = (text) => ($('[data-status]').textContent = text)

  for (const rack of $$<HTMLButtonElement>('[data-rack]'))
    rack.addEventListener('click', (e) => {
      const r = rack.getBoundingClientRect()
      // From the keyboard there is no position: pick somewhere a click would do something.
      const byKey = e.detail === 0
      world.poke(rack.dataset.rack!, byKey ? 0.2 + Math.random() * 0.6 : (e.clientX - r.left) / r.width, byKey ? 0.45 + Math.random() * 0.3 : (e.clientY - r.top) / r.height)
    })

  const note = $('[data-kit-note]')
  $$('[data-module]').forEach((module, i) => {
    const pull = () => {
      world.pull(i)
      note.textContent = module.dataset.note!
    }
    for (const type of ['pointerenter', 'focus', 'click']) module.addEventListener(type, pull)
    for (const type of ['pointerleave', 'blur']) module.addEventListener(type, () => world.pull(-1))
  })

  $$('.jack').forEach((jack, i) => {
    for (const type of ['pointerenter', 'focus']) jack.addEventListener(type, () => world.plugInto(i))
    for (const type of ['pointerleave', 'blur']) jack.addEventListener(type, () => world.plugInto(-1))
  })
}

function navigate() {
  const jumps: Record<string, string> = { h: 'top', a: 'about', p: 'projects', e: 'experience', c: 'contact' }
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === 'Escape') $('[data-skip]').click()
    const id = jumps[e.key.toLowerCase()]
    if (id) document.getElementById(id)!.scrollIntoView()
  })

  const links = new Map($$<HTMLAnchorElement>('.bar nav a').map((a) => [a.hash.slice(1), a]))
  const here = new IntersectionObserver(
    (entries) => {
      for (const e of entries)
        if (e.isIntersecting) links.get(e.target.id)?.setAttribute('aria-current', 'true')
        else links.get(e.target.id)?.removeAttribute('aria-current')
    },
    { rootMargin: '-45% 0px -54% 0px' },
  )
  links.forEach((_, id) => here.observe(document.getElementById(id)!))

  // The big name at the end is only visible where light falls on it.
  const lit = $('[data-lit]')
  addEventListener(
    'pointermove',
    (e) => {
      const r = lit.getBoundingClientRect()
      if (r.top > innerHeight) return
      lit.style.setProperty('--lx', `${e.clientX - r.left}px`)
      lit.style.setProperty('--ly', `${e.clientY - r.top}px`)
    },
    { passive: true },
  )
}

async function start() {
  window.__started = true
  if (history.scrollRestoration) history.scrollRestoration = 'manual'
  loader.set(0.08)
  navigate()
  await Promise.all([document.fonts.load('900 40px "Sofia Sans Extra Condensed Variable"', 'Dhruv Shah'), document.fonts.load('16px "Sofia Sans Variable"')])
  loader.set(0.25)

  let world: World | null = null
  try {
    const { World } = await import('./gl/world.ts')
    loader.set(0.55)
    await wait(30)
    world = new World($<HTMLCanvasElement>('[data-scene]'), calm)
    loader.set(0.8)
    await wait(30)
    await world.compile()
    loader.set(0.95)
    world.calibrate()
    if (import.meta.env.DEV) window.__world = world
  } catch (err) {
    console.warn('The 3D scene is unavailable, showing the plain page.', err)
    root.classList.add('no-gl')
  }
  loader.set(1)
  await wait(calm ? 0 : 350)

  const hash = landing()
  if (world) {
    listen(world)
    if (calm || hash.length > 1 || scrollY > 24) {
      world.film.playing = false
      root.classList.remove('is-filming')
    } else world.film.start()
    world.start()
  } else root.classList.remove('is-filming')
  await loader.out()
  if (hash.length > 1) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'instant' })
}

start().catch((err) => {
  console.error(err)
  root.className = 'no-gl'
})
