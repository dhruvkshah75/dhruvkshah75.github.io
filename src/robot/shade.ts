// How paint, metal and glass look on the start page. What depends on where one looks from is worked out here: the shine,
// and what is reflected in it. The soft light on the robot was worked out beforehand (scripts/robot.py) and comes with the
// model. The arm turns too far for that, so its light is found from the lamps while it moves.
import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, ShaderMaterial, Vector2, Vector3, type Side, type Texture } from 'three'
import { armed, glow, paints, type Colours } from './colours.ts'
import { NECK } from './model.ts'

/** How many paints there are, see colours.ts. */
const PAINTS = 13

const head = /* glsl */ `
  uniform vec3 colours[${PAINTS}], shine[${PAINTS}], air, sky[9];
  varying vec3 vNormal, vAt, vLocal, vLight, vColour, vShine;
  varying float vOpen, vPaint;
  /** The light that falls on a side from all lamps and the page together. */
  vec3 day(vec3 n) {
    return max(vec3(.03), sky[0] + sky[1] * n.y + sky[2] * n.z + sky[3] * n.x + sky[4] * n.x * n.y + sky[5] * n.y * n.z + sky[6] * (3. * n.z * n.z - 1.) + sky[7] * n.x * n.z + sky[8] * (n.x * n.x - n.y * n.y));
  }`

const vertex = /* glsl */ `${head}
  attribute vec2 fold;
  attribute vec3 light;
  attribute float open, paint;
  uniform float unit, side, part, live;
  uniform vec3 stripe;
  uniform vec3 pose, pivot; // the head's turn and tilt, and the body's turn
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
    mat4 to = modelMatrix;
    #ifdef USE_INSTANCING
    to *= instanceMatrix;
    #endif
    vec4 at = to * vec4(p, 1.);
    int i = int(paint + .5);
    vNormal = mat3(to) * n;
    vAt = at.xyz;
    // The light was measured among blue paint, under a blue page. What counts is how much of it there is.
    vLight = live > .5 ? day(normalize(vNormal)) * open * .5 : light * light;
    vLight = dot(vLight, vec3(.24, .6, .16)) * mix(air, vec3(1.), live * .6);
    vOpen = open;
    vPaint = paint;
    // On the head, the panel that runs over the top has a colour of its own.
    vColour = part > 1.5 && part < 2.5 && live < .5 && i == 1 && abs(p.x) < 2.6 ? stripe : colours[i];
    vShine = shine[i];
    gl_Position = projectionMatrix * viewMatrix * at;
  }`

/** A hose: its way is a smooth curve through a few places, eight at most. At each it passes in one direction, and keeps to that for a while before and after. */
export const PLACES = 8
const hose = /* glsl */ `${head}
  attribute float along;
  attribute vec2 around;
  uniform vec3 place[${PLACES}], way[${PLACES}], flank;
  uniform vec2 pull[${PLACES}];
  uniform float radius, paint, size, spans;
  void main() {
    int i = int(min(floor(along), spans - 1.)), k = int(paint + .5);
    float u = along - float(i), v = u * u, w = v * u;
    vec3 a = place[i], b = place[i + 1], s = way[i] * pull[i].y * size * 3., t = way[i + 1] * pull[i + 1].x * size * 3.;
    vec3 p = (2. * w - 3. * v + 1.) * a + (w - 2. * v + u) * s + (3. * v - 2. * w) * b + (w - v) * t;
    vec3 d = normalize((6. * v - 6. * u) * a + (3. * v - 4. * u + 1.) * s + (6. * u - 6. * v) * b + (3. * v - 2. * u) * t);
    vec3 x = normalize(cross(flank, d)), n = x * around.x + cross(d, x) * around.y;
    vNormal = n;
    vAt = vLocal = p + n * radius * size;
    vLight = dot(day(n), vec3(.24, .6, .16)) * .42 * mix(air, vec3(1.), .6);
    vOpen = .9;
    vPaint = paint;
    vColour = colours[k];
    vShine = shine[k];
    gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
  }`

