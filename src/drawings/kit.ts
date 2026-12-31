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
