// Stacks the sections of the site so that each one changes into the next in place.
//
// It is a page that scrolls: touch, scrollbar, #links and "find in page" work as usual. Each section is held still with
// position: sticky (see pages.css) while it changes into the next one, and the change is moved to match the scroll
// position. A wheel, a trackpad or a key turns one page at a time, at the speed that suits the change: to go on
// scrolling makes it faster, and to scroll back turns it around. When nothing scrolls, nothing here runs.
import { animate, cubicBezier } from 'animejs'
import { createGestures } from './gesture.ts'
import { NEAR, share } from './share.ts'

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
  draw(name: string, from: Page, to: Page, t: number, left?: number, right?: number): void
  rest(): void
  prepare(name: string, from: Page, to: Page): Promise<void>
  forget(): void
  readonly lost: boolean
}

interface Options {
  /** Without it, or when it breaks down, each page is uncovered from below. */
  stage: Stage | null
  /** How long each change takes when it runs by itself, when the next page takes over, and from when on the ground is bare. */
  plans: Record<string, { seconds: number; swap?: number; bare?: number }>
  /** Called whenever what can be seen of the pages changes. `still` is true while no change is going on. */
  move?(pages: readonly Page[], still: boolean): void
  /** Called when one is on another page. */
  arrive?(page: Page): void
}

