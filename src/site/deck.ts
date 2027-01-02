// Turns the pages. A wheel, a trackpad, a key or a finger turns one page, and the way to it then runs by itself until it
// is there: one cannot stop halfway. A page that is longer than the window scrolls as usual first. The footer lies below the
// last page, and the same gesture glides there and back.
import { animate, cubicBezier } from 'animejs'
import { createGestures } from '../shared/gesture.ts'

/** The way from one page to another. */
export interface Trip {
  seconds: number
  /** When the words of the next page come in, from 0 to 1. */
  swap: number
  /** Draws how it looks at a time between 0 and 1. */
  draw(t: number): void
}
interface Options {
  /** Gives the way, or nothing if the pages should simply change. */
  travel(from: number, to: number): Trip | null
  /** One is there, and everything stands still. */
  rest(index: number): void
  /** Called when the words of a page are about to be seen. */
  show?(index: number): void
  /** Whether the page glides to the footer. Otherwise it scrolls there as usual. */
  glides?(): boolean
  /** False as long as it is not clear yet whether there is a way. Whoever wants to go on waits for it. */
  ready?(): boolean
}

/** So many pixels make a swipe, and so much of the wheel makes a turn. Less than that is a touch in passing. */
const SWIPE = 34, WHEEL = 9
/** From then on the next gesture is remembered while one is still on the way. */
const LATE = 0.5
/** How long it takes to glide to the footer, in milliseconds, and how. */
const GLIDE = 1100, swing = cubicBezier(0.45, 0, 0.2, 1)

