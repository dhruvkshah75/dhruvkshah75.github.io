// How one page gives way to the next: it is put up in columns, one after the other, each with a cap in the third colour.
// From page to page only the side that they start from changes.
//
// A cut fills a layer with the new page's colours as its `progress` goes from 0 to 1. pages.ts sets that from the
// scroll, or plays it when somebody goes straight to a page. The colours come from the page's own CSS: --bg fills
// it, --edge runs ahead of it, and --cut-left and --cut-right are for a page whose two halves differ.
import { createTimeline, cubicBezier } from 'animejs'

export type Cut = (layer: HTMLElement) => { progress: number }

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

/**
 * The edges of the columns, in shares of the width. The fifth edge is where a split page of The Builder is divided
 * (1.32fr to 1fr in its style.css), so the page is put up in the colours of both of its halves at once.
 */
const SPLIT = 1.32 / 2.32
const EDGES = [0, 1, 2, 3, 4, 5].map((i) => (i / 5) * SPLIT).concat([1, 2, 3, 4].map((i) => SPLIT + (i / 4) * (1 - SPLIT)))
const COLUMNS = EDGES.length - 1

export const build = sides((order) => (layer) => {
  const line = createTimeline({ autoplay: false, defaults: { ease: cubicBezier(0.6, 0, 0.3, 1) } })
  const column = (i: number, background: string, zIndex: string) => {
    const el = document.createElement('i')
    // Neighbours overlap by a pixel, so no gap can show between them.
    const box = { left: `${EDGES[i] * 100}%`, width: `calc(${(EDGES[i + 1] - EDGES[i]) * 100}% + 1px)`, top: '0', height: '100%' }
    Object.assign(el.style, { position: 'absolute', display: 'block', willChange: 'transform', background, zIndex }, box)
    layer.append(el)
    return el
  }
  for (let i = 0; i < COLUMNS; i++) {
    const at = order(i / (COLUMNS - 1)) * 400
    line.add(column(i, 'var(--edge)', '0'), { translateY: ['101%', '-9%'], duration: 600 }, at)
      .add(column(i, EDGES[i] < SPLIT - 0.01 ? 'var(--cut-left, var(--bg))' : 'var(--cut-right, var(--bg))', '1'), { translateY: ['110%', '0%'], duration: 640 }, at + 20)
  }
  return line
})
