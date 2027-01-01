// What happens once a page has opened. Its heading is wiped in and the mark at its end drops into place. The screen is
// scanned from top to bottom, and then four corners lock onto it, the way a robot marks what it has recognised. Coral is
// in all of this, but only for a moment or in small things.
import { createTimer, spring, waapi, type Timer, type WAAPIAnimation } from 'animejs'
import type { Page } from '../shared/pages.ts'
import type { Lights } from './lights.ts'

const SOFT = 'cubic-bezier(.2, .8, .25, 1)', EVEN = 'cubic-bezier(.6, .05, .3, 1)', SCAN = 720
const bouncy = spring({ bounce: 0.55, duration: 520 })

export function createEntrances(lights: Lights) {
  const running = new Map<Page, (WAAPIAnimation | Timer)[]>()

  function clear(p: Page) {
    for (const a of running.get(p) ?? []) a.cancel()
    running.delete(p)
  }

  function enter(p: Page, calm: boolean) {
    clear(p)
    const all = <T extends HTMLElement>(of: string) => [...p.el.querySelectorAll<T>(of)], list: (WAAPIAnimation | Timer)[] = []
    const run = (...[what, how]: Parameters<typeof waapi.animate>) => list.push(waapi.animate(what, how))
    /** A ring of lights, a moment later */
    const ring = (when: number, ...of: Parameters<Lights['ring']>) => list.push(createTimer({ duration: when, onComplete: () => lights.ring(...of) }))
    running.set(p, list)
    const ground = all('.pin > .ground')[0], from = ground.getBoundingClientRect()
    if (calm || !p.index) return
    const at = (el: Element) => { const b = el.getBoundingClientRect(); return { x: b.left - from.left, y: b.top - from.top, w: b.width, h: b.height } }
    // Measured before anything moves
    const mark = at(p.el.querySelector('.end') ?? p.el)

    // Headings are wiped in, and the rest of the text follows line by line.
    let line = 0
    for (const el of all('.copy > *')) {
      if (/^H[23]$/.test(el.tagName)) run(el, { clipPath: ['inset(0% -5% 100% -5%)', 'inset(-10% -5% -25% -5%)'], transform: ['translateY(.42em)', 'none'], duration: 620, ease: SOFT, delay: 40 })
      else run(el, { opacity: [0, 1], transform: ['translateY(20px)', 'none'], duration: 520, ease: SOFT, delay: 150 + 65 * line++ ** 0.8 })
    }
    for (const el of all('.end')) run(el, { transform: ['translateY(-2.6em) scale(.9, 1.15)', 'translateY(0) scale(1.25, .62)', 'translateY(-.5em) scale(.95, 1.08)', 'translateY(0) scale(1.12, .84)', 'translateY(-.13em) scale(1)', 'none'], opacity: [0, 1, 1, 1, 1, 1], duration: 980, ease: 'ease-in-out', delay: 480 })

    // The screen, scanned
    const plate = all('.about .plate, .project .plate')[0]
    if (plate) {
      const box = at(plate), high = Math.ceil(box.h)
      // The slab slides down behind the edge of the screen while what lies on it is moved up by as much, so it seems to
      // stand still and to be uncovered. That costs far less than a clip that changes with every picture.
      run(all('.slab'), { transform: [`translateY(-${high}px)`, 'none'], duration: SCAN, ease: EVEN, delay: 60 })
      run(all('.slab > *'), { transform: [`translateY(${high}px)`, 'none'], duration: SCAN, ease: EVEN, delay: 60 })
      run(all('.scan'), { transform: ['translateY(0px)', `translateY(${Math.round(box.h)}px)`], duration: SCAN, ease: EVEN, delay: 60 })
      run(all('.scan'), { opacity: [0, 1, 1, 1, 1, 1, 0], duration: SCAN + 90, ease: 'linear', delay: 40 })
      all('.marks i').forEach((el, i) => run(el, { opacity: [0, 1], transform: [`translate(${i % 2 ? 1.7 : -1.7}rem, ${i < 2 ? -1.7 : 1.7}rem)`, 'none'], duration: 420, ease: 'cubic-bezier(.3, 1.7, .5, 1)', delay: SCAN - 30 }))
      // Each logo lights up as the scan passes it.
      for (const el of all('.stack svg')) {
        const share = (at(el).y - box.y) / box.h
        run(el, { backgroundColor: ['var(--spark)', 'var(--spark)', 'var(--main)'], transform: ['scale(.5)', 'scale(1.12)', 'none'], duration: 620, ease: 'ease-out', delay: 60 + SCAN * (0.16 + share * 0.7) })
      }
      ring(SCAN - 40, box.x + box.w / 2, box.y + box.h / 2, 34, Math.min(box.w, box.h) * 0.42)
    }

    // The list: one row after the other, and its marks light up
    all('.names > li').forEach((el, i) => run(el, { opacity: [0, 1], transform: ['translateX(46px)', 'none'], duration: 560, ease: SOFT, delay: 90 + i * 60 }))
    all('.names .dot').forEach((el, i) => run(el, { transform: ['scale(0)', 'none'], duration: 520, ease: bouncy, delay: 330 + i * 60 }))
    if (all('.names').length) ring(260, from.width * 0.424, from.height / 2, 44)

    // The cards come from both sides.
    all('.jobs > *').forEach((el, i) => run(el, { opacity: [0, 1], transform: [`translateX(${i ? 90 : -90}px)`, 'none'], duration: 680, ease: SOFT, delay: 140 + i * 110 }))
    if (all('.jobs').length) ring(420, from.width / 2, from.height * 0.8, 40)

    for (const el of all('.foot')) run(el, { opacity: [0, 1], duration: 500, ease: 'linear', delay: 300 })
    climb(p, run, mark)
  }

  /** On the last page an idea jumps out of the question mark and up the steps. */
  function climb(p: Page, run: (...of: Parameters<typeof waapi.animate>) => void, mark: { x: number; y: number; w: number; h: number }) {
    const idea = p.el.querySelector<HTMLElement>('.pin > .ground .idea')
    if (!idea || !idea.offsetWidth) return
    const size = idea.offsetWidth, rest = { x: idea.offsetLeft + size / 2, y: idea.offsetTop + size / 2 }
    const steps = [...p.el.querySelectorAll<HTMLElement>('.pin > .ground > i')].filter((i) => i.offsetWidth > 1).map((i) => ({ x: i.offsetLeft + i.offsetWidth / 2, y: i.offsetTop - size / 2 }))
    const stops = [{ x: mark.x + mark.w / 2, y: mark.y + mark.h * 0.78 }, ...steps.slice(0, -1), rest], frames: string[] = []
    stops.slice(1).forEach((to, n) => {
      const was = stops[n], high = Math.max(0, was.y - to.y) + size * (n ? 1.1 : 1.6), top = was.y - high
      for (let k = n ? 1 : 0; k <= 12; k++) {
        // Up to the highest point and down again, as something that was thrown
        const t = k / 12, up = Math.sqrt(was.y - top), down = Math.sqrt(to.y - top), when = (up + down) * t - up
        frames.push(`translate(${was.x + (to.x - was.x) * t - rest.x}px, ${top + when * when - rest.y}px) rotate(${(n + t - stops.length + 1) * 90}deg) scale(${n ? 1 : 0.35 + 0.65 * t})`)
      }
    })
    run(idea, { transform: frames, duration: 460 * (stops.length - 1), ease: 'linear', delay: 1250 })
    run(idea, { opacity: [0, 1], duration: 60, ease: 'linear', delay: 1240 })
  }
  // It is glad when somebody is about to write.
  document.addEventListener('pointerover', (e) => {
    const button = (e.target as Element).closest?.('.contact .button')
    if (!button || button.contains(e.relatedTarget as Node)) return
    const idea = button.closest('.page')!.querySelector<HTMLElement>('.pin > .ground .idea')
    if (idea?.offsetWidth) waapi.animate(idea, { transform: ['none', 'translateY(-1.9em) rotate(90deg)', 'translateY(0) rotate(180deg)', 'translateY(-.4em) rotate(180deg)', 'translateY(0) rotate(180deg)'], duration: 720, ease: 'ease-in-out' })
  })

  return { enter, clear }
}
