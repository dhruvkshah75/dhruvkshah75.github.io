import * as THREE from 'three'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { seeded } from '../random.ts'
import { createEarth, EARTH_R } from './earth.ts'
import { cfast } from './gear/cfast.ts'
import { gamesync } from './gear/gamesync.ts'
import { groundtruth } from './gear/groundtruth.ts'
import { latentzip } from './gear/latentzip.ts'
import { oxidrop } from './gear/oxidrop.ts'
import { taskflow } from './gear/taskflow.ts'
import { createHole } from './hole.ts'
import { nameLetters } from './name.ts'
import { createRecord } from './record.ts'
import { createSky, POLE } from './sky.ts'
import { createStation, MODULES, RING_R, stationMaterials } from './station.ts'

const rad = Math.PI / 180
const mix = THREE.MathUtils.lerp
const damp = THREE.MathUtils.damp

/** Everything that differs between pages. Angles are in degrees. */
export const rest = {
  // Camera: circles (x, y, z) at a distance. sx and sy put that point off-centre on screen.
  x: 0, y: 0, z: 0, yaw: 0, pitch: 11.5, dist: 40, fov: 24, sx: 0, sy: 0,
  // Earth: height above it, how far the horizon is raised, which part of the map is below.
  alt: 34, tilt: 9, east: 0, north: -4, earth: 1, cloud: 1, lights: 1,
  // Light: where the sun stands behind the Earth, and the light on the station itself.
  sunAz: 62, sunEl: -12, keyAz: 68, keyEl: 18, key: 2.9, rim: 1.6, fill: 0.55,
  // Station: turn, how far it has come apart, and how far the others make room for the module in front.
  spin: 0, apart: 0, clear: 0, station: 1,
  // How much each module is the one in front, with its machine out.
  n0: 0, n1: 0, n2: 0, n3: 0, n4: 0, n5: 0,
  // The name: 1 is assembled, 0 is scattered.
  word: 0,
  // Sky
  trail: 0, turn: 0.004, warp: 0, stars: 1, pole: 1,
  // The black hole: strength, how small it looks, and how far we stand above its disk.
  hole: 0, holeZoom: 1, holeTilt: 7.5,
  // The golden record: strength and size.
  record: 0, recordSize: 3.4,
}
export type Pose = typeof rest

// Where each module drifts to when the ring opens: height, then a lazy tumble.
const DRIFT = [
  { y: -0.6, r: [0.1, 0.05, -0.05] }, { y: 1.5, r: [-0.1, 0.1, 0.12] }, { y: -0.9, r: [0.14, -0.1, -0.1] },
  { y: 1.1, r: [-0.08, 0.06, 0.08] }, { y: -1.3, r: [0.1, 0.12, -0.12] }, { y: 0.9, r: [-0.12, -0.06, 0.1] },
]

