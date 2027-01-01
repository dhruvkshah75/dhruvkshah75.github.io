// The dots behind a page are small lights. Where the cursor passes they come on in coral and go out again, and when
// something happens, a ring of them runs outward. While all of them are off, nothing is drawn.
import { gentle } from '../shared/render.ts'

/** How far around the cursor they come on, how wide a ring is, both in dots, how far a ring gets in a second, and how long a light takes to go out. */
const REACH = 3.3, BROAD = 2.1, SPEED = 52, OUT = 0.42
/** Anything weaker is off. */
const OFF = 0.03
/** The canvas only covers the lights that are on. It grows and shrinks by this many dots at a time. */
const STEP = 8

export type Lights = ReturnType<typeof createLights>

export function createLights(colour: string) {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d')!, cell = 1.375 * parseFloat(getComputedStyle(document.documentElement).fontSize)
  canvas.className = 'lights'
  const fine = gentle ? 1 : Math.min(2, devicePixelRatio)
  let ground: HTMLElement | null = null, cols = 0, rows = 0, frame = 0, last = 0
  /** How bright the cursor has left each light, and how bright it is in this picture. */
  let on = new Float32Array(0), level = new Float32Array(0)
  /** The dots that the canvas covers */
  let box = { left: 0, top: 0, right: 0, bottom: 0 }
  /** Where lights may come on: everywhere on pages without small text over the dots, otherwise only on the field. */
  let field = { left: 0, top: 0, right: 0, bottom: 0 }
  let rings: { x: number; y: number; far: number; until: number }[] = []

  function fit() {
    if (!ground) return
    const w = ground.clientWidth, h = Math.min(ground.clientHeight, innerHeight * 1.3)
    cols = Math.ceil(w / cell)
    rows = Math.ceil(h / cell)
    on = new Float32Array(cols * rows)
    level = new Float32Array(cols * rows)
    const i = ground.querySelector('i')!
    field = ground.closest('.at-home, .at-contact') ? { left: 0, top: 0, right: w, bottom: h } : { left: i.offsetLeft, top: i.offsetTop, right: i.offsetLeft + i.offsetWidth, bottom: i.offsetTop + i.offsetHeight }
  }
  /** Lets the canvas cover these dots, and wipes it. */
  function cover(left: number, top: number, right: number, bottom: number) {
    const next = { left: Math.floor(left / STEP) * STEP, top: Math.floor(top / STEP) * STEP, right: Math.ceil(right / STEP) * STEP, bottom: Math.ceil(bottom / STEP) * STEP }
    if (next.left === box.left && next.top === box.top && next.right === box.right && next.bottom === box.bottom) return g.clearRect(0, 0, canvas.width, canvas.height)
    box = next
    const w = (box.right - box.left) * cell, h = (box.bottom - box.top) * cell
    canvas.width = Math.round(w * fine)
    canvas.height = Math.round(h * fine)
    Object.assign(canvas.style, { left: `${box.left * cell}px`, top: `${box.top * cell}px`, width: `${w}px`, height: `${h}px` })
  }
  function draw(now: number) {
    frame = 0
    if (!ground) return
    // Without a graphics card, every second picture is enough.
    if (gentle && now - last < 30) return void (frame = requestAnimationFrame(draw))
    const dt = Math.min(0.05, (now - last) / 1000), less = Math.exp(-dt / OUT)
    last = now
    for (const r of rings) r.far += SPEED * dt
    rings = rings.filter((r) => r.far < r.until)

    const startX = field.left / cell - 0.5, startY = field.top / cell - 0.5
    let left = cols, top = rows, right = 0, bottom = 0
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c
      let v = (on[i] *= less)
      if (c >= startX && r >= startY) for (const ring of rings) {
        const off = (Math.hypot(c - ring.x, r - ring.y) - ring.far) / BROAD
        if (off > -2.4 && off < 1.6) v = Math.max(v, Math.exp(-off * off * (off > 0 ? 2.4 : 0.9)) * (1 - ring.far / ring.until) ** 0.7)
      }
      level[i] = v
      if (v < OFF) continue
      left = Math.min(left, c)
      right = Math.max(right, c + 1)
      top = Math.min(top, r)
      bottom = Math.max(bottom, r + 1)
    }
    const lit = right > left
    canvas.hidden = !lit
    if (lit) {
      cover(left, top, right, bottom)
      g.setTransform(fine, 0, 0, fine, -box.left * cell * fine, -box.top * cell * fine)
      g.fillStyle = colour
      for (let r = top; r < bottom; r++) for (let c = left; c < right; c++) {
        const v = level[r * cols + c]
        if (v < OFF) continue
        g.globalAlpha = Math.min(1, v * 1.15)
        g.beginPath()
        g.arc((c + 0.5) * cell, (r + 0.5) * cell, cell * (0.1 + 0.17 * v), 0, 7)
        g.fill()
      }
      g.setTransform(1, 0, 0, 1, 0, 0)
    }
    if (lit || rings.length) frame = requestAnimationFrame(draw)
  }
  function wake() {
    if (frame || !ground) return
    last = performance.now() - 16
    frame = requestAnimationFrame(draw)
  }

  addEventListener('pointermove', (e) => {
    if (!ground || e.pointerType === 'touch') return
    const box = ground.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top
    if (x < field.left - cell || y < field.top - cell || x > field.right + cell || y > field.bottom + cell) return
    const cx = x / cell - 0.5, cy = y / cell - 0.5
    for (let r = Math.max(0, Math.ceil(cy - REACH)); r < Math.min(rows, cy + REACH); r++) for (let c = Math.max(0, Math.ceil(cx - REACH)); c < Math.min(cols, cx + REACH); c++) {
      if (c < field.left / cell - 0.5 || r < field.top / cell - 0.5) continue
      const near = 1 - Math.hypot(c - cx, r - cy) / REACH
      if (near > 0) on[r * cols + c] = Math.max(on[r * cols + c], near)
    }
    wake()
  }, { passive: true })
  let waiting = 0
  addEventListener('resize', () => { clearTimeout(waiting); waiting = window.setTimeout(fit, 120) })

  return {
    /** Moves the lights behind another page. */
    to(next: HTMLElement | null) {
      if (next === ground) return
      cancelAnimationFrame(frame)
      frame = 0
      rings = []
      canvas.hidden = true
      ground = next
      if (!next) return canvas.remove()
      next.append(canvas)
      fit()
    },
    /** A ring of lights runs outward from a place on the page, given in pixels, as far as `until` dots. */
    ring(x: number, y: number, until = 46, from = 0) {
      rings.push({ x: x / cell - 0.5, y: y / cell - 0.5, far: from / cell, until })
      wake()
    },
  }
}