/** A page that has come less than this was only nudged, and goes back again. */
const NUDGE = 0.03
/** Without the stage, how long it takes. */
const PLAIN = 0.7
/** Sets off at once and comes in softly, and is even between: every change has its own rhythm. */
const glideEase = cubicBezier(0.28, 0.22, 0.6, 0.96)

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
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = look.getPropertyValue('--cap')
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

  /** Draws a change. Where the ground is bare the menu has to be dark, and it has no bar behind it. */
  function draw(name: string, from: Page, to: Page, t: number, left?: number, right?: number) {
    stage!.draw(name, from, to, t, left, right)
    root.classList.toggle('is-bare', t > (plans[name].bare ?? 1) && t < 0.8)
    root.classList.remove('is-deep')
  }
  function clear() {
    stage?.rest()
    root.classList.remove('is-bare')
  }

  /** Puts every page where the given scroll position says. */
  function place(at: number) {
    for (const p of pages) if (p.index) p.open = share(at - p.from, p.run)
    for (const p of pages) p.covered = pages[p.index + 1]?.open ?? 0
    const half = pages.find((p) => p.index && p.open > 0 && p.open < 1), onStage = drawn()
    if (!far) {
      if (half && onStage) draw(half.change, pages[half.index - 1], half, half.open)
      else clear()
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
    for (const p of pages) if (p.open >= swap(p)) on = p.index
    setCurrent(on)
    const still = !half && !far
    // Scrolled inside a page that is longer than the screen
    root.classList.toggle('is-deep', still && at > pages[on].from + (on ? pages[on].run : 0) + 6)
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
      // On the first page this waits until the arm is done, which has to run smoothly.
    }, current ? 260 : Math.max(260, 5600 - performance.now()))
  }

  /** Follows the scroll position closely, which takes the steps out of a scrollbar. */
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

  const seconds = (p: Page) => (drawn() ? plans[p.change].seconds : PLAIN)
  /** The page is moving by itself: to `to`, and if somebody wants that, back to `back`. */
  let glide: { run: ReturnType<typeof animate>; to: number; back: number } | null = null
  /** Scrolls, but only if that is necessary. */
  const scroll = (y: number) => { if (Math.abs(scrollY - y) > 0.5) scrollTo({ top: y, behavior: 'instant' }) }
  /** Moves the page to a scroll position. On a touch screen it must not snap to a section on the way. */
  function slide(to: number, duration: number, done?: () => void, back = scrollY) {
    release()
    cancelAnimationFrame(frame)
    frame = 0
    const at = { y: shown }, down = to > shown
    let landed = false
    const land = () => {
      if (landed) return
      landed = true
      glide?.run.pause()
      glide = null
      root.style.scrollSnapType = ''
      scroll(to)
      settle()
      done?.()
    }
    root.style.scrollSnapType = 'none'
    glide = {
      to, back,
      run: animate(at, {
        y: to, ease: glideEase, duration: Math.max(1, duration),
        onUpdate: () => {
          shown = at.y
          // It is there. Whoever scrolls on now means the next page.
          if (Math.abs(to - shown) < NEAR) return land()
          // While a page changes, everything is held in place, so the scrollbar can wait until that is done.
          const p = pages.find((p) => p.index && shown > p.from && shown < p.from + p.run)
          scroll(p ? p.from + (down ? 0 : p.run) : shown)
          place(shown)
        },
        onComplete: land,
      }),
    }
    if (landed) glide = null
  }
  /** Stops where it is. */
  function release() {
    if (!glide) return
    glide.run.pause()
    glide = null
    root.style.scrollSnapType = ''
    scroll(shown)
  }

  // On touch screens the browser's own snapping finishes a change (pages.css). Here it is done for the scrollbar and
  // whatever else moves the page.
  const touch = matchMedia('(pointer: coarse)')
  let way = 1
  let waiting: ReturnType<typeof setTimeout> | undefined
  function finish() {
    if (glide || far || touch.matches) return
    for (const p of pages) {
      const open = p.index ? share(scrollY - p.from, p.run) : 0
      if (!open || open === 1) continue
      const on = way > 0 ? open > NUDGE : open > 1 - NUDGE
      slide(on ? p.from + p.run : p.from, seconds(p) * 1000 * Math.max(0.3, on ? 1 - open : open) ** 0.7)
    }
  }

  /** Turns to the next page or the one before. Inside a page that is longer than the screen it returns how far there is still to go. */
  function turn(by: 1 | -1) {
    const next = pages[current + 1], here = pages[current], limit = by > 0 ? (next?.from ?? scrollY) : here.index ? here.from + here.run : 0
    const left = (limit - scrollY) * by
    // A few lines that do not fit are taken along on the way.
    if (left > innerHeight * 0.08) return left
    const p = by > 0 ? next : here.index ? here : undefined
    if (p) slide(by > 0 ? p.from + p.run : p.from, seconds(p) * 1000)
    return 0
  }

  /** `spent` is a gesture that has already turned a page. Whatever is left of it does nothing more. */
  let spent = false, pull = 0
  const begins = createGestures(), long = { to: 0, frame: 0 }
  function wheel(e: WheelEvent) {
    if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
    e.preventDefault()
    const d = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1), much = Math.abs(d), by = d > 0 ? 1 : -1
    const fresh = begins(e.timeStamp, much)
    if (far || !d) return
    if (glide) {
      if (!fresh) return
      const ahead = Math.sign(glide.to - glide.back)
      if (by === ahead) glide.run.speed = 2.4
      else {
        const { to, back } = glide, p = pages.find((p) => p.index && p.open > 0 && p.open < 1)
        if (p) slide(back, seconds(p) * 1000 * Math.max(0.25, Math.abs(shown - back) / Math.abs(to - back)), undefined, to)
      }
      return
    }
    if (fresh) {
      spent = false
      pull = 0
    }
    // To brush against a trackpad is not enough.
    if (spent || (pull += much) < 8) return
    const left = turn(by)
    if (!left) return void (spent = true)
    // A page that is longer than the screen scrolls, but not into the next one.
    const end = scrollY + left * by
    long.to = (long.frame ? long.to : scrollY) + d
    if ((end - long.to) * by <= 0) {
      long.to = end
      spent = true
    }
    long.frame ||= requestAnimationFrame(function run() {
      const gap = long.to - scrollY
      scrollTo({ top: Math.abs(gap) < 1 ? long.to : scrollY + gap * 0.24, behavior: 'instant' })
      long.frame = Math.abs(gap) < 1 || glide ? 0 : requestAnimationFrame(run)
    })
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
    if (index === current) return Math.abs(goal - scrollY) < 1 ? look() : slide(goal, Math.min(900, 380 + Math.abs(goal - scrollY) * 0.35), look)
    // To a neighbour one simply scrolls.
    if (Math.abs(index - current) === 1 && !inside) return slide(goal, 1000 * seconds(index > current ? to : pages[current]), look)
    if (!drawn()) {
      scrollTo({ top: goal, behavior: 'instant' })
      settle()
      return look()
    }
    // To the start it is the way to the second page, backwards.
    const back = !index, from = back ? to : pages[current], next = back ? pages[current] : to, name = back ? pages[1].change : to.change
    // One may be in the middle of a page that is longer than the screen.
    const down = scrollY - rest(pages[current]), at = { t: 0 }
    let landed = false
    const land = () => {
      if (landed) return
      landed = true
      scrollTo({ top: goal, behavior: 'instant' })
      settle()
      look()
    }
    const play = () => (back ? draw(name, from, next, 1 - at.t, 0, down) : draw(name, from, next, at.t, down))
    far = {
      land: () => {
        far = null
        land()
      },
      run: animate(at, {
        t: 1, ease: glideEase, duration: plans[name].seconds * 1000,
        onUpdate: () => {
          play()
          if (back ? 1 - at.t < swap(pages[1]) + 0.1 : at.t >= swap(to)) land()
        },
        onComplete: () => {
          far = null
          land()
          settle()
        },
      }),
    }
    play()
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

  // The address says which page to be on. If the browser went back to an old scroll position as well, it would come last
  // and win, for example when somebody reloads before everything is there.
  try {
    history.scrollRestoration = 'manual'
  } catch {
    // A frame may forbid it.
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
    if (glide) return
    way = Math.sign(scrollY - before) || way
    before = scrollY
    clearTimeout(waiting)
    // Nothing says when a scrollbar is let go of except scrollend, or a longer rest where there is none.
    if (!('onscrollend' in window)) waiting = setTimeout(finish, 700)
    if (frame) return
    last = performance.now()
    frame = requestAnimationFrame(follow)
  }, { passive: true })
  addEventListener('scrollend', finish)
  addEventListener('wheel', wheel, { passive: false })
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || (e.target as Element).closest?.('button, input, textarea') && e.key === ' ') return
    const ends = e.key === 'Home' || (e.metaKey && e.key === 'ArrowUp') ? 0 : e.key === 'End' || (e.metaKey && e.key === 'ArrowDown') ? pages.length - 1 : -1
    if (ends >= 0) {
      e.preventDefault()
      if (!far) jump(ends)
      return
    }
    const by = { PageDown: 1, ArrowDown: 1, PageUp: -1, ArrowUp: -1, ' ': e.shiftKey ? -1 : 1 }[e.key] as 1 | -1 | undefined
    if (!by || e.metaKey) return
    if (glide || far) {
      e.preventDefault()
      if (glide && !e.repeat) glide.run.speed = 2.4
    } else if (!turn(by)) e.preventDefault()
  })
  // A finger on the page, or the mouse on the scrollbar, takes over.
  addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' || e.target === root) release() })

  let width = innerWidth, height = innerHeight
  const refit = () => {
    if (innerWidth !== width) release()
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
