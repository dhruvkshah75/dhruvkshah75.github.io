// The robot as the browser draws it. The soft light on it was worked out beforehand (scripts/robot.py) and comes with
// the model; what is added here is what depends on where one looks from: the shine of paint, metal and glass, and the
// two eyes on its screen. The left half is the right half in a mirror.
import { BackSide, Color, FrontSide, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, ShaderMaterial, DataTexture, Vector2, Vector3 } from 'three'
import { glow, paints, type Colours } from './colours.ts'
import { EYE, FAN, HINGE, NECK, type Group as Name, type Part } from './model.ts'

/** How many paints there are, see colours.ts. */
const PAINTS = 11

const vertex = /* glsl */ `
  attribute vec2 fold;
  attribute vec3 light;
  attribute float open, paint;
  uniform float unit, side, part;
  uniform vec3 colours[${PAINTS}], shine[${PAINTS}], air, stripe;
  uniform vec3 pose, pivot; // the head's turn and tilt, and the body's turn
  varying vec3 vNormal, vAt, vLocal, vLight, vColour, vShine;
  varying float vOpen, vPaint;
  void main() {
    vec3 n = vec3(fold, 1. - abs(fold.x) - abs(fold.y));
    if (n.z < 0.) n.xy = (1. - abs(n.yx)) * vec2(n.x < 0. ? -1. : 1., n.y < 0. ? -1. : 1.);
    vec3 p = position * unit;
    p.x *= side;
    n.x *= side;
    vLocal = p;
    // The neck bends: its lower end follows the body, its upper end the head.
    if (part > .5 && part < 1.5) {
      float w = smoothstep(-14.9, -8.6, p.y), a = mix(pose.z, pose.x, w), b = pose.y * w;
      vec2 s = vec2(sin(a), sin(b)), c = vec2(cos(a), cos(b));
      p -= pivot;
      p.yz = vec2(c.y * p.y - s.y * p.z, s.y * p.y + c.y * p.z);
      n.yz = vec2(c.y * n.y - s.y * n.z, s.y * n.y + c.y * n.z);
      p.xz = vec2(c.x * p.x + s.x * p.z, c.x * p.z - s.x * p.x);
      n.xz = vec2(c.x * n.x + s.x * n.z, c.x * n.z - s.x * n.x);
      p += pivot;
    }
    vec4 at = modelMatrix * vec4(p, 1.);
    int i = int(paint + .5);
    vNormal = mat3(modelMatrix) * n;
    vAt = at.xyz;
    // The light was measured among blue paint, under a blue page. What counts is how much of it there is.
    vLight = light * light;
    vLight = dot(vLight, vec3(.24, .6, .16)) * air;
    vOpen = open;
    vPaint = paint;
    // On the head, the panel that runs over the top has a colour of its own.
    vColour = part > 1.5 && part < 2.5 && i == 1 && abs(p.x) < 2.6 ? stripe : colours[i];
    vShine = shine[i];
    gl_Position = projectionMatrix * viewMatrix * at;
  }`

