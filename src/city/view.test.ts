import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import type { Stage } from '../ink/stage.ts'
import { aim, between, shoot, type Region, type View } from './view.ts'

const view: View = { at: [95, 30, -20], wide: 70, high: 60, turn: 24, tilt: 9, far: 2.2 }, full = [0, 1, 0, 1], soft = [0.1, 0.1, 0.1, 0.1]
/** Where a point is in the window, from 0 to 1, from the top left. */
function seen(shot: Float64Array, width: number, height: number, p: readonly [number, number, number]) {
  const camera = new PerspectiveCamera()
  aim({ camera, view: { width, height } } as unknown as Stage, shot)
  camera.updateMatrixWorld()
  const v = new Vector3(...p).project(camera)
  return [(v.x + 1) / 2, (1 - v.y) / 2]
}

test('what a page shows is in the middle of its part of the window, and fits into it', () => {
  for (const [width, height] of [[1440, 900], [1280, 585], [2560, 1300], [820, 1180], [390, 664]]) {
    const region: Region = width > height ? { left: 0.4, right: 0.975, top: 0.09, bottom: 0.92 } : { left: 0.03, right: 0.97, top: 0.08, bottom: 0.46 }
    const shot = shoot(view, region, width, height, full, soft), [x, y] = seen(shot, width, height, [95, 30, -20])
    assert.ok(Math.abs(x - (region.left + region.right) / 2) < 1e-6 && Math.abs(y - (region.top + region.bottom) / 2) < 1e-6, `${width}x${height}: ${x}, ${y}`)
    // The upright line through the middle, as high as the page says
    const top = seen(shot, width, height, [95, 60, -20])[1], low = seen(shot, width, height, [95, 0, -20])[1]
    assert.ok(top > region.top - 0.04 && low < region.bottom + 0.04, `${width}x${height}: from ${top.toFixed(3)} to ${low.toFixed(3)}`)
  }
})

test('a way begins and ends exactly at the two pages', () => {
  const region = { left: 0.4, right: 1, top: 0, bottom: 1 }, a = shoot(view, region, 1440, 900, full, soft), b = shoot({ ...view, at: [475, 28, -19], turn: 10 }, region, 1440, 900, full, soft)
  const near = (p: Float64Array, q: Float64Array) => p.every((v, i) => Math.abs(v - q[i]) < 1e-9)
  assert.ok(near(between(a, b, 0, { back: 40, up: 9 }), a))
  assert.ok(near(between(a, b, 1, { back: 40, up: 9 }), b))
  // In between the camera is further out over the water than on a straight line.
  assert.ok(between(a, b, 0.5, { back: 40 })[2] > (a[2] + b[2]) / 2 + 20)
})
