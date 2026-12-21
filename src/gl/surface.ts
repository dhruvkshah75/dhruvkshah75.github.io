import * as THREE from 'three'

/** World units are 100 CSS pixels, and the plane z = 0 is the page itself. */
export const UNIT = 100

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** Where an element sits on the page, in world units, measured from its centre. */
export function boxOf(el: Element): Box {
  const r = el.getBoundingClientRect()
  const page = document.documentElement.clientWidth
  return {
    x: (r.left + r.width / 2 - page / 2) / UNIT,
    y: -(r.top + scrollY + r.height / 2) / UNIT,
    w: r.width / UNIT,
    h: r.height / UNIT,
  }
}

export const NIGHT = new THREE.Color('#070b12')
export const ICE = new THREE.Color('#e4f0ff')
export const AZURE = new THREE.Color('#5fb0ff')
export const EMBER = new THREE.Color('#ff5a36')

/** Ceiling strips over the aisle. */
export const STRIPS = 12

/** The lighting rig. One object shared by every material, so moving a lamp moves it everywhere. */
export const light = {
  uTime: { value: 0 },
  uAmbient: { value: 1 },
  uFog: { value: NIGHT },
  uFogStart: { value: 14 },
  uFogDensity: { value: 0.085 },
  /** The visitor's lamp: position and strength. */
  uLamp: { value: new THREE.Vector4(0, 0, 3, 0) },
  /** The short circuit, or any sudden light: position and strength. */
  uFlash: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** The watchdog's headlamps: position and strength, and where they point. */
  uHead: { value: new THREE.Vector4(0, 0, 0, 0) },
  uHeadDir: { value: new THREE.Vector3(1, 0, 0) },
  /** How far each ceiling strip is turned up, and where they hang: first x, spacing, y, z. */
  uStrip: { value: new Array<number>(STRIPS).fill(0) },
  uStripAt: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** Rotating emergency lights: position and strength. */
  uBeacon: { value: [new THREE.Vector4(), new THREE.Vector4()] },
  /** The lit wall of the hall, which lights whatever stands in front: half width, bottom, top, strength. */
  uWall: { value: new THREE.Vector4(1, 0, 1, 0) },
}

/** A spotlight that belongs to one storey: position and strength, and its colour. */
export interface Down {
  uDown: THREE.IUniform<THREE.Vector4>
  uDownTint: THREE.IUniform<THREE.Color>
}
export const noDown: Down = { uDown: { value: new THREE.Vector4(0, 0, 0, 0) }, uDownTint: { value: ICE } }

export const NO_MIRROR = { value: new THREE.Vector3(0, 0, 0) }

