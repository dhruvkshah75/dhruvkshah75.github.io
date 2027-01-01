// To taskflow: the page is cut into tasks. One after the other they hop onto a conveyor that winds back and forth toward
// the viewer. Halfway they pass through a gate, where the work is done: in goes a piece of the old page, and out comes a
// piece of the next one. At the end each hops to its place.
import { BoxGeometry, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, Scene, ShaderMaterial, Vector2, Vector4 } from 'three'
import { card, pieces, sheet, turning } from './props.ts'
import { ease, mix, over, shine, span } from './shine.ts'
import type { Change, Kit } from './stage.ts'

/** The way of the conveyor: three straight runs with two half circles between them. \`belt\` is half a run, the radius, and what sticks out at both ends. */
const lane = /* glsl */ `
  uniform vec4 belt;
  uniform vec3 place;
  /** Where it is after a distance, and which way it heads. */
  vec3 lane(float d) {
    float x = belt.x, r = belt.y, half_ = 3.14159 * r;
    if (d < 2. * x + belt.z) return vec3(-x - belt.z + d, 2. * r, 0.);
    d -= 2. * x + belt.z;
    if (d < half_) return vec3(x + sin(d / r) * r, r + cos(d / r) * r, -d / r);
    d -= half_;
    if (d < 2. * x) return vec3(x - d, 0., -3.14159);
    d -= 2. * x;
    if (d < half_) return vec3(-x - sin(d / r) * r, -r + cos(d / r) * r, d / r - 3.14159);
    return vec3(-x + d - half_, -2. * r, 0.);
  }
  /** It leans away from the viewer. */
  mat3 lean(float much) { return about(vec3(1., 0., 0.), -belt.w * much); }
`

const vertex = /* glsl */ `${turning}${lane}
  attribute vec2 cell;
  attribute float order;
  uniform vec2 size, grid;
  uniform float t, long_;
  varying vec3 vAt, vNormal, vSide;
  varying vec2 vOn;
  varying float vLift;
  void main() {
    vec2 piece = size / grid;
    float s = between(t, order * .46, order * .46 + .54);
    float on = ease(between(s, 0., .24)), off = ease(between(s, .76, 1.)), there = on * (1. - off);
    float d = long_ * between(s, .1, .9), gate = long_ * .5;
    vec3 way = lane(d);
    vec3 from = vec3((cell.x + .5) * piece.x - size.x * .5, size.y * .5 - (cell.y + .5) * piece.y, 0.);
    float small = mix(1., min(belt.y * .74, piece.y) / piece.y, there), high = (s > 0. && s < 1.) ? 1. : 0.;
    // In the gate it jumps up and turns over.
    float work = smoothstep(-.035, .035, (d - gate) / long_), jump = sin(work * 3.14159);
    vec3 up = lean(1.) * vec3(0., 0., 1.);
    vec3 p = mix(mix(from, place + lean(1.) * vec3(way.xy, piece.y * .1), on), from, off);
    p += up * jump * piece.y * .55 + vec3(0., 0., 1.) * (sin(on * 3.14159) + sin(off * 3.14159)) * size.y * .1;
    mat3 turn = lean(there) * about(vec3(0., 0., 1.), way.z * there) * about(vec3(0., 1., 0.), 3.14159 * work);
    float lift = min(1., there * 5.), r = piece.y * .17 * lift;
    vec3 local = vec3((position.xy * (piece * .5 - r) + uv * r) * small, position.z * piece.y * .12 * lift);
    vAt = p + turn * local;
    vNormal = turn * normal;
    vSide = normal;
    vec2 in_ = (position.xy * (piece * .5 - r) + uv * r) / piece;
    vOn = normal.z < -.5 ? (cell + vec2(.5 - in_.x, .5 - in_.y)) * piece : (cell + vec2(in_.x + .5, .5 - in_.y)) * piece;
    vLift = lift;
    gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
    gl_Position.z -= high * .0002 * gl_Position.w;
  }`

const fragment = /* glsl */ `${shine}
  varying vec3 vAt, vNormal, vSide;
  varying vec2 vOn;
  varying float vLift;
  void main() {
    vec3 c = vSide.z > .5 ? old(vOn) : vSide.z < -.5 ? next(vOn) : violet;
    gl_FragColor = vec4(lit(c, normalize(vNormal), normalize(vec3(0., 0., far) - vAt), abs(vSide.z) > .5 ? .3 : 1.), 1.);
  }`

const beltVertex = /* glsl */ `${turning}${lane}
  attribute vec2 along;
  varying vec2 vAlong;
  varying vec3 vAt, vNormal;
  void main() {
    vec3 way = lane(along.x);
    vec2 side = vec2(-sin(way.z), cos(way.z));
    vAt = place + lean(1.) * vec3(way.xy + side * along.y * belt.y * .47, 0.);
    vNormal = lean(1.) * vec3(0., 0., 1.);
    vAlong = along;
    gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
  }`
