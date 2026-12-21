import * as THREE from 'three'

/** Direction of the pole star, the one thing in the sky that does not move. */
export const POLE = new THREE.Vector3(0.115, -0.088, -1).normalize()

const STEPS = 22
/** How many stars keep their light once they are drawn out into long trails. */
const TRAILS = 1900

// Every star is a ribbon along its own circle around the pole. With no trail it folds up into a dot.
function starGeometry(count: number, random: () => number) {
  const side: number[] = [], along: number[] = [], cap: number[] = [], index: number[] = []
  const row = (t: number, c: number) => {
    for (const s of [-1, 1]) side.push(s), along.push(t), cap.push(c)
  }
  row(0, -1)
  for (let i = 0; i <= STEPS; i++) row(i / STEPS, 0)
  row(1, 1)
  for (let i = 0; i < STEPS + 2; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)

  const geometry = new THREE.InstancedBufferGeometry()
  geometry.instanceCount = count
  geometry.setIndex(index)
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(side.length * 3), 3))
  geometry.setAttribute('aRibbon', new THREE.Float32BufferAttribute(side.flatMap((s, i) => [s, along[i], cap[i]]), 3))
  const star = new Float32Array(count * 4), tint = new Float32Array(count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < count; i++) {
    const mag = random() ** 7 // most stars are faint
    // Polar distance is spread evenly over the sphere, with the pole itself kept clear for its star.
    star.set([Math.acos(1 - 2 * (0.0004 + random() * 0.9)), random() * Math.PI * 2, 0.75 + mag * 2.1, 0.1 + mag * 1.5 + random() * 0.16], i * 4)
    const heat = random()
    c.setRGB(...((heat < 0.18 ? [1, 0.78, 0.56] : heat < 0.45 ? [1, 0.94, 0.86] : heat < 0.8 ? [0.9, 0.95, 1] : [0.66, 0.79, 1]) as [number, number, number]))
    c.toArray(tint, i * 3)
  }
  geometry.setAttribute('aStar', new THREE.InstancedBufferAttribute(star, 4))
  geometry.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3))
  return geometry
}

export function createSky(random: () => number, count: number) {
  const uniforms = {
    uPole: { value: POLE.clone() },
    uSize: { value: new THREE.Vector2(1, 1) },
    uSpin: { value: 0 },
    uTrail: { value: 0 },
    uWarp: { value: 0 },
    uAhead: { value: new THREE.Vector3(0, 0, -1) },
    uEarth: { value: new THREE.Vector4(0, -1, 0, 0.9) }, // direction to its middle, cosine of its edge
    uGain: { value: 1 },
  }
  const stars = new THREE.Mesh(
    starGeometry(count, random),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform vec3 uPole, uAhead;
        uniform vec4 uEarth;
        uniform vec2 uSize;
        uniform float uSpin, uTrail, uWarp, uGain;
        attribute vec3 aRibbon, aTint;
        attribute vec4 aStar;
        varying vec3 vColor;
        varying vec2 vAt;
        vec3 at(float t) {
          vec3 e1 = normalize(cross(uPole, vec3(0., 1., 0.))), e2 = cross(e1, uPole);
          float a = aStar.y + uSpin - uTrail * t * (.75 + .5 * fract(aStar.y * 7.)), s = sin(aStar.x);
          vec3 d = uPole * cos(aStar.x) + (e1 * cos(a) + e2 * sin(a)) * s;
          return normalize(d + uAhead * uWarp * t);
        }
        vec4 clip(vec3 d) { return projectionMatrix * vec4(mat3(viewMatrix) * d, 1.); }
        void main() {
          float t = aRibbon.y;
          vec3 d = at(t);
          vec4 c = clip(d), a = clip(at(t + .03) + vec3(1e-5, 0., 0.)), b = clip(at(t - .03));
          vec2 run = (a.xy / a.w - b.xy / b.w) * uSize;
          run = length(run) < .02 ? vec2(1., 0.) : normalize(run);
          float px = aStar.z * 1.7;
          vec2 off = (run * aRibbon.z + vec2(-run.y, run.x) * aRibbon.x) * px;
          c.xy += off / uSize * 2. * c.w;
          c.z = c.w * .9999;
          gl_Position = c.w > 0. ? c : vec4(2., 2., 2., 1.);
          vAt = vec2(aRibbon.z, aRibbon.x);
          float above = smoothstep(uEarth.w + .004, uEarth.w - .035, dot(d, uEarth.xyz));
          if (gl_InstanceID > ${TRAILS}) above *= smoothstep(.22, .04, uTrail);
          float stretch = uTrail + uWarp;
          vColor = aTint * aStar.w * uGain * above * mix(1., 1. - t * .92, min(stretch * 6., 1.)) / (1. + stretch * .35);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying vec2 vAt;
        void main() {
          float d = length(vAt);
          gl_FragColor = vec4(vColor * (exp(-d * d * 5.) * 1.5 - .01), 1.);
        }`,
    }),
  )
  stars.frustumCulled = false
  stars.renderOrder = -9

  // The pole star: a point with the four thin spikes a telescope gives it.
  const pole = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uPower: { value: 1 }, uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform vec3 uPole;
        uniform vec2 uSize;
        uniform float uPower;
        varying vec2 vAt;
        void main() {
          vec4 c = projectionMatrix * vec4(mat3(viewMatrix) * uPole, 1.);
          vAt = position.xy;
          c.xy += position.xy * (70. + 70. * uPower) / uSize * 2. * c.w;
          c.z = c.w * .9999;
          gl_Position = c.w > 0. ? c : vec4(2., 2., 2., 1.);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uPower, uTime;
        varying vec2 vAt;
        void main() {
          vec2 p = abs(vAt);
          float r = length(vAt), edge = smoothstep(1., .2, r);
          float core = exp(-r * r * 2600.) * 9. + exp(-r * 26.) * .55 + exp(-r * 7.) * .05;
          float spike = (exp(-p.x * 190.) * exp(-p.y * 5.5) + exp(-p.y * 190.) * exp(-p.x * 5.5)) * (.9 + .1 * sin(uTime * 1.7));
          gl_FragColor = vec4(vec3(.86, .93, 1.) * (core + spike) * edge * uPower, 1.);
        }`,
    }),
  )
  pole.frustumCulled = false
  pole.renderOrder = -8
  return {
    stars, pole, uniforms, poleUniforms: pole.material.uniforms,
    /** Long trails cover a lot of screen, so the stars that have faded are not drawn at all. */
    thin() {
      stars.geometry.instanceCount = uniforms.uTrail.value > 0.23 ? TRAILS : count
    },
  }
}