const PRELUDE = /* glsl */ `
uniform float uTime, uAmbient, uFogStart, uFogDensity;
uniform vec3 uFog, uMirror, uHeadDir, uDownTint;
uniform vec4 uLamp, uFlash, uHead, uStripAt, uBeacon[2], uWall, uDown;
uniform float uStrip[${STRIPS}];
varying vec3 vP, vN;
varying vec2 vUv;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// A reflection is lit, and seen, from its own side of the floor.
vec3 unmirror(vec3 p) { return uMirror.x > .5 ? vec3(p.x, 2. * uMirror.y - p.y, p.z) : p; }

vec3 from(vec3 L, vec3 N, vec3 V, vec3 albedo, float gloss, float tight) {
  float nl = max(dot(N, L), 0.);
  vec3 H = normalize(L + V);
  return (albedo + gloss * pow(max(dot(N, H), 0.), tight) * (.3 + tight * .035)) * nl;
}

/** Everything that shines on a surface. tight: 8 = brushed, 60 = satin, 300 = polished. */
vec3 lit(vec3 albedo, vec3 N, float gloss, float tight) {
  vec3 P = unmirror(vP), V = normalize(unmirror(cameraPosition) - P);
  if (uMirror.x > .5) N.y = -N.y;
  vec3 c = albedo * uAmbient * (.6 + .4 * N.y) * vec3(.5, .72, 1.) * .55;
  vec3 L; float d2;

  L = uLamp.xyz - P; d2 = dot(L, L);
  c += from(L * inversesqrt(d2 + 1e-5), N, V, albedo, gloss, tight) * uLamp.w / (1. + d2 * .3) * vec3(.9, .96, 1.);

  if (uFlash.w > .01) {
    L = uFlash.xyz - P; d2 = dot(L, L);
    c += from(L * inversesqrt(d2 + 1e-5), N, V, albedo, gloss, tight) * uFlash.w / (1. + d2 * .1) * vec3(1., .72, .5);
  }
  if (uHead.w > .01) {
    L = uHead.xyz - P; d2 = dot(L, L); L *= inversesqrt(d2 + 1e-5);
    float cone = smoothstep(.78, .985, dot(-L, uHeadDir));
    c += from(L, N, V, albedo, gloss, tight) * cone * uHead.w / (1. + d2 * .05) * vec3(.86, .94, 1.);
  }
  if (uStripAt.y > 0.) {
    float near = floor((P.x - uStripAt.x) / uStripAt.y + .5);
    for (int k = -1; k <= 1; k++) {
      int i = int(near) + k;
      if (i < 0 || i >= ${STRIPS}) continue;
      if (uStrip[i] < .01) continue;
      L = vec3(uStripAt.x + float(i) * uStripAt.y, uStripAt.z, uStripAt.w) - P;
      L.x -= clamp(L.x, -.6, .6);
      d2 = dot(L, L); L *= inversesqrt(d2 + 1e-5);
      c += from(L, N, V, albedo, gloss, tight) * uStrip[i] * max(L.y, 0.) * 7. / (d2 + .5) * vec3(.72, .88, 1.);
    }
  }
  for (int i = 0; i < 2; i++) {
    if (uBeacon[i].w < .01) continue;
    L = uBeacon[i].xyz - P; d2 = dot(L, L); L *= inversesqrt(d2 + 1e-5);
    float a = uTime * 4.4 + float(i) * 2.1;
    float sweep = pow(abs(dot(normalize(-L.xz + 1e-4), vec2(cos(a), sin(a)))), 9.);
    c += from(L, N, V, albedo, gloss, tight) * (.12 + sweep * 1.9) * uBeacon[i].w / (1. + d2 * .06) * vec3(1., .13, .06);
  }
  if (uDown.w > .01) {
    L = uDown.xyz - P; d2 = dot(L, L); L *= inversesqrt(d2 + 1e-5);
    c += from(L, N, V, albedo, gloss, tight) * smoothstep(.5, .92, L.y) * uDown.w * 34. / (50. + d2) * uDownTint;
  }
  if (uWall.w > .01) {
    vec3 Q = vec3(clamp(P.x, -uWall.x, uWall.x), clamp(P.y, uWall.y, uWall.z), 0.);
    L = Q - P; d2 = dot(L, L); L *= inversesqrt(d2 + 1e-5);
    c += from(L, N, V, albedo, gloss, 14.) * uWall.w * step(.001, P.z) / (1. + d2 * .35) * vec3(.86, .94, 1.);
  }
  return c;
}

/** Fog, and for reflections: only show what is seen through the floor. */
vec4 finish(vec3 c) {
  // one invalid pixel would spread over the whole frame in the bloom
  if (!(dot(c, c) >= 0.)) c = vec3(0.);
  float d = max(0., distance(cameraPosition, vP) - uFogStart) * uFogDensity;
  if (uMirror.x > .5) {
    float down = (uMirror.y - cameraPosition.y) / (vP.y - cameraPosition.y);
    if (cameraPosition.y <= uMirror.y || cameraPosition.z + (vP.z - cameraPosition.z) * down > uMirror.z) discard;
    c *= exp(-(uMirror.y - vP.y) * .3);
  }
  return vec4(mix(uFog, c, exp(-d * d)), 1.);
}`

const VERTEX = /* glsl */ `
varying vec3 vP, vN;
varying vec2 vUv;
//DECLARE
void main() {
  vUv = uv;
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
    m = m * instanceMatrix;
  #endif
  vec4 w = m * vec4(position, 1.);
  vN = normalize(mat3(m) * normal);
  //MAIN
  vP = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`

export type Uniforms = Record<string, THREE.IUniform>

/** A material lit by the shared rig. `main` must set `gl_FragColor`. */
export function surface(o: {
  uniforms?: Uniforms
  mirror?: THREE.IUniform<THREE.Vector3>
  down?: Down
  declare?: string
  vertex?: string
  fragment: string
  params?: THREE.ShaderMaterialParameters
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    ...o.params,
    uniforms: { ...light, ...(o.down ?? noDown), uMirror: o.mirror ?? NO_MIRROR, ...o.uniforms },
    vertexShader: VERTEX.replace('//DECLARE', o.declare ?? '').replace('//MAIN', o.vertex ?? ''),
    fragmentShader: PRELUDE + o.fragment,
  })
}

/** Plain painted or bare metal in one line. */
export const metal = (albedo: string, gloss: number, tight: number, down?: Down) =>
  surface({ down, fragment: `void main() { gl_FragColor = finish(lit(vec3(${albedo}), normalize(vN), ${gloss.toFixed(3)}, ${tight.toFixed(1)})); }` })

/** Keeps a material among the opaque objects while still blending with what is behind it. */
export const blendInOrder = (src: THREE.BlendingSrcFactor, dst: THREE.BlendingDstFactor): THREE.ShaderMaterialParameters => ({
  transparent: false,
  blending: THREE.CustomBlending,
  blendSrc: src,
  blendDst: dst,
})

export const glowing: THREE.ShaderMaterialParameters = { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
