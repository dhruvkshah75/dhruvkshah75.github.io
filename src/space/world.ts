import * as THREE from 'three'
import { seeded } from '../random.ts'
import { createDraft } from './draft.ts'
import { createEarth, EARTH_R } from './earth.ts'
import { cfast } from './gear/cfast.ts'
import { gamesync } from './gear/gamesync.ts'
import { groundtruth } from './gear/groundtruth.ts'
import { latentzip } from './gear/latentzip.ts'
import { oxidrop } from './gear/oxidrop.ts'
import { taskflow } from './gear/taskflow.ts'
import { onRing } from './kit.ts'
import { createMoon } from './moon.ts'
import { nameLetters } from './name.ts'
import { createSatellite } from './satellite.ts'
import { createShip } from './ship.ts'
import { createSky } from './sky.ts'
import { createSwarm } from './swarm.ts'
import { LIVERY } from './livery.ts'
import { createStation, MODULES, RING_R, stationMaterials } from './station.ts'

const rad = Math.PI / 180
const damp = THREE.MathUtils.damp

/** The middle of the satellite while it flies free for the About page, seen from the station. Far enough off that the station is behind the camera. */
export const SATELLITE = [22, -1.8, -62] as const
/** Height of the docking ports above the ring's middle line. */
const NODE = 0.86

/** Everything that differs between pages. Angles are in degrees. */

export const rest = {
  // Camera: circles (x, y, z) at whatever distance makes `view` units there fill the height of the window.
  // So a narrower fov flattens the perspective without changing the framing. sx and sy put the point off-centre.
  x: 0, y: 0, z: 0, yaw: 0, pitch: 11.5, view: 17, fov: 24, sx: 0, sy: 0,
  // Earth: height above it, how far the horizon is raised, which part of the map is below.
  // `swing` carries it round to one side and `turn` spins it under us.
  alt: 34, tilt: 9.5, swing: 0, turn: 0, east: 0, north: -4, cloud: 1,
  // How brightly the Earth is exposed. It is always the backdrop, never the brightest thing in the picture.
  day: 0.6,
  // The sun lights everything: which way it stands (0 is behind the Earth, 90 to the right), how high, how strong.
  sunAz: 122, sunEl: 32, key: 3.4, rim: 0.7, fill: 0.8,
  // Station: turn, how far it has come apart, and how far the others make room for the module in front.
  // `station` is 1 where it belongs and 0 once the camera has flown on past it.
  spin: 0, apart: 0, clear: 0, station: 1,
  // How much each module is the one in front, with its machine out.
  n0: 0, n1: 0, n2: 0, n3: 0, n4: 0, n5: 0,
  // The name: 1 is assembled, 0 is scattered.
  word: 0,
  stars: 1,
  // Everything lit, for fading through black.
  light: 1,
  // The Moon under the station instead of the Earth.
  moon: 0,
  // The satellite: 0 docked to the station, 1 flying free, and how far it has been taken apart.
  satellite: 0, open: 0,
  // The two ships docked for the Experience page, and how far off the visiting capsule still is.
  ships: 0, dock: 1,
  // The swarm: 1 when it has formed up.
  swarm: 0,
  // The drawing: 0 is the real thing, 1 is ink on paper.
  plan: 0,
}
export type Pose = typeof rest

// Where each module drifts to when the ring opens: height, then a lazy tumble.
const DRIFT = [
  { y: -0.6, r: [0.1, 0.05, -0.05] }, { y: 1.5, r: [-0.1, 0.1, 0.12] }, { y: -0.9, r: [0.14, -0.1, -0.1] },
  { y: 1.1, r: [-0.08, 0.06, 0.08] }, { y: -1.3, r: [0.1, 0.12, -0.12] }, { y: 0.9, r: [-0.12, -0.06, 0.1] },
]

