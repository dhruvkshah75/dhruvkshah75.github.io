// To his studies: the page is cut into columns, they fall into disorder, and a merge sort puts them right. They stand as
// high as their number, like the bars in every book on algorithms. Once they are in order they rise, and are a page.
import { BoxGeometry, InstancedBufferAttribute, Mesh, Scene, ShaderMaterial, Vector3 } from 'three'
import { seeded } from '../shared/random.ts'
import { pieces, sheet, turning } from './props.ts'
import { arch, ease, mix, out, shine, span } from './shine.ts'
import type { Change, Kit } from './stage.ts'

const vertex = /* glsl */ `${turning}
  attribute float was;      // its place on the old page
  attribute float rank;     // its place on the next one
  attribute vec4 now;       // where it is: x, how far it has dropped, how far it is lifted, and its turn
  uniform vec3 bar;         // its size
  varying vec3 vAt, vNormal, vSide;
  varying vec2 vOn;
  varying float vHigh;
  void main() {
    vec3 local = position * bar;
    local.z -= bar.z * .5;
    mat3 turn = about(vec3(0., 1., 0.), now.w);
    local.z += bar.z * .5;
    vAt = vec3(now.x, -now.y, now.z - bar.z * .5) + turn * local;
    vNormal = turn * normal;
    vSide = normal;
    float down = (.5 - position.y) * bar.y;
    vOn = normal.z < -.5 ? vec2((rank + .5 - position.x) * bar.x, down) : vec2((was + .5 + position.x) * bar.x, down);
    vHigh = down;
    gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
  }`
const fragment = /* glsl */ `${shine}
  uniform vec3 bar;
  uniform float cap;
  varying vec3 vAt, vNormal, vSide;
  varying vec2 vOn;
  varying float vHigh;
  void main() {
    vec3 c = vSide.z > .5 ? old(vOn) : vSide.z < -.5 ? next(vOn) : violet;
    // A cap on each, so the steps can be read
    if (abs(vSide.z) > .5 && vHigh < cap) c = violet;
    gl_FragColor = vec4(lit(c, normalize(vNormal), normalize(vec3(0., 0., far) - vAt), .6), 1.);
  }`

/** For each number, where it stands at the start and after every round of a merge sort. */
export function rounds(numbers: number[]) {
  const steps = [numbers]
  for (let run = 1; run < numbers.length; run *= 2) {
    const before = steps.at(-1)!, after: number[] = []
    for (let i = 0; i < before.length; i += run * 2) after.push(...before.slice(i, i + run * 2).sort((a, b) => a - b))
    steps.push(after)
  }
  return steps.map((order) => order.reduce<number[]>((at, n, i) => ((at[n] = i), at), []))
}

export function sort({ w, h, shared }: Kit): Change {
  const count = w > h ? 32 : 16, wide = w / count, random = seeded(23), order = Array.from({ length: count }, (_, i) => i)
  for (let i = count - 1; i > 0; i--) {
    const k = Math.floor(random() * (i + 1))
    ;[order[i], order[k]] = [order[k], order[i]]
  }
  const steps = rounds(order), now = new InstancedBufferAttribute(new Float32Array(count * 4), 4)
  const geometry = pieces(new BoxGeometry(1, 1, 1), count, { was: [1, steps[0]], rank: [1, steps[0].map((_, i) => i)] })
  geometry.setAttribute('now', now)
  const cap = { value: 0 }, mesh = new Mesh(geometry, new ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: { ...shared, cap, bar: { value: new Vector3(wide, h, wide * 0.5) } } }))
  mesh.frustumCulled = false
  const scene = new Scene()
  scene.add(sheet(shared, 'c = mist;'), mesh)
  /** The rounds run between these two moments. */
  const from = 0.27, to = 0.76

  return {
    scene,
    set(t) {
      cap.value = Math.min(wide * 0.2, h * 0.012) * ease(span(t, 0.08, 0.2)) * (1 - ease(span(t, 0.84, 0.97)))
      const round = span(t, from, to) * (steps.length - 1), i = Math.min(steps.length - 2, Math.floor(round)), k = ease(span(round - i, 0.06, 0.94))
      for (let rank = 0; rank < count; rank++) {
        const start = steps[0][rank], a = steps[i][rank], b = steps[i + 1][rank], x = mix(a, b, k)
        const fall = span(t, 0.01 + (start / count) * 0.1, 0.16 + (start / count) * 0.1), rise = ease(span(t, 0.75 + (rank / count) * 0.1, 0.9 + (rank / count) * 0.1))
        const drop = h * 0.74 * (1 - (rank + 0.7) / count) * out(fall, 2.4) * (1 - rise)
        // Whoever goes farther passes in front.
        const lift = arch(k) * Math.abs(b - a) * wide * 0.5 * (b > a ? 1 : 0.45) + arch(fall) * wide * 1.6
        now.setXYZW(rank, (x + 0.5) * wide - w / 2, drop, lift, Math.PI * ease(span(fall, 0, 0.8)))
      }
      now.needsUpdate = true
    },
    dispose() { geometry.dispose(); mesh.material.dispose() },
  }
}
