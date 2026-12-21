import * as THREE from 'three'
import { angleAt, CAMERA_R, CRITICAL, trace, TURN } from './geodesic.ts'

const RAYS = 512, STEPS = 256

function table() {
  const data = new Float32Array(RAYS * STEPS * 2)
  const column = new Float32Array(STEPS)
  for (let x = 0; x < RAYS; x++) {
    const leaves = trace(angleAt((x + 0.5) / RAYS), column)
    for (let y = 0; y < STEPS; y++) {
      data[(y * RAYS + x) * 2] = column[y]
      data[(y * RAYS + x) * 2 + 1] = leaves
    }
  }
  const half = new Uint16Array(data.length)
  for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i])
  const t = new THREE.DataTexture(half, RAYS, STEPS, THREE.RGFormat, THREE.HalfFloatType)
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

/** A black hole with its disk of hot gas. Every pixel follows its light back through the table. */
export function createHole(cloud: THREE.Texture) {
  const uniforms = {
    tPath: { value: table() },
    tCloud: { value: cloud },
    uView: { value: new THREE.Vector4(1, 1, 0, 0) }, // half size of the view, then where the hole sits in it
    uTilt: { value: 0.13 },
    uRoll: { value: -0.2 },
    uTime: { value: 0 },
    uFade: { value: 0 },
  }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      vertexShader: `varying vec2 vAt; void main() { vAt = position.xy; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tPath, tCloud;
        uniform vec4 uView;
        uniform float uTilt, uRoll, uTime, uFade;
        varying vec2 vAt;
        const float PI = 3.14159265, CRIT = ${CRITICAL.toFixed(7)}, TURN = ${TURN.toFixed(6)};
        const float IN = 2.9, OUT = 11.5;

        vec2 hash(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }

        vec3 stars(vec3 d) {
          vec3 a = abs(d);
          vec2 uv = a.x > a.y && a.x > a.z ? d.yz / a.x : a.y > a.z ? d.zx / a.y + 3. : d.xy / a.z + 7.;
          vec3 c = vec3(0.);
          for (int k = 0; k < 2; k++) {
            vec2 g = uv * (k == 0 ? 34. : 92.), id = floor(g), r = hash(id + float(k) * 41.);
            float px = max(length(fwidth(g)), 1e-4);
            float size = max(px * .62, .012);
            float d2 = length(fract(g) - .2 - r * .6) / size;
            float power = pow(hash(id + 7.).y, k == 0 ? 26. : 22.) * smoothstep(.45, .12, px);
            c += mix(vec3(1., .82, .66), vec3(.72, .84, 1.), hash(id + 19.).x) * exp(-d2 * d2) * power * (k == 0 ? 1.5 : .8);
          }
          return c;
        }

        // Gas at radius r, angle a. Inner gas goes round faster, so the pattern shears;
        // two copies half a cycle apart hide the moment each one is wound back.
        vec4 gas(float r, float a) {
          float speed = 5.2 / (r * sqrt(r)), n = 0.;
          for (int k = 0; k < 2; k++) {
            float t = fract(uTime / 26. + float(k) * .5), w = 1. - abs(t * 2. - 1.);
            vec2 uv = vec2((a + speed * (t - .5) * 26.) / (2. * PI), r * .085);
            float streak = texture2D(tCloud, uv * vec2(1., 1.7) + float(k) * .37).r * .62 + texture2D(tCloud, uv * vec2(3., 6.) + .2).g * .28 + texture2D(tCloud, uv * vec2(4., 19.)).a * .30;
            n += streak * w;
          }
          float edge = smoothstep(IN - .15, IN + .5, r) * (1. - smoothstep(OUT * .42, OUT, r));
          float lanes = .62 + .38 * sin(r * 5.1 + sin(r * 1.7) * 2.);
          float density = edge * smoothstep(.42, .92, n * 1.02) * mix(1., lanes, .6);
          float heat = pow(IN / r, 1.35);
          vec3 c = mix(vec3(1., .20, .045), vec3(1., .56, .20), smoothstep(.10, .42, heat));
          c = mix(c, vec3(1., .90, .74), smoothstep(.42, .95, heat));
          return vec4(c * (.16 + 1.55 * heat * heat) * (density * 1.1 + edge * .04), clamp(density * 1.5 + edge * .1, 0., 1.));
        }

        void main() {
          vec2 p = (vAt - uView.zw) * uView.xy;
          float cr = cos(uRoll), sr = sin(uRoll);
          p = mat2(cr, sr, -sr, cr) * p;
          vec3 d = normalize(vec3(p, -1.));
          // The hole is at the origin and the camera on +z, so the disk tilts instead of the camera.
          vec3 normal = vec3(0., cos(uTilt), sin(uTilt)), a1 = vec3(1., 0., 0.), a2 = cross(normal, a1);
          vec3 e1 = vec3(0., 0., 1.);
          vec2 flat2 = d.xy;
          float off = length(flat2);
          vec3 e2 = vec3(flat2 / max(off, 1e-6), 0.);
          float psi = atan(off, -d.z);
          float s = psi - CRIT;
          float x = .5 + .5 * sign(s) * pow(abs(s) / (s > 0. ? PI - CRIT : CRIT), 1. / 3.);

          float first = atan(-normal.z, dot(e2, normal));
          if (first < 0.) first += PI;
          vec3 col = vec3(0.);
          float through = 1.;
          float leaves = texture2D(tPath, vec2(x, .5)).g;
          for (int k = 0; k < 3; k++) {
            float phi = first + float(k) * PI;
            if (phi > TURN) break;
            float u = texture2D(tPath, vec2(x, phi / TURN)).r;
            if (u > 1. || (leaves > 0. && phi > leaves)) break;
            float r = 1. / max(u, 1e-3);
            if (r > OUT || r < IN - .2) continue;
            vec3 at = (e1 * cos(phi) + e2 * sin(phi));
            float angle = atan(dot(at, a2), dot(at, a1));
            vec4 g = gas(r, angle);
            // Gas coming toward us is brighter and bluer, gas going away dimmer and redder.
            float v = sqrt(.5 / (r - 1.));
            vec3 toCamera = normalize(e1 * ${CAMERA_R.toFixed(1)} - at * r);
            float shift = sqrt(1. - v * v) / (1. - v * dot(cross(normal, at), toCamera));
            g.rgb *= pow(shift, 2.4) * mix(vec3(1.12, .96, .82), vec3(.95, 1., 1.12), smoothstep(.75, 1.3, shift));
            col += through * g.rgb;
            through *= 1. - g.a * .92;
          }
          if (leaves > 0.) {
            vec3 out3 = e1 * cos(leaves) + e2 * sin(leaves);
            col += through * stars(out3) * .9;
          }
          gl_FragColor = vec4(col, uFade);
        }`,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = -7
  return { mesh, uniforms }
}
