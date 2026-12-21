import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CAMERA_R, CRITICAL, trace } from './geodesic.ts'

const leaves = (angle: number) => trace(angle, new Float32Array(256))

test('light just inside the critical angle falls in, just outside gets away', () => {
  assert.equal(leaves(CRITICAL * 0.999), 0)
  assert.ok(leaves(CRITICAL * 1.001) > Math.PI)
})

test('a distant ray bends by twice the radius over its closest approach', () => {
  // Weak-field deflection is 2/b for a hole of radius 1; b is far larger than 1 here.
  const angle = 1.2
  const b = (CAMERA_R * Math.sin(angle)) / Math.sqrt(1 - 1 / CAMERA_R)
  const straight = Math.PI - angle
  const bend = leaves(angle) - straight
  // The camera is not at infinity, so it only sees part of the full deflection.
  assert.ok(bend > 0 && bend < 2.6 / b, `bend ${bend}, 2/b ${2 / b}`)
})
