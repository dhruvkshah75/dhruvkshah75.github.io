// To cfast: ten lanes, each of them a test. The next page shoots in from the left and pushes the old one out to the
// right, in every lane at a speed of its own. What moves that fast is a blur.
import { Scene } from 'three'
import { sheet } from './props.ts'
import type { Change, Kit } from './stage.ts'

export function race({ w, h, shared }: Kit): Change {
  const t = { value: 0 }, lanes = { value: w > h ? 10 : 16 }, scene = new Scene()
  const board = sheet(shared, /* glsl */ `
    uniform float t, lanes;
    /** How far a lane is, 0 to 1, when it is \`t\`. Each sets off at its own time and takes its own. */
    float far_(float lane, float t) {
      float off = hash(vec2(lane, 3.7)) * .3, long_ = .46 + hash(vec2(lane, 9.1)) * .24, k = clamp((t - off) / long_, 0., 1.);
      return k < .5 ? 8. * k * k * k * k : 1. - pow(2. - 2. * k, 4.) * .5;
    }
    //---
    float lane = floor(at.y / size.y * lanes), now = far_(lane, t), fast = abs(far_(lane, t + .012) - far_(lane, t - .012)) / .024;
    float head = size.x * .012 + size.x * .05 * min(1., fast * .35), shift = now * (size.x + head), smear = fast * size.x * .055;
    // Where the head of the lane is: a block of light that pulls the next page in behind it
    float front = shift - head, x = at.x;
    vec3 sum = vec3(0.);
    float jitter = hash(at + t) - .5;
    for (int i = 0; i < 20; i++) {
      float along = x + (float(i) + jitter) / 20. * smear - smear * .5;
      vec3 one = along < front ? next(vec2(along - front + size.x, at.y)) : along < front + head ? violet : old(vec2(along - front - head, at.y));
      sum += one * one;
    }
    c = sqrt(sum / 20.);
    // Lanes lie at different heights while they run, so each throws a thin shadow on the one below it.
    float into = fract(at.y / size.y * lanes), run = smoothstep(0., .5, fast);
    c *= 1. - .22 * run * smoothstep(.16, 0., into) - .1 * run * smoothstep(.94, 1., into);
  `, { uniforms: { t, lanes } })
  scene.add(board)
  return { scene, set(at) { t.value = at }, dispose() { board.geometry.dispose(); board.material.dispose() } }
}
