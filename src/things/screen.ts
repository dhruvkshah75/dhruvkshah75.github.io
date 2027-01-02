// A screen with something on it. It is painted in black and white, and shown in ink on paper like everything else.
import { CanvasTexture, GLSL3, LinearFilter, LinearMipmapLinearFilter, Mesh, PlaneGeometry, ShaderMaterial } from 'three'
import { pieces, type Own } from '../ink/ink.ts'

export const INK = '#000', PAPER = '#fff'
export const MONO = "'Overpass Mono Variable', ui-monospace, Menlo, Consolas, monospace", SANS = "'Overpass Variable', system-ui, sans-serif"

const vertex = /* glsl */ `
out vec2 vUv;
out vec3 vWorld;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
const fragment = /* glsl */ `
precision highp float;
in vec2 vUv;
in vec3 vWorld;
out vec4 color;
uniform vec3 uInk, uPaper;
uniform vec2 uRes;
uniform float uDots, uDim;
uniform sampler2D uPage;
${pieces.FRAME}${pieces.STROKES}
void main() {
  float v = smoothstep(.12, .88, texture(uPage, vUv).r);
  float m = min(framed((gl_FragCoord.xy - uOrigin) / uRes, vWorld), uDim);
  color = vec4(mix(uPaper, uInk, (1. - v) * strokes(m)), 1.);
}
`

/** A screen that is so wide and high. `paint` draws it in the units of the drawing, with 0 at the top left. A dark one has
    `rows`: so many lines are what it is made of when one drawing becomes the next. */
export function screen(own: Own, width: number, height: number, paint: (c: CanvasRenderingContext2D) => void, fine = 26, rows = 0) {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!
  canvas.width = Math.round(width * fine)
  canvas.height = Math.round(height * fine)
  const page = new CanvasTexture(canvas)
  page.minFilter = LinearMipmapLinearFilter
  page.magFilter = LinearFilter
  page.anisotropy = 8
  const mesh = new Mesh(new PlaneGeometry(width, height), new ShaderMaterial({
    glslVersion: GLSL3, vertexShader: vertex, fragmentShader: fragment,
    uniforms: { ...pieces.shared(['uPaper', 'uRes', 'uOrigin', 'uDots', 'uFrame', 'uSoft', 'uPlace', 'uNoise']), uInk: own.uInk, uDim: own.uDim, uPage: { value: page } },
  }))
  if (rows) mesh.userData.rows = [width, height, rows]
  let before: string | null = null
  return {
    mesh,
    /** Paints it anew, but only if something is different. */
    show(what: string) {
      if (what === before) return
      before = what
      c.setTransform(fine, 0, 0, fine, 0, 0)
      c.fillStyle = PAPER
      c.fillRect(0, 0, width, height)
      paint(c)
      page.needsUpdate = true
    },
    /** Everything is painted again the next time, for example because a typeface has arrived. */
    forget() { before = null },
  }
}

/** Writes a line. */
export function write(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, { font = SANS, weight = 600, colour = INK, align = 'left' }: { font?: string; weight?: number; colour?: string; align?: CanvasTextAlign } = {}) {
  c.font = `${weight} ${size}px ${font}`
  c.fillStyle = colour
  c.textAlign = align
  c.textBaseline = 'alphabetic'
  c.fillText(text, x, y)
}
export function block(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r = 0, colour = INK) {
  c.fillStyle = colour
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fill()
}
export function rim(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r = 0, wide = 0.16, colour = INK) {
  c.strokeStyle = colour
  c.lineWidth = wide
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.stroke()
}
/** A tick in the middle of x and y. */
export function tick(c: CanvasRenderingContext2D, x: number, y: number, s: number, colour = INK) {
  c.strokeStyle = colour
  c.lineWidth = s * 0.34
  c.lineCap = c.lineJoin = 'round'
  c.beginPath()
  c.moveTo(x - s * 0.62, y + s * 0.05)
  c.lineTo(x - s * 0.15, y + s * 0.5)
  c.lineTo(x + s * 0.68, y - s * 0.5)
  c.stroke()
  c.lineCap = 'butt'
}
