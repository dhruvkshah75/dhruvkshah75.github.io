import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

const vertexShader = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`

/**
 * Bright light squeezed into 0 to 1, so that a glint counts for no more than what lies next to it when pictures are
 * added up or sharpened; and back again.
 */
export const squeeze = /* glsl */ `
float bright(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
vec3 squeeze(vec3 c) { return c / (1. + bright(c)); }
vec3 release(vec3 c) { return c / max(1. - bright(c), 1e-3); }`

/**
 * The soft light round whatever is brighter than the picture can show. It is worked out in small pictures of its own,
 * shrunk step by step and grown back, adding up on the way, and is mixed in when the final picture is put together.
 */
export function createGlow(renderer: THREE.WebGLRenderer) {
  const steps = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }))
  const pass = (fragmentShader: string, more: THREE.ShaderMaterialParameters = {}) => {
    const uniforms = { tFrom: { value: null as THREE.Texture | null }, uDot: { value: new THREE.Vector2() }, uSqueezed: { value: 0 } }
    const quad = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: `uniform sampler2D tFrom; uniform vec2 uDot; uniform float uSqueezed; varying vec2 vUv;\n${squeeze}\n${fragmentShader}`, depthTest: false, depthWrite: false, ...more }))
    return (from: THREE.Texture, width: number, height: number, to: THREE.WebGLRenderTarget, squeezed = false) => {
      uniforms.tFrom.value = from
      uniforms.uDot.value.set(1 / width, 1 / height)
      uniforms.uSqueezed.value = squeezed ? 1 : 0
      renderer.setRenderTarget(to)
      quad.render(renderer)
    }
  }
  // Four looks, each between four dots: sixteen dots of the big picture in one of the small one
  const pick = pass(/* glsl */ `
    vec4 part(vec2 d) {
      vec3 c = texture2D(tFrom, vUv + d * uDot).rgb;
      if (uSqueezed > .5) c = release(c);
      float l = bright(c);
      // Averaged by how dark it is, so a single glint does not flicker
      return vec4(c * smoothstep(1.15, 1.30, l), 1.) / (1. + l);
    }
    void main() {
      vec4 c = part(vec2(-1., -1.)) + part(vec2(1., -1.)) + part(vec2(-1., 1.)) + part(vec2(1., 1.));
      gl_FragColor = vec4(c.rgb / c.a, 1.);
    }`)
  const shrink = pass(/* glsl */ `void main() { gl_FragColor = .25 * (texture2D(tFrom, vUv + vec2(-1., -1.) * uDot) + texture2D(tFrom, vUv + vec2(1., -1.) * uDot) + texture2D(tFrom, vUv + vec2(-1., 1.) * uDot) + texture2D(tFrom, vUv + uDot)); }`)
  const grow = pass(/* glsl */ `
    void main() {
      vec2 d = uDot;
      gl_FragColor = (texture2D(tFrom, vUv) * 4.
        + (texture2D(tFrom, vUv + vec2(d.x, 0.)) + texture2D(tFrom, vUv - vec2(d.x, 0.)) + texture2D(tFrom, vUv + vec2(0., d.y)) + texture2D(tFrom, vUv - vec2(0., d.y))) * 2.
        + texture2D(tFrom, vUv + d) + texture2D(tFrom, vUv - d) + texture2D(tFrom, vUv + vec2(d.x, -d.y)) + texture2D(tFrom, vUv + vec2(-d.x, d.y))) / 16.;
    }`, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor })
  return {
    texture: steps[0].texture,
    setSize(width: number, height: number) {
      steps.forEach((s, i) => s.setSize(Math.max(1, width >> (i + 2)), Math.max(1, height >> (i + 2))))
    },
    render(from: THREE.Texture, width: number, height: number, squeezed: boolean) {
      const auto = renderer.autoClear
      renderer.autoClear = false
      pick(from, width, height, steps[0], squeezed)
      for (let i = 1; i < steps.length; i++) shrink(steps[i - 1].texture, steps[i - 1].width, steps[i - 1].height, steps[i])
      for (let i = steps.length - 1; i > 0; i--) grow(steps[i].texture, steps[i].width, steps[i].height, steps[i - 1])
      renderer.autoClear = auto
    },
  }
}
