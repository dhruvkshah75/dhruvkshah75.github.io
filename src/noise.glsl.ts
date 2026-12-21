// Gradient noise that repeats every `per` cells, so baked textures tile.
export const noise = /* glsl */ `
vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}
float pn(vec2 x, float per) {
  vec2 i = floor(x), f = fract(x);
  vec2 u = f * f * f * (f * (f * 6. - 15.) + 10.);
  #define CORNER(o) dot(hash2(mod(i + o, per)) * 2. - 1., f - o)
  return mix(mix(CORNER(vec2(0, 0)), CORNER(vec2(1, 0)), u.x), mix(CORNER(vec2(0, 1)), CORNER(vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p, float per, int octaves) {
  float a = .5, s = 0.;
  for (int i = 0; i < octaves; i++) { s += a * pn(p, per); p = p * 2. + per * vec2(3., 7.); per *= 2.; a *= .5; }
  return s;
}
float ridged(vec2 p, float per, int octaves) {
  float a = .5, s = 0.;
  for (int i = 0; i < octaves; i++) { s += a * (1. - 2. * abs(pn(p, per))); p = p * 2. + per * vec2(5., 2.); per *= 2.; a *= .5; }
  return s;
}
// Distance to the nearest and second nearest cell point.
vec2 cells(vec2 x, float per) {
  vec2 i = floor(x), f = fract(x);
  vec2 d = vec2(9.);
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) {
    vec2 o = vec2(a, b);
    float e = length(o + hash2(mod(i + o, per)) - f);
    d = e < d.x ? vec2(e, d.x) : vec2(d.x, min(d.y, e));
  }
  return d;
}
`
