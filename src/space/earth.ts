import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { drawMap } from './map.ts'
import { noise } from '../noise.glsl.ts'

/** Earth's radius in scene units. The station flies about 20 units above it. */
export const EARTH_R = 300

const quadVertex = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`

/** Works a texture out once, on the graphics card. `anisotropy` keeps ground that is seen at a flat angle sharp, and is expensive. */
export function bake(renderer: THREE.WebGLRenderer, size: number, tile: boolean, fragmentShader: string, uniforms = {}, type: THREE.TextureDataType = THREE.UnsignedByteType, anisotropy = 8) {
  const target = new THREE.WebGLRenderTarget(size, size, {
    type,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    wrapS: tile ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
    wrapT: tile ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
    anisotropy,
  })
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: quadVertex, fragmentShader: `varying vec2 vUv;\n${noise}\n${fragmentShader}`, uniforms }))
  renderer.setRenderTarget(target)
  quad.render(renderer)
  renderer.setRenderTarget(null)
  quad.material.dispose()
  quad.dispose()
  return target.texture
}

// r: height, sea level at .5. g: relief. b: how green it is. a: how high it stands.
const landShader = /* glsl */ `
uniform sampler2D tMap;
void main() {
  vec2 q = vUv * 24.;
  vec2 wobble = vec2(fbm(q * 1.3, 1e4, 6), fbm(q * 1.3 + 50., 1e4, 6)) * .016;
  vec3 map = textureLod(tMap, vUv + wobble, 4.).rgb;
  float rough = fbm(q * 1.5, 1e4, 7);
  float height = smoothstep(.12, .88, map.r) + rough * .55 * (1. - abs(map.r * 2. - 1.) * .6);
  float relief = ridged(q * 2.2 + fbm(q * 2., 1e4, 3) * 2., 1e4, 6) * (.45 + map.b * .9);
  float green = map.g + fbm(q * 1.1 + 9., 1e4, 6) * .75 - map.b * .5;
  gl_FragColor = vec4(height * .5 + .25, clamp(relief, 0., 1.), clamp(green, 0., 1.), clamp(map.b * (.75 + rough), 0., 1.));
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
uniform float uTime, uCover, uDay, uShake, uSteps;
varying vec3 vDir;
const float ATM = 1.021, H = .0025, SUN = 4.2;
const vec3 TAU = vec3(.052, .120, .285) * 1.15; // Rayleigh, straight up
const float HAZE = .016;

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
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uShake);
    float N = uSteps;
    for (float i = 0.; i < N; i++) {
      // Steps crowd together where the air is thickest.
      float u = hit ? (i + jitter) / N - 1. : (i + jitter) / N * 2. - 1.;
      float range = u < 0. ? mid - t0 : t1 - mid;
      float t = mid + range * u * abs(u), ds = 2. * abs(u) * range / N * (hit ? 1. : 2.);
      vec3 p = ro + rd * t;
      float r = length(p), h = r - 1., d = rho(h) * ds / H;
      vec3 light = sunlight(h, dot(p / r, uSun));
      T *= exp(-(TAU + HAZE) * d * .5);
      L += T * light * (TAU * phaseR * (hit ? 1.05 : 1.5) + HAZE * phaseM) * d;
      T *= exp(-(TAU + HAZE) * d * .5);
    }
    L *= SUN;
  }

  if (hit) {
    vec3 n = normalize(ro + rd * (-b - sqrt(ground)));
    float mu = dot(n, uSun);
    vec3 g = uGeo * n;
    vec2 p = g.xz;
    vec2 uv = p * .5 + .5;
    vec4 land = texture2D(tLand, uv);
    vec3 near = texture2D(tCloud, p * 21.).rgb - .5, nearer = texture2D(tCloud, p * 67.).rgb - .5;
    float height = (land.r - .25) * 2. + near.b * .10 + nearer.b * .05;
    float isLand = smoothstep(.492, .508, height);
    vec3 sun = sunlight(0., mu) * smoothstep(-.02, .12, mu) * (max(mu, 0.) + .02) * SUN;
    // What the blue sky adds from every side
    vec3 fill = vec3(.035, .085, .19) * smoothstep(-.1, .5, mu);

    vec2 toSun = normalize((uGeo * uSun).xz + 1e-4) * .0018;
    float slope = (land.g - texture2D(tLand, uv + toSun).g) * 2.6 + (near.g - texture2D(tCloud, (p + toSun * .8) * 21.).g + .5) * .30;
    vec3 dry = mix(vec3(.36, .285, .185), vec3(.235, .170, .105), smoothstep(-.18, .22, near.r + nearer.b));
    vec3 lush = mix(vec3(.030, .085, .022), vec3(.095, .150, .038), smoothstep(-.2, .25, near.b + nearer.r * .6));
    vec3 soil = mix(dry, lush, smoothstep(.16, .60, land.b + near.r * .5));
    soil = mix(soil, vec3(.19, .155, .12), land.a * .55);
    soil = mix(soil, vec3(.82, .87, .95), smoothstep(.46, .66, land.a * (.55 + land.g * .75) + near.g * .12));
    vec3 sea = mix(vec3(.003, .030, .120), vec3(.006, .068, .185), smoothstep(-.3, .5, height + near.r * .5));
    sea = mix(sea, vec3(.022, .21, .27), smoothstep(.41, .505, height));
    vec3 surface = mix(sea, soil * clamp(1. + slope, .3, 2.), isLand) * (sun + fill * 1.5);

    // The sun's track on the water, wide and soft: a sharp one would sparkle.
    float shine = pow(max(dot(reflect(rd, n), uSun), 0.), 26.);
    surface += shine * sunlight(0., mu) * (1. - isLand) * vec3(1., .95, .86) * .42;

    // Big weather, with small cumulus scattered round its edges.
    float soft = weather(p), d = soft + near.b * .22 + nearer.b * .12;
    float puffs = smoothstep(.10, .24, nearer.b + near.g * .16) * smoothstep(.40, .56, soft + near.r * .2) * .8;
    float cover = max(smoothstep(.57, .73, d), puffs) * uCover;
    float thick = smoothstep(.60, .90, d);
    float lit = clamp(.78 + (d - weather(p + toSun * 3.)) * 2.6 + nearer.g * .3, .34, 1.2);
    float shadow = max(smoothstep(.56, .78, weather(p + toSun * 4.)), puffs * .5);
    surface *= 1. - shadow * .5 * uCover * smoothstep(0., .2, mu);
    vec3 cloud = (sunlight(.012, mu) * smoothstep(-.03, .14, mu) * (max(mu, 0.) + .04) * SUN * lit * .25 + fill) * vec3(.84, .96, 1.12);
    col = mix(surface, cloud, cover * (.58 + .36 * thick));
  } else {
    float disc = smoothstep(.99990, .99994, mie);
    col += vec3(1., .93, .82) * (disc * 90. + pow(max(mie, 0.), 3000.) * 5. + pow(max(mie, 0.), 260.) * .35);
    // The Milky Way: a soft band with dust in it.
    vec3 pole = normalize(vec3(.62, .55, -.42)), e1 = normalize(cross(pole, vec3(0., 1., 0.))), e2 = cross(pole, e1);
    float lat = dot(rd, pole);
    vec2 w = vec2(atan(dot(rd, e1), dot(rd, e2)), lat) * .42;
    float dust = texture2D(tCloud, w + .3).r, dust2 = texture2D(tCloud, w * 2.3 + .1).r;
    float band = exp(-lat * lat * 12.) * smoothstep(.34, .8, dust * .6 + dust2 * .45);
    col += (vec3(.026, .030, .046) * band + vec3(.050, .036, .030) * band * exp(-lat * lat * 70.)) * .4;
  }

  // The Earth is a backdrop. It is exposed darker than the hardware in front of it, its highlights are
  // held down, and what it loses in brightness it keeps in colour.
  vec3 seen = col * T + L;
  if (sky > 0. && b < 0.) {
    seen *= uDay;
    float light = dot(seen, vec3(.2126, .7152, .0722));
    seen = mix(vec3(light), seen, 1.16) * vec3(.86, .98, 1.10) / (1. + light * .9);
  }
  gl_FragColor = vec4(max(seen, 0.), 1.);
}`

/** The same Earth as a map: watercolour washes, inked coasts, contour lines and a grid of latitude and longitude. */
const mapShader = /* glsl */ `
uniform vec3 uCam;
uniform mat3 uGeo;
uniform sampler2D tLand, tCloud;
uniform float uCover;
in vec3 vDir;
layout(location = 0) out vec4 oFlat;
layout(location = 1) out vec4 oForm;
float ink(float v, float wide) { return 1. - smoothstep(wide - .5, wide + .7, abs(v) / max(fwidth(v), 1e-7)); }
void main() {
  oForm = vec4(0.);
  vec3 rd = normalize(vDir), ro = uCam;
  float b = dot(ro, rd), rr = dot(ro, ro), ground = b * b - rr + 1.;
  if (b > 0. || ground < 0.) {
    // A breath of colour above the horizon
    float up = (length(ro - rd * b) - 1.) / .05;
    float air = b < 0. ? exp(-up * 1.7) * .62 : 0.;
    vec3 c = mix(vec3(.62, .80, .97), vec3(.99, .84, .72), smoothstep(.25, 1.1, up));
    oFlat = vec4(c * air, air);
    return;
  }
  vec3 g = uGeo * normalize(ro + rd * (-b - sqrt(ground)));
  vec2 p = g.xz;
  vec4 land = texture(tLand, p * .5 + .5);
  vec3 near = texture(tCloud, p * 21.).rgb - .5;
  float height = (land.r - .25) * 2. + near.b * .07;
  float isLand = smoothstep(.495, .505, height), rim = smoothstep(.0, .22, ground);
  vec3 sea = mix(vec3(.60, .77, .91), vec3(.75, .88, .95), smoothstep(-.2, .5, height));
  vec3 soil = mix(vec3(.95, .87, .72), vec3(.76, .88, .68), smoothstep(.15, .55, land.b + near.r * .4));
  soil = mix(soil, vec3(.93, .90, .88), land.a * .8);
  vec3 col = mix(sea, soil, isLand);
  const vec3 INK = vec3(.12, .28, .55);
  // Depth and height lines
  float level = height * 9. + near.g * .3;
  col = mix(col, INK, ink(fract(level + .5) - .5, .45) * (isLand > .5 ? .13 : .16) * rim);
  col = mix(col, INK, ink(height - .5, .9) * .78 * rim);
  // Every ten degrees
  const float T = .24435;
  float lat = degrees(asin(clamp(g.y * sin(T) - g.z * cos(T), -1., 1.))), lon = degrees(atan(g.x, g.y * cos(T) + g.z * sin(T)));
  col = mix(col, INK, max(ink(fract(lat / 5. + .5) - .5, .4), ink(fract(lon / 5. + .5) - .5, .4)) * .26 * rim);
  // Clouds left as bare paper
  vec4 big = texture(tCloud, p * .62), mid = texture(tCloud, p * 3.1);
  float soft = big.r + (mid.g - .5) * .12 + (mid.b - .5) * .16 + (big.a - .4) * .06;
  col = mix(col, vec3(.985, .975, .95), smoothstep(.60, .72, soft) * .62 * uCover);
  col = mix(col, INK, max(ink(soft - .62, .4), ink(soft - .70, .4) * .6) * .20 * rim * uCover);
  col = mix(vec3(.70, .85, .97), col, .35 + .65 * rim);
  oFlat = vec4(col, 1.);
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
    uCover: { value: 1 },
    uDay: { value: 1 },
    /** Moves the grain of the air about, for pictures that are added up. */
    uShake: { value: 0 },
    /** Through the air in so many steps */
    uSteps: { value: 9 },
    tLand: { value: bake(renderer, size, false, landShader, { tMap: { value: map } }) },
    tCloud: { value: bake(renderer, size, true, cloudShader) },
    uUnproject: { value: new THREE.Matrix4() },
  }
  map.dispose()
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      // Painted last and as far away as can be, so nothing is worked out behind the station.
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform mat4 uUnproject;
        varying vec3 vDir;
        void main() {
          vec4 far = uUnproject * vec4(position.xy, 1., 1.);
          vDir = far.xyz / far.w - cameraPosition;
          gl_Position = vec4(position.xy, 1., 1.);
        }`,
      fragmentShader: backdropShader,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 10
  // How it is drawn on paper
  mesh.material.userData.onPaper = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms,
    depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      uniform mat4 uUnproject;
      out vec3 vDir;
      void main() {
        vec4 far = uUnproject * vec4(position.xy, 1., 1.);
        vDir = far.xyz / far.w - cameraPosition;
        gl_Position = vec4(position.xy, 1., 1.);
      }`,
    fragmentShader: mapShader,
  })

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
