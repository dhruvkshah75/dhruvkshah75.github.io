import * as THREE from 'three'
import type { Relief } from '../relief.ts'
import { pointer, type Scene } from '../stage.ts'
import { ease } from '../studio.ts'

const HEAVY = (px: number) => `ultra-condensed 900 ${px}px "Anybody Variable", Impact, sans-serif`
const WIDE = (px: number) => `expanded 800 ${px}px "Anybody Variable", sans-serif`
const damp = THREE.MathUtils.damp
/** The bar hangs in front of the wall, so on screen it sits a little further out than its place on the wall. */
const onScreen = (x: number, aspect: number) => 0.5 + (0.5 * x * (3.4 / 3.1)) / aspect

/** The name in relief. The cursor is the only lamp in the room, and it goes where the pointer goes. */
export function nameWall(relief: Relief): Scene & { typed: number } {
  const { uniforms: u } = relief
  // In wall units: where the bar rests, and the two lines it writes
  const rest = { x: 1.4, y: 0, half: 0.4, roleY: -0.4, roleHalf: 0.1, left: -1.4, roleRight: 0.6 }
  const bar = { x: 0, y: 0, half: 0.001 }
  let aspect = 1, still = 0
  const wall = {
    tone: 'dark' as const,
    get bar() {
      return onScreen(bar.x, aspect)
    },
    /** 0 to 1: the bar writes the name, then the role, then goes back to wait. */
    typed: 0,
    draw: relief.draw,
    resize(w: number, h: number) {
      aspect = w / h
      const tall = aspect < 0.85, pad = Math.max(20, w * 0.046)
      const toX = (x: number) => ((x / w) * 2 - 1) * aspect, toY = (y: number) => 1 - (y / h) * 2
      relief.press(w, h, (c) => {
        c.font = HEAVY(100)
        const lines = tall ? ['Dhruv', 'Shah'] : ['Dhruv Shah']
        const widest = Math.max(...lines.map((l) => c.measureText(l).width))
        const size = Math.min((100 * (w - pad * (tall ? 2.9 : 2.7))) / widest, h * (tall ? 0.3 : 0.62))
        const base = tall ? h * 0.33 : h * 0.6
        c.font = HEAVY(size)
        lines.forEach((l, i) => c.fillText(l, pad, base + i * size * 0.8))
        const last = base + (lines.length - 1) * size * 0.8
        const end = pad + c.measureText(lines.at(-1)!).width
        c.font = WIDE(100)
        const role = Math.min((100 * (w - pad * 2)) / c.measureText('Software Developer').width, size * 0.215)
        c.font = WIDE(role)
        const roleBase = last + size * (tall ? 0.2 : 0.055) + role
        c.fillText('Software Developer', pad, roleBase)
        const gap = Math.max(14, size * 0.07)
        Object.assign(rest, {
          x: toX(end + gap), y: toY(last - size * 0.37), half: (size * 0.48 * 2) / h,
          roleY: toY(roleBase - role * 0.33), roleHalf: (role * 0.62 * 2) / h,
          left: toX(pad), roleRight: toX(pad + c.measureText('Software Developer').width + role * 0.25),
        })
        u.uCut.value.y = toY(last + size * 0.045)
        u.uBar.value.w = Math.max(size * 0.03, 3.500) / h
      })
      u.uDepth.value.set(tall ? 0.09 : 0.13, 0.045)
    },
    update(time: number, dt: number) {
      const t = wall.typed
      still += dt
      if (Math.abs(pointer.x - pointer.ex) > 0.004 || Math.abs(pointer.y - pointer.ey) > 0.004) still = 0
      const cut = u.uCut.value
      if (t < 1) {
        // Writing. The letters exist only where the bar has been.
        const first = ease(t / 0.5), second = ease((t - 0.56) / 0.32), home = ease((t - 0.9) / 0.1)
        const onRole = t > 0.53
        bar.x = onRole ? THREE.MathUtils.lerp(THREE.MathUtils.lerp(rest.left - 0.06, rest.roleRight, second), rest.x, home) : THREE.MathUtils.lerp(-aspect - 0.1, rest.x, first)
        bar.y = onRole ? THREE.MathUtils.lerp(rest.roleY, rest.y, home) : rest.y
        bar.half = onRole ? THREE.MathUtils.lerp(rest.roleHalf, rest.half, home) : rest.half
        cut.x = onRole ? 99 : bar.x
        cut.z = onRole ? (home > 0 ? 99 : bar.x) : -99
        u.uPower.value = 1
      } else {
        cut.x = cut.z = 99
        const free = pointer.on && still < 3.500
        bar.x = damp(bar.x, free ? pointer.x * aspect : rest.x, 6, dt)
        bar.y = damp(bar.y, free ? rest.y + (pointer.y - rest.y) * 0.35 : rest.y, 6, dt)
        bar.half = damp(bar.half, rest.half, 8, dt)
        // Like any cursor it stays lit while it moves and blinks while it waits, only slower and softer.
        const blink = 0.5 + 0.5 * Math.cos(time * 3.1)
        u.uPower.value = damp(u.uPower.value, free ? 1.05 : 0.66 + 0.34 * ease(blink * 1.6 - 0.2), 9, dt)
      }
      u.uBar.value.x = bar.x
      u.uBar.value.y = bar.y
      u.uBar.value.z = bar.half
      u.uEye.value.set(pointer.ex * 0.35, pointer.ey * 0.2, 3.4)
    },
  }
  return wall
}

