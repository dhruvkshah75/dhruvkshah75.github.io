import * as THREE from 'three'
import { seeded } from '../random.ts'
import { createBatches } from './batch.ts'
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

// Surfaces are looked at one step finer than usual, which brings out seams and rivets. What would shimmer is smoothed at
// the edges while things move, and added up once they rest.
{
  const chunks = THREE.ShaderChunk as Record<string, string>
  for (const [name, look] of [['map_fragment', 'map, vMapUv'], ['normal_fragment_maps', 'normalMap, vNormalMapUv'], ['roughnessmap_fragment', 'roughnessMap, vRoughnessMapUv']])
    chunks[name] = chunks[name].replaceAll(`${look} )`, `${look}, -0.8 )`)
}
/** The nth of a series of numbers from 0 to 1 that fills the gaps evenly. */
const halton = (n: number, base: number) => {
  let f = 1, r = 0
  for (; n > 0; n = Math.floor(n / base)) r += (f /= base) * (n % base)
  return r
}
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

/** `small` is for phones, `tight` for whatever has far less graphics memory than its screen suggests: phones and tablets. */
export function createWorld(canvas: HTMLCanvasElement, small: boolean, tight = small) {
  const renderer = new THREE.WebGLRenderer({ canvas })
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace // draft.ts does the final conversion itself
  renderer.shadowMap.enabled = true
  renderer.debug.checkShaderErrors = import.meta.env.DEV // asking for every one of them takes time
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
  visitor.root.rotation.y = 1.5
  visitor.thrust(0, 0)
  let gap = 1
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

  const batches = createBatches(scene)

  const center = new THREE.Vector3()
  const target = new THREE.Vector3()
  const geo = new THREE.Matrix4()
  const step = new THREE.Matrix4()
  const toEarth = new THREE.Vector3()
  /** Pointer, -1 to 1. */
  const pointer = Object.assign(new THREE.Vector2(), { on: false })
  const up = new THREE.Vector3(0, 1, 0)
  const at = new THREE.Vector3(), turned3 = new THREE.Vector3()
  const turned = new THREE.Euler(), facing = new THREE.Quaternion()
  const lift = new Float32Array(MODULES)
  const open = new Float32Array(MODULES)
  let hovered = -1
  /** Which docked ship is being pointed at, and whether the visitor should make contact. */
  let called = -1, contact = false
  /** The module that shows as real in the middle of the drawing, and how far it does. */
  let real = 0, reality = 0
  /** Has the page come to rest? Only then a drawing gets its extra dots, and a very fine screen all of its own. */
  let settled = false, onPaper = false, ratio = 1
  /** On the drawing board there are more dots than the screen has, so many for every one, for finer lines. */
  const FINE = tight ? 1 : 1.7
  /** The camera without the shift that finer pictures need: what is pinned to the scene must not shake with it. */
  const view = new THREE.Matrix4()
  let width = 1
  let height = 1
  let had = ''
  /** The machine that is the only thing moving. */
  let alive: (typeof gears)[number] | null = null
  let frames = 0

  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    // At rest as many dots as the screen has, up to four million. A picture on the move costs far more memory for each of
    // them, which tablets and phones are short of.
    const upTo = (dots: number, most: number) => Math.min(devicePixelRatio, most, Math.sqrt(dots / (width * height)))
    const moving = Math.max(upTo(tight ? 1.6e6 : 3.7e6, 1.5), Math.min(devicePixelRatio, 1))
    ratio = !settled ? moving : pose.plan === 1 ? Math.max(moving, Math.min(devicePixelRatio * FINE, 2, Math.sqrt((tight ? 4e6 : 6e6) / (width * height)))) : Math.max(moving, upTo(4e6, 2))
    camera.aspect = width / height
    // Giving the canvas a size empties it, also when it is the one it has.
    const fine = settled && pose.plan === 1, size = [width, height, ratio, fine].join()
    if (size === had) return
    had = size
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    // Exactly the dots there are: at a crooked ratio the picture would be stretched by one, and lose its edge.
    renderer.setViewport(0, 0, canvas.width / ratio, canvas.height / ratio)
    const px = renderer.getPixelRatio()
    sky.uniforms.uPx.value = px
    draft.setSize(canvas.width, canvas.height, px, fine)
  }

  const sphere = (az: number, el: number, out: THREE.Vector3) =>
    out.set(Math.sin(az * rad) * Math.cos(el * rad), Math.sin(el * rad), -Math.cos(az * rad) * Math.cos(el * rad))

  /** `resting` counts the pictures since everything came to a stop. They are added up into one that is finer than any of them. */
  function update(time: number, dt: number, draw = true, resting = 0) {
    const p = pose

    // Camera
    const yaw = p.yaw * rad, pitch = p.pitch * rad
    target.set(p.x, p.y, p.z)
    const dist = p.view / 2 / Math.tan((p.fov * rad) / 2)
    camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(target)
    camera.up.set(0, 1, 0)
    camera.lookAt(target)
    camera.fov = p.fov
    camera.setViewOffset(width, height, -p.sx * width, p.sy * height, width, height)
    camera.updateMatrixWorld()
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (resting && p.plan === 0) {
      camera.projectionMatrix.elements[8] += ((halton(resting, 2) - 0.5) * 2) / canvas.width
      camera.projectionMatrix.elements[9] += ((halton(resting, 3) - 0.5) * 2) / canvas.height
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    }
    earth.uniforms.uShake.value = resting * 0.618
    earth.uniforms.uSteps.value = resting ? 9 : 5

    // Earth
    const tilt = p.tilt * rad, swing = -p.swing * rad
    center.set(0, -Math.cos(tilt), -Math.sin(tilt)).applyAxisAngle(up, swing).multiplyScalar(EARTH_R + p.alt)
    geo.makeRotationX(-p.north * rad).multiply(step.makeRotationZ(-p.east * rad)).multiply(step.makeRotationY(p.turn * rad)).multiply(step.makeRotationX(-tilt)).multiply(step.makeRotationY(-swing))
    earth.uniforms.uGeo.value.setFromMatrix4(geo)
    earth.uniforms.uTime.value = time
    earth.uniforms.uCover.value = p.cloud
    earth.uniforms.uDay.value = p.day
    const sun = sphere(p.sunAz, p.sunEl, earth.uniforms.uSun.value)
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
    const front = station.modules[real].root, alone = p.plan > 0 && reality > 0.02 ? { parts: [front, ...batches.meshes], only: (on: boolean) => batches.sync(on ? front : null) } : null
    open.forEach((o, i) => station.hang(i, o))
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
      free.turn.setFromEuler(turned.set(0.02, 0.52, 0))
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
    // The visitor holds just off the port, and closes in when it is called.
    visitor.root.visible = p.dock < 0.99
    if (visitor.root.visible) {
      gap = damp(gap, contact ? 0 : 0.62 + p.dock * 7, contact ? 4.5 : 3, dt)
      visitor.root.position.copy(joint(210)).add(turned3.set(0, NODE + gap, 0))
    }
    swarm.update(p.swarm, Math.min(1, (p.view * camera.aspect) / 21), time, dt, camera, pointer.on ? pointer : null)
    letters.update(p.word, dt, camera, pointer.on ? pointer : null)

    // The sheet slides along with the ring, as if it were all one long drawing.
    draft.uniforms.uPaper.value.set(-p.spin * 9, 0)
    if (!draw) return
    draft.uniforms.uFade.value = p.light
    // On the move only the big parts throw shadows, and those may be one picture late. Once all is still, everything does.
    renderer.shadowMap.autoUpdate = resting ? resting === 1 : !!alone || ++frames % 2 === 0
    for (const b of batches.meshes) b.castShadow = b.userData.casts && (resting > 0 || !!alone || !b.userData.small)
    // On a project's own page nothing but its machine moves any more.
    const gear = settled && p.plan === 1 && p.clear === 1 ? gears.find((g) => g.root.visible) : null
    if (gear && gear === alive) for (const o of [gear.root, lamp]) o.updateMatrixWorld()
    else {
      scene.updateMatrixWorld()
      batches.sync()
    }
    alive = gear ?? null
    const act = gear ? { root: gear.root, parts: [gear.root, ...batches.meshes], only: (on: boolean) => batches.sync(on ? gear.root : null), room: around(gear.root.parent!) } : null
    draft.render(scene, camera, p.plan, [sky.stars, moon.mesh], station.notes, dist, alone, reality, resting, act)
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

  /** The part of the window a module and all that goes on above it take up, as shares: left, right, top and bottom. */
  function around(module: THREE.Object3D) {
    const all = [[-6.7, 6, 0], [6.7, 6, 0], [-6.7, -1.3, 2.6], [6.7, -1.3, 2.6]].map(([x, y, z]) => toScreen(module.localToWorld(at.set(x, y, z))))
    const x = all.map((p) => p.x / width), y = all.map((p) => p.y / height)
    return [Math.min(...x) - 0.015, Math.max(...x) + 0.015, Math.min(...y) - 0.015, Math.max(...y) + 0.015]
  }

  /** Screen position, in CSS pixels, of a point in the scene. */
  const screen = new THREE.Vector3()
  function toScreen(point: THREE.Vector3) {
    screen.copy(point).applyMatrix4(view)
    return { x: (screen.x * 0.5 + 0.5) * width, y: (0.5 - screen.y * 0.5) * height, behind: screen.z > 1 }
  }

  return {
    pose, renderer, scene, camera, station, satellite, gears, letters, materials, pointer, sky, draft, earth, center, geo,
    resize, update, hover, toScreen,
    set settled(on: boolean) {
      if (on === settled && onPaper === (pose.plan === 1)) return
      settled = on
      onPaper = pose.plan === 1
      resize()
      // What only the other kind of page needs would sit in memory for nothing.
      if (on) draft.free(pose.plan === 1)
    },
    set called(i: number) { called = i },
    set contact(on: boolean) { contact = on },
    ships, visitor,
    /** Has the shaders of everything built, for the lit look or the one on paper, without waiting for them. */
    prepare(paper: boolean) {
      scene.traverse((o) => void ((o as THREE.Mesh).material && o.layers.mask && draft.prepare(o, paper, scene, camera)))
    },
    /** The same a little at a time, down to the last question three.js has about each shader, so that no page has to wait for one. */
    prepareSlowly(paper: boolean) {
      const all: THREE.Object3D[] = [], asked = new Set<THREE.WebGLProgram>()
      scene.traverse((o) => void ((o as THREE.Mesh).material && o.layers.mask && all.push(o)))
      const step = () => {
        for (const o of all.splice(0, 4)) draft.prepare(o, paper, scene, camera)
        const left = renderer.info.programs!.filter((p) => !asked.has(p)), done = left.find((p) => (p as unknown as { isReady(): boolean }).isReady())
        if (done) {
          asked.add(done)
          done.getUniforms()
          done.getAttributes()
        }
        if (all.length || left.length) setTimeout(step, 25)
      }
      step()
    },
  }
}
export type World = ReturnType<typeof createWorld>
