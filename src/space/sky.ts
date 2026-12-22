import * as THREE from 'three'

/** Stars: points of light, nothing more. */
export function createSky(random: () => number, count: number) {
  const uniforms = {
    // What hides them: direction to its middle, cosine of its edge
    uEarth: { value: new THREE.Vector4(0, -1, 0, 2) },
    uMoon: { value: new THREE.Vector4(0, -1, 0, 2) },
    uGain: { value: 1 },
    uPx: { value: 1 },
  }
  const at = new Float32Array(count * 3), light = new Float32Array(count * 4)
  const v = new THREE.Vector3()
  for (let i = 0; i < count; i++) {
    v.set(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1).normalize().toArray(at, i * 3)
    const bright = random() ** 7 // most stars are faint
    const heat = random()
    const tint = heat < 0.18 ? [1, 0.8, 0.6] : heat < 0.45 ? [1, 0.94, 0.86] : heat < 0.8 ? [0.9, 0.95, 1] : [0.7, 0.82, 1]
    const power = 0.12 + bright * 1.5 + random() * 0.18
    light.set([...tint.map((c) => c * power), 2.1 + bright * 3.4], i * 4)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3))
  geometry.setAttribute('aLight', new THREE.BufferAttribute(light, 4))
  const stars = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      premultipliedAlpha: true,
      vertexShader: /* glsl */ `
        uniform vec4 uEarth, uMoon;
        uniform float uGain, uPx;
        attribute vec4 aLight;
        varying vec3 vColor;
        float beside(vec4 ball) { return smoothstep(ball.w + .003, ball.w - .03, dot(position, ball.xyz)); }
        void main() {
          vec4 c = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
          c.z = c.w * .9999;
          gl_Position = c;
          gl_PointSize = aLight.w * uPx;
          vColor = aLight.rgb * uGain * beside(uEarth) * beside(uMoon);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        void main() {
          vec2 p = gl_PointCoord * 2. - 1.;
          gl_FragColor = vec4(vColor * max(exp(-dot(p, p) * 4.) * 1.5 - .03, 0.), 0.);
        }`,
    }),
  )
  stars.frustumCulled = false
  stars.renderOrder = -9
  return { stars, uniforms }
}
