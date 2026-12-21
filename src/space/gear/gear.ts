import * as THREE from 'three'
import { RING_R, type StationMaterials } from '../station.ts'

/** The working part a module carries for its project. Lives in the module's own frame. */
export interface Gear {
  root: THREE.Group
  /** Where on the machine each of the project's points can be seen. */
  anchors: THREE.Vector3[]
  update(time: number, dt: number): void
  /** The page's button. */
  act(): void
}
/**
 * `lamp` is one small light that all machines share, in scene coordinates. It is always in the
 * scene, because every material is rebuilt whenever the number of lights changes.
 */
export type BuildGear = (materials: StationMaterials, lamp: THREE.PointLight) => Gear

/** Unlit colour; `power` above 1 makes it bloom. */
export const glow = (color: THREE.ColorRepresentation, power = 1, more: THREE.MeshBasicMaterialParameters = {}) =>
  new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), ...more })

/** A point on top of the hull, `deg` along the module and `out` from its middle line. */
export const onHull = (deg: number, y = 0.58, out = 0) => {
  const a = (deg * Math.PI) / 180
  return new THREE.Vector3(Math.sin(a) * (RING_R + out), y, Math.cos(a) * (RING_R + out) - RING_R)
}

export const ease = (t: number) => {
  t = Math.min(Math.max(t, 0), 1)
  return t * t * (3 - 2 * t)
}
/** How far t is through the stretch from a to b, eased. */
export const span = (t: number, a: number, b: number) => ease((t - a) / (b - a))

/** A flat ring that fills up like a clock. */
export function dial(inner: number, outer: number) {
  const uniforms = { uP: { value: 0 }, uColor: { value: new THREE.Color(1, 1, 1) } }
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(inner, outer, 56).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      side: THREE.DoubleSide,
      vertexShader: `varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform float uP; uniform vec3 uColor; varying vec2 vP;
        void main() {
          float a = atan(vP.x, -vP.y) / 6.2832 + .5;
          gl_FragColor = vec4(mix(vec3(.05, .06, .08), uColor, step(a, uP)), 1.);
        }`,
    }),
  )
  return { mesh, uniforms }
}
