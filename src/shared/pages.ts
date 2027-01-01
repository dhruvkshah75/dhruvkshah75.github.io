// Stacks the sections of the site so that each one changes into the next in place.
//
// Scrolling is left to the browser: wheel, touch, keyboard, scrollbar and #links all work as usual. Each section
// is held still with position: sticky (see pages.css) while it changes into the next one, and the change is moved
// to match the scroll position. When nothing scrolls, nothing here runs.
import { animate, cubicBezier } from 'animejs'

export interface Page {
  el: HTMLElement
  id: string
  index: number
  /** What leads to it, one of src/changes. */
  change: string
  /** How much of the change to this page is done, 0 to 1. */
  open: number
  /** How much of the change to the next page is done, 0 to 1. */
  covered: number
  /** It is what one sees, or lies right under what one sees. */
  in: boolean
}

interface Measured extends Page {
  stop: HTMLElement
  /** Scroll position where the change to it starts, and how far the scroll goes until it is done. */
  from: number
  run: number
}

/** Draws the changes. See src/changes/stage.ts. */
interface Stage {
  draw(name: string, from: Page, to: Page, t: number): void
  rest(): void
  prepare(name: string, from: Page, to: Page): Promise<void>
  forget(): void
  readonly lost: boolean
}

interface Options {
  /** Without it, or when it breaks down, each page is uncovered from below. */
  stage: Stage | null
  /** How long each change takes when it runs by itself, and when the page under it may be exchanged. */
  plans: Record<string, { seconds: number; swap?: number }>
  /** Called whenever what can be seen of the pages changes. `still` is true while no change is going on. */
  move?(pages: readonly Page[], still: boolean): void
  /** Called when one is on another page. */
  arrive?(page: Page): void
}

/** A page that has come less than this was only nudged, and goes back again. */
const NUDGE = 0.03
/** Without the stage, how long it takes. */
const PLAIN = 0.7
/** Sets off at once, and comes in slowly. */
const glideEase = cubicBezier(0.36, 0.08, 0.16, 1)

const clamp = (v: number) => Math.min(1, Math.max(0, v))

/** Puts a page's name in the address bar. A frame may forbid that, and then the site works without it. */
function address(id: string, add: boolean) {
  const url = id ? `#${id}` : location.pathname + location.search
  if (location.hash.slice(1) === id) return
  try {
    if (add) history.pushState(null, '', url)
    else history.replaceState(history.state, '', url)
  } catch {
    // Nothing depends on it.
  }
}

