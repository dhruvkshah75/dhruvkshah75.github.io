import * as THREE from 'three'
import { bake } from './earth.ts'

/** The Moon's radius in scene units, and how high the station flies over it. */
const MOON_R = 300, ALTITUDE = 25
/** How much further down it is before it has risen. */
const BELOW = 230

// r: height of the big craters. g: height of the small ones. b: how light the ground is. Everything repeats.
const groundShader = /* glsl */ `
float crater(vec2 uv, float per, float seed, float sharp) {
  vec2 x = uv * per, i = floor(x), f = fract(x);
  float h = 0.;
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) {
    vec2 o = vec2(a, b), id = mod(i + o, per) + seed;
    vec2 at = hash2(id), more = hash2(id + 51.7);
    if (more.x > .72) continue;
    float r = mix(.10, .46, more.y * more.y), d = length(o + .2 + at * .6 - f) / r;
    // A bowl with a flat floor, a raised rim and a skirt that fades out
    float bowl = d < 1. ? smoothstep(.35, 1., d) - 1. : 0.;
    h += (bowl + .42 * exp(-pow((d - 1.) * (d < 1. ? 6. : 2.6), 2.))) * r * sharp;
  }
  return h;
}
void main() {
  vec2 w = vUv + vec2(fbm(vUv * 9., 9., 4), fbm(vUv * 9. + 4.5, 9., 4)) * .006;
  float big = crater(w, 5., 0., 1.) + crater(w, 11., 20., .5) + crater(w, 23., 40., .26) + fbm(vUv * 6., 6., 7) * .16;
  float small = crater(w, 17., 60., .5) + crater(w, 37., 80., .26) + crater(w, 79., 100., .13) + fbm(vUv * 60., 60., 5) * .05;
  float sea = fbm(vUv * 3. + 7., 3., 5);
  float dust = fbm(vUv * 40., 40., 5);
  gl_FragColor = vec4(big, small, .5 + sea * .9 + dust * .25, 1.);
}`

const surfaceShader = /* glsl */ `
uniform vec3 uCam, uSun;
uniform mat3 uGeo;
uniform sampler2D tGround;
uniform float uDay;
varying vec3 vDir;
const float K1 = 2.3, K2 = 9.1, K3 = 37.;

/** near is the level of detail for the big craters. Asked for outright, a lookup costs a fraction of what a filtered one does at this flat angle. */
float height(vec2 p, float near) { return textureLod(tGround, p * K1, near).r + textureLod(tGround, p * K2, near + 1.98).g * .30; }

void main() {
  vec3 rd = normalize(vDir), ro = uCam;
  float b = dot(ro, rd), rr = dot(ro, ro);
  // The skyline is not a perfect curve: hills and rims stand up against the black.
  vec3 edge = uGeo * normalize(ro - rd * b);
  float rise = (texture2D(tGround, edge.xz * K1).r + texture2D(tGround, edge.xz * K2).g * .35) * .0032;
  float ground = b * b - rr + (1. + rise) * (1. + rise);
  if (ground < 0. || b > 0.) discard;
  vec3 n = normalize(ro + rd * (-b - sqrt(max(b * b - rr + 1., 0.))));
  vec3 g = uGeo * n, s = uGeo * uSun, v = uGeo * -rd;
  vec2 p = g.xz;
  float e1 = .0011, e2 = .00035;
  float h = texture2D(tGround, p * K1).r, hx = texture2D(tGround, (p + vec2(e1, 0.)) * K1).r, hz = texture2D(tGround, (p + vec2(0., e1)) * K1).r;
  float m = texture2D(tGround, p * K2).g, mx = texture2D(tGround, (p + vec2(e2, 0.)) * K2).g, mz = texture2D(tGround, (p + vec2(0., e2)) * K2).g;
  float f = texture2D(tGround, p * K3).g, fx = texture2D(tGround, (p + vec2(e2 * .3, 0.)) * K3).g, fz = texture2D(tGround, (p + vec2(0., e2 * .3)) * K3).g;
  vec2 slope = vec2(hx - h, hz - h) / e1 * .032 + vec2(mx - m, mz - m) / e2 * .0062 + vec2(fx - f, fz - f) / (e2 * .3) * .0009;
  vec3 bump = normalize(g - vec3(slope.x, 0., slope.y));
  float light = max(dot(bump, s), 0.);
  // Low sun: walk toward it and see whether something stands in the way.
  vec2 way = normalize(s.xz) * .0032;
  vec2 px = dFdx(p) * K1, py = dFdy(p) * K1;
  float near = .5 * log2(max(length(px) * length(py), 1e-12)) + log2(float(textureSize(tGround, 0).x));
  float here = height(p, near), lift = s.y / max(length(s.xz), .05) * .0032 / .032, dark = 0.;
  for (float i = 1.; i < 7.; i++) dark = max(dark, height(p + way * i * i * .42, near) - here - lift * i * i * .42);
  light *= smoothstep(.075, .0, dark);
  float look = max(dot(bump, v), 0.);
  float albedo = mix(.085, .19, smoothstep(.25, .8, texture2D(tGround, p * .9).b)) + max(m, 0.) * .10;
  // Moon dust throws light back rather evenly, so the far ground does not fade as a ball would.
  vec3 col = vec3(1., .975, .94) * albedo * light / (light + look + .12) * 6.2;
  col += vec3(.020, .032, .058) * albedo * 4. * max(bump.y, 0.);
  gl_FragColor = vec4(col * uDay, 0.);
}`

