// To the contact page: the page folds itself into a paper plane and flies away with the message.
//
// The sheet is folded as by hand. Each fold is a line on the sheet as it lies folded so far, and everything on one side
// of it turns around it. Where a fold runs across a piece, the piece is cut along it beforehand, so every crease is sharp.
import { BufferAttribute, BufferGeometry, DoubleSide, Euler, Mesh, Quaternion, Scene, ShaderMaterial, Vector3 } from 'three'
import { sheet } from './props.ts'
import { ease, mix, shine, span } from './shine.ts'
import type { Change, Kit } from './stage.ts'

type Spot = [x: number, y: number]
/** A line through a point, and the side of it that is folded: where the normal points. */
interface Fold { at: Spot; normal: Spot; /** Toward the viewer, or away. */ way: 1 | -1 }
interface Facet { /** Its corners on the flat page, and where they lie after the folds so far. */ page: Spot[]; lies: Spot[]; folds: number[] }

const side = (f: Fold, [x, y]: Spot) => (x - f.at[0]) * f.normal[0] + (y - f.at[1]) * f.normal[1]
const between = (a: Spot, b: Spot, t: number): Spot => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

/** Folds a sheet along each line in turn and returns its pieces, each with the folds it takes part in. */
export function crease(corners: Spot[], folds: Fold[]) {
  let facets: Facet[] = [{ page: corners, lies: corners, folds: [] }]
  folds.forEach((fold, n) => {
    const next: Facet[] = []
    for (const f of facets) {
      const halves: Record<'over' | 'under', { page: Spot[]; lies: Spot[] }> = { over: { page: [], lies: [] }, under: { page: [], lies: [] } }
      const put = (half: 'over' | 'under', page: Spot, lies: Spot) => { halves[half].page.push(page); halves[half].lies.push(lies) }
      f.lies.forEach((a, i) => {
        const k = (i + 1) % f.lies.length, b = f.lies[k], sa = side(fold, a), sb = side(fold, b)
        if (sa >= -1e-6) put('over', f.page[i], a)
        if (sa <= 1e-6) put('under', f.page[i], a)
        if (sa * sb < -1e-9) {
          const t = sa / (sa - sb), page = between(f.page[i], f.page[k], t), lies = between(a, b, t)
          put('over', page, lies)
          put('under', page, lies)
        }
      })
      const { over, under } = halves
      if (under.page.length > 2 && under.lies.some((p) => side(fold, p) < -1e-6)) next.push({ ...under, folds: f.folds })
      if (over.page.length > 2 && over.lies.some((p) => side(fold, p) > 1e-6)) next.push({
        page: over.page, folds: [...f.folds, n],
        // The next folds find it turned over, unless this one only bends it.
        lies: fold.way > 0 ? over.lies.map((p): Spot => { const d = side(fold, p) * 2; return [p[0] - fold.normal[0] * d, p[1] - fold.normal[1] * d] }) : over.lies,
      })
    }
    facets = next
  })
  return facets
}

const vertex = /* glsl */ `
  attribute vec2 on;
  varying vec2 vOn;
  varying vec3 vAt, vNormal;
  void main() {
    vOn = on;
    vAt = position;
    vNormal = normal;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
  }`
const fragment = /* glsl */ `${shine}
  varying vec2 vOn;
  varying vec3 vAt, vNormal;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(vec3(0., 0., far) - vAt);
    bool front = dot(n, v) > 0.;
    gl_FragColor = vec4(lit(front ? old(vOn) : violet, front ? n : -n, v, .5), 1.);
  }`
const shadow = /* glsl */ `
  attribute vec2 on;
  void main() {
    // Just behind the sheet, or the two would flicker while it still lies flat
    float z = max(position.z, 0.);
    gl_Position = projectionMatrix * viewMatrix * vec4(position.x + z * .3, position.y - z * .42, -3., 1.);
  }`

