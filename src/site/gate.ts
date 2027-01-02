// The name is written on two doors. Closed, they look exactly like the page: the words on them are where the browser has
// put them, down to the dot. When one scrolls they swing open between the two names, and the city lies behind them.
import { CanvasTexture, DoubleSide, GLSL3, Group, LinearFilter, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three'
import { Kit, PLAIN, SOLID, type V2, type V3 } from '../ink/kit.ts'
import { Structure } from '../ink/stage.ts'
import { letters } from './letters.ts'

/** How far in front of the eye the doors stand, and how thick they and the letters are. */
const AWAY = 40, THICK = 1.1, RAISED = 0.75

/** The outline of a letter as rings of points. Curves are cut into short lines. */
function rings(path: string): V2[][] {
  const out: V2[][] = []
  for (const [, c, rest] of path.matchAll(/([MLQ])([^MLQ]*)/g)) {
    const n = rest.trim().split(/\s+/).map(Number)
    if (c === 'M') out.push([[n[0], n[1]]])
    else if (c === 'L') out.at(-1)!.push([n[0], n[1]])
    else {
      const ring = out.at(-1)!, [x, y] = ring.at(-1)!
      for (let i = 1; i <= 7; i++) { const t = i / 7, u = 1 - t; ring.push([u * u * x + 2 * u * t * n[0] + t * t * n[2], u * u * y + 2 * u * t * n[1] + t * t * n[3]]) }
    }
  }
  // The first point comes again at the end of some of them.
  return out.map((r) => r.filter((p, i) => { const q = r[(i + 1) % r.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4 }))
}

const wordVertex = /* glsl */ `out vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`
const wordFragment = /* glsl */ `precision highp float; in vec2 vUv; out vec4 color; uniform sampler2D uWord; uniform vec3 uText; void main() { color = vec4(uText, texture(uWord, vUv).a); }`

export interface Eye { x: number; y: number; z: number; fov: number }

export function createGate(name: HTMLElement, text: readonly [number, number, number]) {
  const root = new Group(), doors = [new Group(), new Group()], raised: Group[] = [], made: { free(): void }[] = []
  root.add(...doors)
  root.visible = false
  const walls: Structure[] = [], rims: Structure[] = [], colour = { value: new Vector3(...text) }

  /** Where the text of an element starts, and where its line stands. */
  function measure(el: Element) {
    const node = [...el.childNodes].find((n) => n.nodeType === 3)!, range = document.createRange(), style = getComputedStyle(el), word = node.textContent!
    const c = document.createElement('canvas').getContext('2d')!
    c.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    const up = c.measureText(word).fontBoundingBoxAscent
    const at = [...word].map((letter, i) => {
      range.setStart(node, i)
      range.setEnd(node, i + 1)
      const r = range.getBoundingClientRect()
      return { letter, x: r.left, base: r.top + up, top: r.top, height: r.height, right: r.right }
    })
    return { word, at, size: parseFloat(style.fontSize), font: c.font, spacing: style.letterSpacing, up }
  }

  function build(eye: Eye, width: number, height: number) {
    for (const m of made.splice(0)) m.free()
    walls.length = rims.length = raised.length = 0
    for (const d of doors) d.clear()
    const unit = (2 * AWAY * Math.tan((eye.fov * Math.PI) / 360)) / height
    const words = [...name.querySelectorAll('h1 span')].map(measure), role = [...name.querySelectorAll('.measure span')], roles = role.map(measure)
    // The doors part in the gap between the two words of the role.
    const split = (roles[0].at.at(-1)!.right + roles[1].at[0].x) / 2
    const px = (x: number) => (x - width / 2) * unit, py = (y: number) => (height / 2 - y) * unit
    const edges = [px(-width * 0.04), px(split), px(width * 1.04)], all = words.flatMap((w) => w.at.map((l) => ({ ...l, size: w.size })))
    root.position.set(eye.x, eye.y, eye.z - AWAY)

    doors.forEach((door, side) => {
      const hinge = side ? edges[2] : edges[0], x = (v: number) => px(v) - hinge
      door.position.set(hinge, 0, 0)
      const wall = new Structure(), k = new Kit(), high = height * unit * 1.5
      const from = (side ? edges[1] : edges[0]) - hinge, to = (side ? edges[2] : edges[1]) - hinge
      k.use({ mode: PLAIN, shade: 0.5 }, () => k.box((from + to) / 2, -high / 2, -THICK / 2, to - from, high, THICK, { bottom: true }))
      wall.part(k)
      walls.push(wall)
      // The fronts of the letters are as dark as the words. Their sides are hatched like everything else.
      const fronts = new Structure(), sides = new Structure(), f = new Kit(), s = new Kit()
      for (const l of all) {
        if ((l.x + l.right) / 2 > split !== !!side) continue
        const [outline, ...holes] = rings(letters[l.letter]).map((r) => r.map(([a, b]): V2 => [x(l.x) + a * l.size * unit, py(l.base) + b * l.size * unit]))
        f.use({ mode: SOLID }, () => f.prism(outline, 0, RAISED, { holes, back: false, sides: false }))
        s.use({ shade: -0.06 }, () => s.prism(outline, 0, RAISED - 0.01, { holes, front: false, back: false, soft: 30 }))
      }
      const { at, size, word, font, up } = roles[side], em = size, w = Math.max(1.5, 0.065 * em)
      const box = role[side].getBoundingClientRect(), mid = box.top + box.height / 2
      // The line that measures the name, with its two strokes at the end
      const end = side ? box.right : box.left, near = side ? at.at(-1)!.right + 0.85 * em : at[0].x - 0.85 * em, z = 0.03
      const quad = (pts: V3[]) => k2.face(pts), k2 = new Kit()
      k2.use({ mode: SOLID }, () => {
        const [a, b] = side ? [near, end] : [end, near], flat = (x0: number, y0: number, x1: number, y1: number) => quad([[x(x0), py(y1), z], [x(x1), py(y1), z], [x(x1), py(y0), z], [x(x0), py(y0), z]])
        flat(a, mid - w / 2, b, mid + w / 2)
        flat(end - w / 2, mid - 0.55 * em, end + w / 2, mid + 0.55 * em)
        const r = 0.36 * em, n = (w / 2) * Math.SQRT1_2
        quad([[x(end - r + n), py(mid + r + n), z], [x(end + r + n), py(mid - r + n), z], [x(end + r - n), py(mid - r - n), z], [x(end - r - n), py(mid + r - n), z]])
      })
      const lines = new Structure()
      lines.part(k2)
      fronts.part(f)
      fronts.tint(colour.value)
      sides.part(s)
      // The role is written onto the door with the same type.
      const dots = Math.min(3, devicePixelRatio * 1.5), pad = 4, c = document.createElement('canvas'), wide = at.at(-1)!.right - at[0].x, tall = at[0].height
      c.width = Math.ceil((wide + pad * 2) * dots)
      c.height = Math.ceil((tall + pad * 2) * dots)
      const pen = c.getContext('2d')!
      pen.scale(dots, dots)
      pen.font = font
      pen.fillText(word, pad, pad + up)
      const map = new CanvasTexture(c)
      map.minFilter = LinearFilter
      map.generateMipmaps = false
      const plane = new PlaneGeometry((c.width / dots) * unit, (c.height / dots) * unit)
      const ink = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: wordVertex, fragmentShader: wordFragment, uniforms: { uWord: { value: map }, uText: colour }, transparent: true, depthWrite: false, side: DoubleSide })
      const paper = new Mesh(plane, ink)
      paper.position.set(x(at[0].x - pad) + ((c.width / dots) * unit) / 2, py(at[0].top - pad) - ((c.height / dots) * unit) / 2, 0.04)
      paper.renderOrder = 3
      const words = new Group()
      words.add(lines, sides, fronts, paper)
      raised.push(words)
      rims.push(sides)
      door.add(wall, words)
      made.push({ free() { map.dispose(); plane.dispose(); ink.dispose(); for (const g of [wall, lines, sides, fronts]) g.free() } })
    })
  }

  return {
    root, build,
    /** Opens them: 0 is closed, 1 is open so far that one can pass. `up` is how far the words stand out from them. */
    open(v: number, up = 1) {
      const a = v * 1.78
      // Flat, they are exactly where they are on the page, so that nothing jumps when it begins.
      for (const w of raised) w.scale.z = 0.04 + 0.96 * up
      for (const r of rims) r.own.uLine.value = Math.min(1, up * 3)
      doors[0].rotation.y = a
      doors[1].rotation.y = -a
      // Closed, they must not show that they are doors.
      for (const w of walls) { w.own.uLine.value = Math.min(1, v * 40); w.own.uFill.value = Math.min(1, v * 12) }
    },
  }
}
