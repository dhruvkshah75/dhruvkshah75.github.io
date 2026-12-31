// How one page gives way to the next. Each site has one way of doing it and keeps to it: The Builder puts the next
// page up in columns, and The Robot switches it on pixel by pixel, in the same steps. From page to page only the
// side that it starts from changes.
//
// A cut fills a layer with the new page's colours as its `progress` goes from 0 to 1. pages.ts sets that from the
// scroll, or plays it when somebody goes straight to a page. The colours come from the page's own CSS: --bg fills
// it, --edge and --soft run ahead of it.
import { createTimeline, cubicBezier } from 'animejs'
import { seeded } from './random.ts'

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
 * The columns of The Builder: their edges, in shares of the width. The fifth edge is where a split page is divided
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

/** How many pixels fit along the longer side of the screen, and in how many steps they come on. */
const PIXELS = 24, STEPS = 24

/**
 * The pixels of The Robot. The picture really is that small: one dot for each pixel, which the browser then blows up.
 * That costs next to nothing, however large the screen is.
 */
export const pixels = sides((order) => (layer) => {
  const canvas = layer.appendChild(document.createElement('canvas')), g = canvas.getContext('2d')!
  canvas.style.cssText = 'position:absolute;left:0;top:0;image-rendering:pixelated'
  let wide = 0, high = 0, cols = 0, rows = 0, now = 0
  /** When each pixel comes on, from 0 to 1, and which colour it has just before that. */
  let start: number[] = [], spark: boolean[] = [], colours: string[] = []
  function fit() {
    wide = layer.clientWidth
    high = layer.clientHeight
    const size = Math.max(1, Math.ceil(Math.max(wide, high) / PIXELS)), random = seeded(17)
    canvas.width = cols = Math.ceil(wide / size)
    canvas.height = rows = Math.ceil(high / size)
    canvas.style.width = `${cols * size}px`
    canvas.style.height = `${rows * size}px`
    start = Array.from({ length: cols * rows }, (_, i) => 0.42 * order((i % cols) / Math.max(1, cols - 1)) + 0.34 * (1 - Math.floor(i / cols) / Math.max(1, rows - 1)) + 0.24 * random())
    spark = start.map(() => random() < 0.55)
    const look = getComputedStyle(layer)
    colours = ['--bg', '--edge', '--soft'].map((name) => look.getPropertyValue(name))
  }
  return {
    get progress() { return now },
    set progress(at) {
      // It goes on in steps, so there is only something to draw at every other picture or so.
      const to = Math.ceil(at * STEPS) / STEPS, same = layer.clientWidth === wide && layer.clientHeight === high
      if (to === now && same) return
      now = to
      if (!same) fit()
      g.clearRect(0, 0, cols, rows)
      if (to <= 0) return
      const [bg, edge, soft] = colours, lead = 0.13
      start.forEach((at, i) => {
        const age = to - at * (1 - lead)
        if (age <= 0) return
        g.fillStyle = age >= lead || to >= 1 ? bg : spark[i] ? soft : edge
        g.fillRect(i % cols, Math.floor(i / cols), 1, 1)
      })
    },
  }
})
