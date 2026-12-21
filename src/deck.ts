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
  tick(dt: number) {
    if (reduced.matches && (clock.awake -= dt) < 0) dt = 0
    clock.time += dt
    return dt
  },
  /** Plays `step` ahead without showing it, so a scene that will stand still does so mid-action. */
  skip(step: (time: number, dt: number) => void) {
    for (let i = 0; i < 80; i++) step((clock.time += 0.04), 0.04)
  },
}

/**
 * Watches the time between frames and calls `lighten` when a machine cannot keep up. A gap of a
 * quarter of a second is a covered window, not a slow machine, so it only starts the count again.
 */
export function pace(lighten: () => void) {
  let frames = 0
  let total = 0
  return (gap: number) => {
    if (gap > 0.25) frames = total = 0
    else if ((total += gap) && ++frames === 50) {
      if (total / frames > 1 / 50) lighten()
      frames = total = 0
    }
  }
}

interface DeckOptions {
  pages: HTMLElement[]
  /** Plays the scene change. Resolves when it has come to rest. */
  travel(to: number, from: number, instant: boolean): Promise<unknown>
  /** Someone asked for the next page while the last move is still playing. */
  hurry?(): void
  shown?(page: HTMLElement, index: number): void
}

export function createDeck({ pages, travel, hurry, shown }: DeckOptions) {
  const links = [...document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')]
  let index = -1
  let busy = false
  let queued: number | null = null

  async function go(to: number, focus = false) {
    if (to < 0 || to >= pages.length || to === index) return
    if (busy) {
      queued = to
      hurry?.()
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
      const here = a.hash === `#${page.id}` || a.hash === `#${page.dataset.group}`
      if (here) a.setAttribute('aria-current', 'page')
      else a.removeAttribute('aria-current')
    }
    await travel(to, from, reduced.matches)
    for (const p of pages) p.inert = p !== page
    page.scrollTop = 0
    page.classList.add('is-on')
    if (focus) page.focus({ preventScroll: true })
    busy = false
    shown?.(page, to)
    if (queued !== null) {
      const next = queued
      queued = null
      go(next)
    }
  }

  // While busy, a second push asks for the page after the one we are heading to.
  const step = (dir: number) => go(Math.min(Math.max(index + dir, 0), pages.length - 1))
  const canScroll = (dir: number) => {
    const p = pages[index]
    return dir > 0 ? p.scrollTop + p.clientHeight < p.scrollHeight - 2 : p.scrollTop > 2
  }

  let lastTime = 0
  let lastSize = 0
  let fading = false
  addEventListener('wheel', (e) => {
    if (e.ctrlKey) return // pinch zoom
    const dir = Math.sign(e.deltaY)
    if (!dir || canScroll(dir)) return
    e.preventDefault()
    // One flick of a trackpad is a swell and then a long fading tail. It turns one page: the next
    // turn needs a pause first, or a new swell after the last one has begun to fade.
    const size = Math.abs(e.deltaY)
    const paused = e.timeStamp - lastTime > (busy ? 240 : 160)
    const again = fading && size > lastSize * 1.6 + 12
    fading = !paused && !again && (fading || size < lastSize)
    lastTime = e.timeStamp
    lastSize = size
    if (paused || again) step(dir)
  }, { passive: false })

  let touch: { x: number; y: number; free: [boolean, boolean] } | null = null
  addEventListener('touchstart', (e) => {
    const t = e.touches[0]
    const own = (e.target as Element).closest('[data-drag]')
    touch = e.touches.length > 1 || own ? null : { x: t.clientX, y: t.clientY, free: [!canScroll(-1), !canScroll(1)] }
  }, { passive: true })
  addEventListener('touchend', (e) => {
    if (!touch) return
    const dx = e.changedTouches[0].clientX - touch.x
    const dy = e.changedTouches[0].clientY - touch.y
    if (Math.abs(dy) > 44 && Math.abs(dy) > Math.abs(dx) * 1.2 && touch.free[dy < 0 ? 1 : 0]) step(dy < 0 ? 1 : -1)
    touch = null
  })

  addEventListener('keydown', (e) => {
    const on = (e.target instanceof Element ? e.target : document.body) as HTMLElement
    if (e.altKey || e.ctrlKey || e.metaKey || on.closest('input, textarea, select, [contenteditable]')) return
    if (e.key === ' ' && on.closest('a, button')) return
    const dir = { ArrowDown: 1, PageDown: 1, ' ': e.shiftKey ? -1 : 1, ArrowUp: -1, PageUp: -1 }[e.key]
    if (dir) {
      if (canScroll(dir)) return
      step(dir)
    } else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(pages.length - 1)
    else return
    e.preventDefault()
  })

  const find = (hash: string) => pages.findIndex((p) => `#${p.id}` === hash)
  addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]')
    const to = a ? find(a.hash) : -1
    if (to < 0) return
    e.preventDefault()
    go(to, true)
  })
  addEventListener('hashchange', () => go(find(location.hash)))

  for (const p of pages) p.tabIndex = -1
  document.documentElement.classList.add('deck')
  return { go, step, start: () => go(Math.max(find(location.hash), 0)), get index() { return index } }
}