export function createMoon(renderer: THREE.WebGLRenderer, size: number) {
  const uniforms = {
    uCam: { value: new THREE.Vector3() },
    uSun: { value: new THREE.Vector3(1, 0, 0) },
    uGeo: { value: new THREE.Matrix3() },
    uDay: { value: 0.62 },
    uUnproject: { value: new THREE.Matrix4() },
    tGround: { value: bake(renderer, size, true, groundShader, {}, THREE.HalfFloatType, 2) },
  }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        uniform mat4 uUnproject;
        varying vec3 vDir;
        void main() {
          vec4 far = uUnproject * vec4(position.xy, 1., 1.);
          vDir = far.xyz / far.w - cameraPosition;
          gl_Position = vec4(position.xy, .99999, 1.);
        }`,
      fragmentShader: surfaceShader,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 9 // just before the Earth and in front of it, so that nothing is worked out behind the Moon
  const center = new THREE.Vector3(), turn = new THREE.Matrix4(), step = new THREE.Matrix4()
  return {
    mesh,
    uniforms,
    /** `risen` is 1 when it lies under the station and 0 when it is still far below. */
    update(camera: THREE.PerspectiveCamera, sun: THREE.Vector3, time: number, risen: number) {
      const tilt = 0.13
      center.set(0, -Math.cos(tilt), -Math.sin(tilt)).multiplyScalar(MOON_R + ALTITUDE + (1 - risen) * BELOW)
      // The ground slides by, slowly: this is an orbit.
      turn.makeRotationX(0.2 + time * 0.0016).multiply(step.makeRotationZ(0.12)).multiply(step.makeRotationX(tilt))
      uniforms.uGeo.value.setFromMatrix4(turn)
      uniforms.uCam.value.copy(camera.position).sub(center).divideScalar(MOON_R)
      uniforms.uSun.value.copy(sun)
      uniforms.uUnproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
    },
    /** Where the edge of the Moon is, for hiding stars: direction to its middle and cosine of its edge. */
    edge(camera: THREE.Camera, out: THREE.Vector4) {
      const far = center.distanceTo(camera.position)
      out.set((center.x - camera.position.x) / far, (center.y - camera.position.y) / far, (center.z - camera.position.z) / far, Math.sqrt(1 - (MOON_R / far) ** 2))
    },
  }
}
