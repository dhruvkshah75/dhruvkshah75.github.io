// Where the camera stands for each page. A page only says what it shows and how large that is. From this, and from the part
// of the window that is free for it, follows a shot that fits every window.
import { Vector3 } from 'three'
import { ink } from '../ink/ink.ts'
import type { V3 } from '../ink/kit.ts'
import type { Stage } from '../ink/stage.ts'

export interface View {
  /** The middle of what is shown, and how wide and high it is. */
  at: V3
  wide: number
  high: number
  /** From where one looks, in degrees: 0 is straight from the water, more than 0 from the right, and how far from above. */
  turn?: number
  tilt?: number
  /** How many times its size away one stands. Closer makes the perspective stronger. */
  far?: number
  /** How far around it there is ink, and how soft the border of that is. */
  reach?: number
  rim?: number
  /** From where to where things fade, as a multiple of how far away it is. */
  haze?: readonly [number, number]
}

/** A part of the window, from 0 to 1. */
export interface Region { left: number; right: number; top: number; bottom: number }

/** Everything that a picture depends on, as plain numbers that can be blended. */
export type Shot = Float64Array
const EYE = 0, CX = 7, CY = 8, HAZE = 21, FOCUS = 23, SIZE = 24
export const AT = 3, FOV = 6, FRAME = 9, SOFT = 13, PLACE = 17

/** `frame` is where the ink ends: left, right, bottom and top, and how soft each side is. */
export function shoot(view: View, region: Region, width: number, height: number, frame: readonly number[], soft: readonly number[]): Shot {
  const { at, wide, high, turn = 24, tilt = 8, far = 2.1, reach = 150, rim = 60, haze = [1.15, 2.6] } = view
  const size = Math.max(wide, high), d = size * far, a = (turn * Math.PI) / 180, b = (tilt * Math.PI) / 180
  const scale = Math.min(((region.right - region.left) * width) / wide, ((region.bottom - region.top) * height) / high)
  const shot = new Float64Array(SIZE)
  shot.set([at[0] + Math.sin(a) * Math.cos(b) * d, at[1] + Math.sin(b) * d, at[2] + Math.cos(a) * Math.cos(b) * d, ...at], EYE)
  shot[FOV] = (2 * Math.atan(height / 2 / (scale * d)) * 180) / Math.PI
  shot[CX] = (region.left + region.right) / 2
  shot[CY] = (region.top + region.bottom) / 2
  shot.set(frame, FRAME)
  shot.set(soft, SOFT)
  shot.set([at[0], at[2], reach, rim], PLACE)
  shot.set([haze[0] * d, haze[1] * d], HAZE)
  shot[FOCUS] = d
  return shot
}

/** What lies between two shots. `back` is how far the camera swings out over the water on its way, and `up` how high. */
export function between(a: Shot, b: Shot, t: number, { back = 0, up = 0, open = 1 } = {}): Shot {
  const s = new Float64Array(SIZE), u = 1 - t, swing = 3 * u * u * t + 3 * u * t * t
  for (let i = 0; i < SIZE; i++) s[i] = a[i] * u + b[i] * t
  s[EYE + 1] += up * swing
  s[EYE + 2] += back * swing
  // On the way the whole window is city.
  const wide = Math.min(1, Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * 1.7) * open
  const full = [0, 1, 0, 1], edge = [0.06, 0.06, 0.1, 0.05]
  for (let i = 0; i < 4; i++) {
    s[FRAME + i] += (full[i] - s[FRAME + i]) * wide
    s[SOFT + i] += (edge[i] - s[SOFT + i]) * wide
  }
  s[PLACE + 2] += 320 * wide
  s[PLACE + 3] += 120 * wide
  return s
}

const at = new Vector3()
/** Sets the camera, and where the ink ends. */
export function aim(stage: Stage, s: Shot) {
  const { camera } = stage, { width, height } = stage.view
  camera.position.set(s[EYE], s[EYE + 1], s[EYE + 2])
  camera.up.set(0, 1, 0)
  camera.lookAt(at.set(s[AT], s[AT + 1], s[AT + 2]))
  camera.fov = s[FOV]
  camera.aspect = width / height
  camera.near = 0.5
  camera.far = 1600
  camera.setViewOffset(width, height, (0.5 - s[CX]) * width, (0.5 - s[CY]) * height, width, height)
  ink.uFrame.value.fromArray(s, FRAME)
  ink.uSoft.value.fromArray(s, SOFT)
  ink.uPlace.value.fromArray(s, PLACE)
  ink.uHaze.value.fromArray(s, HAZE)
  ink.uFocus.value = s[FOCUS]
}