export function createWorld(canvas: HTMLCanvasElement, small: boolean) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' })
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace // draft.ts does the final conversion itself
  renderer.shadowMap.enabled = true
  renderer.setClearColor(0, 1)
  const draft = createDraft(renderer)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(24, 1, 0.5, 900)
  const pose: Pose = { ...rest }

  const earth = createEarth(renderer, small ? 1024 : 2048)
  const sky = createSky(seeded(7), small ? 3600 : 6500)
  const moon = createMoon(renderer, small ? 1024 : 2048)
  scene.add(earth.mesh, sky.stars, moon.mesh)

  // What polished metal sees: a black sky with the sun in it, and the bright blue day below.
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
            float down = smoothstep(-.18, -.30, d.y);
            float cloud = smoothstep(-.1, .5, sin(d.x * 9. + sin(d.z * 7.) * 1.6) * sin(d.z * 11. + d.x * 3.));
            vec3 c = vec3(.012, .014, .020);
            c = mix(c, mix(vec3(.10, .26, .60), vec3(.95, 1.05, 1.2), cloud * .55), down);
            c += exp(-pow((d.y + .23) / .05, 2.)) * vec3(.45, .85, 1.6);
            c += vec3(11., 10., 8.8) * smoothstep(.95, .985, dot(d, normalize(vec3(.68, .64, .36))));
            c += vec3(.5, .55, .65) * smoothstep(.72, 1., dot(d, normalize(vec3(-.6, .75, .3))));
            gl_FragColor = vec4(c, 1.);
          }`,
      }),
    ),
  )
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(surroundings, 0.02).texture
  scene.environmentIntensity = 0.55
  pmrem.dispose()

  const materials = stationMaterials(renderer)
  const station = createStation(renderer, materials)
  scene.add(station.group)

  const lamp = new THREE.PointLight(0xffffff, 0, 8, 1.8)
  lamp.layers.enableAll()
  scene.add(lamp)
  // One machine per project, folded away inside its module until that module is in front.
  const gears = [taskflow, latentzip, oxidrop, gamesync, groundtruth, cfast].map((build, i) => {
    const gear = build(materials, new THREE.Color(LIVERY[i]), lamp)
    gear.root.visible = false
    station.modules[i].root.add(gear.root)
    return gear
  })

  const satellite = createSatellite(renderer, materials)
  scene.add(satellite.root)
  // Docked, it stands on the port between the last module and the first and goes wherever that module goes.
  const port = onRing(RING_R, 30 * rad, RING_R, NODE - 0.05, 0, -150 * rad).scale(new THREE.Vector3().setScalar(0.7))
  const berth = { m: new THREE.Matrix4(), at: new THREE.Vector3(), turn: new THREE.Quaternion(), size: new THREE.Vector3() }
  const free = { at: new THREE.Vector3(), turn: new THREE.Quaternion(), lean: new THREE.Quaternion() }

  // Two ships that have docked for good, and one that is only visiting
  const ships = ([['#8fcaff', 1], ['#ffb46b', -1]] as const).map(([color, side]) => {
    const ship = createShip(renderer, materials, color, side < 0)
    scene.add(ship.root)
    return { ...ship, side, up: 0 }
  })
  const visitor = createShip(renderer, materials, '#7fd39a', false, 'hello')
  scene.add(visitor.root)
  const drift = { at: new THREE.Vector2(), v: new THREE.Vector2(), gap: 1 }
  const swarm = createSwarm(materials, small ? 700 : 1150)
  scene.add(swarm.group)

  const letters = nameLetters()
  scene.add(letters.group)

  const key = new THREE.DirectionalLight(0xfff4e6, 4)
  key.castShadow = true
  key.shadow.mapSize.setScalar(small ? 1024 : 2048)
  Object.assign(key.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 90 })
  key.shadow.normalBias = 0.03
  const rim = new THREE.DirectionalLight(0x9cc4ff, 1)
  const fill = new THREE.HemisphereLight(0x1c2636, 0x6f9fe0, 1)
  scene.add(key, key.target, rim, fill)
  // Light reaches everything, also when only one part of the scene is being drawn.
  for (const l of [key, rim, fill]) l.layers.enableAll()

  const center = new THREE.Vector3()
  const target = new THREE.Vector3()
  const geo = new THREE.Matrix4()
  const step = new THREE.Matrix4()
  const toEarth = new THREE.Vector3()
  /** Pointer, -1 to 1, and the eased copy the camera follows. */
  const pointer = Object.assign(new THREE.Vector2(), { on: false })
  const eased = new THREE.Vector2()
  const up = new THREE.Vector3(0, 1, 0)
  const at = new THREE.Vector3(), turned3 = new THREE.Vector3()
  const turned = new THREE.Euler(), facing = new THREE.Quaternion()
  const lift = new Float32Array(MODULES)
  const open = new Float32Array(MODULES)
  let hovered = -1
  /** 0 to 1: how much the camera is exposing for the thing under the pointer. */
  let focus = 0, focusing = false
  let nudge = 0, given = 0
  /** Which docked ship is being pointed at, and whether the visitor should make contact. */
  let called = -1, contact = false
  /** The module that shows as real in the middle of the drawing, and how far it does. */
  let real = 0, reality = 0
  let scale = 1
  /** At rest on the drawing board there is time for finer lines: more dots than the screen has, `fine` of them for every one. */
  let sharp = false, fine = 2
  let width = 1
  let height = 1

  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    renderer.setPixelRatio(sharp ? Math.min(devicePixelRatio * fine, small ? 2.25 : 2) : Math.min(devicePixelRatio, small ? 1.75 : 1.5) * scale)
    renderer.setSize(width, height, false)
    const px = renderer.getPixelRatio()
    sky.uniforms.uPx.value = px
    draft.setSize(canvas.width, canvas.height, px, px >= devicePixelRatio * 1.4 ? 0 : 4)
    camera.aspect = width / height
  }

  const sphere = (az: number, el: number, out: THREE.Vector3) =>
    out.set(Math.sin(az * rad) * Math.cos(el * rad), Math.sin(el * rad), -Math.cos(az * rad) * Math.cos(el * rad))

  function update(time: number, dt: number, draw = true) {
    const p = pose
    focus = damp(focus, focusing ? 1 : 0, 3, dt)
    given = damp(given, nudge, 12, dt)
    eased.set(damp(eased.x, pointer.x, 3, dt), damp(eased.y, pointer.y, 3, dt))

    // Camera
    const yaw = (p.yaw + eased.x * 2.2) * rad, pitch = (p.pitch - eased.y * 1.4) * rad
    target.set(p.x, p.y, p.z)
    const dist = (p.view * (1 + Math.abs(given) * 0.07)) / 2 / Math.tan((p.fov * rad) / 2)
    camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(target)
    camera.up.set(0, 1, 0)
    camera.lookAt(target)
    camera.fov = p.fov
    camera.setViewOffset(width, height, -p.sx * width, p.sy * height, width, height)
    camera.updateMatrixWorld()

    // Earth
    const tilt = p.tilt * rad, swing = -p.swing * rad
    center.set(0, -Math.cos(tilt), -Math.sin(tilt)).applyAxisAngle(up, swing).multiplyScalar(EARTH_R + p.alt)
    geo.makeRotationX(-p.north * rad).multiply(step.makeRotationZ(-p.east * rad)).multiply(step.makeRotationY(p.turn * rad)).multiply(step.makeRotationX(-tilt)).multiply(step.makeRotationY(-swing))
    earth.uniforms.uGeo.value.setFromMatrix4(geo)
    earth.uniforms.uTime.value = time
    earth.uniforms.uCover.value = p.cloud
    // Point at something and the exposure follows it: the Earth steps back.
    earth.uniforms.uDay.value = p.day * (1 - 0.42 * focus)
    const sun = sphere(p.sunAz + eased.x * 9, p.sunEl + eased.y * 4, earth.uniforms.uSun.value)
    earth.update(camera, center)

    // Sky
    toEarth.copy(center).sub(camera.position)
    const far = toEarth.length()
    const overMoon = p.moon > 0.5
    moon.mesh.visible = p.moon > 0.01
    sky.uniforms.uEarth.value.set(toEarth.x / far, toEarth.y / far, toEarth.z / far, Math.sqrt(1 - (EARTH_R / far) ** 2))
    if (moon.mesh.visible) moon.update(camera, sun, time, p.moon)
    if (overMoon) moon.edge(camera, sky.uniforms.uEarth.value)
    sky.uniforms.uGain.value = p.stars
    sky.stars.visible = p.stars > 0.002

    // Light. Its shadows are as fine as the piece in view is small.
    const reach = p.clear > 0.99 ? 9 : 17
    if (key.shadow.camera.right !== reach) {
      Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach })
      key.shadow.camera.updateProjectionMatrix()
    }
    key.target.position.copy(target)
    key.position.copy(sun).multiplyScalar(42).add(target)
    key.intensity = p.key * THREE.MathUtils.smoothstep(p.sunEl, -24, -8)
    rim.position.set(-sun.x, 0.25, -sun.z)
    rim.intensity = p.rim
    fill.intensity = p.fill * THREE.MathUtils.smoothstep(p.sunEl, -12, 25)
    scene.environmentIntensity = 0.12 + 0.55 * THREE.MathUtils.smoothstep(p.sunEl, -12, 25)

    // Ring. Where it is not needed it has not vanished: the camera has flown on over it, and it lies below and behind.
    const passed = 1 - p.station
    station.group.visible = p.station > 0.002
    station.group.position.set(Math.sin(p.yaw * rad), 0, Math.cos(p.yaw * rad)).multiplyScalar(passed * passed * (dist + 32)).setY(-passed * (3 + dist * 0.3))
    station.group.rotation.y = p.spin * rad
    // Making room for one module, the others rise out of the picture: the further back the camera, the higher.
    station.modules.forEach(({ root, angle }, i) => {
      lift[i] = damp(lift[i], hovered === i ? 1 : 0, 7, dt)
      const near = p[`n${i}` as 'n0']
      const d = DRIFT[i], sway = p.apart * 0.022 * (1 - p.plan) // a drawing lies still
      const up = lift[i] * p.plan * (1 - p.clear), r = RING_R + p.apart * 5 + p.clear * (1 - near) * 24 + up * 1.2
      root.position.set(Math.sin(angle) * r, p.clear * (1 - near) * 17 * Math.max(1, p.view / 12) + p.apart * d.y * (1 - near * p.clear) + up * 1.8 + Math.sin(time * 0.5 + i * 2) * sway * 6, Math.cos(angle) * r)
      const roll = p.apart * (1 - near * p.clear * 0.75)
      root.rotation.set(
        d.r[0] * roll + Math.sin(time * 0.31 + i) * sway,
        angle + d.r[1] * roll + Math.sin(time * 0.27 + i * 1.7) * sway,
        d.r[2] * roll + Math.cos(time * 0.23 + i * 2.3) * sway,
      )
      // A bay opens as its module comes round to the front, and shuts as it leaves.
      open[i] = near * p.clear * THREE.MathUtils.smoothstep(Math.cos(angle + p.spin * rad), 0.8, 0.985)
      const gear = gears[i], out = THREE.MathUtils.smoothstep(open[i], 0.5, 1)
      gear.root.visible = out > 0.01
      if (!gear.root.visible) return
      gear.root.position.y = (out - 1) * 1.6
      gear.root.scale.setScalar(0.6 + 0.4 * out)
      gear.update(time, dt)
    })
    if (hovered >= 0 && hovered === real) reality = damp(reality, 1, 6, dt)
    else if ((reality = damp(reality, 0, 11, dt)) < 0.03 && hovered >= 0) real = hovered
    const alone = p.plan > 0 && reality > 0.02 ? station.alone(real) : null
    station.hang(open)
    // The axes belong to the drawing of the whole ring, not to the one of a single module.
    station.notes.scale.setScalar(Math.max(1e-3, 1 - p.clear * 1.6))
    // Letters stand upright whichever way the ring is turned.
    for (const n of station.notes.children) if (n.userData.letter) n.quaternion.setFromEuler(turned.set(-Math.PI / 2 + 0.75, 0, 0)).premultiply(facing.setFromAxisAngle(up, -p.spin * rad))

    satellite.root.visible = p.satellite > 0.001 || (station.group.visible && p.clear < 0.98)
    if (satellite.root.visible) {
      const home = station.modules[MODULES - 1].root, go = THREE.MathUtils.smootherstep(p.satellite, 0.16, 1)
      home.updateWorldMatrix(true, false)
      berth.m.multiplyMatrices(home.matrixWorld, port).decompose(berth.at, berth.turn, berth.size)
      // Straight up off the port first, then across. For the drawing of a single module it leaves the sheet.
      berth.at.addScaledVector(turned3.set(0, 1, 0).applyQuaternion(berth.turn), 2.6 * THREE.MathUtils.smootherstep(p.satellite, 0, 0.4) + p.clear * 26)
      free.turn.setFromEuler(turned.set(0.02, 0.52 + Math.sin(time * 0.21) * 0.07, Math.sin(time * 0.17) * 0.015))
      // In a tall window it lies on its side, where there is more room for it.
      if (camera.aspect < 0.85) free.turn.premultiply(free.lean.setFromAxisAngle(turned3.set(0, 0, 1), Math.PI / 2))
      free.at.set(...SATELLITE).sub(turned3.set(0, 3.45, 0).applyQuaternion(free.turn))
      satellite.root.position.lerpVectors(berth.at, free.at, go)
      satellite.root.quaternion.slerpQuaternions(berth.turn, free.turn, THREE.MathUtils.smoothstep(p.satellite, 0.2, 0.95))
      satellite.root.scale.setScalar(THREE.MathUtils.lerp(berth.size.x, 1, go))
      satellite.update(p.open, time, dt, p.plan === 1)
    }
    // Two ships at one joint of the ring. The one being read about lets go and floats free a little.
    const joint = (a: number) => at.set(Math.sin((a + p.spin) * rad) * RING_R, 0, Math.cos((a + p.spin) * rad) * RING_R).add(station.group.position)
    ships.forEach((s, i) => {
      s.root.visible = p.ships > 0.01
      s.up = damp(s.up, called === i ? 1 : 0, 4, dt)
      s.root.position.copy(joint(150))
      s.root.position.y += s.side * (NODE + (1 - p.ships) * 9 + s.up * 0.45)
      s.root.rotation.set(s.side < 0 ? Math.PI : 0, s.side * (0.36 + (1 - p.ships) * 1.6 + s.up * 0.22), 0)
      s.thrust(called === i && s.up < 0.9 ? 1 : 0, 0)
    })
    // The visitor holds just off the port and is steered by the pointer. It closes in when it is called.
    visitor.root.visible = p.dock < 0.99
    if (visitor.root.visible) {
      const want = contact ? 0 : 0.62 + p.dock * 7
      drift.gap = damp(drift.gap, want, contact ? 3.2 : 2.2, dt)
      const tx = contact ? 0 : eased.x * 0.5, tz = contact ? 0 : -eased.y * 0.4, ax = (tx - drift.at.x) * 9 - drift.v.x * 4.6, az = (tz - drift.at.y) * 9 - drift.v.y * 4.6
      drift.v.x += ax * dt
      drift.v.y += az * dt
      drift.at.addScaledVector(drift.v, dt)
      visitor.root.position.copy(joint(210)).add(turned3.set(drift.at.x, NODE + drift.gap + (contact ? 0 : Math.sin(time * 0.8) * 0.05), drift.at.y))
      visitor.root.rotation.set(drift.v.y * 0.14, 1.5, -drift.v.x * 0.14)
      visitor.thrust(ax * 0.7, az * 0.7)
    }
    swarm.update(p.swarm, Math.min(1, (p.view * camera.aspect) / 21), time, dt, camera, pointer.on ? pointer : null)
    letters.update(p.word, time, dt, camera, pointer.on ? pointer : null)

    // The sheet slides along with the ring, as if it were all one long drawing.
    draft.uniforms.uPaper.value.set(-p.spin * 9 + eased.x * 10, eased.y * 8)
    if (!draw) return
    draft.uniforms.uFade.value = p.light
    draft.render(scene, camera, p.plan, [sky.stars, moon.mesh], station.notes, dist, alone, reality)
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
    pose, renderer, scene, camera, station, satellite, gears, letters, materials, pointer, sky, draft, earth, center, geo,
    resize, update, hover, toScreen,
    set focusing(on: boolean) { focusing = on },
    set sharp(on: boolean) {
      if (on === sharp) return
      sharp = on
      resize()
    },
    set called(i: number) { called = i },
    set contact(on: boolean) { contact = on },
    ships, visitor,
    /** How far a scroll has pulled toward the next page, -1 to 1: the camera gives a little, then springs back. */
    set nudge(pull: number) { nudge = pull },
    /** Draws everything there is once, both ways, so that every shader is ready. */
    warm() {
      const was: [THREE.Object3D, boolean][] = []
      scene.traverse((o) => {
        was.push([o, o.visible])
        o.visible = true
      })
      renderer.compile(scene, camera)
      draft.render(scene, camera, 0.5, [], station.notes, 40)
      for (const [o, visible] of was) o.visible = visible
    },
    /** Draws at a lower resolution, for machines that cannot keep up. */
    ease(by: number) {
      if (sharp) fine = Math.max(1, fine * by)
      else scale = Math.max(0.7, scale * by)
      resize()
    },
  }
}
export type World = ReturnType<typeof createWorld>
