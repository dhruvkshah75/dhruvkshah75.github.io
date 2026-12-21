import * as THREE from 'three'
import { blendInOrder, lerp, smooth, surface, type Down } from './surface.ts'

const TOP = /* glsl */ `
uniform float uTile, uShine;
uniform vec4 uBody;
uniform vec3 uFeet[4];
void main() {
  vec2 t = vP.xz / uTile;
  vec2 f = abs(fract(t) - .5), w = fwidth(t);
  // hairline joints that fade out before they can shimmer
  float seam = max(smoothstep(.4965 - w.x, .4985, f.x) * smoothstep(.12, .03, w.x), smoothstep(.4965 - w.y, .4985, f.y) * smoothstep(.12, .03, w.y));
  vec3 V = normalize(cameraPosition - vP);
  float wear = hash(floor(t)) * .12 + .1 * sin(vP.x * 1.3 + sin(vP.z * 2.1)) * sin(vP.z * .9);
  float mirror = clamp(mix(.22, .92, pow(clamp(1. - abs(V.y), 0., 1.), 2.2)) * uShine * (1. - .6 * seam) - wear * .4, 0., 1.);

  // what the watchdog blocks: a soft pool under the body, a tight one under each paw
  vec2 d = vP.xz - uBody.xy;
  float shade = exp(-dot(d, d) / (uBody.z * uBody.z)) * uBody.w;
  for (int i = 0; i < 4; i++) {
    vec2 p = vP.xz - uFeet[i].xy;
    shade = max(shade, exp(-dot(p, p) / (uBody.z * uBody.z * .02)) * uFeet[i].z * uBody.w);
  }
  vec3 c = lit(vec3(.03, .037, .046) * (1. - .8 * seam), vec3(0., 1., 0.), .5, 46.) * (1. - .85 * shade);
  gl_FragColor = vec4(finish(c).rgb, 1. - mirror * (1. - .7 * shade));
}`

const EDGE = /* glsl */ `
void main() {
  vec3 N = normalize(vN);
  float front = step(.5, N.z);
  float lip = front * smoothstep(.9, .95, vUv.y);
  float line = front * smoothstep(.06, .02, abs(vUv.y - .45));
  vec3 c = lit(mix(vec3(.018, .023, .03), vec3(.22, .25, .29), lip), N, .1 + .5 * lip, 30.);
  c += vec3(.3, .5, .72) * lip * .035 - c * line * .6;
  gl_FragColor = finish(c);
}`

/** One storey: a polished floor you look along, and the cut edge of the slab under it. */
export class Floor {
  /** [on, height, front edge]: shared with everything reflected in this floor. */
  readonly clip = { value: new THREE.Vector3(1, 0, 0) }
  readonly group = new THREE.Group()
  /** Where the watchdog stands on it: x, z, size, presence; and its paws: x, z, contact. */
  readonly body = { value: new THREE.Vector4(0, 0, 1, 0) }
  readonly feet = { value: Array.from({ length: 4 }, () => new THREE.Vector3()) }
  y = 0
  /** How far towards the camera the floor reaches when it is in full view. */
  reach = 3
  private readonly top: THREE.Mesh
  private readonly slab: THREE.Mesh
  private readonly back = 14

  constructor(shine: number, down?: Down) {
    this.top = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      surface({
        down,
        uniforms: { uTile: { value: 2.4 }, uShine: { value: shine }, uBody: this.body, uFeet: this.feet },
        fragment: TOP,
        params: blendInOrder(THREE.SrcAlphaFactor, THREE.OneMinusSrcAlphaFactor),
      }),
    )
    this.top.renderOrder = -1
    this.slab = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), surface({ fragment: EDGE }))
    this.group.add(this.top, this.slab)
  }

  update(camera: THREE.Vector3, filming: boolean) {
    // Seen edge-on the floor may be cut back without anyone noticing, which stops the slab
    // from filling the frame as the camera sinks through it.
    // It never retreats from under the dog, though.
    const height = camera.y - this.y
    const { y: z, z: size, w: here } = this.body.value
    const least = Math.max(1.6, here * (z + size * 1.5))
    const edge = filming ? 40 : lerp(least, Math.max(least, this.reach), smooth(0, 1, height))
    this.clip.value.set(1, this.y, edge)
    const depth = edge + this.back
    this.top.scale.set(90, 1, depth)
    this.top.position.set(0, this.y, edge - depth / 2)
    this.slab.scale.set(90, 0.26, depth)
    this.slab.position.set(0, this.y - 0.135, edge - depth / 2)
    this.top.visible = height > 0
  }
}
