// To oxidrop: the page is sent through the air. Rings go out from the foot of it, like the sign for a wireless network,
// and wherever they have passed, the next page has arrived.
import { Mesh, PlaneGeometry, Scene, ShaderMaterial } from 'three'
import { sheet } from './props.ts'
import { ease, mix, shine } from './shine.ts'
import type { Change, Kit } from './stage.ts'

const ring = /* glsl */ `
  uniform vec2 size;
  uniform float front, band, high;
  /** How many rings a place is behind the first one. */
  float behind(float r) { return (front - r) / band; }
  /** Each ring is a soft ridge. Four of them come, each a little lower than the one before. */
  float ridge(float k) { return k < 0. || k > 5. ? 0. : (.5 - .5 * cos(k * 6.28318)) * (1. - k * .17) * high; }
`
const vertex = /* glsl */ `${ring}
  varying vec2 vOn;
  varying vec3 vAt, vNormal;
  void main() {
    vec2 on = (vec2(position.x, -position.y) + .5) * size, from = on - vec2(size.x * .5, size.y * 1.04);
    float r = length(from), k = behind(r), up = ridge(k), slope = (ridge(k - .01) - up) / (.01 * band);
    vec2 away = r > .01 ? vec2(from.x, -from.y) / r : vec2(0.);
    vec3 n = normalize(vec3(-away * slope, 1.));
    vAt = (modelMatrix * vec4(position.xy * size, up, 1.)).xyz;
    vNormal = mat3(modelMatrix) * n;
    vOn = on;
    gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
  }`
const fragment = /* glsl */ `${shine}
  uniform float front, band;
  varying vec2 vOn;
  varying vec3 vAt, vNormal;
  void main() {
    float k = (front - length(vOn - vec2(size.x * .5, size.y * 1.04))) / band;
    // Along the ridges one already sees the next page, in the furrows still the old one.
    float e = fwidth(k), arrived = k > 3.5 ? 1. : smoothstep(-e, e, .26 - abs(fract(k) - .5)) * step(0., k);
    vec3 c = mix(old(vOn), next(vOn), arrived);
    float rim = smoothstep(.028 + e, .028, abs(abs(fract(k) - .5) - .26)) * step(0., k) * step(k, 3.5);
    c = mix(c, violet, rim);
    gl_FragColor = vec4(lit(c, normalize(vec3(vNormal.xy * .55, vNormal.z)), normalize(vec3(0., 0., far) - vAt), .5), 1.);
  }`

export function waves({ w, h, shared }: Kit): Change {
  const scene = new Scene(), front = { value: 0 }, high = { value: 0 }, reach = Math.hypot(w / 2, h * 1.04), band = { value: reach * 0.19 }
  const sea = new Mesh(new PlaneGeometry(1, 1, 200, 150), new ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: { ...shared, front, band, high } }))
  sea.frustumCulled = false
  scene.add(sheet(shared, 'c = mist;'), sea)
  return {
    scene,
    set(t) {
      const up = ease(Math.min(1, t / 0.2)) * (1 - ease(Math.max(0, (t - 0.78) / 0.22)))
      front.value = mix(-0.02, 1, t) * (reach + band.value * 4) * 1.01
      high.value = band.value * 0.46 * up
    },
    dispose() { sea.geometry.dispose(); sea.material.dispose() },
  }
}