export function createWorld(canvas: HTMLCanvasElement, small: boolean) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', outputBufferType: THREE.HalfFloatType } as THREE.WebGLRendererParameters)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.24, 0.55, 1.1)
  // Glow has no detail to lose, so it is worked out at half size.
  const setBloomSize = bloom.setSize.bind(bloom)
  bloom.setSize = (w, h) => setBloomSize(w / 2, h / 2)
  renderer.setEffects([bloom])

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(24, 1, 0.5, 400)
  const pose: Pose = { ...rest }

  const earth = createEarth(renderer, small ? 1024 : 2048)
  const sky = createSky(seeded(7), small ? 3600 : 6500)
  scene.add(earth.mesh, sky.stars, sky.pole)

  // What polished metal sees: black sky, a bright limb, the glow of the ground.
  const surroundings = new THREE.Scene()
  surroundings.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(10, 48, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: `varying vec3 vP;
          void main() {
            vec3 d = normalize(vP);
            float east = .5 + .5 * dot(normalize(d.xz + 1e-4), normalize(vec2(.9, -.2)));
            float limb = exp(-pow((d.y + .22) / .07, 2.));
            vec3 c = vec3(.010, .012, .018) + limb * mix(vec3(.06, .09, .16), vec3(2.6, 2.3, 2.), east * east * east);
            c += smoothstep(-.2, -.8, d.y) * vec3(.11, .075, .05);
            c += vec3(9., 8., 6.6) * smoothstep(.93, .985, dot(d, normalize(vec3(.85, .42, .34))));
            c += vec3(.35, .42, .55) * smoothstep(.75, 1., dot(d, normalize(vec3(-.6, .75, .3))));
            gl_FragColor = vec4(c, 1.);
          }`,
      }),
    ),
  )
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(surroundings, 0.02).texture
  scene.environmentIntensity = 0.55
  pmrem.dispose()

  const materials = stationMaterials()
  const station = createStation(materials)
  scene.add(station.group)

  const lamp = new THREE.PointLight(0xffffff, 0, 8, 1.8)
  scene.add(lamp)
  // One machine per project, folded away inside its module until that module is in front.
  const gears = [taskflow, latentzip, oxidrop, gamesync, groundtruth, cfast].map((build, i) => {
    const gear = build(materials, lamp)
    gear.root.visible = false
    station.modules[i].root.add(gear.root)
    return gear
  })

  const letters = nameLetters()
  scene.add(letters.group)

  const hole = createHole(earth.uniforms.tCloud.value)
  const record = createRecord(small ? 1024 : 2048)
  scene.add(hole.mesh, record.mesh)

  const key = new THREE.DirectionalLight(0xfff1de, 4)
  key.castShadow = true
  key.shadow.mapSize.setScalar(small ? 1024 : 2048)
  Object.assign(key.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 90 })
  key.shadow.normalBias = 0.03
  const rim = new THREE.DirectionalLight(0xffb37a, 1)
  const fill = new THREE.HemisphereLight(0x2c3c58, 0x5a4636, 1)
  scene.add(key, key.target, rim, fill)

  const center = new THREE.Vector3()
  const target = new THREE.Vector3()
  const geo = new THREE.Matrix4()
  const step = new THREE.Matrix4()
  const toEarth = new THREE.Vector3()
  /** Pointer, -1 to 1, and the eased copy the camera follows. */
  const pointer = Object.assign(new THREE.Vector2(), { on: false })
  const eased = new THREE.Vector2()
  const lift = new Float32Array(MODULES)
  let hovered = -1
  let scale = 1
  let width = 1
  let height = 1

  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.75 : 1.5) * scale)
    renderer.setSize(width, height, false)
    renderer.getDrawingBufferSize(sky.uniforms.uSize.value)
    camera.aspect = width / height
  }

  const sphere = (az: number, el: number, out: THREE.Vector3) =>
    out.set(Math.sin(az * rad) * Math.cos(el * rad), Math.sin(el * rad), -Math.cos(az * rad) * Math.cos(el * rad))

  function update(time: number, dt: number) {
    const p = pose
    eased.set(damp(eased.x, pointer.x, 3, dt), damp(eased.y, pointer.y, 3, dt))

    // Camera
    const yaw = (p.yaw + eased.x * 2.2) * rad, pitch = (p.pitch - eased.y * 1.4) * rad
    target.set(p.x, p.y, p.z)
    camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(p.dist).add(target)
    camera.up.set(0, 1, 0)
    camera.lookAt(target)
    camera.fov = p.fov
    camera.setViewOffset(width, height, -p.sx * width, p.sy * height, width, height)
    camera.updateMatrixWorld()

    // Earth
    const tilt = p.tilt * rad
    center.set(0, -Math.cos(tilt), -Math.sin(tilt)).multiplyScalar(EARTH_R + p.alt)
    geo.makeRotationX(-p.north * rad).multiply(step.makeRotationZ(-p.east * rad)).multiply(step.makeRotationX(tilt))
    earth.uniforms.uGeo.value.setFromMatrix4(geo)
    earth.uniforms.uTime.value = time
    earth.uniforms.uFade.value = p.earth
    earth.uniforms.uCover.value = p.cloud
    earth.uniforms.uLights.value = p.lights
    earth.mesh.visible = p.earth > 0.002
    sphere(p.sunAz + eased.x * 7, p.sunEl + eased.y * 2.5, earth.uniforms.uSun.value)
    earth.update(camera, center)

    // Sky
    toEarth.copy(center).sub(camera.position)
    const far = toEarth.length()
    sky.uniforms.uEarth.value.set(toEarth.x / far, toEarth.y / far, toEarth.z / far, p.earth > 0.3 ? Math.sqrt(1 - (EARTH_R / far) ** 2) : 2)
    sky.uniforms.uSpin.value += p.turn * dt
    sky.uniforms.uTrail.value = p.trail
    sky.thin()
    sky.uniforms.uWarp.value = p.warp
    sky.uniforms.uGain.value = p.stars
    camera.getWorldDirection(sky.uniforms.uAhead.value)
    sky.poleUniforms.uPower.value = p.pole
    sky.poleUniforms.uTime.value = time
    sky.stars.visible = p.stars > 0.002

    // Light
    sphere(p.keyAz + eased.x * 16, p.keyEl + eased.y * 5, key.position).multiplyScalar(42)
    key.position.z *= -1 // the station is lit from the viewer's side
    key.position.add(target)
    key.target.position.copy(target)
    key.intensity = p.key
    rim.position.copy(earth.uniforms.uSun.value).setY(0.18)
    rim.intensity = p.rim
    fill.intensity = p.fill

    // Ring
    station.group.visible = p.station > 0.002
    station.group.rotation.y = p.spin * rad
    station.modules.forEach(({ root, angle }, i) => {
      lift[i] = damp(lift[i], hovered === i ? 1 : 0, 7, dt)
      const near = p[`n${i}` as 'n0']
      const d = DRIFT[i], sway = p.apart * 0.022
      const r = RING_R + p.apart * 5 + p.clear * (1 - near) * 24 + lift[i] * (0.35 + p.apart)
      root.position.set(Math.sin(angle) * r, p.clear * (1 - near) * 17 + p.apart * d.y * (1 - near * p.clear) + lift[i] * 0.3 + Math.sin(time * 0.5 + i * 2) * sway * 6, Math.cos(angle) * r)
      const roll = p.apart * (1 - near * p.clear * 0.75)
      root.rotation.set(
        d.r[0] * roll + Math.sin(time * 0.31 + i) * sway,
        angle + d.r[1] * roll + Math.sin(time * 0.27 + i * 1.7) * sway,
        d.r[2] * roll + Math.cos(time * 0.23 + i * 2.3) * sway,
      )
      const gear = gears[i]
      if (!gear) return
      const open = THREE.MathUtils.smoothstep(near * p.clear, 0.5, 1)
      gear.root.visible = open > 0.01
      if (!gear.root.visible) return
      gear.root.position.y = (open - 1) * 1.6
      gear.root.scale.setScalar(0.6 + 0.4 * open)
      gear.update(time, dt)
    })

    letters.update(p.word, time, dt, camera, pointer.on ? pointer : null)

    hole.mesh.visible = p.hole > 0.002
    hole.uniforms.uFade.value = p.hole
    hole.uniforms.uTime.value = time
    hole.uniforms.uTilt.value = (p.holeTilt + eased.y * 5) * rad
    hole.uniforms.uRoll.value = -0.2 + eased.x * 0.08
    const tall = Math.tan(p.fov * 0.5 * rad) * p.holeZoom
    hole.uniforms.uView.value.set(tall * camera.aspect, tall, p.sx * 2, p.sy * 2)

    record.mesh.visible = p.record > 0.002
    record.uniforms.uFade.value = p.record
    record.uniforms.uSun.value.set(0.75 + eased.x * 1.3, 0.55 + eased.y * 1.1, 0.8)
    record.mesh.scale.setScalar(p.recordSize)
    record.mesh.position.copy(target)
    record.mesh.rotation.set(-0.42 - eased.y * 0.32, -0.5 + eased.x * 0.42, 0)
    record.mesh.rotateZ(-time * 0.35)
    renderer.render(scene, camera)
  }

  // Where the pointer meets the plane of the ring tells which module it is over.
  const ray = new THREE.Raycaster()
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  const hit = new THREE.Vector3()
  function hover(on: boolean, instead = -1) {
    hovered = instead
    if (!on || instead >= 0) return hovered
    ray.setFromCamera(pointer, camera)
    if (!ray.ray.intersectPlane(plane, hit)) return hovered
    const r = Math.hypot(hit.x, hit.z)
    if (r < 10.4 || r > 16 + pose.apart * 7) return hovered
    const a = Math.atan2(hit.x, hit.z) - pose.spin * rad
    hovered = ((Math.round((a / (Math.PI * 2)) * MODULES) % MODULES) + MODULES) % MODULES
    return hovered
  }

  /** Screen position, in CSS pixels, of a point in the scene. */
  const screen = new THREE.Vector3()
  function toScreen(point: THREE.Vector3) {
    screen.copy(point).project(camera)
    return { x: (screen.x * 0.5 + 0.5) * width, y: (0.5 - screen.y * 0.5) * height, behind: screen.z > 1 }
  }

  return {
    pose, renderer, scene, camera, station, gears, letters, hole, record, materials, pointer, sky, earth, center, geo,
    resize, update, hover, toScreen,
    /** Draws at a lower resolution, for machines that cannot keep up. */
    ease(by: number) {
      scale = Math.max(0.55, scale * by)
      resize()
    },
  }
}
export type World = ReturnType<typeof createWorld>
export { POLE, mix }