const fragment = /* glsl */ `
  uniform sampler2D around;
  uniform vec3 eye, glow[2]; // the light of its eyes, and that in their middle
  uniform vec2 gaze;
  uniform float part, blink, joy, power, screen, heart;
  varying vec3 vNormal, vAt, vLocal, vLight, vColour, vShine;
  varying float vOpen, vPaint;

  /** What lies in a direction: the lamps and the page around the robot. */
  vec3 seen(vec3 r, float blur) {
    vec3 c = textureLod(around, r.xy * inversesqrt(8.08 * (1. + r.z) + .0001) + .5, blur).rgb;
    return c * c * 9.;
  }
  /** Distance to one of the eyes on the screen. */
  float shape(vec2 p) {
    vec2 h = vec2(1.36, mix(1.95, .13, blink));
    float r = min(1.12, h.y);
    vec2 q = abs(p) - h + r;
    float d = min(max(q.x, q.y), 0.) + length(max(q, 0.)) - r;
    // When it is glad, the lower part is pushed up by a cheek.
    return max(d, (2.35 - length(p - vec2(0., mix(-4.9, -2.05, joy)))));
  }
  void main() {
    vec3 n = normalize(vNormal), v = normalize(eye - vAt), r = reflect(-v, n);
    float facing = max(dot(n, v), 0.), rim = pow(1. - facing, 5.), free = smoothstep(.3, .92, vOpen);
    vec3 c, mirror = seen(r, vShine.y);
    if (vPaint > 8.5 && vPaint < 9.5) {
      // Lamps
      float on = part < .5 ? heart : power;
      c = mix(vColour * vLight * .9, glow[0] * vec3(1., 1.1, 1.3), on);
    } else if (vShine.z > .5) {
      c = vColour * mirror * mix(.3, 1.05, part > 3.5 ? 1. : free) + vColour * vLight * .25;
    } else {
      c = vColour * vLight * (part > 3.5 ? 4.6 : 2.) + mirror * vShine.x * (.04 + .62 * rim) * free;
      if (part > 2.5 && part < 3.5 && vPaint > 6.5) {
        // The screen: two eyes made of small lights, and their glow on the glass
        vec2 p = vLocal.xy - vec2(0., .05) - gaze;
        p.x = abs(p.x) - 3.5;
        float d = shape(p), e = fwidth(d), in_ = 1. - smoothstep(-e, e, d);
        vec2 cell = abs(fract(vLocal.xy / .36) - .5);
        float net = smoothstep(.40, .5, max(cell.x, cell.y)) * (1. - smoothstep(.05, .16, fwidth(vLocal.x)));
        vec3 bright = mix(glow[0], glow[1], smoothstep(-.2, -1.2, d)) * (1. - net * .3);
        float halo = exp(-max(d, 0.) * 1.5) * .2 * (1. - in_) * mix(1., smoothstep(-.6, .9, p.y), joy);
        c += (glow[0] * .8 * halo + bright * in_) * screen;
      }
    }
    // Bright parts roll off softly instead of burning out.
    c = mix(c, 1. - .42 * exp((.58 - c) / .42), step(.58, c));
    gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.);
  }`

/** The lamps around the robot, as in scripts/robot.py, and one more that only the glass shows. */
const LAMPS: [Vector3, number, number, number, [number, number, number]][] = [[new Vector3(0, 74, 70), 86, 40, 7.4, [1, 1, 1]], [new Vector3(0, 40, 92), 150, 9, 0.9, [1, 1, 1]]]
for (const x of [-1, 1]) LAMPS.push([new Vector3(x * 92, 14, 26), 16, 84, 6.4, [0.9, 0.95, 1]], [new Vector3(x * 50, 30, -70), 40, 60, 5, [0.75, 0.85, 1]])

/**
 * A picture of everything around the robot, for its reflections. It is round: what lies in front is in its middle, what
 * lies behind at its edge. A direction is found in it without any slow maths.
 */
function surroundings(colour: string) {
  const w = 256, h = 256, data = new Uint8Array(w * h * 4), page = new Color(colour), d = new Vector3(), q = new Vector3()
  const lamps = LAMPS.map(([at, width, height, power, tint]) => {
    const ahead = new Vector3(0, -8, 0).sub(at).normalize(), right = new Vector3().crossVectors(ahead, new Vector3(0, 1, 0)).normalize()
    return { at, ahead, right, up: new Vector3().crossVectors(right, ahead), width: width / 2, height: height / 2, power, tint }
  })
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let x = ((i + 0.5) / w - 0.5) * 2.0099, y = ((j + 0.5) / h - 0.5) * 2.0099, q2 = x * x + y * y
    if (q2 > 0.9999) {
      const s = Math.sqrt(0.9999 / q2)
      x *= s
      y *= s
      q2 = 0.9999
    }
    d.set(x * 2 * Math.sqrt(1 - q2), y * 2 * Math.sqrt(1 - q2), 1 - 2 * q2)
    // The page glows from all sides, a little less from below.
    const glow = 0.42 * (0.72 + 0.28 * Math.min(1, Math.max(0, d.y * 1.5 + 0.7))), c = [page.r * glow, page.g * glow, page.b * glow]
    for (const l of lamps) {
      const down = d.dot(l.ahead)
      if (down > -0.05) continue
      q.copy(d).multiplyScalar(l.at.dot(l.ahead) / down).sub(l.at)
      const edge = Math.min(1, Math.max(0, (l.width - Math.abs(q.dot(l.right))) / 3 + 0.5)) * Math.min(1, Math.max(0, (l.height - Math.abs(q.dot(l.up))) / 3 + 0.5))
      for (let k = 0; k < 3; k++) c[k] += edge * l.power * l.tint[k]
    }
    for (let k = 0; k < 3; k++) data[(j * w + i) * 4 + k] = Math.min(255, Math.sqrt(c[k] / 9) * 255)
    data[(j * w + i) * 4 + 3] = 255
  }
  const t = new DataTexture(data, w, h)
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = t.needsUpdate = true
  return t
}

