// The ways one page gives way to the next. Each builds a few plain coloured shapes and returns an anime.js
// timeline that ends with the screen filled in the new page's colour. pages.ts moves the timeline with the scroll.
// Only transforms are animated, so the browser never has to paint while a page changes.
//
// The colours come from the page's own CSS: --bg fills it, --edge runs ahead of it.
import { createTimeline, cubicBezier, stagger } from 'animejs'

export type Cut = (layer: HTMLElement) => ReturnType<typeof createTimeline>

const smooth = cubicBezier(0.65, 0, 0.35, 1)
const land = cubicBezier(0.22, 0.8, 0.3, 1)

type Box = Partial<Record<'left' | 'top' | 'width' | 'height' | 'background' | 'borderRadius' | 'transformOrigin' | 'zIndex', string>>

function shape(layer: HTMLElement, style: Box) {
  const el = document.createElement('i')
  Object.assign(el.style, { position: 'absolute', display: 'block', background: 'var(--bg)', willChange: 'transform' }, style)
  layer.append(el)
  return el
}
/** Shapes that meet edge to edge overlap by a pixel, so no gap can show between them. */
const over = (share: number) => `calc(${share * 100}% + 1px)`
const timeline = () => createTimeline({ autoplay: false, defaults: { ease: smooth, duration: 600 } })
const count = (wide: number, narrow: number) => (innerWidth > innerHeight ? wide : narrow)

/** Blocks rise from the ground, column by column, each with a cap in the other colour. */
export const stack: Cut = (layer) => {
  const n = count(9, 5), order = [4, 2, 6, 1, 7, 3, 5, 0, 8].filter((i) => i < n), t = timeline()
  order.forEach((i, k) => {
    const box = { left: `${(i / n) * 100}%`, width: over(1 / n) }
    const cap = shape(layer, { ...box, top: '0', height: '100%', background: 'var(--edge)' })
    const block = shape(layer, { ...box, top: '0', height: '100%', zIndex: '1' })
    const at = (k / (n - 1)) ** 0.8 * 340
    t.add(cap, { translateY: ['101%', '-12%'], duration: 620 }, at).add(block, { translateY: ['108%', '0%'], duration: 660 }, at)
  })
  return t
}

/** One heavy slab slides in from the side, pushing two thinner ones ahead of it. */
const slab = (from: 1 | -1): Cut => (layer) => {
  const t = timeline(), side = `${from * 101}%`
  t.add(shape(layer, { left: '0', top: '0', width: '100%', height: '100%', background: 'var(--edge)' }), { translateX: [side, '0%'], duration: 700 }, 0)
  t.add(shape(layer, { left: '0', top: '0', width: '100%', height: '100%', background: 'var(--soft)' }), { translateX: [side, '0%'], duration: 760 }, 110)
  t.add(shape(layer, { left: '0', top: '0', width: '100%', height: '100%' }), { translateX: [side, '0%'], duration: 780 }, 220)
  return t
}
export const push = slab(1)
export const pull = slab(-1)

/** Blocks drop in and pile up row by row, like tasks landing in a queue. */
export const drop: Cut = (layer) => {
  const rows = 4, cols = count(5, 3), t = timeline()
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const el = shape(layer, { left: `${(c / cols) * 100}%`, top: `${((rows - 1 - r) / rows) * 100}%`, width: over(1 / cols), height: over(1 / rows) })
      const early = shape(layer, { left: el.style.left, top: el.style.top, width: el.style.width, height: el.style.height, background: 'var(--edge)' })
      layer.prepend(early)
      const at = r * 150 + ((c * 2 + r) % cols) * 34
      t.add(early, { translateY: ['-420%', '0%'], ease: 'inQuad', duration: 330 }, at)
      t.add(el, { translateY: ['-420%', '0%'], ease: 'inQuad', duration: 330 }, at + 60)
    }
  return t
}

/** The old page is pressed flat between two jaws. */
export const squeeze: Cut = (layer) => {
  const t = timeline()
  const jaw = (up: boolean, colour: string, z: string) => shape(layer, { left: '0', width: '100%', top: up ? '0' : '50%', height: over(0.5), background: colour, zIndex: z })
  t.add(jaw(true, 'var(--edge)', '0'), { translateY: ['-101%', '0%'], duration: 760 }, 0)
  t.add(jaw(false, 'var(--edge)', '0'), { translateY: ['101%', '0%'], duration: 760 }, 0)
  t.add(jaw(true, 'var(--bg)', '1'), { translateY: ['-104%', '0%'], duration: 800, ease: land }, 200)
  t.add(jaw(false, 'var(--bg)', '1'), { translateY: ['104%', '0%'], duration: 800, ease: land }, 200)
  return t
}

