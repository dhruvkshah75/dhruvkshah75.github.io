import assert from 'node:assert/strict'
import { test } from 'node:test'

// deck.ts looks at the browser as it loads
Object.assign(globalThis, { matchMedia: () => ({ matches: false }) })
const { pace } = await import('./deck.ts')

const feed = (gaps: number[]) => {
  let times = 0
  const step = pace(() => times++)
  for (const g of gaps) step(g)
  return times
}

test('a machine that keeps up is left alone, a slow one is given less to do', () => {
  assert.equal(feed(Array(200).fill(1 / 60)), 0)
  assert.equal(feed(Array(200).fill(1 / 30)), 4)
})

test('a covered window, where frames come once a second, is not taken for a slow machine', () => {
  assert.equal(feed(Array(400).fill(0).map((_, i) => (i % 4 ? 0.017 : 1))), 0)
})
