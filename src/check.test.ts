// Run with: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Cluster } from './cluster.ts'
import { about, projects } from './content/data.ts'
import { cadence, HIPS, PAW, paw, reach, SHIN, THIGH } from './gait.ts'
import { COLS, Grid, hues, programs, ROWS } from './programs.ts'

test('every project has a program, a light of its own, and a skill from the stack', () => {
  const skills = new Set(about.stack.flatMap((s) => s.items))
  for (const p of projects) {
    assert.ok(programs[p.slug], `no program for ${p.slug}`)
    assert.ok(hues[p.slug], `no light for ${p.slug}`)
    assert.ok(p.built.some((b) => skills.has(b)), `${p.slug} shares no skill with the stack`)
  }
})

test('programs survive hours of ticks and random clicks', () => {
  for (const [name, make] of Object.entries(programs)) {
    const program = make()
    const g = new Grid()
    const seen = new Set<string>()
    for (let i = 0; i < 8000; i++) {
      if (i % 41 === 0) program.poke(Math.random() * COLS, Math.random() * ROWS)
      program.tick(g)
      if (i % 97 === 0) seen.add(g.data.join())
    }
    assert.ok(seen.size > 4, `${name} is not animating`)
  }
})

const run = (c: Cluster, seconds: number, each = () => {}) => {
  for (let i = 0; i < seconds * 60; i++) {
    c.tick(1 / 60)
    each()
  }
}

test('a crashed leader is replaced, and every rack gets its copy back', () => {
  for (let round = 0; round < 40; round++) {
    const c = new Cluster(12, 3)
    let elections = 0
    c.onSignal = (s) => s.kind === 'elected' && elections++
    run(c, 1)
    c.crash(3)
    assert.ok(c.leader < 0)
    run(c, 3)
    assert.ok(c.leader >= 0 && c.leader !== 3, 'nobody took over')
    assert.equal(elections, 1)
    assert.ok(c.term > 1)
    assert.ok(!c.racks[3].up, 'came back before anyone restarted it')
    c.restart(3)
    run(c, 3)
    assert.ok(c.racks.every((r) => r.up && r.synced), 'a rack never recovered')
  }
})

test('no leader without a majority, and never one that is down', () => {
  const c = new Cluster(6, 0)
  const watch = () => {
    if (c.leader < 0) return
    assert.ok(c.racks[c.leader].up, 'a dead rack is leading')
    assert.ok(c.quorum, 'leading without a majority')
  }
  for (let round = 0; round < 60; round++) {
    for (let i = 0; i < 6; i++) if (Math.random() < 0.6) c.crash(i)
    run(c, 2, watch)
  }
  run(c, 25, watch)
  assert.ok(c.leader >= 0 && c.racks.every((r) => r.synced), 'the cluster never came back')
})

test('the legs reach the ground at every speed, and planted paws do not slide', () => {
  for (const speed of [0.3, 1, 1.6, 2.4, 3.2, 4.7]) {
    for (let leg = 0; leg < HIPS.length; leg++) {
      const step = 1e-3
      for (let s = 0; s < 1; s += step) {
        const a = paw(leg, s, speed)
        const b = paw(leg, s + step, speed)
        const hip = 0.44
        const bend = reach(a.x, a.y + PAW - hip)
        const x = THIGH * Math.sin(bend.thigh) + SHIN * Math.sin(bend.shin)
        const y = -THIGH * Math.cos(bend.thigh) - SHIN * Math.cos(bend.shin)
        assert.ok(Math.hypot(x - a.x, y - (a.y + PAW - hip)) < 0.012, `leg ${leg} misses its paw at ${speed} m/s`)
        assert.ok(a.y >= 0)
        if (a.down && b.down && b.x < a.x) {
          const back = ((a.x - b.x) / step) * cadence(speed)
          assert.ok(Math.abs(back - speed) < 0.01, `paw slides: ${back} vs ${speed}`)
        }
      }
    }
  }
})