/** Rings spread out from one corner, like a signal. */
const spread = (x: number, y: number): Cut => (layer) => {
  const t = timeline()
  // Wide enough to reach the far corner on any screen
  const size = 'calc(200vmax * 1.45)'
  const ring = (colour: string) => shape(layer, { left: `calc(${x}% - 100vmax * 1.45)`, top: `calc(${y}% - 100vmax * 1.45)`, width: size, height: size, borderRadius: '50%', background: colour })
  const at = [0, 130, 250, 380]
  ;['var(--edge)', 'var(--soft)', 'var(--edge)', 'var(--bg)'].forEach((colour, i) => t.add(ring(colour), { scale: [0, 1], duration: 620, ease: 'inQuad' }, at[i]))
  return t
}
export const waves = spread(100, 60)
export const rings = spread(50, 100)

/** Map tiles turn over from one corner. */
export const tiles: Cut = (layer) => {
  const cols = count(8, 4), rows = count(5, 7), all: HTMLElement[] = [], t = timeline()
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++)
    all.push(shape(layer, { left: `${(c / cols) * 100}%`, top: `${(r / rows) * 100}%`, width: over(1 / cols), height: over(1 / rows), background: (c * 7 + r * 3) % 5 ? 'var(--bg)' : 'var(--edge)' }))
  t.add(all, { scale: [0, 1], duration: 380, ease: land, delay: stagger(62, { grid: [cols, rows], from: 'first' }) }, 0)
  // The odd ones turn out right at the end
  t.add(shape(layer, { left: '0', top: '0', width: '100%', height: '100%' }), { translateX: ['-101%', '0%'], duration: 420 }, '-=300')
  return t
}

/** Bars race across, and the last one home fills the screen. */
export const race: Cut = (layer) => {
  const n = 7, t = timeline(), pace = [420, 640, 340, 760, 520, 300, 580]
  for (let i = 0; i < n; i++) {
    const box = { left: '0', width: '100%', top: `${(i / n) * 100}%`, height: over(1 / n) }
    t.add(shape(layer, { ...box, background: 'var(--edge)' }), { translateX: ['-101%', '0%'], duration: pace[i], ease: 'inOutQuad' }, 0)
    t.add(shape(layer, { ...box, zIndex: '1' }), { translateX: ['-101%', '0%'], duration: pace[i], ease: 'inOutQuad' }, 190)
  }
  return t
}

/** A square block turns as it is set down, and covers everything. */
export const turn: Cut = (layer) => {
  const t = timeline(), size = 'calc(100vmax * 1.5)'
  const box = { left: 'calc(50% - 75vmax)', top: 'calc(50% - 75vmax)', width: size, height: size }
  t.add(shape(layer, { ...box, background: 'var(--edge)' }), { scale: [0, 1], rotate: ['-90deg', '0deg'], duration: 800, ease: 'inOutQuad' }, 0)
  t.add(shape(layer, box), { scale: [0, 1], rotate: ['-90deg', '0deg'], duration: 820, ease: 'inOutQuad' }, 160)
  return t
}

/** Layers slide in from alternate sides, the middle ones first. */
export const slices: Cut = (layer) => {
  const n = 9, t = timeline()
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? '101%' : '-101%', at = Math.abs(i - (n - 1) / 2) * 62
    const box = { left: '0', width: '100%', top: `${(i / n) * 100}%`, height: over(1 / n) }
    t.add(shape(layer, { ...box, background: 'var(--edge)' }), { translateX: [side, '0%'], duration: 560 }, at)
    t.add(shape(layer, { ...box, zIndex: '1' }), { translateX: [side, '0%'], duration: 620 }, at + 110)
  }
  return t
}

/** Sheets come up one over the other, each a little behind the last. */
export const sheets: Cut = (layer) => {
  const t = timeline()
  ;['var(--edge)', 'var(--soft)', 'var(--bg)'].forEach((colour, i) =>
    t.add(shape(layer, { left: '0', top: '0', width: '100%', height: '100%', background: colour }), { translateY: ['101%', '0%'], duration: 700 }, i * 130))
  return t
}

/** Slats turn over in a wave, showing their other colour on the way. */
export const slats: Cut = (layer) => {
  const n = count(12, 8), t = timeline()
  for (let i = 0; i < n; i++) {
    const box = { left: `${(i / n) * 100}%`, width: over(1 / n), top: '0', height: '100%', transformOrigin: '0 50%' }
    t.add(shape(layer, { ...box, background: 'var(--edge)' }), { scaleX: [0, 1], duration: 380, ease: 'inOutQuad' }, i * 42)
    t.add(shape(layer, { ...box, zIndex: '1' }), { scaleX: [0, 1], duration: 420, ease: 'inOutQuad' }, i * 42 + 130)
  }
  return t
}
