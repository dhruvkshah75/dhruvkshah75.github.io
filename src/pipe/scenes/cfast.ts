import * as THREE from 'three'
import type { Scene } from '../stage.ts'
import { createStudio, GlowBars, span } from '../studio.ts'

const TESTS = 6, ROW = 17, N = TESTS * ROW
/** Seconds each sample takes to run through its row. */
const TIME = [1.05, 1.5, 0.9, 2.1, 1.7, 2.700]
const GO = 1.3, LOOP = 7.800

/** One push starts six rows of dominoes, one per sample. A row that runs to the end is accepted. */
export function cfast(renderer: THREE.WebGLRenderer, side: number, accent: string): Scene {
  const studio = createStudio(renderer, 'dark', { at: [0.45, 0.25, 0.1], yaw: 25, pitch: 33, dist: 23.5 }, side)
  const rows = new GlowBars(studio, N, [0.1, 1.02, 0.5], { round: 0.025, foot: 0.16, mirror: 0.2 })
  const verdicts = new GlowBars(studio, TESTS, [0.26, 1, 0.5], { round: 0.05, foot: 0.5, mirror: 0.32 })
  const hand = new GlowBars(studio, 1, [0.16, 1.5, TESTS * 0.86], { round: 0.05, foot: 0.5, mirror: 0.3 })
  hand.tint(0, '#cfd6df')
  const PASS = new THREE.Color(accent), FAIL = new THREE.Color('#e5533d'), OFF = new THREE.Color('#1a1f27'), WHITE = new THREE.Color('#dfe4ea'), c = new THREE.Color()
  const X = (k: number) => -3.300 + k * 0.4, Z = (row: number) => (row - (TESTS - 1) / 2) * 0.86
  let clock = 0, run = 0

  return {
    tone: 'dark',
    bar: 0.5,
    resize: studio.resize,
    draw: studio.draw,
    act() {
      clock = 0.55
      run++
    },
    update(_time, dt) {
      studio.look()
      clock += dt
      if (clock > LOOP) {
        clock = 0
        run++
      }
      const reset = clock - 6.3
      // Compile, then one push for all six
      const push = span(clock, 0.55, GO) - span(clock, GO + 0.15, GO + 0.8)
      hand.put(0, X(0) - 1.35 + push * 1.05, 0, 0, { sy: span(clock, 0.1, 0.5) * (1 - span(clock, GO + 0.5, GO + 1)), sway: 0 })
      hand.done()
      for (let r = 0; r < TESTS; r++) {
        // Every other run the fifth sample gives a wrong answer part-way. The fix is in by the next one.
        const stops = r === 4 && run % 2 === 0 ? 10 : ROW
        for (let k = 0; k < ROW; k++) {
          const i = r * ROW + k, t = (clock - GO - (k / ROW) * TIME[r]) / 0.24
          const down = k < stops ? Math.min(Math.max(t, 0), 1) ** 2 : 0
          const rise = span(reset, (ROW - k) * 0.035, (ROW - k) * 0.035 + 0.45)
          const last = k === stops - 1
          const lean = down * (1 - rise) * (last && stops === ROW ? 1.46 : last ? 0.62 : 1.16)
          rows.put(i, X(k), 0, Z(r), { rz: -lean, sway: down ? 0 : 0.8 })
          const wrong = stops < ROW && t > 0 && k >= stops - 1
          rows.tint(i, c.copy(WHITE).lerp(PASS, down * (1 - rise) * 0.55).lerp(FAIL, wrong ? (1 - rise) * 0.9 : 0))
        }
        const end = GO + (stops / ROW) * TIME[r] + 0.2, lit = span(clock, end, end + 0.18) * (1 - span(reset, 0.2, 0.6))
        verdicts.put(r, X(ROW) + 0.75, 0, Z(r), { sy: 0.3 + lit * (0.5 + (TIME[r] / 2.700) * 1.1), sway: 0.5 })
        verdicts.tint(r, c.copy(OFF).lerp(stops === ROW ? PASS : FAIL, lit))
      }
      rows.done()
      verdicts.done()
    },
  }
}
