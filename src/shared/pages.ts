// Stacks the sections of a site so that each one is uncovered in place, over the one before it.
//
// Scrolling is left to the browser: wheel, touch, keyboard, scrollbar and #links all work as usual. Each section
// is held still with position: sticky (see pages.css) while the next one's cut plays over it, and the cut is
// moved to match the scroll position. When nothing scrolls, nothing here runs.
import { animate } from 'animejs'
import type { Cut } from './cuts.ts'

export interface Page {
  el: HTMLElement
  id: string
  index: number
  /** How much of the page has been uncovered, 0 to 1. */
  open: number
  /** How much of it the next page has covered again, 0 to 1. */
  covered: number
  /** Its text is showing. */
  in: boolean
}

interface Measured extends Page {
  stop: HTMLElement
  layer: HTMLElement | null
  cut: ReturnType<Cut> | null
  /** Scroll position where it starts to open, and how far the scroll goes until it is open. */
  from: number
  run: number
}

interface Options {
  /** What uncovers a page, named by its data-cut. It must end with the page fully covered in its colour. */
  cuts: Record<string, Cut>
  /** Brings a page's text in. `calm` is after a jump, when it should simply be there. */
  enter?(page: Page, calm: boolean): void
  /** The page's text is out of sight again. */
  leave?(page: Page): void
  /** Another page is the one that is looked at now. */
  turn?(page: Page): void
  /** Called whenever what can be seen of the pages changes. */
  move?(pages: readonly Page[]): void
}

/** A page that has opened less than this was only nudged, and closes again. */
const NUDGE = 0.03

/** Text comes in once this much of its page is open. On the way back it goes as soon as the page starts to close. */
const SHOW = 0.78, HIDE = 0.96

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

