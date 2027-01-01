// To droptray: the arm from the start page is back. It carries the next page in on its track, as it did with the robot,
// lowers it in front of the old one, lets go and drives on.
import { Group, Mesh, Scene, ShaderMaterial, Vector3 } from 'three'
import { createArm, type Arm, type Hold } from '../robot/arm.ts'
import { loadArm } from '../robot/hero.ts'
import type { Shade } from '../robot/shade.ts'
import { card, sheet } from './props.ts'
import { ease, mix, out, shine, span } from './shine.ts'
import type { Change, Kit } from './stage.ts'

/** A page as a board: its corners get round as it comes off the wall, and its edge is violet. */
const vertex = /* glsl */ `
  uniform vec3 half_; // half its width and height, and how thick it is
  uniform float round_;
  varying vec3 vAt, vNormal, vSide;
  varying vec2 vOn;
  void main() {
    vec2 at = position.xy * (half_.xy - round_) + uv * round_;
    vAt = (modelMatrix * vec4(at, (position.z - .5) * half_.z, 1.)).xyz;
    vNormal = mat3(modelMatrix) * normal;
    vSide = normal;
    vOn = vec2(at.x + half_.x, half_.y - at.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
  }`
const fragment = /* glsl */ `${shine}
  uniform float which, dim;
  varying vec3 vAt, vNormal, vSide;
  varying vec2 vOn;
  void main() {
    vec3 c = vSide.z > .5 ? (which > .5 ? next(vOn) : old(vOn)) : violet;
    gl_FragColor = vec4(lit(c, normalize(vNormal), normalize(vec3(0., 0., far) - vAt), .5) * dim, 1.);
  }`
/** What a board keeps the light from: a soft patch that lies behind it. */
const shadeVertex = /* glsl */ `
  uniform vec3 half_;
  uniform float soft;
  varying vec2 vOn;
  void main() {
    vOn = position.xy * (half_.xy + soft * 2.);
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(vOn, 0., 1.);
  }`
const shadeFragment = /* glsl */ `
  uniform vec3 half_, ink;
  uniform float soft, dark;
  varying vec2 vOn;
  void main() {
    vec2 q = abs(vOn) - half_.xy + soft;
    float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - soft, a = smoothstep(soft, -soft, d) * dark;
    gl_FragColor = vec4(ink * a, a);
  }`