const fragment = /* glsl */ `
  uniform sampler2D around;
  uniform vec3 eye, glow[2]; // the light of its eyes, and that in their middle
  uniform vec2 gaze;
  uniform float part, blink, joy, power, screen, heart, close;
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
      // Metal. What is brushed mirrors less and takes more of the light.
      float brushed = (1. - vShine.z) * 2.;
      c = vColour * mirror * mix(.3, 1.05, part > 3.5 ? 1. : free) * (1. - brushed * .72) + vColour * vLight * (.25 + brushed * 1.45);
    } else {
      c = vColour * vLight * (part > 3.5 ? 4.6 : 2.) + mirror * vShine.x * (.04 + .62 * rim) * free;
      if (part > 2.5 && part < 3.5 && vPaint > 6.5) {
        // The screen: two eyes made of small lights, and their glow on the glass
        vec2 p = vLocal.xy - vec2(0., .05) - gaze;
        p.x = abs(p.x) - 3.5;
        float d = shape(p), e = fwidth(d), in_ = 1. - smoothstep(-e, e, d);
        vec2 cell = abs(fract(vLocal.xy / .36) - .5);
        float net = smoothstep(.40, .5, max(cell.x, cell.y)) * (1. - smoothstep(.05, .16, fwidth(vLocal.x)));
        vec3 bright = mix(glow[0], glow[1], smoothstep(-.2, -1.2, d)) * (1. - net * (.3 + .6 * close));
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
 * lies behind at its edge. A direction is found in it without any slow maths. With it comes the light that all of it
 * throws on things.
 */
function surroundings(colour: string) {
  const w = 256, h = 256, data = new Uint8Array(w * h * 4), page = new Color(colour), d = new Vector3(), q = new Vector3(), c = [0, 0, 0]
  const lamps = LAMPS.map(([at, width, height, power, tint]) => {
    const ahead = new Vector3(0, -8, 0).sub(at).normalize(), right = new Vector3().crossVectors(ahead, new Vector3(0, 1, 0)).normalize()
    return { at, ahead, right, up: new Vector3().crossVectors(right, ahead), width: width / 2, height: height / 2, power, tint }
  })
  /** What comes from the direction d, into c. */
  const seen = () => {
    // The page glows from all sides, a little less from below.
    const glow = 0.42 * (0.72 + 0.28 * Math.min(1, Math.max(0, d.y * 1.5 + 0.7)))
    c[0] = page.r * glow
    c[1] = page.g * glow
    c[2] = page.b * glow
    for (const l of lamps) {
      const down = d.dot(l.ahead)
      if (down > -0.05) continue
      q.copy(d).multiplyScalar(l.at.dot(l.ahead) / down).sub(l.at)
      const edge = Math.min(1, Math.max(0, (l.width - Math.abs(q.dot(l.right))) / 3 + 0.5)) * Math.min(1, Math.max(0, (l.height - Math.abs(q.dot(l.up))) / 3 + 0.5))
      for (let k = 0; k < 3; k++) c[k] += edge * l.power * l.tint[k]
    }
  }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let x = ((i + 0.5) / w - 0.5) * 2.0099, y = ((j + 0.5) / h - 0.5) * 2.0099, q2 = x * x + y * y
    if (q2 > 0.9999) {
      const s = Math.sqrt(0.9999 / q2)
      x *= s
      y *= s
      q2 = 0.9999
    }
    d.set(x * 2 * Math.sqrt(1 - q2), y * 2 * Math.sqrt(1 - q2), 1 - 2 * q2)
    seen()
    for (let k = 0; k < 3; k++) data[(j * w + i) * 4 + k] = Math.min(255, Math.sqrt(c[k] / 9) * 255)
    data[(j * w + i) * 4 + 3] = 255
  }
  const t = new DataTexture(data, w, h)
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = t.needsUpdate = true
  // All of it together, as the light on a side that faces a direction: nine numbers for each colour are enough for that.
  const sky = Array.from({ length: 9 }, () => new Vector3()), many = 6000
  for (let i = 0; i < many; i++) {
    const y = 1 - (2 * i + 1) / many, r = Math.sqrt(1 - y * y), a = i * 2.399963
    d.set(Math.cos(a) * r, y, Math.sin(a) * r)
    seen()
    const { x, z } = d, share = 1 / many
    ;[1, 2 * y, 2 * z, 2 * x, 3.75 * x * y, 3.75 * y * z, 0.3125 * (3 * z * z - 1), 3.75 * x * z, 0.9375 * (x * x - y * y)].forEach((f, k) => {
      sky[k].x += c[0] * f * share
      sky[k].y += c[1] * f * share
      sky[k].z += c[2] * f * share
    })
  }
  return { picture: t, sky }
}

export type Shade = ReturnType<typeof createShade>

export function createShade(colours: Colours) {
  const shared = {
    around: { value: null as Texture | null }, sky: { value: [] as Vector3[] }, glow: { value: [] as readonly Color[] }, air: { value: new Color() }, stripe: { value: new Color() }, eye: { value: new Vector3() }, pose: { value: new Vector3() }, pivot: { value: NECK },
    gaze: { value: new Vector2() }, blink: { value: 0 }, joy: { value: 0 }, power: { value: 1 }, screen: { value: 1 }, heart: { value: 1 }, close: { value: 0 },
    colours: { value: [] as Color[] }, shine: { value: [] as Vector3[] },
  }
  /** What is different on the arm. */
  const arm = { colours: { value: [] as Color[] }, glow: { value: [] as readonly Color[] } }
  const mixed = (c: Colours) => paints(c).map(([colour, , , , bright = 1]) => new Color(colour).multiplyScalar(bright))
  /** Gives everything its colour, and the page around it, which shows in its paint. */
  function paint(c: Colours) {
    const all = paints(c), page = new Color(c.mist), { picture, sky } = surroundings(c.mist)
    shared.colours.value = mixed(c)
    arm.colours.value = mixed(armed(c))
    arm.glow.value = glow(c, c.arm)
    shared.shine.value = all.map(([, strong, blurred, metal]) => new Vector3(strong, blurred, metal))
    shared.glow.value = glow(c)
    shared.stripe.value.set(c.stripe)
    // Half of the light comes from the page.
    shared.air.value.setRGB(1, 1, 1).lerp(page.multiplyScalar(1 / Math.max(page.r, page.g, page.b)), 0.5)
    shared.around.value?.dispose()
    shared.around.value = picture
    shared.sky.value = sky
  }
  paint(colours)
  return {
    shared, paint,
    /** For a part of the robot, whose light came with it. `part` is its number in robot.ts, and `side` which half it is. */
    still: (unit: number, part: number, side: Side, mirror: 1 | -1) => new ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, side,
      uniforms: { ...shared, unit: { value: unit }, side: { value: mirror }, part: { value: part }, live: { value: 0 } },
    }),
    /** For a part of the arm. `power` is how bright its lamp is, and `eye` where it is seen from. */
    live: (unit: number, power: { value: number }, eye = shared.eye) => new ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment,
      uniforms: { ...shared, ...arm, eye, power, unit: { value: unit }, side: { value: 1 }, part: { value: 2 }, live: { value: 1 } },
    }),
    hose: (paint: number, radius: number, flank: Vector3, pull: Vector2[], eye = shared.eye) => new ShaderMaterial({
      vertexShader: hose, fragmentShader: fragment,
      uniforms: { ...shared, ...arm, eye, part: { value: 2 }, paint: { value: paint }, radius: { value: radius }, size: { value: 1 }, pull: { value: [...pull, ...Array.from({ length: PLACES - pull.length }, () => new Vector2())] }, spans: { value: pull.length - 1 }, flank: { value: flank }, place: { value: Array.from({ length: PLACES }, () => new Vector3()) }, way: { value: Array.from({ length: PLACES }, () => new Vector3()) } },
    }),
  }
}