const PARTS: Name[] = ['body', 'neck', 'head', 'face', 'inside', 'eye', 'fan']

export function createRobot(parts: Record<Name, Part>, colours: Colours) {
  const shared = {
    around: { value: null as DataTexture | null }, glow: { value: [] as readonly Color[] }, air: { value: new Color() }, stripe: { value: new Color() }, eye: { value: new Vector3() }, pose: { value: new Vector3() }, pivot: { value: NECK },
    gaze: { value: new Vector2() }, blink: { value: 0 }, joy: { value: 0 }, power: { value: 1 }, screen: { value: 1 }, heart: { value: 1 },
    colours: { value: [] as Color[] }, shine: { value: [] as Vector3[] },
  }
  /** Gives everything its colour, and the page around it, which shows in its paint. */
  function paint(c: Colours) {
    const all = paints(c), page = new Color(c.light)
    shared.colours.value = all.map(([colour]) => new Color(colour))
    shared.shine.value = all.map(([, strong, blurred, metal]) => new Vector3(strong, blurred, metal))
    shared.glow.value = glow(c)
    shared.stripe.value.set(c.stripe)
    // Half of the light comes from the page.
    shared.air.value.setRGB(1, 1, 1).lerp(page.multiplyScalar(1 / Math.max(page.r, page.g, page.b)), 0.5)
    shared.around.value?.dispose()
    shared.around.value = surroundings(c.light)
  }
  paint(colours)
  const half = (name: Name, side: 1 | -1) => {
    const { geometry, unit } = parts[name]
    const mesh = new Mesh(geometry, new ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, side: side > 0 ? FrontSide : BackSide,
      uniforms: { ...shared, unit: { value: unit }, side: { value: side }, part: { value: PARTS.indexOf(name) } },
    }))
    mesh.frustumCulled = false
    return mesh
  }
  const root = new Group(), body = new Group(), head = new Group(), skull = new Group(), hinge = new Group(), plate = new Group(), inside = new Group(), fan = new Group()
  head.rotation.order = 'YXZ'
  head.position.copy(NECK)
  skull.position.copy(NECK).negate()
  hinge.position.copy(HINGE)
  plate.position.copy(HINGE).negate()
  fan.position.copy(FAN)
  fan.add(half('fan', 1))
  const eyes = ([1, -1] as const).map((side) => {
    body.add(half('body', side))
    root.add(half('neck', side))
    skull.add(half('head', side))
    plate.add(half('face', side))
    inside.add(half('inside', side))
    const eye = new Group()
    eye.rotation.order = 'YXZ'
    eye.position.copy(EYE).setX(EYE.x * side)
    eye.add(half('eye', side))
    return eye
  })
  hinge.add(plate)
  inside.add(...eyes, fan)
  skull.add(hinge, inside)
  head.add(skull)
  root.add(body, head)

  return {
    root, shared, paint,
    /** Turns the head and, by a share of that, the body. */
    look(turn: number, tilt: number, along = 0.16) {
      head.rotation.set(tilt, turn, 0)
      body.rotation.y = turn * along
      shared.pose.value.set(turn, tilt, turn * along)
    },
    /** Moves both the eyes on the screen and the cameras behind it. */
    gaze(x: number, y: number) {
      shared.gaze.value.set(x * 1.9, y * 1.35)
      for (const e of eyes) e.rotation.set(-y * 0.4, x * 0.45, 0)
    },
    /** Lifts the faceplate: forward, up in a wide circle, and down onto the head. */
    lift(share: number) {
      const s = Math.max(0, share), out = s < 0.22 ? (s / 0.22) * 1.5 : s < 0.7 ? 1.5 : 1.5 - ((s - 0.7) / 0.3) * 3.4
      hinge.rotation.x = -s * 1.466
      plate.position.set(-HINGE.x, -HINGE.y, -HINGE.z + out)
      inside.visible = s > 0.002
      // The screen goes dark as it leaves the face.
      shared.screen.value = shared.power.value * Math.max(0, 1 - s * 3)
    },
    spin(angle: number) {
      fan.rotation.z = angle
    },
  }
}
