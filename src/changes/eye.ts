// From the start to the second page: one flies into the robot's eye. It is made of small square lights. They fill the
// screen, and then each divides into four, and those again, until they are so fine that they are a page.
import { Color, Scene, Vector3 } from 'three'
import { pitch, type Hero } from '../robot/hero.ts'
import type { Colours } from '../robot/colours.ts'
import { glow } from '../robot/colours.ts'
import { sheet } from './props.ts'
import { ease, mix, span } from './shine.ts'
import type { Change, Kit } from './stage.ts'

/** The flight ends here, and the lights begin to divide. */
const THERE = 0.52

/** The colour of a light as it is on the screen in the end: see the last lines of shade.ts. */
function lamp(colours: Colours) {
  const channel = (v: number) => {
    const soft = v < 0.58 ? v : 1 - 0.42 * Math.exp((0.58 - v) / 0.42)
    return soft < 0.0031308 ? soft * 12.92 : 1.055 * soft ** (1 / 2.4) - 0.055
  }
  const [, c]: readonly Color[] = glow(colours)
  return new Vector3(channel(c.r), channel(c.g), channel(c.b))
}

export const eye = (hero: () => Hero | undefined, colours: Colours) => ({ w, h, shared }: Kit): Change => {
  const scene = new Scene(), t = { value: 0 }, seen = { value: 0 }, net = { value: new Vector3() }
  const lights = sheet(shared, /* glsl */ `
    uniform vec3 net, lamp;
    uniform float t, there;
    //---
    // From large to small: does this one divide? Those near the middle do so first.
    float pitch = net.z, level = 0.;
    vec2 corner = net.xy - pitch * .5, id = floor((at - corner) / pitch), mid = corner + (id + .5) * pitch;
    float turned = 0.;
    for (int i = 0; i < 9; i++) {
      float late = length(mid - size * .5) / length(size) * 1.5 + hash(id + float(i) * 17.) * 1.6;
      float go = t * 11.6 - float(i) * .94 - late - .25;
      turned = clamp(go * 1.15 + 1.1, 0., 1.);
      if (go < 0. || pitch < 2.) break;
      pitch *= .5;
      level += 1.;
      id = floor((at - corner) / pitch);
      mid = corner + (id + .5) * pitch;
    }
    // A light is violet until it is its turn. Then it shows what the page is there.
    vec2 in_ = abs(at - mid) / pitch;
    float blur = log2(max(1., pitch * dots * .9));
    vec3 page = pitch < 2. ? next(at) : textureLod(b, clamp(mid / size, 0., 1.), blur).rgb;
    float shown = level > .5 ? 1. : smoothstep(.15, 1., turned);
    vec3 lit_ = mix(lamp * (1.04 - .16 * dot(in_, in_) * 4.), page, shown);
    // Between them it is dark, and less so the finer they get.
    float gap = smoothstep(.40, .5, max(in_.x, in_.y)) * mix(.88, 0., clamp((level - 1.) / 5. + t * t * .6, 0., 1.)) * step(3., pitch);
    c = mix(lit_, mix(vec3(.10, .09, .12), page, smoothstep(.3, .95, t)), gap);
    c = mix(c, next(at), smoothstep(.93, 1., t));
    cover = there;
  `, { behind: false, uniforms: { t, there: seen, net, lamp: { value: lamp(colours) } } })
  scene.add(lights)

  return {
    scene,
    set(at) {
      const robot = hero()
      t.value = span(at, THERE, 1)
      seen.value = robot ? ease(span(at, THERE - 0.05, THERE)) : ease(span(at, 0.1, THERE))
      // Once the lights cover it, the robot need not be drawn. One keeps flying, slower and slower.
      if (at < THERE + 0.04 && robot) {
        const light = robot.dive(Math.max(0.0001, ease(span(at, 0, THERE + 0.04))))
        net.value.set(light.x, light.y, light.pitch)
      } else net.value.set(w / 2, h / 2, pitch(w, h) * mix(1, 1.5, span(at, THERE + 0.04, 1)))
    },
    dispose() { lights.geometry.dispose(); lights.material.dispose() },
  }
}
