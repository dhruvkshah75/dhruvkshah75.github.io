// Puts the project drawings on their pages, starts them when they can be seen and stops them when they cannot.
import type { Page } from '../shared/pages.ts'
import { drawings } from './index.ts'
import { show, type Look, type Running } from './kit.ts'

export function mountDrawings(look: (slug: string) => Look, calm: boolean) {
  const holders = new Map([...document.querySelectorAll<HTMLElement>('[data-sketch]')].map((el) => [el.closest('.page')!, el]))
  const running = new Map<Element, Promise<Running>>()
  return (pages: readonly Page[]) => {
    const seen = pages.filter((p) => p.open > 0 && p.covered < 1).map((p) => p.index)
    for (const p of pages) {
      const holder = holders.get(p.el)
      if (!holder) continue
      const slug = holder.dataset.sketch!
      // One page ahead is early enough for the first picture to be ready.
      if (!running.has(p.el) && seen.some((i) => Math.abs(i - p.index) <= 1)) {
        const { make, still } = drawings[slug]
        running.set(p.el, show(holder, make, look(slug), calm ? still : 0))
      }
      const on = p.open > 0.6 && p.covered < 0.5
      if (holder.dataset.on !== String(on)) {
        holder.dataset.on = String(on)
        running.get(p.el)?.then((drawing) => drawing.play(holder.dataset.on === 'true'))
      }
    }
  }
}
