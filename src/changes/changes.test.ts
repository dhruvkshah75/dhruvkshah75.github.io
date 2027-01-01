import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { page } from '../robot/page.ts'
import { projects } from '../shared/content.ts'
import { crease } from './plane.ts'
import { rounds } from './sort.ts'

test('every page but the first has a change that leads to it, and the arm brings every project', () => {
  const plans = readFileSync(new URL('./index.ts', import.meta.url), 'utf8')
  const sections = [...page.matchAll(/<section class="page[^>]*>/g)].map(([tag]) => tag.match(/data-change="(\w+)"/)?.[1])
  assert.equal(sections.length, 12)
  assert.equal(sections[0], undefined)
  for (const name of sections.slice(1)) assert.match(plans, new RegExp(`^  ${name}: \\{ make: `, 'm'), `there is no change called ${name}`)
  assert.deepEqual(sections, [undefined, 'eye', 'deal', ...projects.map(() => 'pick'), 'sort', 'plane'])
})

test('the merge sort sorts, and loses nobody on the way', () => {
  const numbers = [5, 2, 7, 0, 3, 6, 1, 4], steps = rounds(numbers)
  assert.equal(steps.length, 4)
  // For each number its place, in every round
  for (const places of steps) assert.deepEqual([...places].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7])
  steps.forEach((places, n) => {
    const order = places.reduce<number[]>((row, at, number) => ((row[at] = number), row), []), run = 2 ** n
    for (let i = 0; i < order.length; i += run) assert.deepEqual(order.slice(i, i + run), order.slice(i, i + run).sort((a, b) => a - b), `round ${n}`)
  })
})

test('folding a sheet cuts it without a gap, and only along the folds', () => {
  type Spot = [number, number]
  const area = (p: Spot[]) => Math.abs(p.reduce((n, [x, y], i) => n + x * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * y, 0) / 2)
  const sheet: Spot[] = [[-8, -5], [8, -5], [8, 5], [-8, 5]], r = Math.SQRT1_2
  const folds = [{ at: [8, 0] as Spot, normal: [r, r] as Spot, way: 1 as const }, { at: [0, 1] as Spot, normal: [0, 1] as Spot, way: -1 as const }]
  const pieces = crease(sheet, folds)
  assert.ok(Math.abs(pieces.reduce((n, p) => n + area(p.page), 0) - 160) < 1e-9, 'something is missing')
  // The corner has been folded in, and comes to lie on the middle line.
  const corner = pieces.find((p) => p.page.some(([x, y]) => x === 8 && y === 5))!, at = corner.lies[corner.page.findIndex(([x, y]) => x === 8 && y === 5)]
  assert.ok(Math.hypot(at[0] - 3, at[1]) < 1e-9, `it is at ${at}`)
  for (const p of pieces) {
    assert.equal(p.page.length, p.lies.length)
    const sides = p.lies.map(([, y]) => Math.sign(Math.round((y - 1) * 1e6))).filter(Boolean)
    assert.ok(new Set(sides).size <= 1, 'a fold runs through a piece')
  }
})
