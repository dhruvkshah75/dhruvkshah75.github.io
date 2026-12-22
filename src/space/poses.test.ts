import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FIRST_PROJECT, SHOTS, poseFor } from './poses.ts'

test('the drawing of a project stays in the space its words leave', () => {
  const windows: [name: string, aspect: number, room: number[]][] = [
    ['laptop', 1.6, [0.03, 0.69, 0.32, 0.89]],
    ['wide and short', 2.13, [0.03, 0.72, 0.36, 0.87]],
    ['square', 1, [0.03, 0.63, 0.27, 0.85]],
    ['phone', 0.46, [0, 1, 0.16, 0.42]],
  ]
  for (const [name, aspect, room] of windows)
    SHOTS.forEach(({ reach: [l, r, u, d] }, i) => {
      const { view, sx, sy } = poseFor(FIRST_PROJECT + i, aspect, room), wide = aspect * view, x = 0.5 + sx, y = 0.5 - sy
      const edges = [x - l / wide - room[0], room[1] - x - r / wide, y - u / view - room[2], room[3] - y - d / view]
      assert.ok(Math.min(...edges) > -1e-9, `project ${i} on a ${name} window: ${edges.map((e) => e.toFixed(3))}`)
    })
})
