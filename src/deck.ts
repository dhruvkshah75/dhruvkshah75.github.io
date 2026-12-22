// Turns a stack of full-screen sections into pages you move between with the wheel,
// a swipe, the keyboard or any #link. A page's text is only shown once travel() has settled.

export const reduced = matchMedia('(prefers-reduced-motion: reduce)')

/**
 * The scenes' own clock. For people who ask for less motion it stands still, except for a few
 * seconds after wake(), which is for things they set off themselves.
 */
export const clock = {
  time: 0,
  awake: 0,
  wake() {
    clock.awake = 5
  },
  /** `flow` is how fast time passes for what moves by itself: 0 while a page rests. */
  tick(dt: number, flow = 1) {
    if (reduced.matches && (clock.awake -= dt) < 0) dt = 0
    clock.time += dt * flow
    return dt
  },
  /** Plays `step` ahead without showing it, so a scene that will stand still does so mid-action. */
  skip(step: (time: number, dt: number) => void) {
    for (let i = 0; i < 80; i++) step((clock.time += 0.04), 0.04)
  },
}

/**
 * Watches the time between pictures, which are meant to come `due` seconds apart. It asks for fewer when most of them come
 * late, and for more again once all has gone well for a while; after each relapse it waits longer before it tries. A gap
 * of a quarter of a second is a covered window, not a slow machine, so it only starts the count again.
 */
export function pace(ease: (less: boolean) => void) {
  let frames = 0, late = 0, good = 0, wait = 6, tried = false
  return (gap: number, due: number) => {
    if (gap > 0.25) return void (frames = late = 0)
    good += gap
    if (gap > due * 1.35) late++
    if (++frames < 40) return
    if (late > 24) {
      ease(true)
      if (tried) wait = Math.min(wait * 2, 300)
      tried = false
      good = 0
    } else if (good > wait) {
      ease(false)
      tried = true
      good = 0
    }
    frames = late = 0
  }
}

/** How many refreshes of a screen one picture stays up, if it should last about `every` ms. `beat` is the time from one refresh to the next. */
export const refreshes = (every: number, beat: number) => Math.max(1, Math.ceil(every / beat - 0.22))

/** How much wheel movement, in pixels, amounts to one deliberate push. */
const PUSH = 150
/** One wheel event never counts for more than this, so a single notch is a nudge and not a page. */
const NOTCH = 80

/**
 * Adds up wheel movement until it is clearly meant. A small nudge fades away again, and one push turns
 * one page however long it runs on: it counts afresh only after the wheel has come to rest.
 */
export function pusher() {
  let sum = 0
  let last = -1e9
  let spent = false
  return {
    /** Returns the direction to turn, or 0. `locked` is while a page is on its way. */
    add(delta: number, time: number, locked: boolean) {
      const gap = time - last
      last = time
      if (gap > 220) spent = false
      if (locked) spent = true
      if (spent) return (sum = 0)
      sum = sum * delta < 0 ? 0 : sum * Math.exp(-gap / 800)
      sum += Math.max(-NOTCH, Math.min(NOTCH, delta))
      if (Math.abs(sum) < PUSH) return 0
      const dir = Math.sign(sum)
      sum = 0
      spent = true
      return dir
    },
    /** How far along the current push is, -1 to 1. */
    at: (time: number) => (sum * Math.exp(-Math.max(0, time - last - 90) / 260)) / PUSH,
  }
}

interface DeckOptions {
  pages: HTMLElement[]
  /** Plays the scene change. Resolves when it has come to rest. */
  travel(to: number, from: number, instant: boolean): Promise<unknown>
  shown?(page: HTMLElement, index: number): void
}

