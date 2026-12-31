import assert from 'node:assert/strict'
import { test } from 'node:test'
import { seeded } from '../shared/random.ts'
import { Queue } from './queue.ts'

test('no task is lost, however many workers crash', () => {
  const random = seeded(1)
  const q = new Queue(2, 5, () => 1.5)
  const done = new Set<number>()
  q.onDone = (t) => done.add(t.id)
  let pushed = 0
  for (let i = 0; i < 20000; i++) {
    if (random() < 0.05) q.push(), pushed++
    if (random() < 0.01) q.crash(q.workers[Math.floor(random() * q.workers.length)])
    q.step(1 / 30)
    assert.equal(q.waiting.length + q.workers.filter((w) => w.task).length + q.finished, pushed)
    assert.ok(q.workers.length <= 5)
    assert.equal(new Set(q.workers.map((w) => w.slot)).size, q.workers.length)
    assert.ok(q.workers.filter((w) => w.leader).length <= 1)
  }
  for (let i = 0; i < 6000 && q.finished < pushed; i++) q.step(1 / 30)
  assert.equal(done.size, pushed)
})

test('workers scale up for a deep queue and back down when it is empty', () => {
  const q = new Queue(2, 5, () => 1)
  q.push(12)
  for (let i = 0; i < 60; i++) q.step(1 / 30)
  assert.equal(q.workers.length, 5)
  for (let i = 0; i < 1500; i++) q.step(1 / 30)
  assert.equal(q.finished, 12)
  assert.equal(q.workers.length, 2)
})

test('a new leader is elected when the leader goes down', () => {
  const q = new Queue(3, 5, () => 1)
  for (let i = 0; i < 90; i++) q.step(1 / 30)
  const first = q.workers.find((w) => w.leader)!
  q.crash(first)
  for (let i = 0; i < 60; i++) q.step(1 / 30)
  const second = q.workers.find((w) => w.leader)!
  assert.ok(second && second.id !== first.id)
})
