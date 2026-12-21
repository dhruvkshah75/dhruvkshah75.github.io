import assert from 'node:assert/strict'
import { test } from 'node:test'
import { distances } from './sdf.ts'

test('distances from a square are right inside, outside and at its corners', () => {
  const w = 40, h = 30, ink = new Uint8Array(w * h)
  for (let y = 10; y < 20; y++) for (let x = 10; x < 25; x++) ink[y * w + x] = 255
  const d = distances(ink, w, h)
  const at = (x: number, y: number) => d[y * w + x]
  assert.equal(at(30, 15), 6) // six pixels right of the last inked column
  assert.equal(at(12, 15), -3)
  assert.ok(Math.abs(at(28, 23) - Math.hypot(4, 4)) < 1e-6)
})