export const pick = (shade: Shade) => ({ w, h, far, camera, shared }: Kit): Change => {
  const scene = new Scene(), shape = card(8), half_ = { value: new Vector3(w / 2, h / 2, Math.min(w, h) * 0.03) }, round_ = { value: 0 }
  const board = (which: number) => {
    const dim = { value: 1 }, mesh = new Mesh(shape, new ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: { ...shared, half_, round_, dim, which: { value: which } } }))
    const soft = { value: 1 }, dark = { value: 0 }, under = new Mesh(shape, new ShaderMaterial({
      vertexShader: shadeVertex, fragmentShader: shadeFragment, uniforms: { ...shared, half_, soft, dark }, transparent: true, premultipliedAlpha: true, depthWrite: false,
    }))
    mesh.frustumCulled = under.frustumCulled = false
    under.renderOrder = which + 1
    scene.add(mesh, under)
    return { mesh, under, soft, dark, dim }
  }
  const before = board(0), after = board(1)
  // The wall gets a little darker while one stands back, so that the pages stand out from it.
  const wall = { value: 0 }
  scene.add(sheet(shared, 'uniform float wall;//---c = mist * mix(vec3(1.), vec3(.9, .885, .935), wall);', { uniforms: { wall } }))

  /** Pixels for a centimetre of the arm, and the height of its track. Both follow from the room above the pages. */
  const unit = Math.min(h * 0.0172, w * 0.034), track = h / 2 + unit * 18.5
  const eye = { value: camera.position }
  let arm: Arm | undefined, gone = false
  const machine = new Group()
  scene.add(machine)
  loadArm().then((parts) => {
    if (gone) return
    arm = createArm(parts, { live: (size, power) => shade.live(size, power, eye), hose: (paint, radius, flank, pull) => shade.hose(paint, radius, flank, pull, eye) })
    arm.root.scale.setScalar(unit)
    arm.fit((w * 2.6) / unit)
    machine.add(arm.root, ...arm.hoses)
  }).catch(() => {}) // Then the page comes in without it.

  const hold: Hold = { x: 0, y: 0, turn: 0, reach: 10, lean: 0, cups: 1, straight: 1, free: 0, lamp: 1 }
  /** Where the trolley stands beside what it holds, and how far the arm reaches from there, as on the start page. */
  const beside = 7.6, back = 3.1
  return {
    scene,
    set(t) {
      // One steps back to see it, and comes closer again at the end.
      const away = ease(span(t, 0, 0.24)) * (1 - ease(span(t, 0.72, 1))), s = mix(1, 0.53, away)
      camera.position.set(0, h * 0.13 * away, far / s)
      camera.rotation.set(0, 0, 0)
      wall.value = away
      round_.value = Math.min(w, h) * 0.045 * Math.min(1, away * 1.6)

      // It comes from the left, slows down, and swings a little on its cups.
      const run = out(span(t, 0.06, 0.5), 2.6), x = mix(-w * 1.62, 0, run), lower = ease(span(t, 0.47, 0.6)), lift = h * 0.075 * (1 - lower)
      const since = span(t, 0.06, 0.6), sway = Math.sin(since * 15) * Math.exp(-since * 3.6) * 0.15 * (1 - lower) - 0.05 * (1 - run)
      const front = Math.min(w, h) * 0.09 * (1 - ease(span(t, 0.74, 1)))
      const top = h / 2 + lift
      // It hangs from the middle of its upper edge.
      after.mesh.rotation.z = sway
      after.mesh.position.set(x + (Math.sin(sway) * h) / 2, top - (Math.cos(sway) * h) / 2, front)
      before.mesh.position.set(0, 0, Math.min(0, front - half_.value.z * 2))
      // The old page gives a little when the next one comes down in front of it.
      before.mesh.scale.setScalar(1 - 0.02 * lower)
      before.dim.value = mix(1, 0.9, lower)

      for (const [b, high, much] of [[before, 1, away], [after, 2.4 - lower, 1]] as const) {
        b.under.position.copy(b.mesh.position)
        b.under.position.z = b === before ? b.mesh.position.z - half_.value.z - 2 : 1
        b.under.position.x += unit * 1.2 * high
        b.under.position.y -= unit * 1.9 * high
        b.under.rotation.z = b.mesh.rotation.z
        b.soft.value = unit * (1.6 + high * 1.4)
        b.dark.value = 0.34 * much * away
      }

      if (!arm) return
      const off = span(t, 0.6, 0.86), free = ease(span(t, 0.585, 0.64)), rise = ease(span(t, 0.62, 0.74))
      const deep = front + unit * (back - 0.6)
      arm.root.position.set(0, track + h * 0.62 * (1 - ease(span(t, 0, 0.2))) + h * 0.5 * ease(span(t, 0.76, 0.96)), deep)
      const turn = Math.atan2(back, beside)
      Object.assign(hold, {
        x: x - beside * unit + ease(off) * w * 1.7, y: top + rise * unit * 5,
        turn: mix(mix(-1.3, turn, ease(span(t, 0.1, 0.42))), -0.9, ease(off)), reach: mix(Math.hypot(beside, back), 13, rise),
        cups: mix(0.8, 1, free), free, lamp: 1,
      })
      const hand = arm.set(hold)
      // While it holds the page, the page follows the hand exactly.
      if (t < 0.585) {
        after.mesh.position.x = hand.x + (Math.sin(sway) * h) / 2
        after.under.position.x = after.mesh.position.x + unit * 1.2 * (2.4 - lower)
      }
      machine.visible = t > 0.004 && t < 0.97
    },
    dispose() {
      gone = true
      shape.dispose()
      for (const b of [before, after]) {
        b.mesh.material.dispose()
        b.under.material.dispose()
      }
      machine.traverse((o) => { if (o instanceof Mesh) (o.material as ShaderMaterial).dispose() })
    },
  }
}
