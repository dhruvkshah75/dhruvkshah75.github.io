import * as THREE from 'three'
import { seeded } from '../../random.ts'
import { pointer, swing, type Scene } from '../stage.ts'
import { ease, PAPER } from '../studio.ts'

const SLATS = 58
const GRID: [number, number, number] = [19, 15, 6]
const CELL = 0.62
const COLORS = ['#ec7a41', '#8e7cf0', '#3f7fe6', '#46c2cf', '#dd5a83', '#e9ebee']
const MAX = 900

/** Vertical blinds. Wherever the pointer goes they turn edge-on, and behind them the plumbing never stops growing. */
export function blinds(renderer: THREE.WebGLRenderer): Scene {
  const random = seeded(17)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#000')
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 60)
  const lamp = new THREE.DirectionalLight('#fff', 2.4)
  lamp.position.set(-3, 5, 8)
  scene.add(lamp, new THREE.HemisphereLight('#fff', '#334', 0.55))

  // ---- The blinds
  const slats = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 0.018),
    new THREE.ShaderMaterial({
      uniforms: { uPaper: { value: new THREE.Color(PAPER).convertLinearToSRGB() } },
      vertexShader: /* glsl */ `
        varying vec3 vN;
        varying float vU;
        void main() {
          vN = normalize(mat3(instanceMatrix) * normal);
          vU = position.x;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
        }`,
      // Closed, a slat is exactly the colour of the page. Turned, it catches less light.
      fragmentShader: /* glsl */ `
        uniform vec3 uPaper;
        varying vec3 vN;
        varying float vU;
        void main() {
          float flat_ = abs(vN.z);
          float shade = mix(.34, 1., smoothstep(.1, .992, flat_)) - step(vN.x, -.2) * .14 * (1. - flat_);
          float overlap = smoothstep(.5, .43, vU) * .035 * smoothstep(-.5, -.2, vU) + .965;
          gl_FragColor = vec4(uPaper * shade * mix(1., overlap, .8), 1.);
        }`,
    }),
    SLATS,
  )
  slats.frustumCulled = false
  scene.add(slats)
  const open = new Float32Array(SLATS)
  // The rail they hang from. The menu is printed on it.
  const rail = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      transparent: true,
      uniforms: { uPaper: { value: new THREE.Color(PAPER).convertLinearToSRGB() } },
      vertexShader: `varying float vY; void main() { vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      // Solid above, and a soft shadow on the slats just below its edge
      fragmentShader: `uniform vec3 uPaper; varying float vY; void main() { float on = step(.25, vY); gl_FragColor = vec4(uPaper * on, on > .5 ? 1. : .26 * pow(vY * 4., 2.2)); }`,
    }),
  )
  rail.position.z = 0.35
  // On a tall window the blinds end above the words, and the wall goes on below.
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: PAPER, toneMapped: false }))
  wall.position.z = 0.3
  scene.add(rail, wall)

  // ---- The plumbing
  const glossy = () => new THREE.MeshStandardMaterial({ roughness: 0.22, metalness: 0.05 })
  const tubes = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.15, 1, 18, 1, true).translate(0, 0.5, 0), glossy(), MAX)
  const joints = new THREE.InstancedMesh(new THREE.SphereGeometry(0.21, 20, 14), glossy(), MAX)
  tubes.frustumCulled = joints.frustumCulled = false
  const plumbing = new THREE.Group()
  plumbing.add(tubes, joints)
  plumbing.position.z = -6
  scene.add(plumbing)
  const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((d) => new THREE.Vector3(...d))
  type Pipe = { at: THREE.Vector3; dir: number; color: THREE.Color; t: number; slot: number; alive: boolean }
  let used = new Set<number>(), pipes: Pipe[] = [], tubeCount = 0, jointCount = 0, age = 0, colorAt = 0
  const id = (p: THREE.Vector3) => p.x + p.y * GRID[0] + p.z * GRID[0] * GRID[1]
  const inside = (p: THREE.Vector3) => p.x >= 0 && p.y >= 0 && p.z >= 0 && p.x < GRID[0] && p.y < GRID[1] && p.z < GRID[2]
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), size = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3()
  const place = (p: THREE.Vector3, out: THREE.Vector3) => out.set((p.x - (GRID[0] - 1) / 2) * CELL, (p.y - (GRID[1] - 1) / 2) * CELL, (p.z - GRID[2]) * CELL)

  const joint = (p: Pipe) => {
    if (jointCount >= MAX) return
    joints.setMatrixAt(jointCount, m.makeTranslation(place(p.at, pos)))
    joints.setColorAt(jointCount++, p.color)
    joints.instanceMatrix.needsUpdate = true
    joints.instanceColor!.needsUpdate = true
  }
  const turn = (p: Pipe) => {
    const options = [p.dir, p.dir, p.dir, ...[0, 1, 2, 3, 4, 5].sort(() => random() - 0.5)].filter((d) => inside(v.copy(p.at).add(DIRS[d])) && !used.has(id(v)))
    if (!options.length || tubeCount >= MAX) return (p.alive = false)
    const d = random() < 0.72 ? options[0] : options[Math.floor(random() * options.length)]
    if (d !== p.dir) joint(p)
    p.dir = d
    p.t = 0
    p.slot = tubeCount++
    used.add(id(v.copy(p.at).add(DIRS[d])))
    tubes.setColorAt(p.slot, p.color)
    tubes.instanceColor!.needsUpdate = true
    return true
  }
  const start = () => {
    for (let tries = 0; tries < 30; tries++) {
      v.set(Math.floor(random() * GRID[0]), Math.floor(random() * GRID[1]), Math.floor(random() * GRID[2]))
      if (used.has(id(v))) continue
      used.add(id(v))
      const p: Pipe = { at: v.clone(), dir: Math.floor(random() * 6), color: new THREE.Color(COLORS[colorAt++ % COLORS.length]), t: 0, slot: 0, alive: true }
      joint(p)
      turn(p)
      return pipes.push(p)
    }
  }
  const reset = () => {
    used = new Set()
    pipes = []
    tubeCount = jointCount = 0
    age = 0
    for (let i = 0; i < 6; i++) start()
  }
  // setColorAt creates the colour buffers, so touch them once before the first pipe.
  tubes.setColorAt(0, new THREE.Color())
  joints.setColorAt(0, new THREE.Color())
  reset()

  let aspect = 1
  let wander = 0.74

  return {
    tone: 'light',
    bar: 0.47,
    resize(w, h) {
      aspect = w / h
      camera.aspect = aspect
      camera.updateProjectionMatrix()
    },
    draw: () => renderer.render(scene, camera),
    update(time, dt) {
      const tall = aspect < 0.85
      // The words stay on closed blinds: left on a wide window, below on a tall one.
      const from = tall ? -0.1 : 0.53
      const px = pointer.x * 0.5 + 0.5
      const aim = pointer.on && px > from ? px : tall ? 0.5 + Math.sin(time * 0.5) * 0.32 : 0.74 + Math.sin(time * 0.45) * 0.1
      wander = THREE.MathUtils.damp(wander, aim, 5, dt)

      camera.position.set(pointer.ex * 0.4, pointer.ey * 0.25, 9)
      camera.lookAt(0, 0, 0)
      const halfH = Math.tan((15 * Math.PI) / 180) * 9 * 1.06, halfW = halfH * aspect * 1.04
      const n = tall ? 26 : SLATS, pitch = (halfW * 2) / n
      for (let i = 0; i < SLATS; i++) {
        const u = (i + 0.5) / n
        const reach = tall ? 0.2 : 0.125
        const want = i < n ? Math.exp(-(((u - wander) / reach) ** 4)) * ease((u - from) / 0.03) * ease(1 - swing.k * 1.6) : 0
        open[i] = THREE.MathUtils.damp(open[i], want, 9, dt)
        const a = 0.12 + open[i] * 1.42
        q.setFromAxisAngle(up, a)
        // On a phone the lower part of the wall is where the words are, so the slats end above it.
        const top = halfH, bottom = tall ? halfH * 0.34 : -halfH
        if (i < n) slats.setMatrixAt(i, m.compose(pos.set(-halfW + (i + 0.5) * pitch, (top + bottom) / 2, 0), q, size.set(pitch * 1.03, top - bottom, 1)))
        else slats.setMatrixAt(i, m.makeScale(0, 0, 0))
      }
      slats.instanceMatrix.needsUpdate = true
      const deep = halfH * (tall ? 0.245 : 0.31)
      rail.scale.set(halfW * 2.4, deep, 1)
      rail.position.y = halfH - deep / 2 + 0.02
      wall.visible = tall
      wall.scale.set(halfW * 2.4, halfH * 1.4, 1)
      wall.position.y = halfH * 0.34 - halfH * 0.7

      plumbing.position.x = tall ? 0 : halfW * 0.56
      plumbing.position.y = tall ? halfH * 0.75 : 0
      plumbing.rotation.y = pointer.ex * 0.12 - 0.1
      age += dt
      for (const p of [...pipes]) {
        if (!p.alive) continue
        p.t += dt * 9
        const full = Math.min(p.t, 1)
        q.setFromUnitVectors(up, DIRS[p.dir])
        tubes.setMatrixAt(p.slot, m.compose(place(p.at, pos), q, size.set(1, full * CELL, 1)))
        tubes.instanceMatrix.needsUpdate = true
        if (p.t >= 1) {
          p.at.add(DIRS[p.dir])
          if (!turn(p)) {
            joint(p)
            start()
          }
        }
      }
      tubes.count = tubeCount
      joints.count = jointCount
      // Full? Shrink away and lay it all again.
      const over = age > 16 || jointCount > MAX - 10 ? 1 : 0
      const s = plumbing.scale.x + ((over ? 0 : 1) - plumbing.scale.x) * (1 - Math.exp(-dt * 5))
      plumbing.scale.setScalar(Math.max(s, 0.001))
      if (over && s < 0.03) reset()
    },
  }
}
