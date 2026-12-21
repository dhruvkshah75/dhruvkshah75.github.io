import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { MAP_SPAN, drawMap } from './map.ts'
import { noise } from '../noise.glsl.ts'

/** Earth's radius in scene units. The station flies about 20 units above it. */
export const EARTH_R = 300

const quadVertex = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`

function bake(renderer: THREE.WebGLRenderer, size: number, tile: boolean, fragmentShader: string, uniforms = {}) {
  const target = new THREE.WebGLRenderTarget(size, size, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    wrapS: tile ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
    wrapT: tile ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
    anisotropy: 8,
  })
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: quadVertex, fragmentShader: `varying vec2 vUv;\n${noise}\n${fragmentShader}`, uniforms }))
  renderer.setRenderTarget(target)
  quad.render(renderer)
  renderer.setRenderTarget(null)
  quad.material.dispose()
  quad.dispose()
  return target.texture
}

// r: height, sea level at .5. g: relief. b: street lights. a: how dry it is.
const landShader = /* glsl */ `
uniform sampler2D tMap;
void main() {
  vec2 q = vUv * 16.;
  float land = textureLod(tMap, vUv, 2.6).r;
  float rough = fbm(q * 1.5, 1e4, 7);
  float height = smoothstep(.12, .88, land) + rough * .42 * (1. - abs(land * 2. - 1.) * .55);
  float north = smoothstep(.27, .1, vUv.y);
  float relief = ridged(q * 2.2 + fbm(q * 2., 1e4, 3) * 2., 1e4, 6) * (.45 + north * 1.4);

  vec3 map = texture2D(tMap, vUv).rgb;
  float people = map.g, city = map.b;
  // Street lights: points on two grids, strung along the roads between towns.
  float lights = 0.;
  for (int k = 0; k < 2; k++) {
    float f = k == 0 ? 210. : 520.;
    vec2 g = vUv * f, id = floor(g), jitter = hash2(id + float(k) * 17.);
    float power = hash2(id + 91.).x;
    float near = exp(-dot(fract(g) - .2 - jitter * .6, fract(g) - .2 - jitter * .6) * (k == 0 ? 26. : 13.));
    lights += near * pow(power, 5.) * (k == 0 ? 1.4 : .8);
  }
  vec2 warp = vec2(fbm(q * 1.2, 1e4, 3), fbm(q * 1.2 + 40., 1e4, 3)) * 1.2;
  vec2 roads = cells(q * 1.7 + warp, 1e4), lanes = cells(q * 5.1 + warp * 2., 1e4);
  float road = smoothstep(.055, .0, roads.y - roads.x) * .55 + smoothstep(.09, .0, lanes.y - lanes.x) * .32;
  float grain = .35 + .65 * hash2(floor(vUv * 1400.)).x;
  float patchy = smoothstep(-.28, .35, fbm(q * 3.1 + 11., 1e4, 4));
  float glow = people * people * 1.1 + city * 1.3;
  float b = lights * (.08 + people * 2.2 + city * 2.) * patchy + road * (people * .85 + city) * grain + city * city * (.5 + .5 * grain) + glow * .12;
  b *= smoothstep(.49, .53, height);
  float dry = smoothstep(.62, .3, vUv.x + rough * .35) * smoothstep(.62, .3, vUv.y) + .25 * rough;
  gl_FragColor = vec4(height * .5 + .25, clamp(relief, 0., 1.), clamp(b, 0., 1.), clamp(dry, 0., 1.));
}`

// Everything here repeats, so clouds can drift for ever. r: weather. g: billows. b: fine grain. a: wisps.
const cloudShader = /* glsl */ `
vec2 storm(vec2 uv, vec2 c, float size, float turn) {
  vec2 d = fract(uv - c + .5) - .5;
  float r = length(d) / size, a = turn * exp(-r * r * 1.6) * (1. - exp(-r * 9.));
  return c + mat2(cos(a), -sin(a), sin(a), cos(a)) * d;
}
void main() {
  vec2 uv = storm(storm(storm(vUv, vec2(.23, .71), .11, 5.), vec2(.74, .33), .15, -4.4), vec2(.55, .86), .08, 5.);
  vec2 q = uv * 5.;
  vec2 w = vec2(fbm(q, 5., 5), fbm(q + 2.5, 5., 5));
  vec2 w2 = vec2(fbm(q + w * 2.4 + 1., 5., 6), fbm(q + w * 2.4 + 3., 5., 6));
  float weather = fbm(q + w2 * 2.1, 5., 8);
  float bands = fbm(vec2(q.x, q.y * 2.) + w * 1.6, 10., 5);
  float billow = 1. - abs(fbm(vUv * 24. + w * 3., 24., 6)) * 2.6;
  float grain = fbm(vUv * 64. + w2 * 4., 64., 5);
  float wisp = ridged(vec2(vUv.x * 14., vUv.y * 30.) + w2 * 6., 2., 5);
  gl_FragColor = vec4(.5 + weather * .95 + bands * .3, clamp(billow, 0., 1.), .5 + grain, clamp(wisp, 0., 1.));
}`

const backdropShader = /* glsl */ `
uniform vec3 uCam, uSun;
uniform mat3 uGeo;
uniform sampler2D tLand, tCloud;
uniform float uTime, uLights, uFade, uCover;
varying vec3 vDir;
const float ATM = 1.021, H = .0025, SUN = 5.4;
const vec3 TAU = vec3(.052, .120, .285) * 1.15; // Rayleigh, straight up
const float HAZE = .022;

