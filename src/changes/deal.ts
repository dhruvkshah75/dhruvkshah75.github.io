// To the list of projects: the card with his tools lifts off and turns into what it says, a stack. The stack deals one
// card for each project, they turn over and fall into their rows, and its last card flies up and is the heading.
import { Euler, Scene } from 'three'
import { board, type Place } from './board.ts'
import { card, sheet } from './props.ts'
import { arch, ease, mix, span } from './shine.ts'
import type { Change, Kit } from './stage.ts'

/** The stack is there, the first card is dealt, and so much later the next; one is on its way for so long. Then the heading. */
const STACK = 0.3, FIRST = 0.28, EACH = 0.054, FLIGHT = 0.27, LAST = 0.66
/** How far the stack leans back, as if it lay on a table. */
const LEAN = -0.86
/** How a card lies on it, with its face down. From there it tips forward until one sees its face. */
const OVER = Math.PI + LEAN
const MOST = 9

export function deal({ w, h, far, shared }: Kit): Change {
  const scene = new Scene(), shape = card(8), box = board(scene, shared, shape, 1), cards = Array.from({ length: MOST }, (_, i) => board(scene, shared, shape, 2 + i))
  // What is beside the card with the tools leaves to the left. Once the cards are up, the ground is a little darker than they are.
  const wall = { value: 0 }, gone = { value: 0 }, left = { value: box.place.value.clone() }
  scene.add(sheet(shared, `uniform float wall, gone; uniform vec4 left;//---
    vec2 q = at + vec2(gone * size.x, 0.);
    if (q.x < size.x && any(greaterThan(abs(q - left.xy), left.zw + 1.))) c = old(q);
    c *= mix(vec3(1.), vec3(.9, .885, .935), wall);`, { uniforms: { wall, gone, left } }))

  box.face.value = shared.forest.value
  // Paper does not mirror much, or one could not read what is on it.
  for (const c of cards) {
    c.gloss.value = 0.1
    c.shaped.value = 0.2
  }
  box.gloss.value = 0.25

  /** A card of the stack. On a tall screen it may take more of the width. */
  const wide = Math.min(w * 0.64, h * 0.52), high = wide * 0.6, round = wide * 0.07, thin = wide * 0.016
  const at = { x: 0, y: h * 0.235, z: far * 0.1 }
  const whole: Place = { x: 0, y: 0, w, h, round: 0 }
  let from = whole, title = whole, rows: Place[] = []
  const turn = new Euler()

  /** The shadow on the wall behind. The higher something is, the softer it gets, and the farther off. */
  function shadow(b: typeof box, dark: number) {
    const { x, y, z } = b.mesh.position, up = Math.max(0, z)
    b.under.position.set(x + up * 0.14, y - up * 0.24, 0.5)
    b.under.rotation.z = b.mesh.rotation.z
    b.thin.value.x = Math.abs(Math.cos(b.mesh.rotation.y))
    b.thin.value.y = Math.abs(Math.cos(b.mesh.rotation.x))
    b.soft.value = 8 + up * 0.25
    b.dark.value = dark
  }

  return {
    scene,
    begin(old, next) {
      // Coming from somewhere else, the whole page becomes the stack.
      from = old('.about .panel')[0] ?? whole
      title = next('.panel')[0] ?? whole
      rows = next('.names > li:not(.bar)').filter((r) => r.y < h - 4).slice(0, MOST)
      left.value.set(from.x + from.w / 2, from.y + from.h / 2, from.w / 2, from.h / 2)
      rows.forEach((r, i) => cards[i].show(1, r))
    },
    set(t) {
      const there = rows.length
      gone.value = span(t, 0, 0.25) ** 2.2
      wall.value = ease(span(t, 0.04, 0.24)) * (1 - ease(span(t, 0.84, 1)))

      // The card with the tools, then the stack, then the heading
      const k = ease(span(t, 0, STACK)), m = ease(span(t, LAST, 0.97)), dealt = Math.min(there, Math.max(0, (t - FIRST) / EACH))
      const upright = from.h > from.w
      box.layers.value = Math.max(1, Math.ceil(there + 1 - dealt))
      const deep = thin * (there + 1 - dealt) * ease(span(k, 0.1, 0.7)) * (1 - ease(span(m, 0, 0.5)))
      if (m <= 0) {
        // It lies down on its side while it turns over, so that what is on it is not squeezed.
        box.show(0, from, true)
        box.size(mix(from.w, upright ? high : wide, k), mix(from.h, upright ? wide : high, k), deep, mix(from.round, round, k))
        turn.set(LEAN * k, Math.PI * k, upright ? (-Math.PI / 2) * k : 0)
        box.mesh.position.set(mix(from.x + from.w / 2 - w / 2, at.x, k), mix(h / 2 - from.y - from.h / 2, at.y, k), at.z * k + arch(k) * far * 0.08)
      } else {
        const grow = ease(span(m, 0.3, 1))
        box.show(1, title)
        box.size(mix(wide, title.w, grow), mix(high, title.h, grow), deep, mix(round, title.round, grow))
        turn.set(OVER * (1 - m), 0, 0)
        box.mesh.position.set(mix(at.x, title.x + title.w / 2 - w / 2, m), mix(at.y, h / 2 - title.y - title.h / 2, m), at.z * (1 - m))
      }
      box.mesh.rotation.copy(turn)
      shadow(box, 0.3 * ease(span(t, 0, 0.14)) * (1 - ease(span(m, 0.6, 1))))

      cards.forEach((c, i) => {
        const u = span(t, FIRST + i * EACH, FIRST + i * EACH + FLIGHT), r = rows[i], on = !!r && u > 0
        c.mesh.visible = c.under.visible = on
        if (!on) return
        // It tips forward off the stack, turns over on the way, and only gets as wide as its row when it lies over it.
        const go = ease(span(u, 0, 0.8)), grow = ease(span(u, 0.42, 1)), side = i % 2 ? 1 : -1, apart = Math.min(3, r.h * 0.05) * wall.value
        c.size(mix(wide, r.w, grow), mix(high, r.h, grow) - apart, thin * (1 - ease(span(u, 0.75, 1))), mix(round, Math.min(r.h * 0.32, 22), grow))
        c.mesh.position.set(mix(at.x, r.x + r.w / 2 - w / 2, go) + arch(span(u, 0, 0.8)) * side * w * 0.05, mix(at.y, h / 2 - r.y - r.h / 2, go), mix(at.z + thin * 2, 0, ease(span(u, 0.3, 1))) + arch(span(u, 0, 0.75)) * high * 0.8)
        c.mesh.rotation.set(OVER * (1 - ease(span(u, 0.04, 0.78))), 0, arch(span(u, 0, 0.78)) * side * -0.13)
        shadow(c, 0.26 * (1 - ease(span(u, 0.72, 1))))
      })
    },
    dispose() {
      shape.dispose()
      for (const b of [box, ...cards]) b.dispose()
    },
  }
}
