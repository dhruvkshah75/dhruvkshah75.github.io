// The room the project scenes are played in, and the only prop: bars.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { pointer, swing, type Tone } from './stage.ts'

export const PAPER = '#eceef1'
export const INK = '#111317'
const rad = Math.PI / 180

export interface View {
  /** The point the camera circles, and how it stands to it. */
  at: [number, number, number]
  yaw: number
  pitch: number
  dist: number
}

let room: THREE.Texture | null = null

export function createStudio(renderer: THREE.WebGLRenderer, tone: Tone, view: View, side: number, spread = 9) {
  if (!room) {
    const pmrem = new THREE.PMREMGenerator(renderer)
    room = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
  }
  const light = tone === 'light'
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(light ? PAPER : '#000')
  scene.environment = room
  scene.environmentIntensity = light ? 0.55 : 0.12
  const camera = new THREE.PerspectiveCamera(26, 1, 1, 90)

  const key = new THREE.DirectionalLight('#fff', light ? 2.6 : 0.9)
  key.position.set(-8, 10, -3.5)
  key.castShadow = light
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.radius = 7
  key.shadow.normalBias = 0.02
  Object.assign(key.shadow.camera, { left: -spread, right: spread, top: spread, bottom: -spread, near: 1, far: 34 })
  scene.add(key, new THREE.HemisphereLight('#fff', light ? '#cfd4dc' : '#000', light ? 1.1 : 0.12))
  if (light) {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.34, color: '#1d2636' }))
    floor.receiveShadow = true
    scene.add(floor)
  }

  let aspect = 1
  let size: [number, number] = [1, 1]
  const target = new THREE.Vector3()
  const ray = new THREE.Raycaster()
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  const cursor = new THREE.Vector2()
  /** Where the pointer touches the floor. Bars lean away from it. */
  const wind = new THREE.Vector3(99, 0, 99)

  return {
    scene, camera, key, wind,
    resize(w: number, h: number) {
      aspect = w / h
      size = [w, h]
      camera.aspect = aspect
    },
    /** Call once a frame, before moving anything. */
    look() {
      const tall = aspect < 0.85
      const yaw = (view.yaw + pointer.ex * 5 + swing.k * 26) * rad, pitch = (view.pitch - pointer.ey * 3 + swing.k * 9) * rad
      // Keep the scene's width on narrow windows, its height on wide ones.
      const dist = view.dist * (tall ? 0.9 / aspect : Math.max(1, 1.5 / aspect)) * (1 + swing.k * 0.22)
      target.set(...view.at)
      camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(target)
      camera.lookAt(target)
      const [w, h] = size
      camera.setViewOffset(w, h, tall ? 0 : -side * 0.25 * w, tall ? 0.31 * h : 0, w, h)
      camera.updateMatrixWorld()
      wind.set(99, 0, 99)
      if (pointer.on) {
        ray.setFromCamera(cursor.set(pointer.ex, pointer.ey), camera)
        ray.ray.intersectPlane(ground, wind)
      }
    },
    draw: () => renderer.render(scene, camera),
  }
}
export type Studio = ReturnType<typeof createStudio>

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color()

/** Many copies of one bar, standing on their own feet. */
export class Bars {
  mesh: THREE.InstancedMesh
  private wind: THREE.Vector3

  constructor(studio: Studio, count: number, size: [number, number, number], material: THREE.Material, round = 0.03) {
    const g = new RoundedBoxGeometry(...size, count > 400 ? 1 : 3, Math.min(round, Math.min(...size) / 2.02)).translate(0, size[1] / 2, 0)
    this.mesh = new THREE.InstancedMesh(g, material, count)
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    this.wind = studio.wind
    studio.scene.add(this.mesh)
    for (let i = 0; i < count; i++) this.hide(i)
  }

  /** `sway` is how much this one gives way to the pointer. */
  put(i: number, x: number, y: number, z: number, o: { rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number; sway?: number } = {}) {
    let rx = o.rx ?? 0, rz = o.rz ?? 0
    const sway = o.sway ?? 1
    if (sway) {
      const dx = x - this.wind.x, dz = z - this.wind.z, d2 = dx * dx + dz * dz
      if (d2 < 6) {
        const push = (Math.exp(-d2 * 1.3) * 0.55 * sway) / Math.sqrt(d2 + 0.05)
        rx += dz * push
        rz -= dx * push
      }
    }
    this.mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, o.ry ?? 0, rz)), s.set(o.sx ?? 1, Math.max(o.sy ?? 1, 1e-4), o.sz ?? 1)))
  }
  hide(i: number) {
    this.mesh.setMatrixAt(i, m.makeScale(0, 0, 0))
  }
  tint(i: number, color: THREE.ColorRepresentation) {
    this.mesh.setColorAt(i, c.set(color))
  }
  done() {
    this.mesh.instanceMatrix.needsUpdate = true
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
  }
}

/** Bars that are lights: brightest at the head, with a dim copy of themselves in the black floor. */
export class GlowBars extends Bars {
  constructor(studio: Studio, count: number, size: [number, number, number], { round = 0.03, foot = 0.12, mirror = 0.2 } = {}) {
    const make = (dim: number, fade: number) =>
      new THREE.ShaderMaterial({
        uniforms: { uTall: { value: size[1] }, uFoot: { value: foot }, uDim: { value: dim }, uFade: { value: fade } },
        vertexShader: /* glsl */ `
          uniform float uTall;
          varying vec3 vC, vN;
          varying float vY, vDeep;
          void main() {
            #ifdef USE_INSTANCING_COLOR
              vC = instanceColor;
            #else
              vC = vec3(1.);
            #endif
            vY = position.y / uTall;
            vN = normalize(mat3(instanceMatrix) * normal);
            vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
            vDeep = -w.y;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uFoot, uDim, uFade;
          varying vec3 vC, vN;
          varying float vY, vDeep;
          void main() {
            float face = .5 + .5 * max(dot(vN, normalize(vec3(-.45, .75, .5))), 0.);
            vec3 c = vC * mix(uFoot, 1., vY * vY) * face * uDim * exp(-max(vDeep, 0.) * uFade);
            gl_FragColor = vec4(c, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      })
    super(studio, count, size, make(1, 0), round)
    this.mesh.castShadow = this.mesh.receiveShadow = false
    for (let i = 0; i < count; i++) this.tint(i, '#fff')
    if (!mirror) return
    const below = new THREE.InstancedMesh(this.mesh.geometry, make(mirror, 1.1), count)
    below.instanceMatrix = this.mesh.instanceMatrix
    below.instanceColor = this.mesh.instanceColor
    below.scale.y = -1
    below.frustumCulled = false
    studio.scene.add(below)
  }
}

export const satin = (color: THREE.ColorRepresentation, more: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.42, ...more })

export const ease = (t: number) => {
  t = Math.min(Math.max(t, 0), 1)
  return t * t * (3 - 2 * t)
}
export const span = (t: number, a: number, b: number) => ease((t - a) / (b - a))
/** Falls, bounces a little, lies still. */
export const fall = (t: number) => {
  t = Math.min(Math.max(t, 0), 1)
  if (t < 0.62) return (t / 0.62) ** 2
  const u = (t - 0.62) / 0.38
  return 1 - Math.sin(u * Math.PI) * 0.09 * (1 - u)
}
