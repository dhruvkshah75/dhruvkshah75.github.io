import * as THREE from 'three'
import type { Scene, Tone } from '../stage.ts'
import { PAPER } from '../studio.ts'

const paper = new THREE.Color(PAPER), black = new THREE.Color('#000')

/** An empty page, for the ones that are all type. */
export const plain = (renderer: THREE.WebGLRenderer, tone: Tone, bar: number): Scene => ({
  tone,
  bar,
  resize() {},
  update() {},
  draw() {
    renderer.setClearColor(tone === 'light' ? paper : black)
    renderer.clear()
  },
})

/** Black on one side, paper on the other, side by side or stacked on tall windows. The seam follows `at`. */
export function seam(renderer: THREE.WebGLRenderer, at: { x: number }): Scene {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const scene = new THREE.Scene()
  const uniforms = { uX: { value: 0.5 }, uPx: { value: 0.001 }, uTall: { value: false }, uPaper: { value: new THREE.Color(PAPER).convertLinearToSRGB() } }
  scene.add(
    new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: `uniform bool uTall; varying float vX; void main() { vX = uTall ? 1. - uv.y : uv.x; gl_Position = vec4(position.xy, 0., 1.); }`,
        fragmentShader: `uniform float uX, uPx; uniform vec3 uPaper; varying float vX; void main() { gl_FragColor = vec4(uPaper * smoothstep(-uPx, uPx, vX - uX), 1.); }`,
      }),
    ),
  )
  return {
    tone: 'light',
    get bar() {
      return uniforms.uTall.value ? 0.5 : at.x
    },
    resize(w, h) {
      uniforms.uTall.value = w / h < 0.85
      uniforms.uPx.value = 0.75 / (uniforms.uTall.value ? h : w)
    },
    update: () => (uniforms.uX.value = at.x),
    draw: () => renderer.render(scene, camera),
  }
}
