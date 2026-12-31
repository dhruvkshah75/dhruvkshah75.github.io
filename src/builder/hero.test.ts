import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fall, wrap, type Box } from './fall.ts'
import { ARM, handAt, reach, SCALE, stand } from './reach.ts'
import { seeded } from '../shared/random.ts'

test('the hand gets where it is sent, with the tilt it was given', () => {
  const random = seeded(3)
  for (let i = 0; i < 400; i++) {
    const x = random() * 16 - 8, y = 0.8 + random() * 4, tilt = (random() - 0.5) * 1.2, sy = 7.6
    const sx = stand(sy, x, y, tilt, 19), at = handAt(sx, sy, reach(sx, sy, x, y, tilt))
    assert.ok(Math.hypot(at.x - x, at.y - y) < 0.05, `asked for ${x.toFixed(2)} ${y.toFixed(2)}, got ${at.x.toFixed(2)} ${at.y.toFixed(2)}`)
    assert.ok(Math.abs(at.tilt - tilt) < 1e-6)
  }
})

test('out of reach, the arm points at the target and is stretched', () => {
  const { elbow } = reach(0, 9, 0, -20, 0)
  assert.ok(Math.abs(elbow) < 0.1)
  assert.ok(Math.abs(handAt(0, 9, reach(0, 9, 0, -20, 0)).x) < 0.2)
  assert.ok((ARM.upper + ARM.forearm + ARM.hand) * SCALE < 9)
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
