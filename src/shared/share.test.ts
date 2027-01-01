import assert from 'node:assert/strict'
import { test } from 'node:test'
import { share } from './share.ts'

test('a page has come when the browser stops a fraction of a pixel beside it', () => {
  // 125% display scale, a window of 863.2 px: where the browser stopped, and where the pages are.
  for (const [at, from] of [[2588.8, 1726], [3452.8, 2590], [5179.2, 4316], [6042.4, 5179]]) {
    assert.equal(share(at - from, 863), 1)
    assert.equal(share(at - from - 863, 863), 0, 'and the next one has not begun')
  }
})

test('in between it follows the scroll', () => {
  assert.equal(share(-900, 900), 0)
  assert.equal(share(450, 900), 0.5)
  assert.equal(share(4000, 900), 1)
  for (let gone = 2, before = 0; gone < 900; gone++) {
    const now = share(gone, 900)
    assert.ok(now > before)
    before = now
  }
})
