import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { sidesFor, weld } from './kit.ts'

/** The corners of every face, one after the other, as the graphics card gets to see them. */
const seen = (g: THREE.BufferGeometry) =>
  ['position', 'normal', 'uv'].map((name) => {
    const a = g.attributes[name]
    return Array.from(g.index!.array).flatMap((i) => Array.from({ length: a.itemSize }, (_, k) => a.getComponent(i, k) + 0))
  })
const loose = (g: THREE.BufferGeometry) => {
  const flat = g.toNonIndexed()
  return flat.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: flat.attributes.position.count }, (_, i) => i), 1))
}

test('merging corners changes nothing about the shape', () => {
  for (const g of [new THREE.BoxGeometry(1, 2, 3), new THREE.SphereGeometry(1, 12, 8), new THREE.TorusGeometry(1, 0.2, 6, 9)]) {
    const before = seen(loose(g)), after = weld(loose(g))
    assert.deepEqual(seen(after), before)
    assert.ok(after.attributes.position.count <= g.attributes.position.count, 'no more corners than it was made with')
  }
})

test('corners in the same place stay apart where the light falls differently', () => {
  assert.equal(weld(loose(new THREE.BoxGeometry())).attributes.position.count, 24)
})

test('round parts get the sides they need, the bigger the more', () => {
  const sides = [0.01, 0.03, 0.1, 0.4, 1, 3].map(sidesFor)
  assert.deepEqual(sides, [...sides].sort((a, b) => a - b))
  assert.ok(sides[0] >= 5 && sides.at(-1)! <= 72)
})
