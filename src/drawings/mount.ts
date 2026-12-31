// Puts the project drawings on their pages, starts them when they can be seen and stops them when they cannot.
import type { Page } from '../shared/pages.ts'
import { drawings } from './index.ts'
import { show, type Look, type Running } from './kit.ts'

/** `shown` tells how much of a drawing can be seen, 0 to 1, where a page has more than one. */
export function mountDrawings(look: (slug: string) => Look, calm: boolean, shown: (holder: HTMLElement) => number = () => 1) {
  const holders = [...document.querySelectorAll<HTMLElement>('[data-sketch]')].map((holder) => ({ holder, page: holder.closest('.page')! }))
  const running = new Map<HTMLElement, Promise<Running>>()
  // Whoever stops one drawing would rather have none of them move.
  let stopped = false
  const buttons = document.querySelectorAll<HTMLButtonElement>('.pause')
  const update = () => { for (const { holder } of holders) running.get(holder)?.then((drawing) => drawing.play(!stopped && holder.dataset.on === 'true')) }
  for (const button of buttons) button.addEventListener('click', () => {
    stopped = !stopped
    for (const b of buttons) b.textContent = stopped ? 'Play' : 'Pause'
    update()
  })
  return (pages: readonly Page[]) => {
    const seen = pages.filter((p) => p.open > 0 && p.covered < 1).map((p) => p.index)
    for (const { holder, page } of holders) {
      const p = pages.find((p) => p.el === page)!, slug = holder.dataset.sketch!
      if (!seen.some((i) => Math.abs(i - p.index) <= 1)) continue
      // One screen ahead is early enough for the first picture to be ready.
      if (!running.has(holder) && holder.getBoundingClientRect().top < innerHeight * 2.2) {
        const { make, still } = drawings[slug]
        running.set(holder, show(holder, make, look(slug), calm ? still : 0))
      }
      const on = p.open > 0.6 && p.covered < 0.5 && shown(holder) > 0.35
      if (holder.dataset.on !== String(on)) {
        holder.dataset.on = String(on)
        update()
      }
    }
  }
}
