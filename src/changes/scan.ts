// To pageparse: a light moves down the page. Near it everything turns into characters, and behind it they become the
// next page.
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, Scene, Vector2 } from 'three'
import { mix } from './shine.ts'
import { sheet } from './props.ts'
import type { Change, Kit } from './stage.ts'

/** From the lightest to the heaviest, as they are found in Markdown and JSON. */
const SIGNS = ' .:-"=+*{}[]#&%@'

/** All characters side by side on one picture. */
function letters() {
  const w = 40, h = 68, canvas = document.createElement('canvas'), g = canvas.getContext('2d', { willReadFrequently: true })!
  const draw = (sign: string, x: number) => {
    g.font = `700 ${h * 0.84}px ui-monospace, 'SF Mono', Menlo, Consolas, 'DejaVu Sans Mono', monospace`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = '#fff'
    g.fillText(sign, x + w / 2, h * 0.52)
  }
  canvas.width = w
  canvas.height = h
  // Sorted by how much of their place they really fill
  const heavy = [...SIGNS].map((sign) => {
    g.clearRect(0, 0, w, h)
    draw(sign, 0)
    return { sign, ink: g.getImageData(0, 0, w, h).data.reduce((n, v, i) => (i % 4 === 3 ? n + v : n), 0) }
  }).sort((a, b) => a.ink - b.ink)
  canvas.width = w * heavy.length
  heavy.forEach(({ sign }, i) => draw(sign, i * w))
  const t = new CanvasTexture(canvas)
  t.colorSpace = NoColorSpace
  t.flipY = false
  t.minFilter = LinearMipmapLinearFilter
  t.magFilter = LinearFilter
  return t
}

export function scan({ w, h, shared }: Kit): Change {
  const scene = new Scene(), signs = letters(), line = { value: 0 }, wide = Math.max(8, Math.min(13, w / 110)), band = h * 0.34
  const page = sheet(shared, /* glsl */ `
    uniform sampler2D signs;
    uniform float line, band;
    uniform vec2 cell;
    float bright(vec3 c) { return dot(c, vec3(.3, .59, .11)); }
    //---
    vec2 id = floor(at / cell), mid = (id + .5) * cell, in_ = at / cell - id;
    float d = (at.y - line) / band, far_ = abs(mid.y - line) / band;
    bool before = mid.y > line;
    c = at.y > line ? old(at) : next(at);
    // A field turns into a character as the light comes near, each at a moment of its own.
    float near = smoothstep(1., .3, far_), chance = hash(id);
    if (chance < near * 1.12) {
      float blur = log2(cell.y * dots * .8);
      vec3 m = before ? textureLod(a, mid / size, blur).rgb : textureLod(b, mid / size, blur).rgb;
      // What it stands on is either mist or forest, whichever is closer.
      bool dark = distance(m, forest) < distance(m, mist);
      vec3 ground = dark ? forest : mist;
      float strong = clamp(distance(m, ground) / distance(mist, forest), 0., 1.);
      float hot = smoothstep(.42, 0., far_), some = .16 * hot * hash(id + floor(line / 9.));
      float n = floor(clamp(pow(strong, .62) + some, 0., .999) * ${SIGNS.length}.);
      vec2 uv = vec2((n + clamp((in_.x - .5) * .92 + .5, .02, .98)) / ${SIGNS.length}., in_.y);
      float ink_ = textureGrad(signs, uv, vec2(1. / (cell.x * dots * ${SIGNS.length}.), 0.), vec2(0., 1. / (cell.y * dots))).a;
      vec3 pen = mix(dark ? mist : forest, dark ? glow : violet, max(hot, step(.5, distance(m, mix(mist, forest, clamp(dot(m - mist, forest - mist) / dot(forest - mist, forest - mist), 0., 1.))) * 3.)));
      c = mix(ground, pen, ink_ * (.55 + .45 * smoothstep(0., .2, strong + some)));
    }
    // The light itself
    float beam = abs(at.y - line), halo = exp(-beam * beam / (band * band * .012)) * .5 + exp(-beam / (band * .05)) * .3;
    c = mix(c, violet, halo * .8);
    c = mix(c, vec3(1., .96, 1.), smoothstep(2.6, 1.2, beam));
  `, { uniforms: { signs: { value: signs }, line, band: { value: band }, cell: { value: new Vector2(wide, wide * 1.7) } } })
  scene.add(page)
  return {
    scene,
    set(t) { line.value = mix(-band, h + band, t) },
    dispose() { signs.dispose(); page.geometry.dispose(); page.material.dispose() },
  }
}
