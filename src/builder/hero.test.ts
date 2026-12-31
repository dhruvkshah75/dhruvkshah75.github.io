import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fall, wrap, type Box } from './fall.ts'
import { ARM, elbow, FAR, NEAR, stand } from './reach.ts'
import { seeded } from '../shared/random.ts'

test('the arm keeps its lengths wherever the elbow swings, and the wrist gets where it is sent', () => {
  const random = seeded(3)
  for (let i = 0; i < 400; i++) {
    const wx = random() * 17 - 8.5, sx = wx + random() - 0.5, far = NEAR + random() * (FAR - NEAR)
    const wy = -Math.sqrt(Math.max(0, far * far - (wx - sx) ** 2)), e = elbow(sx, 0, wx, wy, random() * Math.PI)
    assert.ok(Math.abs(Math.hypot(e.x - sx, e.y, e.z) - ARM.upper) < 1e-6)
    assert.ok(Math.abs(Math.hypot(e.x - wx, e.y - wy, e.z) - ARM.forearm) < 1e-6)
  }
})

test('the elbow points toward the middle, and neither it nor the shoulder leaves the screen or comes up over the rail', () => {
  for (let wx = -8; wx <= 8; wx += 0.25) for (let deep = NEAR; deep < FAR; deep += 0.25) {
    const sx = wx + stand(deep) * (wx > 0 ? 1 : -1), e = elbow(sx, -ARM.neck, wx, -ARM.neck - deep, wx > 0 ? Math.PI : 0)
    assert.ok(Math.abs(sx) < 8.8 && Math.abs(e.x) < 8.7, `elbow at ${e.x.toFixed(2)} for a wrist at ${wx}`)
    assert.ok(e.y < -ARM.neck, `elbow above the shoulder for a wrist at ${wx}, ${deep.toFixed(2)} below`)
  }
})

test('out of reach, the arm is stretched toward the target', () => {
  const e = elbow(0, 0, 0, -20, 0)
  assert.ok(Math.abs(e.x) < 1e-3 && Math.abs(e.y + ARM.upper) < 1e-3)
})

test('a thrown letter always comes to rest on the floor, and never on its head', () => {
  const random = seeded(11)
  for (let i = 0; i < 300; i++) {
    const b: Box = { x: random() * 10 - 5, y: 1.5, angle: 0, vx: random() * 16 - 8, vy: random() * 14, spin: random() * 20 - 10, w: 0.8, h: 1.5, still: 0 }
    let t = 0
    while (!fall(b, 1 / 60, 9) && t < 8) t += 1 / 60
    assert.ok(t < 8, `throw ${i} never settled`)
    assert.ok(Math.abs(b.x) <= 9)
    assert.ok(Math.abs(wrap(b.angle)) < 3, `throw ${i} rests on its head`)
    assert.ok(Math.abs(b.y - (Math.abs(b.angle) > 1 ? b.w : b.h)) < 1e-9)
  }
})
