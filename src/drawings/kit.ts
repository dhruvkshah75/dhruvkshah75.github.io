// Runs the small p5.js drawings on the project pages.
//
// p5 is only fetched when a visitor gets near the projects, and only its core and maths. A drawing runs while its
// page can be seen and stops completely when it cannot.
import type P5 from 'p5'
import { gentle } from '../shared/render.ts'

/** The colours and type a site gives its drawings. */
export interface Look {
  /** What is behind the drawing, its strongest colour, a quieter one, the one that breaks out, and a light one. */
  ground: string; ink: string; soft: string; pop: string; paper: string
  /** How round corners are, from 0 (square) to 1 (as round as they go). */
  round: number
  /** The most a corner is rounded, in pixels. */
  most?: number
  /** What has to stay free at the top, in pixels, where the menu lies over the drawing. */
  roof(): number
  display: string; text: string
}

export interface Paper {
  p: P5
  look: Look
  w: number
  h: number
  /** Text size that suits the drawing's size. */
  em: number
}

export interface Drawing {
  /** Called at the start and whenever the size changes. */
  fit(paper: Paper): void
  /** Draws one picture. `time` is the seconds since the page was opened. */
  draw(paper: Paper, time: number, dt: number): void
}

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** 0 before `a`, 1 after `b`, and an even curve between. */
export const part = (t: number, a: number, b: number) => {
  const v = clamp((t - a) / (b - a))
  return v * v * (3 - 2 * v)
}
/** Goes a little too far and comes back. */
export const pop = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2

/**
 * A block with the corners of the site. (x, y) is its middle. It is filled straight on p5's canvas: p5's own rect()
 * takes some fifty times as long, which adds up when a drawing has two hundred of them.
 */
export function block({ p, look }: Paper, colour: string, x: number, y: number, w: number, h = w, turn = 0) {
  if (w <= 0 || h <= 0) return
  const g = p.drawingContext as CanvasRenderingContext2D
  if (turn) {
    p.push()
    p.translate(x, y)
    p.rotate(turn)
    x = y = 0
  }
  g.fillStyle = colour
  if (look.round) {
    g.beginPath()
    g.roundRect(x - w / 2, y - h / 2, w, h, Math.min(look.most ?? 1e3, (look.round * Math.min(w, h)) / 2))
    g.fill()
  } else g.fillRect(x - w / 2, y - h / 2, w, h)
  if (turn) p.pop()
}

/** Writes a word or two and returns how wide they came out. */
export function write({ p, look }: Paper, text: string, colour: string, x: number, y: number, size: number, align: CanvasTextAlign = 'left', face: 'display' | 'text' = 'text') {
  const g = p.drawingContext as CanvasRenderingContext2D
  g.fillStyle = colour
  g.textAlign = align
  g.textBaseline = 'middle'
  g.font = `${face === 'display' ? look.display : look.text}`.replace('SIZE', `${size}px`)
  g.fillText(text, x, y)
  return g.measureText(text).width
}

export type Point = [number, number]
/** A smooth way through the points, as many short steps of the same length. */
export function smooth(points: Point[]) {
  const fine: Point[] = [], steps = 120
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]]
    for (let k = 0; k < 24; k++) {
      const t = k / 24, f = (n: 0 | 1) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t)
      fine.push([f(0), f(1)])
    }
  }
  fine.push(points.at(-1)!)
  const far = [0]
  for (let i = 1; i < fine.length; i++) far.push(far[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]))
  let at = 0
  return Array.from({ length: steps + 1 }, (_, i): Point => {
    const want = (i / steps) * far.at(-1)!
    while (at < fine.length - 2 && far[at + 1] < want) at++
    const t = clamp((want - far[at]) / (far[at + 1] - far[at] || 1))
    return [mix(fine[at][0], fine[at + 1][0], t), mix(fine[at][1], fine[at + 1][1], t)]
  })
}
/** The place at `t`, 0 to 1, on such a way. */
export function on(way: Point[], t: number): Point {
  const f = clamp(t) * (way.length - 1), i = Math.min(way.length - 2, Math.floor(f)), k = f - i
  return [mix(way[i][0], way[i + 1][0], k), mix(way[i][1], way[i + 1][1], k)]
}

