import assert from 'node:assert/strict'
import { test } from 'node:test'

// deck.ts looks at the browser as it loads
Object.assign(globalThis, { matchMedia: () => ({ matches: false }) })
const { pace, pusher, refreshes } = await import('./deck.ts')

/** How often less and how often more was asked for. */
const feed = (gaps: number[], due = 1 / 60) => {
  let less = 0, more = 0
  const step = pace((l) => (l ? less++ : more++))
  for (const g of gaps) step(g, due)
  return [less, more]
}

test('a machine that keeps up is left alone, a slow one is given less to do', () => {
  assert.deepEqual(feed(Array(200).fill(1 / 60)), [0, 0])
  assert.deepEqual(feed(Array(200).fill(1 / 30)), [5, 0])
})

test('a few long frames are not a slow machine', () => {
  assert.equal(feed(Array(200).fill(0).map((_, i) => (i % 10 ? 1 / 60 : 0.12)))[0], 0)
})

test('frames that are meant to be further apart are not late', () => {
  assert.equal(feed(Array(200).fill(1 / 30), 1 / 30)[0], 0)
})

test('what was given up is tried again after a while', () => {
  const [less, more] = feed([...Array(40).fill(1 / 30), ...Array(900).fill(1 / 60)])
  assert.equal(less, 1)
  assert.ok(more > 0)
})

test('a covered window, where frames come once a second, is not taken for a slow machine', () => {
  assert.equal(feed(Array(400).fill(0).map((_, i) => (i % 4 ? 0.017 : 1)))[0], 0)
})

test('no screen is given more than some sixty pictures a second, always in step with it', () => {
  const rates = (every: number) => [60, 75, 90, 120, 144, 165, 240].map((hz) => Math.round(hz / refreshes(every, 1000 / hz)))
  assert.deepEqual(rates(16), [60, 75, 45, 60, 48, 55, 60])
  assert.deepEqual(rates(32), [30, 25, 30, 30, 29, 28, 30])
  for (const beat of [6.8, 6.94, 7.1]) assert.equal(refreshes(16, beat), 3, 'a beat that was not measured quite exactly')
})

/** Feeds [time, delta] pairs and returns the turns made. A turn locks the wheel for `lock` ms, as travel does. */
const turns = (events: number[][], lock = 3000) => {
  const push = pusher()
  let until = 0
  return events.map(([time, delta]) => {
    const dir = push.add(delta, time, time < until)
    if (dir) until = time + lock
    return dir
  }).filter(Boolean)
}
/** A trackpad flick: a swell, then a long fading tail, 16 ms apart. */
const flick = (start: number, peak: number, dir = 1) =>
  Array.from({ length: 70 }, (_, i) => [start + i * 16, dir * peak * (i < 6 ? (i + 1) / 6 : 0.93 ** (i - 5))])

test('a small nudge does not turn the page', () => {
  assert.deepEqual(turns([[0, 4], [16, 9], [32, 12], [48, 6], [64, 2]]), [])
  assert.deepEqual(turns([[0, 120]]), [], 'one notch of a mouse wheel')
  assert.deepEqual(turns([[0, 120], [4000, 120], [8000, 120]]), [], 'one stray notch now and then')
})

test('a deliberate scroll turns exactly one page, however long it runs on', () => {
  assert.deepEqual(turns([[0, 120], [90, 120]]), [1])
  assert.deepEqual(turns([[0, 120], [300, 120], [600, 120]]), [1], 'slow notches')
  assert.deepEqual(turns(Array.from({ length: 40 }, (_, i) => [i * 60, 120])), [1], 'a wheel spun hard')
  assert.deepEqual(turns(flick(0, 60)), [1])
  assert.deepEqual(turns(flick(0, 160, -1)), [-1])
  assert.deepEqual(turns(flick(0, 160), 500), [1], 'the tail of a flick that outlasts the move')
})

test('after a rest the next scroll counts again, and changing direction starts over', () => {
  assert.deepEqual(turns([...flick(0, 80), ...flick(4000, 80)]), [1, 1])
  assert.deepEqual(turns([[0, 120], [100, -120], [200, 120], [300, -120]]), [])
})
