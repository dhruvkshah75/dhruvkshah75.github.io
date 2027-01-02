// cfast: a terminal. The command is typed, the solution is compiled, and one test after the other passes, each with its time
// and its memory.
import { Group, type Object3D } from 'three'
import { Kit } from '../ink/kit.ts'
import { Structure } from '../ink/stage.ts'
import { INK, MONO, PAPER, block, screen, tick, write } from './screen.ts'
import { card, clamp, click, ground, part, type MakeThing } from './thing.ts'

const W = 52, H = 35, BAR = 4, DEEP = 1.8, LOOP = 9.6
const COMMAND = 'cfast test a.cpp'
/** Made up, as the drawing has to show something: milliseconds and megabytes. */
const TESTS = [[31, 3.4], [46, 3.6], [62, 3.6], [28, 3.4], [184, 7.9]] as const
const ROW = 3.45, TOP = BAR + 9.6, AT = (i: number) => 2.7 + i * 0.72

const dots = (c: CanvasRenderingContext2D, colour: string) => { for (let i = 0; i < 3; i++) { c.fillStyle = colour; c.beginPath(); c.arc(2.2 + i * 1.7, BAR / 2, 0.52, 0, 7); c.fill() } }

export const terminal: MakeThing = () => {
  const root = new Group(), still = new Structure(), g = new Kit()
  ground(g)
  still.part(g)
  root.add(still)
  /** A window that stands in space: a slab with a screen on its front. */
  const panel = (w: number, h: number, x: number, y: number, z: number, paint: (c: CanvasRenderingContext2D) => void, rows = 0) => {
    const s = new Structure(), k = new Kit(), at = new Group()
    k.prism(card(w, h, 1.5), -DEEP, 0, { soft: 30, side: { shade: -0.12 } })
    s.part(k, at)
    const face = screen(s.own, w - 0.5, h - 0.5, paint, 26, rows)
    face.mesh.position.z = 0.03
    at.add(face.mesh)
    at.position.set(x, y, z)
    s.add(at)
    root.add(s)
    return { s, at, face }
  }
  let now = 0
  const shell = panel(W, H, 0, H / 2 + 1, 0, (c) => {
    const w = W - 0.5, h = H - 0.5
    block(c, 0, 0, w, h, 0, INK)
    block(c, 0, 0, w, BAR, 0, PAPER)
    block(c, 0, BAR - 0.16, w, 0.16)
    dots(c, INK)
    write(c, 'Terminal', w / 2, BAR / 2 + 0.6, 1.75, { align: 'center' })
    const line = (text: string, x: number, y: number, align: CanvasTextAlign = 'left', weight = 500) => write(c, text, x, y, 1.95, { font: MONO, weight, colour: PAPER, align })
    const typed = COMMAND.slice(0, Math.floor(clamp((now - 0.3) / 1.1) * COMMAND.length)), y = BAR + 3.3
    line('$', 2, y, 'left', 700)
    line(typed, 4.2, y, 'left', 700)
    if (now < 1.5 && Math.floor(now * 2.6) % 2 === 0) { c.font = `700 1.95px ${MONO}`; block(c, 4.3 + c.measureText(typed).width, y - 1.55, 1.05, 2, 0, PAPER) }
    if (now > 1.6) line(now > 2.3 ? 'compiled a.cpp' : 'compiling a.cpp' + '.'.repeat(1 + (Math.floor(now * 8) % 3)), 2, y + 2.9)
    let passed = 0
    TESTS.forEach(([ms, mb], i) => {
      const t = now - AT(i), v = TOP + i * ROW + 1.75
      if (t < 0) return
      const done = t > 0.5
      line(`Test ${i + 1}`, 2, v, 'left', 700)
      if (!done) {
        // While it runs, a bar fills.
        c.strokeStyle = PAPER
        c.lineWidth = 0.16
        c.strokeRect(11.5, v - 1.25, 18, 1.1)
        block(c, 11.5, v - 1.25, 18 * clamp(t / 0.5), 1.1, 0, PAPER)
        return
      }
      passed++
      line('passed', 11.5, v)
      line(`${ms} ms`, 30, v, 'right')
      line(`${mb.toFixed(1)} MB`, 40, v, 'right')
    })
    if (passed === TESTS.length && now > AT(TESTS.length) + 0.1) line(`${passed} of ${TESTS.length} passed`, 2, h - 1.9, 'left', 700)
  }, 46)

  // For each test a tile that turns over when it has passed
  const tiles = new Structure(), t = new Kit(), faces: Object3D[] = []
  t.prism(card(3, 3, 0.5, 3), -0.5, 0.5, { soft: 30, side: { shade: -0.1 } })
  let first: Group | undefined
  TESTS.forEach((_, i) => {
    const tile = new Group()
    if (first) tiles.share(first, tile)
    else first = tiles.part(t, tile)
    const sign = screen(tiles.own, 2.6, 2.6, (c) => tick(c, 1.3, 1.32, 1.05), 40)
    sign.show('tick')
    sign.mesh.position.z = -0.52
    sign.mesh.rotation.y = Math.PI
    tile.add(sign.mesh)
    tile.position.set(W / 2 - 4.1, H + 1 - 0.25 - TOP - i * ROW - 1.1, 0.9)
    tiles.add(tile)
    faces.push(tile)
  })
  root.add(tiles)

  function show(time: number) {
    now = time % LOOP
    shell.face.show(`${Math.floor(now * 14)}`)
    faces.forEach((tile, i) => {
      const turn = click((now - AT(i) - 0.5) / 0.4) - part(now, LOOP - 0.45, LOOP - 0.1)
      tile.rotation.y = Math.PI * turn
      tile.position.z = 0.9 + Math.sin(clamp((now - AT(i) - 0.5) / 0.4) * Math.PI) * 2.2
      tile.visible = now > AT(i)
    })
  }
  show(0)
  return {
    root, forget() { shell.face.forget(); show(now) },
    view: { at: [1.5, 18, 0], wide: 62, high: 44, turn: 19, tilt: 8, far: 2.2, reach: 56, rim: 16 },
    step: (t) => show(t),
  }
}