/** The same wall with an empty line on it. Whatever the visitor types is carved into it. */
export function typeWall(relief: Relief): Scene & { write(text: string): void } {
  const { uniforms: u } = relief
  const to = { x: 0, y: 0, half: 0.2 }, bar = { x: 0, y: 0, half: 0.2 }
  let text = 'hello', w = 1, h = 1, flash = 0
  const wall = {
    tone: 'dark' as const,
    get bar() {
      return onScreen(bar.x, w / h)
    },
    draw: relief.draw,
    resize(width: number, height: number) {
      w = width
      h = height
      wall.write(text)
    },
    write(value: string) {
      if (value !== text) flash = 1
      text = value
      const tall = w / h < 0.85, pad = Math.max(20, w * 0.046)
      const box = { w: w - pad * (tall ? 3.4 : 2.5), h: h * (tall ? 0.34 : 0.4), top: h * (tall ? 0.33 : 0.315) }
      relief.press(w, h, (c) => {
        // The largest size at which the wrapped text still fits the wall.
        const wrap = () => {
          const lines = ['']
          for (const word of text.split(' ')) {
            const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word
            if (lines.at(-1) && c.measureText(next).width > box.w) lines.push(word)
            else lines[lines.length - 1] = next
          }
          return lines
        }
        let size = box.h * 1.15, lines = ['']
        for (; size > 18; size *= 0.94) {
          c.font = HEAVY(size)
          lines = wrap()
          if (lines.length * size * 0.86 <= box.h * 1.02 && lines.every((l) => c.measureText(l).width <= box.w)) break
        }
        const top = box.top + (box.h - lines.length * size * 0.86) / 2 + size * 0.79
        lines.forEach((l, i) => c.fillText(l, pad, top + i * size * 0.86))
        const base = top + (lines.length - 1) * size * 0.86, end = pad + c.measureText(lines.at(-1)!).width + Math.max(8, size * 0.06)
        to.x = ((end / w) * 2 - 1) * (w / h)
        to.y = 1 - ((base - size * 0.37) / h) * 2
        to.half = (size * 0.47 * 2) / h
        u.uBar.value.w = Math.max(size * 0.03, 3) / h
        u.uCut.value.set(99, -9, 99, 0)
        u.uDepth.value.set(Math.min(0.12, (size / h) * 0.3), 0.02)
      })
    },
    update(time: number, dt: number) {
      flash *= Math.exp(-6 * dt)
      bar.x = damp(bar.x, to.x, 14, dt)
      bar.y = damp(bar.y, to.y, 14, dt)
      bar.half = damp(bar.half, to.half, 12, dt)
      u.uBar.value.x = bar.x
      u.uBar.value.y = bar.y
      u.uBar.value.z = bar.half
      u.uPower.value = 0.55 + 0.45 * ease(0.5 + 0.5 * Math.cos(time * 3.1)) + flash * 0.7
      u.uEye.value.set(pointer.ex * 0.3, pointer.ey * 0.18, 3.4)
    },
  }
  return wall
}
