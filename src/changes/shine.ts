// How the pieces of a page look while they are in the air. They are made of the same stuff as the robot: what is around
// it shows in them as well. A piece that lies flat on the page looks exactly like the page.
export const shine = /* glsl */ `
  uniform sampler2D a, b, around;
  uniform vec2 size;
  uniform float far, dots;
  uniform vec3 mist, forest, violet, ink, moss, glow;

  /** What lies in a direction: the lamps and the page around it. See shade.ts. */
  vec3 seen(vec3 r, float blur) {
    vec3 c = textureLod(around, r.xy * inversesqrt(8.08 * (1. + r.z) + .0001) + .5, blur).rgb;
    return c * c * 9.;
  }
  /** The light on a side that looks toward n, seen from the direction v. \`gloss\` is how much it mirrors. */
  vec3 lit(vec3 c, vec3 n, vec3 v, float gloss) {
    const vec3 sun = vec3(-.28, .52, .807);
    float off = smoothstep(.0, .06, 1. - n.z);
    c *= c;
    c *= mix(1., clamp(dot(n, sun) / sun.z, .16, 1.28), off);
    c += seen(reflect(-v, n), 2.2) * (.035 + .5 * pow(1. - max(dot(n, v), 0.), 4.)) * gloss * off;
    return sqrt(c);
  }
  /** Both pages, by their own pixels: (0, 0) is the top left corner. */
  vec3 old(vec2 at) { return texture2D(a, at / size).rgb; }
  vec3 next(vec2 at) { return texture2D(b, at / size).rgb; }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float between(float t, float from, float to) { return clamp((t - from) / (to - from), 0., 1.); }
  float ease(float t) { return t * t * t * (t * (t * 6. - 15.) + 10.); }
`

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** 0 before a, 1 after b, and straight between. */
export const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
export const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
export const out = (t: number, n = 3) => 1 - (1 - t) ** n
/** Goes up and comes back. */
export const arch = (t: number) => Math.sin(clamp(t) * Math.PI)
/** Goes a little too far and comes back. */
export const over = (t: number, much = 1.2) => 1 + (much + 1) * (t - 1) ** 3 + much * (t - 1) ** 2