float rho(float h) { return exp(-max(h, 0.) / H); }

// Sunlight left after crossing the air to a point at height h where the sun stands at cos(zenith) = mu.
vec3 sunlight(float h, float mu) {
  float up = 1. / (abs(mu) + .0399 * exp(-14. * abs(mu)));
  float air = mu > 0. ? rho(h) * up : rho(h - mu * mu * .5) * 50.1 - rho(h) * up;
  float shade = smoothstep(-.0020, .0006, mu > 0. ? 1. : h - mu * mu * .5);
  return exp(-(TAU + HAZE) * max(air, 0.)) * shade;
}

// How thick the cloud is, without its finest grain. Enough to light it and to cast its shadow.
float weather(vec2 p) {
  vec2 drift = vec2(uTime * .00012, uTime * .00004);
  vec4 big = texture2D(tCloud, p * .62 + drift), mid = texture2D(tCloud, p * 3.1 + drift * 2.);
  return big.r + (mid.g - .5) * .24 + (mid.b - .5) * .30 + (big.a - .4) * .12;
}

void main() {
  vec3 rd = normalize(vDir), ro = uCam;
  float b = dot(ro, rd), rr = dot(ro, ro);
  float ground = b * b - rr + 1., sky = b * b - rr + ATM * ATM;
  bool hit = ground > 0. && b < 0.;
  vec3 col = vec3(0.), T = vec3(1.), L = vec3(0.);
  float mie = dot(rd, uSun);

  if (sky > 0. && b < 0.) {
    float t0 = max(-b - sqrt(sky), 0.), t1 = hit ? -b - sqrt(ground) : -b + sqrt(sky);
    float mid = hit ? t1 : -b;
    float phaseR = .0597 * (1. + mie * mie);
    float phaseM = .0796 * (1. - .62) / pow(1.62 - 1.58 * mie, 1.5) * 4.;
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    const float N = 9.;
    for (float i = 0.; i < N; i++) {
      // Steps crowd together where the air is thickest.
      float u = hit ? (i + jitter) / N - 1. : (i + jitter) / N * 2. - 1.;
      float range = u < 0. ? mid - t0 : t1 - mid;
      float t = mid + range * u * abs(u), ds = 2. * abs(u) * range / N * (hit ? 1. : 2.);
      vec3 p = ro + rd * t;
      float r = length(p), h = r - 1., d = rho(h) * ds / H;
      vec3 light = sunlight(h, dot(p / r, uSun));
      T *= exp(-(TAU + HAZE) * d * .5);
      L += T * light * (TAU * phaseR + HAZE * phaseM) * d;
      T *= exp(-(TAU + HAZE) * d * .5);
      // Airglow: the thin green line above the night limb.
      L += vec3(.38, .72, .30) * .010 * exp(-pow((h - .0135) / .0011, 2.)) * ds * uLights;
    }
    L *= SUN;
  }

  if (hit) {
    vec3 n = normalize(ro + rd * (-b - sqrt(ground)));
    float mu = dot(n, uSun);
    vec3 g = uGeo * n;
    vec2 p = g.xz;
    vec2 uv = p / ${(2 * MAP_SPAN).toFixed(3)} + .5;
    vec4 land = texture2D(tLand, uv);
    float height = (land.r - .25) * 2.;
    float isLand = smoothstep(.485, .515, height);
    vec3 sun = sunlight(0., mu) * smoothstep(-.02, .12, mu) * (max(mu, 0.) + .02);
    vec3 fill = vec3(.010, .022, .055) * smoothstep(-.14, .3, mu);

    // Relief: lean the ground toward or away from the sun.
    vec2 toSun = normalize((uGeo * uSun).xz + 1e-4) * .0022;
    float slope = (land.g - texture2D(tLand, uv + toSun).g) * 2.4;
    vec3 soil = mix(vec3(.050, .085, .035), vec3(.33, .235, .14), land.a);
    soil = mix(soil, vec3(.17, .15, .11), smoothstep(.35, .8, land.g) * .6);
    soil = mix(soil, vec3(.75), smoothstep(.72, .95, land.g) * smoothstep(.24, .12, uv.y));
    vec3 sea = mix(vec3(.004, .018, .048), vec3(.012, .075, .105), smoothstep(.36, .5, height));
    vec3 ground = mix(sea, soil * clamp(1. + slope, .25, 2.), isLand);
    vec3 surface = ground * (sun * SUN + fill);

    // The sun's track on the water.
    float wave = texture2D(tCloud, p * 30.).b - .5;
    vec3 r = reflect(rd, normalize(n + vec3(wave, 0., wave) * .05));
    float glint = pow(max(dot(r, uSun), 0.), 90.) * 5. + pow(max(dot(r, uSun), 0.), 14.) * .35;
    surface += glint * sunlight(0., mu) * (1. - isLand) * vec3(1., .93, .82) * .55;

    float soft = weather(p), d = soft + (texture2D(tCloud, p * 11. + uTime * vec2(.00036, .00012)).b - .5) * .26;
    float cover = smoothstep(.52, .78, d) * uCover;
    float lit = clamp(.62 + (d - weather(p + toSun * 3.2)) * 3.4, .12, 1.35);
    float shadow = smoothstep(.55, .82, soft * .4 + texture2D(tCloud, (p + toSun * 5.) * .62).r * .6);
    surface *= 1. - shadow * .55 * smoothstep(0., .2, mu);
    vec3 cloud = (sunlight(.0008, mu) * smoothstep(-.03, .14, mu) * (max(mu, 0.) + .04) * lit * SUN * .5 + fill) * vec3(.93, .95, 1.);

    // Night: street lights, dimmed and spread by the cloud above them.
    float night = smoothstep(.06, -.1, mu) * uLights * .85;
    float street = land.b * (1. - cover * .88) + textureLod(tLand, uv, 4.5).b * cover * .35;
    vec3 lamps = mix(vec3(1., .47, .16), vec3(1., .82, .58), smoothstep(.2, .9, street)) * street * street * 3.4 + vec3(1., .5, .2) * street * .22;
    surface += lamps * night;
    // Lightning, here and there, inside the thick cloud.
    vec2 cell = floor(p * 9.);
    float beat = fract(sin(dot(cell, vec2(12.9, 78.2)) + floor(uTime * .5)) * 43758.5);
    float flash = step(.985, beat) * step(.45, fract(uTime * 7.3 + beat * 9.)) * exp(-dot(fract(p * 9.) - .5, fract(p * 9.) - .5) * 26.);
    cloud += vec3(.55, .65, 1.) * flash * 1.4 * night;
    cloud += vec3(.010, .013, .02) * night;

    col = mix(surface, cloud, cover * .96);
  } else {
    float disc = smoothstep(.99990, .99994, mie);
    col += vec3(1., .93, .82) * (disc * 90. + pow(max(mie, 0.), 3000.) * 5. + pow(max(mie, 0.), 260.) * .35);
    // The Milky Way: a soft band with dust in it.
    vec3 pole = normalize(vec3(.62, .55, -.42)), e1 = normalize(cross(pole, vec3(0., 1., 0.))), e2 = cross(pole, e1);
    float lat = dot(rd, pole);
    vec2 w = vec2(atan(dot(rd, e1), dot(rd, e2)), lat) * .42;
    float dust = texture2D(tCloud, w + .3).r, dust2 = texture2D(tCloud, w * 2.3 + .1).r;
    float band = exp(-lat * lat * 12.) * smoothstep(.34, .8, dust * .6 + dust2 * .45);
    col += (vec3(.026, .030, .046) * band + vec3(.050, .036, .030) * band * exp(-lat * lat * 70.)) * .5;
  }

  gl_FragColor = vec4((col * T + L) * uFade, 1.);
}`

export function createEarth(renderer: THREE.WebGLRenderer, size: number) {
  const map = new THREE.CanvasTexture(drawMap())
  map.flipY = false
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  const uniforms = {
    uCam: { value: new THREE.Vector3() },
    uSun: { value: new THREE.Vector3(1, 0, 0) },
    uGeo: { value: new THREE.Matrix3() },
    uTime: { value: 0 },
    uLights: { value: 1 },
    uFade: { value: 1 },
    uCover: { value: 1 },
    tLand: { value: bake(renderer, size, false, landShader, { tMap: { value: map } }) },
    tCloud: { value: bake(renderer, size, true, cloudShader) },
    uUnproject: { value: new THREE.Matrix4() },
  }
  map.dispose()
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform mat4 uUnproject;
        varying vec3 vDir;
        void main() {
          vec4 far = uUnproject * vec4(position.xy, 1., 1.);
          vDir = far.xyz / far.w - cameraPosition;
          gl_Position = vec4(position.xy, 0., 1.);
        }`,
      fragmentShader: backdropShader,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = -10

  return {
    mesh,
    uniforms,
    /** `center` is where the middle of the Earth is, in scene units. */
    update(camera: THREE.PerspectiveCamera, center: THREE.Vector3) {
      uniforms.uCam.value.copy(camera.position).sub(center).divideScalar(EARTH_R)
      uniforms.uUnproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
    },
  }
}