/** The darker and the lighter of two #rrggbb colours. */
const bright = (c: string) => [0.3, 0.59, 0.11].reduce((n, k, i) => n + k * parseInt(c.slice(1 + i * 2, 3 + i * 2), 16), 0)
export const darker = (a: string, b: string) => (bright(a) < bright(b) ? a : b)
export const lighter = (a: string, b: string) => (bright(a) < bright(b) ? b : a)

/** A tick or a cross, drawn stroke by stroke as `t` goes from 0 to 1. */
export function mark({ p }: Paper, kind: 'tick' | 'cross', colour: string, x: number, y: number, size: number, t = 1) {
  if (t <= 0) return
  const g = p.drawingContext as CanvasRenderingContext2D, q = size / 2
  const lines = kind === 'tick' ? [[-q, 0, -q * 0.25, q * 0.8, q * 1.05, -q * 0.8]] : [[-q, -q, q, q], [q, -q, -q, q]]
  g.strokeStyle = colour
  g.lineWidth = size * 0.32
  g.lineCap = 'butt'
  g.lineJoin = 'miter'
  lines.forEach((line, i) => {
    const long = size * 2.4, on = clamp(kind === 'tick' ? t : t * 2 - i)
    if (on <= 0) return
    g.setLineDash([long * on, long])
    g.beginPath()
    for (let k = 0; k < line.length; k += 2) g.lineTo(x + line[k], y + line[k + 1])
    g.stroke()
  })
  g.setLineDash([])
}

export interface Running {
  play(on: boolean): void
  remove(): void
}

let library: Promise<typeof P5> | undefined
const load = () => (library ??= Promise.all([import('p5/core'), import('p5/math')]).then(([{ default: p5 }, { default: math }]) => {
  math(p5)
  // It asks the part of p5 that describes a drawing in words, which is not loaded: each figure has its own description.
  ;(p5.prototype as unknown as Record<string, () => boolean>)._addAccsOutput = () => false
  return p5
}))

/** Puts a drawing into `holder`. With `calm` it shows a single picture from the middle of the story. */
export async function show(holder: HTMLElement, make: () => Drawing, look: Look, calm = 0): Promise<Running> {
  const p5 = await load()
  const drawing = make()
  const paper = { look } as Paper
  let time = 0, on = false, shown = 0
  const instance = new p5((p: P5) => {
    paper.p = p
    const fit = () => {
      paper.w = holder.clientWidth
      paper.h = holder.clientHeight
      paper.em = clamp(Math.min(paper.w / 26, paper.h / 24), 13, 24)
      drawing.fit(paper)
    }
    p.setup = () => {
      p.pixelDensity(Math.min(2, devicePixelRatio))
      p.createCanvas(holder.clientWidth, holder.clientHeight)
      p.frameRate(gentle ? 30 : 60)
      // It may have been told to play while p5 was still starting.
      if (!on) p.noLoop()
      fit()
    }
    p.draw = () => {
      const now = performance.now(), dt = calm ? 1 / 30 : Math.min(0.05, shown ? (now - shown) / 1000 : 1 / 60)
      shown = now
      const picture = () => {
        ;(p.drawingContext as CanvasRenderingContext2D).clearRect(0, 0, paper.w, paper.h)
        drawing.draw(paper, (time += dt), dt)
      }
      // A single picture still needs its story played up to that point, only without showing it.
      do picture()
      while (time < calm)
    }
    p.windowResized = () => {}
    new ResizeObserver(() => {
      if (!holder.clientWidth || !p.width) return
      p.resizeCanvas(holder.clientWidth, holder.clientHeight, true)
      fit()
      p.redraw()
    }).observe(holder)
  }, holder)
  return {
    play(next) {
      if (next === on || calm) return
      on = next
      shown = 0
      if (on) instance.loop()
      else instance.noLoop()
    },
    remove: () => instance.remove(),
  }
}