export function createDeck({ pages, travel, shown }: DeckOptions) {
  const links = [...document.querySelectorAll('a[href^="#"]')]
  let index = -1
  let busy = false
  /** After a page has opened, scrolling waits this long, so nobody runs past it. */
  const REST = 700
  let restUntil = 0
  let queued: number | null = null

  async function go(to: number, focus = false) {
    if (to < 0 || to >= pages.length || to === index) return
    if (busy) {
      // Only a link gets here while a move is playing: it is honoured once this one has landed.
      queued = to
      return
    }
    busy = true
    const from = index
    index = to
    const page = pages[to]
    pages[from]?.classList.remove('is-on')
    document.documentElement.dataset.page = page.id
    history.replaceState(null, '', `#${page.id}`)
    for (const a of links) {
      const to = a.getAttribute('href')
      const here = to === `#${page.id}` || (to === `#${page.dataset.group}` && !a.closest('.index'))
      if (here) a.setAttribute('aria-current', 'page')
      else a.removeAttribute('aria-current')
    }
    await travel(to, from, reduced.matches)
    for (const p of pages) p.inert = p !== page
    page.scrollTop = 0
    page.classList.add('is-on')
    if (focus) page.focus({ preventScroll: true })
    busy = false
    restUntil = performance.now() + REST
    shown?.(page, to)
    if (queued !== null) {
      const next = queued
      queued = null
      go(next)
    }
  }

  const locked = () => busy || performance.now() < restUntil
  /** One page on or back. Ignored while a page is still opening, so pages cannot be skipped. */
  const step = (dir: number) => locked() || go(Math.min(Math.max(index + dir, 0), pages.length - 1))
  const canScroll = (dir: number) => {
    const p = pages[index]
    return dir > 0 ? p.scrollTop + p.clientHeight < p.scrollHeight - 2 : p.scrollTop > 2
  }

  const push = pusher()
  /** How far a finger has pulled, -1 to 1. */
  let drag = 0
  addEventListener('wheel', (e) => {
    if (e.ctrlKey) return // pinch zoom
    const dir = Math.sign(e.deltaY)
    if (!dir || (!busy && canScroll(dir))) return
    e.preventDefault()
    const turn = push.add(e.deltaMode ? e.deltaY * 40 : e.deltaY, performance.now(), locked())
    if (turn) step(turn)
  }, { passive: false })

  let touch: { x: number; y: number; free: [boolean, boolean] } | null = null
  const pull = (e: TouchEvent) => {
    const dx = e.changedTouches[0].clientX - touch!.x
    const dy = e.changedTouches[0].clientY - touch!.y
    return Math.abs(dy) > Math.abs(dx) * 1.2 && touch!.free[dy < 0 ? 1 : 0] ? -dy / 70 : 0
  }
  addEventListener('touchstart', (e) => {
    const t = e.touches[0]
    touch = e.touches.length > 1 || locked() ? null : { x: t.clientX, y: t.clientY, free: [!canScroll(-1), !canScroll(1)] }
  }, { passive: true })
  addEventListener('touchmove', (e) => {
    if (touch) drag = Math.max(-1, Math.min(1, pull(e)))
  }, { passive: true })
  const release = (e: TouchEvent) => {
    if (touch && e.type === 'touchend' && Math.abs(pull(e)) >= 1) step(Math.sign(pull(e)))
    touch = null
    drag = 0
  }
  addEventListener('touchend', release)
  addEventListener('touchcancel', release)

  addEventListener('keydown', (e) => {
    const on = (e.target instanceof Element ? e.target : document.body) as HTMLElement
    if (e.altKey || e.ctrlKey || e.metaKey || on.closest('input, textarea, select, [contenteditable]')) return
    if (e.key === ' ' && on.closest('a, button')) return
    const dir = { ArrowDown: 1, PageDown: 1, ' ': e.shiftKey ? -1 : 1, ArrowUp: -1, PageUp: -1 }[e.key]
    if (dir) {
      if (canScroll(dir)) return
      if (!e.repeat) step(dir)
    } else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(pages.length - 1)
    else return
    e.preventDefault()
  })

  const find = (hash: string) => pages.findIndex((p) => `#${p.id}` === hash)
  addEventListener('click', (e) => {
    const a = (e.target as Element).closest('a[href^="#"]')
    const to = a ? find(a.getAttribute('href')!) : -1
    if (to < 0) return
    e.preventDefault()
    go(to, true)
  })
  addEventListener('hashchange', () => go(find(location.hash)))

  for (const p of pages) p.tabIndex = -1
  document.documentElement.classList.add('deck')
  return {
    go, step,
    start: () => go(Math.max(find(location.hash), 0)),
    get index() { return index },
    get busy() { return busy },
    /** How far a scroll or swipe has got toward turning the page, -1 to 1. */
    get pull() { return locked() ? 0 : drag || push.at(performance.now()) },
  }
}
