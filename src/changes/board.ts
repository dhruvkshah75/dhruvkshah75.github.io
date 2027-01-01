// A board with round corners that shows a piece of a page: a whole page in the hand of the arm, or a card.
import { Mesh, ShaderMaterial, Vector3, Vector4, type BufferGeometry, type Scene } from 'three'
import { shine } from './shine.ts'
import type { Shared } from './stage.ts'

/** The shape is a `card` (props.ts): its corners are rounded here. */
const vertex = /* glsl */ `
  uniform vec3 half_; // half its width and height, and how thick it is
  uniform float round_;
  varying vec3 vAt, vNormal, vSide;
  varying vec2 vOn;
  varying float vDeep;
  void main() {
    vec2 at = position.xy * (half_.xy - round_) + uv * round_;
    vAt = (modelMatrix * vec4(at, (position.z - .5) * half_.z, 1.)).xyz;
    vNormal = mat3(modelMatrix) * normal;
    vSide = normal;
    vOn = vec2(at.x, -at.y);
    vDeep = position.z + .5;
    gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
  }`
const fragment = /* glsl */ `${shine}
  uniform vec3 half_, face, back;
  uniform vec4 place;
  uniform float which, dim, bend, stretch, layers, gloss, shaped;
  varying vec3 vAt, vNormal, vSide;
  varying vec2 vOn;
  varying float vDeep;
  void main() {
    vec3 c = violet;
    if (vSide.z > .5) {
      // From the middle of its place on the page. It keeps its size there and begins at the left edge, unless it is stretched.
      vec2 q = stretch > .5 ? vOn / half_.xy * place.zw : vec2(vOn.x + half_.x - place.z, vOn.y), on = place.xy + q;
      vec2 o = abs(q) - place.zw + bend;
      float out_ = length(max(o, 0.)) + min(max(o.x, o.y), 0.) - bend;
      c = mix(which > .5 ? next(on) : old(on), face, smoothstep(-1., 0., out_));
    } else if (vSide.z < -.5) c = back;
    // A whole stack of them: one sees each card.
    else if (layers > 0.) c = mix(violet, mist, step(.34, fract(vDeep * layers)));
    gl_FragColor = vec4(mix(c, lit(c, normalize(vNormal), normalize(vec3(0., 0., far) - vAt), gloss), shaped) * dim, 1.);
  }`
/** What a board keeps the light from: a soft patch that lies behind it. */
const shadeVertex = /* glsl */ `
  uniform vec3 half_;
  uniform vec2 thin;
  uniform float soft;
  varying vec2 vOn;
  void main() {
    vOn = position.xy * (half_.xy * thin + soft * 2.);
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(vOn, 0., 1.);
  }`
const shadeFragment = /* glsl */ `
  uniform vec3 half_, ink;
  uniform vec2 thin;
  uniform float soft, dark;
  varying vec2 vOn;
  void main() {
    vec2 q = abs(vOn) - half_.xy * thin + soft;
    float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - soft, a = smoothstep(soft, -soft, d) * dark;
    gl_FragColor = vec4(ink * a, a);
  }`

export interface Place { x: number; y: number; w: number; h: number; round: number }

/** Puts a board on the stage, and its shadow, which one has to move along with it. */
export function board(scene: Scene, shared: Shared, shape: BufferGeometry, order = 0) {
  const u = {
    half_: { value: new Vector3(1, 1, 1) }, round_: { value: 0 },
    /** The part of a page on its front: its middle and half its size. And whether that is the page that goes (0) or the one that comes. */
    place: { value: new Vector4() }, which: { value: 0 }, bend: { value: 0 }, stretch: { value: 0 },
    /** Its front around that part, and its back. */
    face: { value: shared.mist.value }, back: shared.forest, layers: { value: 0 }, dim: { value: 1 },
    /** How much it mirrors, and how much light and shade it has. */
    gloss: { value: 0.5 }, shaped: { value: 1 },
  }
  const s = { soft: { value: 1 }, dark: { value: 0 }, thin: { value: { x: 1, y: 1 } } }
  const mesh = new Mesh(shape, new ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: { ...shared, ...u } }))
  const under = new Mesh(shape, new ShaderMaterial({
    vertexShader: shadeVertex, fragmentShader: shadeFragment, uniforms: { ...shared, half_: u.half_, ...s }, transparent: true, premultipliedAlpha: true, depthWrite: false,
  }))
  mesh.frustumCulled = under.frustumCulled = false
  under.renderOrder = order
  scene.add(mesh, under)
  return {
    mesh, under, ...u, ...s,
    /** Shows this part of the old or of the next page. */
    show(which: 0 | 1, { x, y, w, h, round }: Place, stretch = false) {
      u.place.value.set(x + w / 2, y + h / 2, w / 2, h / 2)
      u.which.value = which
      u.bend.value = round
      u.stretch.value = Number(stretch)
    },
    size(w: number, h: number, deep: number, round: number) {
      u.half_.value.set(w / 2, h / 2, deep)
      u.round_.value = Math.min(round, w / 2, h / 2)
    },
    dispose() {
      mesh.material.dispose()
      under.material.dispose()
    },
  }
}
