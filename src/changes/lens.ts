// To groundtruth: a magnifying glass is held over the page, and under it lies what is really there. It looks at one
// place and then another, comes closer, and in the end one is through it.
import { CapsuleGeometry, CircleGeometry, CylinderGeometry, Group, Mesh, Scene, ShaderMaterial, TorusGeometry } from 'three'
import { sheet } from './props.ts'
import { ease, mix, shine, span } from './shine.ts'
import type { Change, Kit } from './stage.ts'

const vertex = /* glsl */ `
  varying vec3 vAt, vNormal;
  varying vec2 vOn;
  void main() {
    vAt = (modelMatrix * vec4(position, 1.)).xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vOn = position.xy;
    gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
  }`
/** The glass: it shows the next page, larger in the middle and bent at the rim. */
const glass = /* glsl */ `${shine}
  uniform vec3 eye; // where its middle is on the page, and how large it is there
  uniform float strong;
  varying vec3 vAt, vNormal;
  varying vec2 vOn;
  void main() {
    float r = length(vOn);
    // Straight through the glass onto the page
    vec3 to = vAt - vec3(0., 0., far);
    vec2 on = (to * (far / -to.z)).xy;
    on = vec2(on.x, -on.y) + size * .5;
    vec2 from = on - eye.xy;
    float bend = mix(1., .8 - .34 * pow(r, 4.) * .5 + .34 * pow(r, 9.), strong);
    vec2 at = eye.xy + from * bend;
    // The colours part a little toward the rim.
    vec2 split = from * .012 * pow(r, 5.) * strong;
    vec3 c = vec3(next(at - split).r, next(at).g, next(at + split).b);
    vec3 n = normalize(vec3(vOn * pow(r, 3.) * .9 * strong, 1.)), v = normalize(-to);
    c = c * c * (1. - .35 * pow(r, 12.) * strong) + seen(reflect(-v, n), 1.2) * (.05 + .6 * pow(r, 7.)) * .5 * strong * smoothstep(.0, .05, 1. - n.z);
    gl_FragColor = vec4(sqrt(c), 1.);
  }`
const solid = /* glsl */ `${shine}
  uniform vec3 paint;
  varying vec3 vAt, vNormal;
  void main() { gl_FragColor = vec4(lit(paint, normalize(vNormal), normalize(vec3(0., 0., far) - vAt), 1.5), 1.); }`

export function lens({ w, h, far, shared }: Kit): Change {
  const scene = new Scene(), held = new Group(), least = Math.min(w, h), eye = { value: { x: 0, y: 0, z: 1 } }, strong = { value: 1 }, limbs = { value: { x: 0, y: 1 } }
  const plain = (paint: { value: unknown }) => new ShaderMaterial({ vertexShader: vertex, fragmentShader: solid, uniforms: { ...shared, paint } })
  const pane = new Mesh(new CircleGeometry(1, 96), new ShaderMaterial({ vertexShader: vertex, fragmentShader: glass, uniforms: { ...shared, eye, strong } }))
  const rim = new Mesh(new TorusGeometry(1.06, 0.085, 28, 110), plain(shared.violet)), lip = new Mesh(new TorusGeometry(1, 0.03, 12, 110), plain(shared.ink))
  const grip = new Group(), neck = new Mesh(new CylinderGeometry(0.085, 0.085, 0.34, 28), plain(shared.mist)), handle = new Mesh(new CapsuleGeometry(0.135, 1.05, 12, 32), plain(shared.forest))
  neck.position.y = -1.28
  handle.position.y = -2.02
  grip.rotation.z = Math.PI * 0.23
  grip.add(neck, handle)
  held.add(pane, rim, lip, grip)
  // The old page, with the shadow of the glass on it
  const page = sheet(shared, /* glsl */ `
    uniform vec3 eye, drop;
    uniform vec2 limbs;
    float limb(vec2 p, vec2 d, float r, float soft) {
      float along = clamp(dot(p, d), r * 1.3, r * 2.7);
      return smoothstep(soft, -soft, length(p - d * along) - r * .14);
    }
    //---
    vec2 p = at - eye.xy - drop.xy;
    float soft = drop.z, r = eye.z * 1.14, d = length(p);
    float shade = max(smoothstep(soft, -soft, d - r) * (.5 + .5 * smoothstep(r - soft * 2.4, r, d)), limb(p, limbs, eye.z, soft * .8));
    c = old(at) * (1. - shade * .42);
  `, { uniforms: { eye, limbs, drop: { value: { x: 0, y: 0, z: 1 } } } })
  const drop = page.material.uniforms.drop as { value: { x: number; y: number; z: number } }
  scene.add(page, held)

  /** Where it looks, and when: x and y as shares of the page, and its size. */
  const way = [[1.34, 0.36, 0.2], [0.66, 0.3, 0.235], [0.3, 0.55, 0.25], [0.5, 0.5, 0.3]], when = [0, 0.27, 0.54, 0.74]
  return {
    scene,
    set(t) {
      let i = 0
      while (i < when.length - 2 && t > when[i + 1]) i++
      const k = ease(span(t, when[i], when[i + 1])), [x, y, size] = way[i].map((v, n) => mix(v, way[i + 1][n], k))
      const near = ease(span(t, 0.62, 1)), r = least * size
      // It comes up to the eye, until its rim is out of sight.
      const z = far * mix(0.16, 0.62, near), grow = mix(r, Math.hypot(w, h) * 0.56, near * near), here = 1 - z / far
      const px = (x - 0.5) * w, py = (0.5 - y) * h
      held.position.set(px * here, py * here, z)
      held.scale.setScalar(grow * here)
      held.rotation.z = mix(0.35, -0.12, ease(span(t, 0, 0.6)))
      eye.value = { x: x * w, y: y * h, z: grow }
      strong.value = 1 - ease(span(t, 0.7, 0.98))
      drop.value = { x: least * 0.05 * (1 + near * 2), y: least * 0.085 * (1 + near * 2), z: least * 0.04 * (1 + near * 3) }
      const turn = held.rotation.z + grip.rotation.z
      limbs.value = { x: Math.sin(turn), y: Math.cos(turn) }
    },
    dispose() {
      for (const mesh of [pane, rim, lip, neck, handle, page]) {
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
    },
  }
}