export function createPages({ stage, plans, move, arrive }: Options) {
  const root = document.documentElement
  const paged = root.classList.contains('paged')
  const sections = [...document.querySelectorAll<HTMLElement>('.page')]

  const pages: Measured[] = sections.map((el, index) => ({
    el, index, id: el.querySelector('.stop')!.id, stop: el.querySelector<HTMLElement>('.stop')!, change: el.dataset.change ?? '',
    open: index ? 0 : 1, covered: 0, in: false, from: 0, run: 1,
  }))
  const drawn = () => !!stage && !stage.lost
  const swap = (p: Page) => plans[p.change]?.swap ?? 0.5
  let current = -1
  let shown = scrollY
  let frame = 0
  let last = 0

  function measure() {
    for (const p of pages) {
      const body = p.el.querySelector<HTMLElement>('.body')!
      p.el.style.setProperty('--h', `${Math.max(body.offsetHeight, 0)}px`)
    }
    for (const p of pages) {
      p.from = p.el.offsetTop
      p.run = Math.max(1, p.stop.offsetTop)
    }
  }

  function setCurrent(index: number) {
    if (index === current) return
    current = index
    const { id, el } = pages[index]
    root.dataset.page = id
    const look = getComputedStyle(el)
    for (const name of ['--brand', '--links', '--bar']) root.style.setProperty(name, look.getPropertyValue(name))
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = look.getPropertyValue('--bg')
    const at = `#${el.dataset.group ?? id}`
    for (const a of document.querySelectorAll<HTMLAnchorElement>('.top a[href^="#"]')) {
      if (a.getAttribute('href') === at) a.setAttribute('aria-current', 'true')
      else a.removeAttribute('aria-current')
    }
    address(index ? id : '', false)
    arrive?.(pages[index])
  }

  /** A change that plays from one page straight to another, whatever lies between them. */
  let far: { run: ReturnType<typeof animate>; land(): void } | null = null

  /** Puts every page where the given scroll position says. */
  function place(at: number) {
    for (const p of pages) if (p.index) p.open = clamp((at - p.from) / p.run)
    for (const p of pages) p.covered = pages[p.index + 1]?.open ?? 0
    const half = pages.find((p) => p.index && p.open > 0 && p.open < 1), onStage = drawn()
    if (!far) {
      if (half && onStage) stage!.draw(half.change, pages[half.index - 1], half, half.open)
      else stage?.rest()
    }
    for (const p of pages) {
      const next = pages[p.index + 1]
      // Under the canvas they are exchanged at a moment when it covers everything.
      p.in = p.open > 0 && (!onStage || p.open >= 1 || p.open >= swap(p)) && !(next && p.covered >= (onStage ? swap(next) : 1))
      p.el.classList.toggle('is-in', p.in)
      p.el.classList.toggle('is-half', !onStage && p === half)
      if (!onStage && p === half) p.el.style.setProperty('--open', String(p.open))
    }
    let on = 0
    for (const p of pages) if (p.open >= 0.5) on = p.index
    setCurrent(on)
    // Scrolled inside a page that is longer than the screen. The way to the next page does not count.
    root.classList.toggle('is-deep', Math.min(at, pages[on + 1]?.from ?? at) > pages[on].from + (on ? pages[on].run : 0) + 6)
    const still = !half && !far
    move?.(pages, still)
    if (still) prepare()
  }

  // While one reads, the changes to both sides are made ready.
  let ready = -1, idle: ReturnType<typeof setTimeout> | undefined
  function prepare() {
    if (!stage || ready === current) return
    clearTimeout(idle)
    idle = setTimeout(async () => {
      const here = pages[current], next = pages[current + 1]
      ready = current
      await document.fonts.ready
      if (next && pages[current] === here) await stage.prepare(next.change, here, next)
      if (here.index && pages[current] === here) await stage.prepare(here.change, pages[here.index - 1], here)
    }, 260)
  }

  /** Follows the scroll position closely, which takes the steps out of a mouse wheel. */
  function follow(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016)
    last = now
    const gap = scrollY - shown
    shown = Math.abs(gap) < 0.6 ? scrollY : shown + gap * (1 - Math.exp(-dt * 16))
    place(shown)
    frame = shown === scrollY ? 0 : requestAnimationFrame(follow)
  }

  function settle() {
    cancelAnimationFrame(frame)
    frame = 0
    shown = scrollY
    place(shown)
  }

  // A page change that was started is also finished, the way it was going. On touch screens the browser's own
  // snapping does this (pages.css). It is not used for a mouse, whose wheel moves too little to get past it.
  const touch = matchMedia('(pointer: coarse)')
  let glide: ReturnType<typeof animate> | null = null
  let way = 1
  let waiting: ReturnType<typeof setTimeout> | undefined
  let steered = false

  const seconds = (p: Page) => (drawn() ? plans[p.change].seconds : PLAIN)
  function finish() {
    const p = pages.find((p) => p.index && p.open > 0.002 && p.open < 0.998)
    if (!p || touch.matches || far) return
    const on = way > 0 ? p.open > NUDGE : p.open > 1 - NUDGE
    slide(on ? p.from + p.run : p.from, seconds(p) * 1000 * Math.max(0.3, Math.abs((on ? p.from + p.run : p.from) - scrollY) / p.run) ** 0.7)
  }
  /** Moves the page to a scroll position. On a touch screen it must not snap to a section on the way. */
  function slide(to: number, duration: number, done?: () => void) {
    release()
    const at = { y: scrollY }
    root.style.scrollSnapType = 'none'
    glide = animate(at, {
      y: to, ease: glideEase, duration,
      onUpdate: () => scrollTo({ top: at.y, behavior: 'instant' }),
      onComplete: () => {
        release()
        done?.()
      },
    })
  }
  function release() {
    glide?.pause()
    glide = null
    root.style.scrollSnapType = ''
  }

  /** Where to scroll to for a page, or for a place inside it. */
  function rest(p: Measured, inside?: Element | null) {
    const start = p.index ? p.from + p.run : 0
    if (!inside) return start
    const down = inside.getBoundingClientRect().top - p.el.querySelector('.body')!.getBoundingClientRect().top
    return start + down - (parseFloat(getComputedStyle(inside).scrollMarginTop) || 0)
  }
  /** The page a #link leads to, and the place in it if it is not the page itself. */
  function find(hash: string) {
    const el = hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null
    const index = el ? pages.findIndex((p) => p.el.contains(el)) : -1
    return { index, inside: el && index >= 0 && el !== pages[index].stop ? el : null }
  }

  /** Goes straight to a page, however many lie between: what is on the screen changes into it, the way that leads to it. */
  function jump(index: number, focus = false, inside: Element | null = null) {
    const to = pages[index], goal = rest(to, inside)
    far?.run.pause()
    far?.land()
    release()
    const look = () => { if (focus) to.stop.focus({ preventScroll: true }) }
    if (index === current) return slide(goal, Math.min(900, 380 + Math.abs(goal - scrollY) * 0.35), look)
    // To a neighbour one simply scrolls.
    if (Math.abs(index - current) === 1 && !inside) return slide(goal, 1000 * seconds(index > current ? to : pages[current]), look)
    if (!drawn()) {
      scrollTo({ top: goal, behavior: 'instant' })
      settle()
      return look()
    }
    // To the start it is the way to the second page, backwards.
    const back = !index, from = back ? to : pages[current], next = back ? pages[current] : to, name = back ? pages[1].change : to.change
    const at = { t: 0 }
    let landed = false
    const land = () => {
      if (landed) return
      landed = true
      scrollTo({ top: goal, behavior: 'instant' })
      settle()
      look()
    }
    const draw = () => stage!.draw(name, from, next, back ? 1 - at.t : at.t)
    far = {
      land: () => {
        far = null
        land()
      },
      run: animate(at, {
        t: 1, ease: 'inOut(1.7)', duration: plans[name].seconds * 1000,
        onUpdate: () => {
          draw()
          if (back ? 1 - at.t < swap(pages[1]) + 0.1 : at.t > 0.7) land()
        },
        onComplete: () => {
          far = null
          land()
          settle()
        },
      }),
    }
    draw()
  }

  if (!paged) {
    // A plain page: nothing is pinned and nothing changes. Only the menu and the drawings follow the scroll.
    for (const p of pages) p.el.classList.add('is-in')
    const seen = new Map(pages.map((p) => [p.el, 0]))
    const watch = new IntersectionObserver((entries) => {
      for (const e of entries) seen.set(e.target as HTMLElement, e.intersectionRect.height / innerHeight)
      for (const p of pages) {
        p.open = seen.get(p.el)! > 0.02 ? 1 : 0
        p.covered = 1 - p.open
        p.in = !!p.open
      }
      const best = pages.reduce((a, b) => (seen.get(b.el)! > seen.get(a.el)! ? b : a))
      setCurrent(best.index)
      move?.(pages, true)
    }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) })
    for (const p of pages) watch.observe(p.el)
    const deep = () => root.classList.toggle('is-deep', scrollY > 6)
    addEventListener('scroll', deep, { passive: true })
    deep()
    return { pages: pages as readonly Page[], jump: (i: number) => pages[i].stop.scrollIntoView() }
  }

  measure()
  const start = find(location.hash)
  const open = () => {
    if (start.index > 0) scrollTo({ top: rest(pages[start.index], start.inside), behavior: 'instant' })
    settle()
  }
  open()
  // The browser goes to the place by itself once everything has loaded, and misses it where sections are pinned.
  if (start.inside && document.readyState !== 'complete') addEventListener('load', () => requestAnimationFrame(open), { once: true })
  let before = scrollY
  addEventListener('scroll', () => {
    if (!glide) {
      way = Math.sign(scrollY - before) || way
      clearTimeout(waiting)
      // Nothing says when a scrollbar is let go of except scrollend, or a longer rest where there is none.
      waiting = setTimeout(finish, steered ? 110 : 'onscrollend' in window ? 4000 : 700)
    }
    before = scrollY
    if (frame) return
    last = performance.now()
    frame = requestAnimationFrame(follow)
  }, { passive: true })
  addEventListener('scrollend', () => {
    if (!glide && !steered) finish()
    steered = false
  })
  addEventListener('wheel', () => {
    steered = true
    release()
  }, { passive: true })
  addEventListener('keydown', (e) => {
    if (!/^(Arrow|Page| |Home|End)/.test(e.key)) return
    steered = true
    release()
  })
  addEventListener('pointerdown', release)

  let width = innerWidth, height = innerHeight
  const refit = () => {
    const keep = pages[current], ahead = scrollY - keep.from - (keep.index ? keep.run : 0)
    measure()
    stage?.forget()
    ready = -1
    // On a phone the height changes whenever the address bar hides. Only a real change of size moves the page.
    if (innerWidth !== width || Math.abs(innerHeight - height) > 160) scrollTo({ top: keep.from + (keep.index ? keep.run : 0) + ahead, behavior: 'instant' })
    width = innerWidth
    height = innerHeight
    settle()
  }
  const watch = new ResizeObserver(refit)
  document.fonts.ready.then(() => stage?.forget())
  for (const p of pages) watch.observe(p.el.querySelector('.body')!)

  addEventListener('click', (e) => {
    const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[href^="#"]')
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return
    const { index, inside } = find(a.getAttribute('href')!)
    if (index < 0) return
    e.preventDefault()
    if (index !== current) address(index ? pages[index].id : '', true)
    jump(index, true, inside)
  })
  addEventListener('popstate', () => {
    const { index, inside } = find(location.hash)
    jump(Math.max(0, index), false, inside)
  })
  // Tabbing into a page that is not open yet opens it.
  addEventListener('focusin', (e) => {
    const p = pages.find((p) => p.el.contains(e.target as Node) && p.stop !== e.target)
    if (p && p.index !== current && !p.in) jump(p.index)
  })

  return { pages: pages as readonly Page[], jump }
}
