import * as THREE from 'three'
import { RING_R } from '../station.ts'
import { Kit, bar, pipe, put, sweep } from '../kit.ts'
import { ease, onHull, span, type BuildGear } from './gear.ts'

const TESTS = 6
/** How long each sample runs. The fifth fails on every other go, until it is fixed. */
const BURN = [0.55, 0.8, 0.6, 1.25, 1.0, 1.7]
const START = 1.5, GAP = 0.62
const LOOP = START + GAP * TESTS + 5.2

/** Six engines on a test stand, one for each sample: compile primes them, then each one is fired. */
export const cfast: BuildGear = (materials) => {
  const root = new THREE.Group()
  const spots = Array.from({ length: TESTS }, (_, i) => (i - (TESTS - 1) / 2) * 8.1)
  const deg = Math.PI / 180

  const stand = new Kit()
  stand.add('hull', sweep(bar(11.4, 12.6, 0.56, 0.74, 0.04), -24 * deg, 24 * deg, 20, RING_R), 0.75)
  stand.add('dark', sweep(pipe(12.72, 0.95, 0.06), -23 * deg, 23 * deg, 24, RING_R), 1.6)
  stand.add('foil', sweep(pipe(12.72, 1.12, 0.045), -23 * deg, 23 * deg, 24, RING_R), 0.9)
  for (const d of spots) {
    const p = onHull(d, 0.74), t = d * deg
    const s = Math.sin(t), c = Math.cos(t)
    const at = (x: number, y: number, z: number) => put(p.x + x * c + z * s, y, p.z - x * s + z * c, 0, t)
    stand.box('hull', [1.18, 0.5, 0.9], at(0, 0.98, -0.02), 0.9)
    stand.box('dark', [1.02, 0.36, 0.06], at(0, 0.98, 0.45), 0.5)
    for (const x of [-0.52, 0.52]) stand.box('hull', [0.09, 1.25, 0.12], at(x, 1.75, -0.28), 0.7)
    stand.box('hull', [1.14, 0.09, 0.12], at(0, 2.32, -0.28), 0.7)
    for (const y of [0.95, 1.12]) stand.box('dark', [0.07, 0.07, 0.4], at(0.4, y, 0.62), 1.4)
  }
  root.add(stand.build(materials))

  // One engine: pump, chamber, bell. It points up; +y is where the fire goes.
  const bell = [[0.13, 0], [0.12, 0.1], [0.17, 0.28], [0.26, 0.55], [0.34, 0.9], [0.385, 1.2]].map(([x, y]) => new THREE.Vector2(x, y))
  const engine = new Kit()
  engine.add('foil', new THREE.LatheGeometry([...bell, ...bell.map((v) => new THREE.Vector2(v.x - 0.02, v.y)).reverse()], 40), 0.8, put(0, 0.62, 0))
  for (const y of [0.4, 0.75, 1.1]) engine.add('dark', new THREE.TorusGeometry([0.215, 0.305, 0.37][[0.4, 0.75, 1.1].indexOf(y)] + 0.012, 0.014, 6, 40).rotateX(Math.PI / 2), 1.5, put(0, 0.62 + y, 0))
  engine.add('dark', new THREE.CylinderGeometry(0.16, 0.24, 0.3, 28), 1.4, put(0, 0.5, 0))
  engine.add('hull', new THREE.CylinderGeometry(0.27, 0.27, 0.26, 28), 0.85, put(0, 0.24, 0))
  engine.add('dark', new THREE.SphereGeometry(0.15, 20, 14), 1.4, put(-0.34, 0.32, 0.05))
  engine.add('foil', new THREE.TorusGeometry(0.2, 0.035, 8, 20, Math.PI), 0.8, put(-0.17, 0.42, 0.05))
  engine.add('hull', new THREE.CylinderGeometry(0.09, 0.09, 0.42, 16), 0.9, put(0.34, 0.3, 0.05))

  const plumeGeometry = new THREE.CylinderGeometry(0.5, 0.34, 1, 28, 24, true).translate(0, 0.5, 0)
  const lampGeometry = new THREE.CircleGeometry(0.1, 28)
  const gauge = new THREE.PlaneGeometry(1, 0.055).translate(0.5, 0, 0)
  const engines = spots.map((d, i) => {
    const p = onHull(d, 0.74), t = d * deg
    const g = new THREE.Group()
    g.position.set(p.x, 1.2, p.z)
    g.rotation.y = t
    const body = engine.build(materials)
    const fire = new THREE.Mesh(
      plumeGeometry,
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { uT: { value: 0 }, uP: { value: 0 }, uBad: { value: 0 } },
        vertexShader: `uniform float uT, uP; varying vec2 vUv; varying float vRim;
          void main() {
            vUv = uv;
            vec3 p = position;
            float y = p.y;
            p.xz *= (1. - .62 * y * y + .07 * sin(y * 30. - uT * 14.) * (1. - y)) * (.72 + .28 * uP);
            p.xz += vec2(sin(y * 9. - uT * 21.), cos(y * 11. - uT * 17.)) * .014 * y;
            vec4 mv = modelViewMatrix * vec4(p, 1.);
            vRim = abs(dot(normalize(normalMatrix * vec3(normal.x, 0., normal.z)), normalize(-mv.xyz)));
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `uniform float uT, uP, uBad; varying vec2 vUv; varying float vRim;
          void main() {
            float y = vUv.y;
            float diamonds = .55 + .45 * pow(.5 + .5 * cos(y * 46.), 3.) * (1. - y);
            float fade = pow(1. - y, 1.7) * smoothstep(0., .04, y);
            vec3 hot = mix(vec3(.55, .82, 1.5), vec3(1.5, .62, .22), smoothstep(.0, .75, y));
            hot = mix(hot, vec3(1.5, .25, .08), uBad);
            float flick = .88 + .12 * sin(uT * 71. + y * 30.);
            gl_FragColor = vec4(hot * fade * diamonds * flick * vRim * vRim * 1.9 * uP, 1.);
          }`,
      }),
    )
    fire.position.y = 1.78
    g.add(body, fire)
    root.add(g)

    const lamp = new THREE.Mesh(lampGeometry, new THREE.MeshBasicMaterial())
    const front = new THREE.Vector3(Math.sin(t), 0, Math.cos(t)), right = new THREE.Vector3(Math.cos(t), 0, -Math.sin(t))
    const face = (x: number, y: number) => new THREE.Vector3(p.x, y, p.z).addScaledVector(right, x).addScaledVector(front, 0.488)
    lamp.position.copy(face(-0.36, 0.98))
    lamp.rotation.y = t
    const bars = [1.05, 0.91].map((y, k) => {
      const track = new THREE.Mesh(gauge, new THREE.MeshBasicMaterial({ color: 0x1a222c }))
      const fill = new THREE.Mesh(gauge, new THREE.MeshBasicMaterial({ color: k ? 0x8aa7c4 : 0xe9eef4 }))
      for (const [m, lift] of [[track, 0], [fill, 0.004]] as const) {
        m.position.copy(face(-0.18, y)).addScaledVector(front, lift)
        m.rotation.y = t
        m.scale.x = 0.62
        root.add(m)
      }
      return fill
    })
    root.add(lamp)
    return { g, fire, lamp, bars, seed: i * 3.1 }
  })
  const light = new THREE.PointLight(0xffb070, 0, 9, 1.6)
  root.add(light)

  // The compile step: light running along the feed line
  const charge = new THREE.Mesh(
    sweep(pipe(12.72, 0.95, 0.068), -23 * deg, 23 * deg, 30, RING_R),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uAt: { value: 0 } },
      vertexShader: `varying float vX; void main() { vX = position.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform float uAt; varying float vX; void main() { float d = uAt * 12. - 6. - vX; gl_FragColor = vec4(vec3(.7, 1.25, 1.9) * smoothstep(0., .15, d) * exp(-d * .55), 1.); }`,
    }),
  )
  root.add(charge)

  let clock = 0, run = 0
  const IDLE = new THREE.Color(0.10, 0.12, 0.15), RUNNING = new THREE.Color(1.5, 0.9, 0.3), PASS = new THREE.Color(0.25, 1.5, 0.75), FAIL = new THREE.Color(1.9, 0.2, 0.12)
  return {
    root,
    anchors: [onHull(spots[1], 1.4, 0.72), new THREE.Vector3(engines[4].g.position.x, 3.2, engines[4].g.position.z)],
    act() {
      clock = 0
      run++
    },
    update(time, dt) {
      clock += dt
      if (clock > LOOP) {
        clock = 0
        run++
      }
      const reset = 1 - span(clock, LOOP - 0.7, LOOP - 0.1)
      charge.material.uniforms.uAt.value = clock / 1.25
      light.intensity = 0
      engines.forEach((e, i) => {
        const t = clock - START - i * GAP, end = BURN[i]
        const bad = i === 4 && run % 2 === 0
        const on = span(t, 0, 0.12) * (1 - span(t, end, end + 0.22))
        const sputter = bad ? (Math.sin(time * 47) * Math.sin(time * 29) > -0.1 ? 1 : 0.15) : 1
        const u = e.fire.material.uniforms
        u.uT.value = time + e.seed
        u.uP.value = on * sputter
        u.uBad.value = bad ? 1 : 0
        e.fire.visible = on > 0.01
        e.fire.scale.set(1, 3 + BURN[i] * 0.9 + Math.sin(time * 33 + i) * 0.12, 1)
        e.g.position.y = 1.2 - on * 0.035 + (on > 0.1 ? Math.sin(time * 90 + i) * 0.006 : 0)
        if (on > light.intensity / 6) {
          light.intensity = on * 6
          light.position.copy(e.g.position).setY(3.6)
        }
        const done = t > end + 0.1
        e.lamp.material.color.copy(IDLE)
        if (t > 0 && reset > 0.01) e.lamp.material.color.copy(done ? (bad ? FAIL : PASS) : RUNNING)
        const k = ease(Math.min(Math.max(t / end, 0), 1)) * reset
        e.bars[0].scale.x = Math.max(0.001, 0.62 * k * (0.25 + (BURN[i] / 1.7) * 0.75))
        e.bars[1].scale.x = Math.max(0.001, 0.62 * k * (0.4 + ((i * 37) % 50) / 100))
      })
    },
  }
}