export function createPages({ cuts, enter, leave, turn, move }: Options) {
  const root = document.documentElement
  const paged = root.classList.contains('paged')
  const sections = [...document.querySelectorAll<HTMLElement>('.page')]

  const pages: Measured[] = sections.map((el, index) => {
    const layer = paged && index ? el.querySelector<HTMLElement>('.cut') : null
    return {
      el, index, layer, id: el.querySelector('.stop')!.id, stop: el.querySelector<HTMLElement>('.stop')!,
      cut: layer && cuts[el.dataset.cut!](layer, el.querySelector<HTMLElement>('.ground')!), open: index ? 0 : 1, covered: 0, in: false, from: 0, run: 1,
    }
  })
  let current = -1
  let shown = scrollY
  let frame = 0
  let last = 0

  /** Tells the picture behind a page where the boxes on it are: --top, --end, --left and --right (see grounds.css). */
  function mark() {
    for (const { el } of pages) {
      const box = el.querySelector<HTMLElement>('.plate, .names, .name, .contact .copy')!, from = el.querySelector('.pin')!.getBoundingClientRect().top
      const all = box.classList.contains('job') ? box.parentElement! : box, { top, bottom, left, right } = all.getBoundingClientRect()
      for (const [name, at] of [['top', top - from], ['end', bottom - from], ['left', left], ['right', right]] as const) el.style.setProperty(`--${name}`, `${Math.round(at)}px`)
      // The dots of a field go on where those beside it end.
      const field = el.querySelector<HTMLElement>('.pin > .ground > i')!
      el.style.setProperty('--shift', `${-field.offsetLeft}px ${-field.offsetTop}px`)
    }
    underline()
  }
  function measure() {
    for (const p of pages) {
      const body = p.el.querySelector<HTMLElement>('.body')!
      p.el.style.setProperty('--h', `${Math.max(body.offsetHeight, 0)}px`)
    }
    mark()
    for (const p of pages) {
      p.from = p.el.offsetTop
      p.run = Math.max(1, p.stop.offsetTop)
    }
  }

  /** Slides the mark in the menu to the current entry. On the first page it waits, unseen, at the first one. */
  function underline() {
    const a = document.querySelector<HTMLElement>('.top nav a[aria-current]') ?? document.querySelector<HTMLElement>('.top nav a')!, { style } = a.parentElement!
    style.setProperty('--x', `${a.offsetLeft}px`)
    style.setProperty('--w', `${a.offsetWidth}px`)
  }

  function setCurrent(index: number) {
    if (index === current) return
    current = index
    const { id, el } = pages[index]
    root.dataset.page = id
    const look = getComputedStyle(el)
    for (const [to, from] of [['--nav', '--my'], ['--nav-bar', '--my-bar'], ['--nav-chip', '--chip']]) root.style.setProperty(to, look.getPropertyValue(from))
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = look.getPropertyValue('--my-top')
    const at = `#${el.dataset.group ?? id}`
    for (const a of document.querySelectorAll<HTMLAnchorElement>('.top a[href^="#"]')) {
      if (a.getAttribute('href') === at) a.setAttribute('aria-current', 'true')
      else a.removeAttribute('aria-current')
    }
    underline()
    address(index ? id : '', false)
    turn?.(pages[index])
  }

  /** Puts every page where the given scroll position says. */
  function place(at: number, calm = false) {
    const closing = new Set<Page>()
    for (const p of pages) if (p.index) {
      const open = clamp((at - p.from) / p.run)
      if (open < p.open) closing.add(p)
      p.open = open
    }
    for (const p of pages) p.covered = pages[p.index + 1]?.open ?? 0
    for (const p of pages) {
      if (p.cut) p.cut.progress = p.open
      p.el.classList.toggle('is-open', p.open >= 1)
      p.el.classList.toggle('is-gone', p.open <= 0 || p.covered >= 1)
      if (!p.in && p.open >= SHOW && p.covered < 1 && !closing.has(p)) {
        p.in = true
        p.el.classList.add('is-in')
        enter?.(p, calm)
      } else if (p.in && p.open < (closing.has(p) ? HIDE : SHOW)) {
        p.in = false
        p.el.classList.remove('is-in')
        leave?.(p)
      }
    }
    let on = 0
    for (const p of pages) if (p.open >= 0.5) on = p.index
    setCurrent(on)
    // Scrolled inside a page that is longer than the screen. The way to the next page does not count.
    root.classList.toggle('is-deep', Math.min(at, pages[on + 1]?.from ?? at) > pages[on].from + (on ? pages[on].run : 0) + 6)
    move?.(pages)
  }

  /** Follows the scroll position closely, which takes the steps out of a mouse wheel. */
  function follow(now: number) {
    // The time of a picture can lie a little before that of the scroll event that asked for it.
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000 || 0.016)
    last = now
    const gap = scrollY - shown
    shown = Math.abs(gap) < 0.6 ? scrollY : shown + gap * (1 - Math.exp(-dt * 22))
    place(shown)
    frame = shown === scrollY ? 0 : requestAnimationFrame(follow)
  }

  function settle(calm = true) {
    cancelAnimationFrame(frame)
    frame = 0
    shown = scrollY
    place(shown, calm)
  }

  // A page change that was started is also finished, the way it was going. On touch screens the browser's own
  // snapping does this (pages.css). It is not used for a mouse, whose wheel moves too little to get past it.
  const touch = matchMedia('(pointer: coarse)')
  let glide: ReturnType<typeof animate> | null = null
  let way = 1
  let waiting: ReturnType<typeof setTimeout> | undefined
  let steered = false

  function finish() {
    const p = pages.find((p) => p.index && p.open > 0.002 && p.open < 0.998)
    if (!p || touch.matches) return
    const on = way > 0 ? p.open > NUDGE : p.open > 1 - NUDGE
    const at = { y: scrollY }, to = on ? p.from + p.run : p.from
    glide = animate(at, {
      y: to, ease: 'inOut(2)', duration: 380 + 360 * Math.min(1, Math.abs(to - at.y) / p.run),
      onUpdate: () => scrollTo({ top: at.y, behavior: 'instant' }),
      onComplete: () => (glide = null),
    })
  }
  function release() {
    glide?.pause()
    glide = null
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

  /** Goes straight to a page, however many lie between: its cut plays over what is on the screen, and then the page is there. */
  let over: { layer: HTMLElement; run: ReturnType<typeof animate> } | null = null
  function jump(index: number, focus = false, inside: Element | null = null) {
    const to = pages[index]
    over?.run.pause()
    over?.layer.remove()
    over = null
    release()
    if (index === current) {
      // Not far: the page itself moves.
      const at = { y: scrollY }, end = rest(to, inside)
      glide = animate(at, {
        y: end, ease: 'inOut(2.4)', duration: Math.min(900, 380 + Math.abs(end - at.y) * 0.35),
        onUpdate: () => scrollTo({ top: at.y, behavior: 'instant' }), onComplete: () => (glide = null),
      })
      return
    }
    // It has the classes of the page, and with them its colours and its picture.
    const layer = document.createElement('div'), ground = to.el.querySelector<HTMLElement>('.ground')!
    layer.className = `${to.el.className.replace(/\bis-\w+/g, '')} cut over`
    layer.style.cssText = to.el.style.cssText
    document.body.append(layer)
    const cut = (cuts[to.el.dataset.cut!] ?? cuts.out)(layer, ground), at = { t: 0 }
    // A page may be longer than the screen. Its picture is cut off at the bottom then, and not pressed together.
    for (const el of layer.querySelectorAll<HTMLElement>('.ground')) Object.assign(el.style, { height: `${ground.offsetHeight}px`, bottom: 'auto' })
    over = {
      layer,
      run: animate(at, {
        t: 1, ease: 'inOut(1.4)', duration: 640,
        onUpdate: () => (cut.progress = at.t),
        onComplete: () => {
          scrollTo({ top: rest(to, inside), behavior: 'instant' })
          settle(false)
          if (focus) to.stop.focus({ preventScroll: true })
          layer.remove()
          over = null
        },
      }),
    }
  }

  if (!paged) {
    // A plain page: no pinning and no cuts. Only the menu and the drawings follow the scroll.
    mark()
    const fit = new ResizeObserver(mark)
    for (const p of pages) fit.observe(p.el.querySelector('.body')!)
    for (const p of pages) p.el.classList.add('is-in', 'is-open')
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
      move?.(pages)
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
    // On a phone the height changes whenever the address bar hides. Only a real change of size moves the page.
    if (innerWidth !== width || Math.abs(innerHeight - height) > 160) scrollTo({ top: keep.from + (keep.index ? keep.run : 0) + ahead, behavior: 'instant' })
    width = innerWidth
    height = innerHeight
    settle()
  }
  const watch = new ResizeObserver(refit)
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