export function createDeck({ travel, rest, show, glides = () => false, ready = () => true }: Options) {
  const root = document.documentElement, pages = [...document.querySelectorAll<HTMLElement>('.page')], ids = pages.map((p) => p.id)
  let current = -1, queued = -1, waiting: (() => void) | null = null
  let trip: { run: ReturnType<typeof animate>; to: number; t: number; land(): void } | null = null

  function address(index: number, add: boolean) {
    const url = index ? `#${ids[index]}` : location.pathname + location.search
    if (location.hash.slice(1) === (index ? ids[index] : '')) return
    try {
      if (add) history.pushState(null, '', url)
      else history.replaceState(null, '', url)
    } catch {
      // A frame may forbid it. Nothing depends on it.
    }
  }

  const top = document.querySelector<HTMLElement>('.top')!
  /** The menu is at the top of every page, so it scrolls away with a long one. It comes back when one goes on. */
  function follow(y: number) {
    top.classList.toggle('back', !!trip || y <= 0)
    top.style.translate = y > 0 ? `0 ${-y}px` : ''
  }
  for (const p of pages) p.addEventListener('scroll', () => { if (!trip && p === pages[current]) follow(p.scrollTop) }, { passive: true })

  /** Says everywhere which page one is on. */
  function mark(index: number) {
    root.dataset.page = ids[index]
    const at = [ids[index], pages[index].dataset.group]
    for (const a of document.querySelectorAll<HTMLAnchorElement>('.top nav a, .scale a')) {
      if (at.includes(a.hash.slice(1))) a.setAttribute('aria-current', 'true')
      else a.removeAttribute('aria-current')
    }
    document.querySelector('.scale')!.classList.toggle('on', pages[index].classList.contains('project'))
  }

  function words(index: number) {
    show?.(index)
    pages.forEach((p, i) => {
      p.classList.toggle('on', i === index)
      p.classList.remove('off')
    })
  }

  function go(to: number, { push = false, focus = false } = {}) {
    if (to < 0 || to >= pages.length) return
    if (current >= 0 && !ready()) {
      waiting = () => go(to, { push, focus })
      return
    }
    if (trip) {
      // Whoever goes on before one is there means the page after that.
      if (push || trip.t > LATE) queued = to
      return
    }
    if (to === current) return
    stop()
    const from = current, way = from < 0 ? null : travel(from, to)
    current = to
    mark(to)
    address(to, push)
    let landed = false, turned = false
    const turn = () => {
      if (turned) return
      turned = true
      pages[to].scrollTop = 0
      words(to)
    }
    const land = () => {
      if (landed) return
      landed = true
      trip?.run.pause()
      trip = null
      turn()
      follow(0)
      rest(to)
      if (focus) pages[to].focus({ preventScroll: true })
      const next = queued
      queued = -1
      if (next >= 0 && next !== to) go(next, { push, focus })
    }
    if (!way) return land()
    pages[from].classList.add('off')
    const state = { t: 0 }
    way.draw(0)
    top.classList.add('back')
    top.style.translate = ''
    trip = {
      to, t: 0, land,
      run: animate(state, {
        t: 1, duration: way.seconds * 1000, ease: 'linear',
        onUpdate: () => {
          if (!trip) return
          trip.t = state.t
          way.draw(state.t)
          if (state.t >= way.swap) turn()
        },
        onComplete: land,
      }),
    }
  }

  /** How far the current page can still be scrolled in a direction. */
  const room = (by: number) => { const p = pages[current]; return by > 0 ? p.scrollHeight - p.clientHeight - p.scrollTop : p.scrollTop }
  /** The page that comes next, also while one is still on the way. */
  const beside = (by: 1 | -1) => (trip ? trip.to : current) + by

  const foot = pages.at(-1)!.querySelector('footer')
  let slide: { to: number } | null = null
  const stop = () => { slide = null }
  /** Where a gesture glides to: down to the footer, or from its top back to the words above it. Nothing if one is not there. */
  function shore(by: 1 | -1) {
    const p = pages[current]
    if (trip || !foot || !p?.contains(foot) || !glides()) return null
    const y = p.scrollTop, high = Math.max(0, foot.offsetTop - p.clientHeight), low = Math.min(foot.offsetTop, p.scrollHeight - p.clientHeight)
    if (by > 0) return y >= high - 1 && y < low - 1 ? low : null
    return y > high + 1 && y <= low + 1 ? high : null
  }
  function glide(to: number) {
    if (slide?.to === to) return
    stop()
    const p = pages[current], mine = slide = { to }
    // The first two pixels already bring the footer's drawing. That takes a moment, so the way begins only after it.
    if (to > p.scrollTop) p.scrollTop += 2
    requestAnimationFrame(() => requestAnimationFrame((begun) => {
      const from = p.scrollTop
      let last = begun, gone = 0
      const step = (now: number) => {
        if (slide !== mine) return
        // After a picture that took long it goes on from where it was, and does not jump ahead.
        gone = Math.min(1, gone + Math.min(34, now - last) / GLIDE)
        last = now
        p.scrollTop = from + (to - from) * swing(gone)
        if (gone < 1) requestAnimationFrame(step)
        else slide = null
      }
      step(begun)
    }))
  }
  /** One gesture further: to the footer and back, or to the page beside this one. */
  function onward(by: 1 | -1) {
    const to = shore(by)
    if (to === null) go(beside(by))
    else glide(to)
  }

  const begins = createGestures()
  let spent = false, pull = 0
  addEventListener('wheel', (e) => {
    if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
    const d = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1), by = d > 0 ? 1 : -1
    if (!d) return
    if (begins(e.timeStamp, Math.abs(d))) {
      spent = false
      pull = 0
    }
    if (!trip && shore(by) === null && room(by) > 1) {
      // The browser scrolls. What is left of this gesture at the end does not turn the page as well.
      spent = true
      return
    }
    e.preventDefault()
    if (spent || (pull += Math.abs(d)) < WHEEL) return
    spent = true
    onward(by)
  }, { passive: false })

  let finger: { x: number; y: number; own?: boolean; done?: boolean } | null = null
  addEventListener('touchstart', (e) => { finger = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null }, { passive: true })
  addEventListener('touchmove', (e) => {
    if (!finger || e.touches.length > 1) return
    const dy = finger.y - e.touches[0].clientY, dx = finger.x - e.touches[0].clientX, by = dy > 0 ? 1 : -1
    // What a movement means is decided once, when it begins.
    finger.own ??= Math.abs(dy) >= Math.abs(dx) && (!!trip || shore(by) !== null || room(by) <= 1)
    if (!finger.own) return
    if (e.cancelable) e.preventDefault()
    if (finger.done || Math.abs(dy) < SWIPE) return
    finger.done = true
    onward(by)
  }, { passive: false })

  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
    const on = e.target as Element
    if (e.key === ' ' && on.closest('a, button')) return
    if (e.key === 'Home') return void (e.preventDefault(), go(0))
    if (e.key === 'End') return void (e.preventDefault(), go(pages.length - 1))
    const sideways = e.key === 'ArrowRight' || e.key === 'ArrowLeft'
    const by = ({ PageDown: 1, ArrowDown: 1, ArrowRight: 1, ' ': e.shiftKey ? -1 : 1, PageUp: -1, ArrowUp: -1, ArrowLeft: -1 } as Record<string, 1 | -1>)[e.key]
    if (!by || e.repeat && trip) return
    e.preventDefault()
    if (!trip && !sideways && shore(by) === null && room(by) > 1) return pages[current].scrollBy({ top: by * (e.key.startsWith('Arrow') ? 90 : innerHeight * 0.85), behavior: 'smooth' })
    if (sideways) go(beside(by))
    else onward(by)
  })

  const find = (hash: string) => ids.indexOf(decodeURIComponent(hash.slice(1)))
  addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]')
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return
    const to = find(a.hash)
    if (to < 0) return
    e.preventDefault()
    if (to === current && !trip) {
      stop()
      pages[to].scrollTo({ top: 0, behavior: 'smooth' })
    }
    // Only somebody who uses the keys needs to be told where the new page starts.
    else go(to, { push: true, focus: e.detail === 0 })
  })
  addEventListener('popstate', () => go(Math.max(0, find(location.hash))))
  // Going on with the tab key leads to the next page when the words of one are through.
  addEventListener('focusin', (e) => {
    const to = pages.findIndex((p) => p.contains(e.target as Node))
    if (to < 0 || to === (trip ? trip.to : current)) return
    if (trip) queued = to
    else go(to)
  })

  return {
    pages, ids, go,
    get current() { return current },
    get moving() { return !!trip },
    /** Ends a way at once, for example because the window has a new size. */
    land() { stop(); trip?.land() },
    start() { go(Math.max(0, find(location.hash))) },
    /** It is clear now. */
    awake() { const next = waiting; waiting = null; next?.() },
  }
}
