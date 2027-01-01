// How one page gives way to the next: it is put up in columns, one after the other, each with a cap in the third colour.
// From page to page only the side that they start from changes.
//
// A cut fills a layer with the new page's colours as its `progress` goes from 0 to 1. pages.ts sets that from the
// scroll, or plays it when somebody goes straight to a page. The colours come from the page's own CSS: --bg fills it,
// --edge runs ahead of it.
import { createTimeline, cubicBezier } from 'animejs'

/** `ground` is the picture behind the page, which the columns put up piece by piece. */
export type Cut = (layer: HTMLElement, ground: HTMLElement) => { progress: number }

/** When each place from left to right starts, from 0 for the first to 1 for the last. `x` goes from 0 to 1. */
const ORDER = {
  right: (x: number) => x,
  left: (x: number) => 1 - x,
  out: (x: number) => Math.abs(x - 0.5) * 2,
  in: (x: number) => 1 - Math.abs(x - 0.5) * 2,
}
type Order = (x: number) => number
/** The same cut from each side: to the right, to the left, out from the middle, in from the sides. */
const sides = (cut: (order: Order) => Cut) => ({ right: cut(ORDER.right), left: cut(ORDER.left), out: cut(ORDER.out), in: cut(ORDER.in) })

const COLUMNS = 9

export const build = sides((order) => (layer, ground) => {
  const line = createTimeline({ autoplay: false, defaults: { ease: cubicBezier(0.6, 0, 0.3, 1) } })
  for (let i = 0; i < COLUMNS; i++) {
    const at = order(i / (COLUMNS - 1)) * 400
    const [cap, column] = ['cap', 'column'].map((name) => {
      const el = document.createElement('i')
      el.className = name
      // Neighbours overlap by a pixel, so no gap can show between them.
      Object.assign(el.style, { left: `${(i / COLUMNS) * 100}%`, width: `calc(${100 / COLUMNS}% + 1px)` })
      return layer.appendChild(el)
    })
    // Each column carries its own strip of the picture.
    const strip = ground.cloneNode(true) as HTMLElement
    strip.querySelector('.lights')?.remove()
    Object.assign(strip.style, { left: `calc(${-i} * (100% - 1px))`, width: `calc(${COLUMNS} * (100% - 1px))`, right: 'auto' })
    column.append(strip)
    line.add(cap, { translateY: ['101%', '-9%'], duration: 600 }, at).add(column, { translateY: ['110%', '0%'], duration: 640 }, at + 20)
  }
  return line
})
