// To LatentZip: the page is compressed. It turns into coarse pixels, and all of them pack themselves into one small
// block. Out of that block comes the next page, as if it had been in there the whole time.
import { BoxGeometry, Mesh, Scene, ShaderMaterial, Vector2 } from 'three'
import { pieces, sheet, turning } from './props.ts'
import { shine } from './shine.ts'
import type { Change, Kit } from './stage.ts'

const vertex = /* glsl */ `${turning}
  attribute vec2 cell;
  attribute vec3 seat;
  attribute float chance;
  uniform vec2 size, grid;
  uniform vec3 block;
  uniform float t, far;
  varying vec3 vAt, vNormal, vSide;
  varying vec2 vOn, vCell;
  varying float vCoarse, vLate;
  void main() {
    vec2 piece = size / grid;
    float away = length((cell + .5) / grid - .5) * 1.42;
    // First the pixels, then the way in, the squeeze, and the way out. What lies farther away comes later.
    float coarse = min(between(t, .0 + away * .05, .12 + away * .05), 1. - between(t, .9 - away * .05, 1.));
    float go = between(t, .1 + away * .17 + chance * .04, .36 + away * .11 + chance * .03), come = between(t, .57 + away * .06 + chance * .03, .8 + away * .1 + chance * .05);
    float in_ = ease(go) * (1. - ease(come)), late = step(.52, t);
    float squeeze = 1. - .2 * ease(between(t, .44, .52)) * (1. - ease(between(t, .54, .62)));

    vec3 flat_ = vec3((cell.x + .5) * piece.x - size.x * .5, size.y * .5 - (cell.y + .5) * piece.y, 0.);
    float s = min(piece.x, piece.y) * .8 * squeeze;
    mat3 spin = about(vec3(.42, 1., .1), (t - .5) * 8.6 + .72);
    vec3 packed = spin * ((seat - (block - 1.) * .5) * s);
    // On the way they swirl around the middle and come toward the viewer.
    float fly = sin(in_ * 3.14159);
    vec3 p = mix(flat_, packed, in_);
    p.xy = mat2(cos(fly * .9), sin(fly * .9), -sin(fly * .9), cos(fly * .9)) * p.xy;
    p.z += fly * far * (.12 + chance * .2) + coarse * (1. - in_) * piece.x * (.2 + chance * .9);
    mat3 turn = about(normalize(vec3(chance - .5, 1. - chance * 1.7, .4)), fly * (2. + chance * 4.));
    vec3 cube = mix(vec3(piece, piece.x * .9 * coarse + .01), vec3(s * .97), in_);
    vec3 local = position * cube;
    local.z -= cube.z * .5 * (1. - in_);
    mat3 whole = in_ > .999 ? spin : turn;
    vec3 n = normal / max(cube, vec3(.01));
    vec3 mixed = mix(turn * local, spin * local, in_ * in_);
    vAt = p + mixed;
    vNormal = normalize(mix(turn * n, spin * n, in_ * in_));
    vSide = normal;
    vCell = cell;
    vOn = (cell + vec2(position.x + .5, .5 - position.y)) * piece;
    vCoarse = coarse;
    vLate = late;
    gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
  }`

const fragment = /* glsl */ `${shine}
  uniform vec2 grid;
  varying vec3 vAt, vNormal, vSide;
  varying vec2 vOn, vCell;
  varying float vCoarse, vLate;
  void main() {
    vec2 piece = size / grid, mid = (vCell + .5) / grid;
    float blur = log2(piece.x * dots * 1.1) * smoothstep(0., .8, vCoarse);
    vec2 on = mix(vOn / size, mid, smoothstep(.1, .9, vCoarse));
    vec3 c = vLate > .5 ? textureLod(b, on, blur).rgb : textureLod(a, on, blur).rgb;
    if (vSide.z < .5) c = vLate > .5 ? textureLod(b, mid, blur).rgb : textureLod(a, mid, blur).rgb;
    gl_FragColor = vec4(lit(c, normalize(vNormal), normalize(vec3(0., 0., far) - vAt), 1.), 1.);
  }`

export function zip({ w, h, shared }: Kit): Change {
  // About this many pixels, in numbers that fill a block evenly
  const edge = Math.sqrt((w * h) / 1400), n = 11.2, fx = Math.max(1, Math.round(w / edge / n)), fy = Math.max(1, Math.round(h / edge / n))
  const nx = Math.round(w / edge / fx), ny = Math.round(h / edge / fy), nz = fx * fy, cols = nx * fx, rows = ny * fy
  const cell: number[] = [], seat: number[] = [], chance: number[] = []
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    cell.push(i, j)
    seat.push(Math.floor(i / fx), ny - 1 - Math.floor(j / fy), (i % fx) * fy + (j % fy))
    chance.push((Math.sin(i * 127.1 + j * 311.7) * 43758.5453) % 1 * 0.5 + 0.5)
  }
  const t = { value: 0 }, scene = new Scene(), geometry = pieces(new BoxGeometry(1, 1, 1), cols * rows, { cell: [2, cell], seat: [3, seat], chance: [1, chance] })
  const mesh = new Mesh(geometry, new ShaderMaterial({
    vertexShader: vertex, fragmentShader: fragment,
    uniforms: { ...shared, t, grid: { value: new Vector2(cols, rows) }, block: { value: { x: nx, y: ny, z: nz } } },
  }))
  mesh.frustumCulled = false
  // The block throws a soft shadow on the ground behind it.
  const back = sheet(shared, /* glsl */ `
    float there = smoothstep(.24, .46, t) * (1. - smoothstep(.56, .78, t)), d = length((at - size * vec2(.5, .56)) / (min(size.x, size.y) * .44));
    c = mix(mist, ink, .34 * there * exp(-d * d * 1.9));
  `.replace(/^/, 'uniform float t;//---'), { uniforms: { t } })
  scene.add(back, mesh)
  return { scene, set(at) { t.value = at }, dispose() { geometry.dispose(); mesh.material.dispose(); back.material.dispose() } }
}