const beltFragment = /* glsl */ `${shine}
  uniform vec2 shown;
  uniform vec4 belt;
  uniform float run;
  varying vec2 vAlong;
  varying vec3 vAt, vNormal;
  void main() {
    // Round at both ends, as in the drawing on the page that comes
    float r = belt.y * .47, x = max(shown.x + r - vAlong.x, vAlong.x - shown.y + r);
    if (x > 0. && length(vec2(x, vAlong.y * r)) > r) discard;
    float rib = smoothstep(.0, .12, abs(fract((vAlong.x - run) / (belt.y * .34)) - .5)), edge = smoothstep(.86, .9, abs(vAlong.y));
    vec3 c = mix(mix(moss, forest, .25 + .2 * rib), forest, edge);
    gl_FragColor = vec4(lit(c, normalize(vNormal), normalize(vec3(0., 0., far) - vAt), .5), 1.);
  }`

const gateVertex = /* glsl */ `
  varying vec3 vAt, vNormal;
  void main() {
    vAt = (modelMatrix * vec4(position, 1.)).xyz;
    vNormal = normalize(mat3(modelMatrix) * (normal / vec3(length(modelMatrix[0]), length(modelMatrix[1]), length(modelMatrix[2]))));
    gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
  }`
const gateFragment = /* glsl */ `${shine}
  varying vec3 vAt, vNormal;
  void main() { gl_FragColor = vec4(lit(violet, normalize(vNormal), normalize(vec3(0., 0., far) - vAt), 1.3), 1.); }`

export function queue({ w, h, far, shared }: Kit): Change {
  const wide = w > h, edge = Math.sqrt((w * h) / 66), cols = Math.round(w / edge), rows = Math.round(h / edge), count = cols * rows
  // Half a run, the radius, the ends that stick out, and how far it leans back
  const belt = new Vector4(w * (wide ? 0.4 : 0.34), h * (wide ? 0.27 : 0.2), w * 0.5, wide ? 0.96 : 0.84), place = { x: 0, y: -h * 0.02, z: -far * 0.44 }
  const long = belt.x * 6 + belt.z * 2 + Math.PI * belt.y * 2
  // They leave line by line, as one reads, and the next page is filled line by line as well.
  const line = Array.from({ length: count }, (_, i) => [i % cols, Math.floor(i / cols)])
  const t = { value: 0 }, shown = { value: new Vector2() }, run = { value: 0 }, own = { ...shared, belt: { value: belt }, place: { value: place } }
  const scene = new Scene()

  const tiles = new Mesh(pieces(card(), count, { cell: [2, line.flat()], order: [1, line.map((_, i) => i / count)] }), new ShaderMaterial({
    vertexShader: vertex, fragmentShader: fragment, uniforms: { ...own, t, long_: { value: long }, grid: { value: new Vector2(cols, rows) } },
  }))
  const along: number[] = [], corners: number[] = [], steps = 220
  for (let i = 0; i <= steps; i++) {
    along.push((i / steps) * long, -1, (i / steps) * long, 1)
    if (i < steps) corners.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3)
  }
  const ribbon = new BufferGeometry()
  ribbon.setAttribute('position', new BufferAttribute(new Float32Array((steps + 1) * 6), 3))
  ribbon.setAttribute('along', new BufferAttribute(new Float32Array(along), 2))
  ribbon.setIndex(corners)
  const conveyor = new Mesh(ribbon, new ShaderMaterial({ vertexShader: beltVertex, fragmentShader: beltFragment, uniforms: { ...own, shown, run }, side: DoubleSide }))

  // The gate stands over the middle of the belt.
  const gate = new Group(), box = new BoxGeometry(1, 1, 1), paint = new ShaderMaterial({ vertexShader: gateVertex, fragmentShader: gateFragment, uniforms: shared })
  const r = belt.y, parts = [[0, -r * 0.6, r * 0.5, r * 0.22, r * 0.12, r], [0, r * 0.6, r * 0.5, r * 0.22, r * 0.12, r], [0, 0, r * 1.02, r * 0.3, r * 1.44, r * 0.16]].map(([x, y, z, sx, sy, sz]) => {
    const mesh = new Mesh(box, paint)
    mesh.position.set(x, y, z)
    mesh.scale.set(sx, sy, sz)
    return mesh
  })
  gate.add(...parts)
  gate.position.set(place.x, place.y, place.z)
  gate.rotation.x = -belt.w
  for (const mesh of [tiles, conveyor, ...parts]) mesh.frustumCulled = false
  scene.add(sheet(shared, 'c = mist;'), conveyor, gate, tiles)

  return {
    scene,
    set(at) {
      t.value = at
      run.value = at * long * 1.2
      shown.value.set(mix(-belt.y, long + belt.y, ease(span(at, 0.62, 1))), mix(-belt.y, long + belt.y, ease(span(at, 0, 0.4))))
      const up = over(span(at, 0.16, 0.3)) * (1 - ease(span(at, 0.72, 0.84)))
      gate.visible = up > 0.01
      gate.scale.set(1, 1, Math.max(0.01, up))
    },
    dispose() {
      for (const mesh of [tiles, conveyor, parts[0]]) {
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
    },
  }
}
