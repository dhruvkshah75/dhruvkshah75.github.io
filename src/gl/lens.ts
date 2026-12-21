import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { light } from './surface.ts'

const LEVELS = 6
const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'

// Thirteen samples in overlapping boxes: halves the picture without shimmer.
const DOWN = /* glsl */ `
uniform sampler2D uFrom; uniform vec2 uTexel; uniform float uFirst;
varying vec2 vUv;
vec3 at(float x, float y) {
  vec3 c = texture2D(uFrom, vUv + vec2(x, y) * uTexel).rgb;
  if (uFirst < .5) return c;
  // one invalid or absurd pixel would be spread over the whole frame, so none gets in
  if (!(dot(c, c) < 1e6)) return vec3(0.);
  float l = max(c.r, max(c.g, c.b));
  return c * smoothstep(.55, 1.4, l) / (1. + l * .06);
}
void main() {
  vec3 c = (at(-1., -1.) + at(1., -1.) + at(-1., 1.) + at(1., 1.)) * .125;
  c += (at(-2., -2.) + at(2., -2.) + at(-2., 2.) + at(2., 2.)) * .03125;
  c += (at(0., -2.) + at(-2., 0.) + at(2., 0.) + at(0., 2.)) * .0625;
  c += at(0., 0.) * .125;
  gl_FragColor = vec4(c, 1.);
}`

const UP = /* glsl */ `
uniform sampler2D uFrom; uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec2 t = uTexel;
  vec3 c = texture2D(uFrom, vUv).rgb * 4.;
  c += (texture2D(uFrom, vUv + vec2(t.x, 0.)).rgb + texture2D(uFrom, vUv - vec2(t.x, 0.)).rgb + texture2D(uFrom, vUv + vec2(0., t.y)).rgb + texture2D(uFrom, vUv - vec2(0., t.y)).rgb) * 2.;
  c += texture2D(uFrom, vUv + t).rgb + texture2D(uFrom, vUv - t).rgb + texture2D(uFrom, vUv + vec2(t.x, -t.y)).rgb + texture2D(uFrom, vUv + vec2(-t.x, t.y)).rgb;
  gl_FragColor = vec4(c / 16., 1.);
}`

const GRADE = /* glsl */ `
uniform sampler2D uPicture, uGlow, uStreak; uniform float uTime, uWhite, uFilm, uStrength;
varying vec2 vUv;
void main() {
  vec2 q = vUv - .5;
  float r2 = dot(q, q);
  vec2 fringe = q * r2 * .01 * uFilm;
  vec3 c = vec3(texture2D(uPicture, vUv + fringe).r, texture2D(uPicture, vUv).g, texture2D(uPicture, vUv - fringe).b);
  if (!(dot(c, c) < 1e6)) c = vec3(0.);
  c += texture2D(uGlow, vUv).rgb * uStrength;
  // anamorphic flare: bright lights smear sideways, the way they do on a cinema lens
  vec3 s = vec3(0.);
  for (int i = -5; i <= 5; i++) s += texture2D(uStreak, vUv + vec2(float(i) * .028, 0.)).rgb * exp(-abs(float(i)) * .42);
  c += s * vec3(.3, .55, 1.) * mix(.006, .045, uFilm);
  c = (c + uWhite * vec3(1., .86, .74)) * (1. - r2 * .9 * uFilm);
  // untouched up to .5, so the page colour stays exactly the page colour
  c = mix(c, .5 + .5 * (1. - exp(-(c - .5) / .5)), step(.5, c));
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
  float n = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 91.7, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor = vec4(c + (n - .5) * mix(.016, .045, uFilm), 1.);
}`

/**
 * From scene to screen: smooth the edges once, on the scene itself, then glow, flare and grade
 * in one pass over the full picture. The stock effect chain smooths edges again at every step,
 * which on integrated graphics cost more than drawing the scene.
 */
export class Lens {
  /** Full-frame flash. */
  white = 0
  /** 1 for the film: grain, fringing, dark corners, long flares. */
  film = 0
  private readonly renderer: THREE.WebGLRenderer
  private readonly picture: THREE.WebGLRenderTarget
  private readonly mips: THREE.WebGLRenderTarget[]
  private readonly quad = new FullScreenQuad()
  private readonly down: THREE.ShaderMaterial
  private readonly up: THREE.ShaderMaterial
  private readonly grade: THREE.ShaderMaterial

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer
    // 11/11/10-bit float: the range of HDR for half the memory traffic
    const small = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const
    this.picture = new THREE.WebGLRenderTarget(1, 1, { ...small, samples: 4 })
    this.mips = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(1, 1, { ...small, depthBuffer: false }))
    const plain = { vertexShader: VERTEX, depthTest: false, depthWrite: false }
    this.down = new THREE.ShaderMaterial({ ...plain, uniforms: { uFrom: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 } }, fragmentShader: DOWN })
    this.up = new THREE.ShaderMaterial({ ...plain, uniforms: { uFrom: { value: null }, uTexel: { value: new THREE.Vector2() } }, fragmentShader: UP, blending: THREE.AdditiveBlending, transparent: true })
    this.grade = new THREE.ShaderMaterial({
      ...plain,
      uniforms: {
        uPicture: { value: this.picture.texture },
        uGlow: { value: this.mips[0].texture },
        uStreak: { value: this.mips[2].texture },
        uTime: light.uTime,
        uWhite: { value: 0 },
        uFilm: { value: 0 },
        uStrength: { value: 0.11 },
      },
      fragmentShader: GRADE,
    })
  }

  /** Sizes in real pixels. */
  resize(w: number, h: number) {
    this.picture.setSize(w, h)
    this.mips.forEach((m, i) => m.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))
  }

  /** Pixels covered by the film's black bars, top and bottom, need not be drawn at all. */
  render(scene: THREE.Scene, camera: THREE.Camera, bars = 0) {
    const { renderer, quad, mips } = this
    this.picture.scissorTest = bars > 0
    this.picture.scissor.set(0, bars, this.picture.width, this.picture.height - bars * 2)
    renderer.setRenderTarget(this.picture)
    renderer.render(scene, camera)
    const auto = renderer.autoClear
    renderer.autoClear = false

    quad.material = this.down
    let from = this.picture
    mips.forEach((to, i) => {
      this.down.uniforms.uFrom.value = from.texture
      this.down.uniforms.uTexel.value.set(1 / from.width, 1 / from.height)
      this.down.uniforms.uFirst.value = i ? 0 : 1
      renderer.setRenderTarget(to)
      quad.render(renderer)
      from = to
    })
    quad.material = this.up
    for (let i = LEVELS - 1; i > 0; i--) {
      this.up.uniforms.uFrom.value = mips[i].texture
      this.up.uniforms.uTexel.value.set(1 / mips[i].width, 1 / mips[i].height)
      renderer.setRenderTarget(mips[i - 1])
      quad.render(renderer)
    }

    this.grade.uniforms.uWhite.value = this.white
    this.grade.uniforms.uFilm.value = this.film
    quad.material = this.grade
    renderer.setRenderTarget(null)
    quad.render(renderer)
    renderer.autoClear = auto
  }
}
