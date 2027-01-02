import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createGestures } from './gesture.ts'

/** Feeds a list of strengths, `every` so many milliseconds, and returns at which of them a gesture began. */
const begins = (strengths: number[], every: number, gesture = createGestures(), from = 0) => strengths.flatMap((much, i) => (gesture(from + i * every, much) ? [i] : []))
/** A swipe as a trackpad sends it: it swells within a tenth of a second, and runs out within one. */
const swipe = (top: number) => [1, 3, 8, 21, 46, 78, top, top, top * 0.97, ...Array.from({ length: 60 }, (_, i) => Math.max(1, top * 0.93 ** (i + 1)))]

test('one swipe is one gesture, however strong', () => {
  for (const top of [30, 90, 160, 400]) assert.deepEqual(begins(swipe(top), 16), [0], `up to ${top}`)
})

test('a wheel that keeps turning is one gesture, and a pause ends it', () => {
  const gesture = createGestures()
  assert.deepEqual(begins([120, 120, 120, 120, 120, 120], 45, gesture), [0])
  assert.deepEqual(begins([120, 120], 45, gesture, 225 + 260), [0])
})

test('a second swipe counts, also while the first is still running out', () => {
  const first = swipe(140).slice(0, 34), at = begins([...first, ...swipe(140)], 16)
  assert.equal(at.length, 2)
  assert.equal(at[0], 0)
  // It is noticed before it is at its strongest.
  assert.ok(at[1] >= first.length && at[1] <= first.length + 6, `noticed at ${at[1] - first.length}`)
})

test('small unevenness does not start anything', () => {
  assert.deepEqual(begins([100, 92, 96, 80, 84, 70, 74, 58, 61, 44, 47, 30, 33, 20, 22, 11, 13, 6, 7, 3, 4, 2, 2, 1, 1], 16), [0])
})
