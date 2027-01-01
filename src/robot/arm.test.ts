import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BufferGeometry, MeshBasicMaterial, ShaderMaterial, Vector3 } from 'three'
import { createArm, type Hold, type Link } from './arm.ts'
import { PLACES, type Shade } from './shade.ts'

const names: Link[] = ['track', 'pinion', 'trolley', 'chain', 'shoulder', 'upper', 'fore', 'wrist', 'tool', 'cup', 'barrel', 'rod']
const parts = Object.fromEntries(names.map((name) => [name, { geometry: new BufferGeometry(), unit: 1 }])) as Parameters<typeof createArm>[0]
const many = () => ({ value: Array.from({ length: PLACES }, () => new Vector3()) })
const shade = { live: () => new MeshBasicMaterial(), hose: () => new ShaderMaterial({ uniforms: { size: { value: 1 }, place: many(), way: many() } }) } as unknown as Shade

const hold: Hold = { x: -7.6, y: 9, turn: 0.3, reach: 8, lean: 0, cups: 1, straight: 1, free: 1, lamp: 0 }

test('the cups are where they are asked to be', () => {
  const arm = createArm(parts, shade)
  for (const size of [1, 0.8]) {
    arm.root.position.set(0, 26, 2.6)
    arm.root.scale.setScalar(size)
    arm.fit(110)
    for (const change of [{}, { x: -34.5, y: 8.4, turn: 0.12, reach: 11, lean: -0.16 }, { x: -60, y: 13, turn: -1.7, reach: 19, cups: 0.8, free: 0 }]) {
      const to = { ...hold, ...change }, at = arm.set(to)
      const wanted = new Vector3(to.x + Math.cos(to.turn) * to.reach * size, to.y, 2.6 - Math.sin(to.turn) * to.reach * size)
      assert.ok(at.distanceTo(wanted) < 1e-6, `${at.toArray()} is not ${wanted.toArray()}`)
    }
  }
})

test('the gear runs on its rack without slipping', () => {
  const arm = createArm(parts, shade), gear = arm.root.getObjectByName('pinion')!
  arm.fit(100)
  arm.set({ ...hold, x: -20 })
  const before = gear.rotation.z
  arm.set({ ...hold, x: -10 })
  // Sixteen teeth, 6.25 mm apart, are one turn.
  assert.ok(Math.abs(gear.rotation.z - before - (10 / 10) * 2 * Math.PI) < 0.01)
})