export function plane({ w, h, far, shared }: Kit): Change {
  // The nose is in the middle of the right edge; on a tall page, of the upper one.
  const tall = h > w, long = tall ? h : w, half = (tall ? w : h) / 2
  const turn = ([x, y]: Spot): Spot => (tall ? [-y, x] : [x, y])
  const nose = long / 2, ray = (degrees: number, up: 1 | -1, way: 1 | -1): Fold => {
    const a = (degrees * Math.PI) / 180
    return { at: turn([nose, 0]), normal: turn([Math.sin(a), Math.cos(a) * up]), way }
  }
  const keel = half * 0.2
  const folds: Fold[] = [
    ray(45, 1, 1), ray(45, -1, 1), ray(22.5, 1, 1), ray(22.5, -1, 1),
    // The wings, and then both halves along the middle
    { at: turn([0, keel]), normal: turn([0, 1]), way: -1 }, { at: turn([0, -keel]), normal: turn([0, -1]), way: -1 },
    { at: [0, 0], normal: turn([0, 1]), way: -1 }, { at: [0, 0], normal: turn([0, -1]), way: -1 },
  ]
  const facets = crease(([[-long / 2, -half], [long / 2, -half], [long / 2, half], [-long / 2, half]] as Spot[]).map(turn), folds)
  const axes = folds.map((f) => ({ at: new Vector3(...f.at, 0), axis: new Vector3(-f.normal[1], f.normal[0], 0) }))

  const on: number[] = [], own: Facet[] = []
  for (const f of facets) for (let i = 1; i < f.page.length - 1; i++) for (const k of [0, i, i + 1]) {
    on.push(f.page[k][0] + w / 2, h / 2 - f.page[k][1])
    own.push(f)
  }
  const places = new Float32Array(own.length * 3), normals = new Float32Array(own.length * 3), g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(places, 3))
  g.setAttribute('normal', new BufferAttribute(normals, 3))
  g.setAttribute('on', new BufferAttribute(new Float32Array(on), 2))
  const paper = new Mesh(g, new ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: shared, side: DoubleSide }))
  const shade = new Mesh(g, new ShaderMaterial({
    vertexShader: shadow, fragmentShader: 'uniform vec3 ink; uniform float dark; void main() { gl_FragColor = vec4(ink * dark, dark); }',
    uniforms: { ...shared, dark: { value: 0 } }, transparent: true, premultipliedAlpha: true, side: DoubleSide,
  }))
  // All of it lies at the same depth, so where it overlaps itself it is not darker.
  shade.renderOrder = 1
  paper.renderOrder = 2
  paper.frustumCulled = shade.frustumCulled = false
  const scene = new Scene()
  scene.add(sheet(shared, 'c = next(at);'), shade, paper)

  const p = new Vector3(), q = new Quaternion(), pose = new Quaternion(), e1 = new Vector3(), e2 = new Vector3(), euler = new Euler(), place = new Vector3()
  return {
    scene,
    set(t) {
      const angle = [span(t, 0.02, 0.24), span(t, 0.06, 0.28), span(t, 0.25, 0.43), span(t, 0.29, 0.47)].map((k) => -ease(k) * 3.11)
      const shut = ease(span(t, 0.44, 0.62))
      // The halves go back, and the wings come up again until they are nearly flat.
      angle.push(-shut * 1.44, -shut * 1.44, shut * 1.3, shut * 1.3)
      const size = mix(1, 0.44, ease(span(t, 0.1, 0.62))), go = span(t, 0.6, 1)
      // It leans back to take a run, and then is off in a long curve.
      const run = ease(span(t, 0.52, 0.72)), off = go ** 2.1
      euler.set(mix(0, -1.02, ease(span(t, 0.3, 0.66))) + off * 0.5, 0, mix(0, tall ? -0.5 : 0.34, run) + off * 0.5, 'ZXY')
      pose.setFromEuler(euler)
      place.set(mix(0, -w * 0.13, run) + off * w * 1.15, mix(0, -h * 0.08, run) + off * h * 0.85, far * 0.12 * ease(span(t, 0.05, 0.3)) + off * far * 0.28)
      for (let i = 0; i < own.length; i++) {
        p.set(on[i * 2] - w / 2, h / 2 - on[i * 2 + 1], 0)
        for (const n of own[i].folds) {
          const { at, axis } = axes[n]
          p.sub(at).applyQuaternion(q.setFromAxisAngle(axis, angle[n])).add(at)
        }
        p.multiplyScalar(size).applyQuaternion(pose).add(place).toArray(places, i * 3)
      }
      for (let i = 0; i < own.length; i += 3) {
        p.fromArray(places, i * 3)
        e1.fromArray(places, i * 3 + 3).sub(p)
        e2.fromArray(places, i * 3 + 6).sub(p)
        e1.cross(e2).normalize()
        for (let k = 0; k < 3; k++) e1.toArray(normals, (i + k) * 3)
      }
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true
      shade.material.uniforms.dark.value = 0.34 * ease(span(t, 0, 0.08))
    },
    dispose() { g.dispose(); paper.material.dispose(); shade.material.dispose() },
  }
}
