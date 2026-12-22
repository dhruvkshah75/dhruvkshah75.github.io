import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js'
import { seeded } from '../../random.ts'
import type { OnPaper } from '../draft.ts'
import { Kit, put } from '../kit.ts'
import { BAD, FAIL, GOOD, INK, MONO, PANEL, SANS, SOFT, display, near, prop, span, sparks, type BuildGear } from './gear.ts'

/** The ground is a grid of cells, and so is the map the rover holds of it. */
const COLS = 18, ROWS = 8, CELL = 0.52
const PATH_ROW = 4
/** Where the rock may really be, and where the map still thinks it is. */
const REAL = [[10, 4], [8, 4], [11, 4]], OLD = [[10, 1], [6, 6], [13, 6]]
const FIXED = [[3, 1], [5, 6], [14, 2], [15, 6], [7, 0], [1, 5]]

/**
 * A rover drives by its stored map. The map says the way is clear; its sensor sees a rock. It notes the
 * conflict, corrects what it believes, and plans again. The second point opens up how it decided.
 */
export const groundtruth: BuildGear = (materials, color) => {
  const root = new THREE.Group()
  const random = seeded(77), tint = new THREE.Color()
  const noise = new SimplexNoise({ random })
  const own = { ...materials, paint: materials.paint.clone() }
  own.paint.color.copy(color)
  const accent = `#${color.getHexString()}`
  const GROUND = new THREE.Vector3(0, 1.45, -0.35), GW = COLS * CELL, GD = ROWS * CELL
  const cellX = (c: number) => GROUND.x + (c + 0.5 - COLS / 2) * CELL, cellZ = (r: number) => GROUND.z + (r + 0.5 - ROWS / 2) * CELL
  /** Height of the ground, gentle along the rover's way. */
  const height = (x: number, z: number) => {
    const u = x - GROUND.x, v = z - GROUND.z
    let h = noise.noise(u * 0.42, v * 0.5) * 0.2 + noise.noise(u * 1.1 + 9, v * 1.2) * 0.06
    for (const [cx, cz, r, d] of [[-2.6, -1.1, 0.75, 0.24], [3.3, 1.2, 0.6, 0.2], [0.9, -1.5, 0.45, 0.15]]) {
      const k = Math.hypot(u - cx, v - cz) / r
      if (k < 1.5) h += k < 1 ? (k * k - 0.55) * d : 0.45 * d * (1.5 - k) * 2
    }
    return Math.max(-0.085, h * (0.35 + 0.65 * Math.min(1, Math.abs(v) / 1.1)))
  }

  // The test ground: a tray of red soil, ripples and small craters
  const NX = 140, NZ = 64, soil = new THREE.PlaneGeometry(GW, GD, NX, NZ).rotateX(-Math.PI / 2).translate(GROUND.x, 0, GROUND.z), sp = soil.attributes.position
  const dirt = new Float32Array(sp.count * 3), tone = new THREE.Color()
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), z = sp.getZ(i), h = height(x, z), grit = noise.noise(x * 7, z * 7) * 0.5 + noise.noise(x * 19, z * 19) * 0.5
    sp.setY(i, GROUND.y + 0.2 + h + grit * 0.012)
    tone.set('#8f4f2e').lerp(tint.set('#c98b58'), THREE.MathUtils.clamp(0.42 + h * 1.6 + grit * 0.34, 0, 1)).toArray(dirt, i * 3)
  }
  soil.setAttribute('color', new THREE.BufferAttribute(dirt, 3))
  soil.computeVertexNormals()
  const ground = new THREE.Mesh(soil, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }))
  ground.material.userData.plan = { wash: 0.4 } satisfies OnPaper
  ground.receiveShadow = true
  root.add(ground)
  const basalt = new THREE.MeshStandardMaterial({ color: '#7c6457', roughness: 0.95, flatShading: true })
  basalt.userData.plan = { wash: 0.45 } satisfies OnPaper
  const pebbles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.045, 0), basalt, 170), place = new THREE.Matrix4()
  for (let i = 0; i < pebbles.count; i++) {
    const x = GROUND.x + (random() - 0.5) * GW * 0.97, z = GROUND.z + (random() - 0.5) * GD * 0.95, k = 0.4 + random() ** 3 * 1.7
    pebbles.setMatrixAt(i, place.makeScale(k, k * 0.7, k).setPosition(x, GROUND.y + 0.2 + height(x, z), z))
  }
  pebbles.castShadow = pebbles.receiveShadow = true
  root.add(pebbles)
  const tray = new Kit()
  tray.box('metal', [GW + 0.24, 0.22, GD + 0.24], put(GROUND.x, GROUND.y - 0.02, GROUND.z), 1)
  tray.box('paint', [GW + 0.26, 0.06, GD + 0.26], put(GROUND.x, GROUND.y - 0.1, GROUND.z), 1)
  for (const x of [-3.6, 3.6]) tray.box('metal', [0.3, 1, 0.5], put(x, 0.9, 0), 1)
  root.add(tray.build(own))
  const stone = (size: number) => {
    const g = new THREE.IcosahedronGeometry(size, 1), p = g.attributes.position, v = new THREE.Vector3()
    for (let i = 0; i < p.count; i++) p.setXYZ(i, ...v.fromBufferAttribute(p, i).multiplyScalar(0.82 + 0.36 * noise.noise3d(v.x * 3, v.y * 3, v.z * 3)).toArray())
    g.computeVertexNormals()
    const m = new THREE.Mesh(g, basalt)
    m.castShadow = m.receiveShadow = true
    return m
  }
  const sit = (o: THREE.Object3D, c: number, r: number) => o.position.set(cellX(c), GROUND.y + 0.32 + height(cellX(c), cellZ(r)), cellZ(r))
  for (const [c, r] of FIXED) {
    const s = stone(0.26 + random() * 0.08)
    sit(s, c, r)
    root.add(s)
  }
  const rock = stone(0.38)
  root.add(rock)
  const goal = new Kit().rod('wire', new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.95, 0), 0.022).box('paint', [0.44, 0.28, 0.03], put(0.22, 0.8, 0)).build(own)
  sit(goal, 16.500, PATH_ROW)
  goal.position.y -= 0.12
  root.add(goal)

  // The rover: six wheels, a mast with two eyes, a panel on its back
  const body = new Kit(), rover = new THREE.Group()
  body.add('hull', new RoundedBoxGeometry(0.78, 0.2, 0.46, 2, 0.05), 1, put(0, 0.32, 0))
  body.box('solar', [0.6, 0.03, 0.6], put(-0.08, 0.46, 0), 1)
  body.box('paint', [0.8, 0.05, 0.48], put(0, 0.26, 0), 1)
  body.rod('metal', new THREE.Vector3(0.26, 0.42, 0), new THREE.Vector3(0.26, 0.82, 0), 0.03)
  body.box('hull', [0.14, 0.13, 0.32], put(0.27, 0.88, 0), 1)
  for (const z of [-0.08, 0.08]) body.add('dark', new THREE.CylinderGeometry(0.04, 0.04, 0.05, 12).rotateZ(Math.PI / 2), 0.4, put(0.35, 0.88, z))
  const wheels = new Kit()
  for (const x of [-0.32, 0, 0.32]) for (const z of [-0.3, 0.3]) wheels.add('dark', new THREE.CylinderGeometry(0.13, 0.13, 0.1, 14).rotateX(Math.PI / 2), 0.5, put(x, 0.13, z))
  rover.add(body.build(own), wheels.build(own))
  rover.scale.setScalar(1.15)
  root.add(rover)
  // What the sensor sweeps
  const cone = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }))
  cone.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3))
  cone.geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3))
  cone.frustumCulled = false
  root.add(cone)
  const puff = sparks(60, 0.1)
  root.add(puff.points)

  // One run, decided in advance: along the row, stop, think, round the rock, on to the flag
  let run = 0, point = 0, clock = 0
  const real = () => REAL[run % REAL.length], old = () => OLD[run % OLD.length]
  const stop = () => real()[0] - 2.6
  const SEE = 2.6, KNOW = 3.7, GO = 5.1, END = 8.4
  const route = (from: number) => {
    const [c] = real(), pts: [number, number][] = [[from, PATH_ROW]]
    if (from < c) pts.push([c - 1.5, PATH_ROW - 1.6], [c, PATH_ROW - 2], [c + 1.5, PATH_ROW - 1.6])
    return [...pts, [c + 2.8, PATH_ROW], [16, PATH_ROW]] as [number, number][]
  }
  const where = (t: number): [number, number] => {
    if (t < SEE) return [1 + (stop() - 1) * span(t, 0, SEE), PATH_ROW]
    if (t < GO) return [stop(), PATH_ROW]
    const pts = route(stop()), curve = new THREE.CatmullRomCurve3(pts.map(([c, r]) => new THREE.Vector3(c, 0, r))), p = curve.getPoint(span(t, GO, END))
    return [p.x, p.z]
  }

  // What it believes
  const MW = 5.0, MH = 2.5, map = display(MW, MH, (c, w, h) => {
    const k = (w - 0.3) / COLS, x = (v: number) => 0.15 + (v + 0.5) * k, y = (v: number) => 0.16 + (v + 0.5) * k
    c.fillStyle = PANEL
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#d3deee'
    c.lineWidth = 0.008
    for (let i = 0; i <= COLS; i++) c.strokeRect(0.15 + i * k, 0.16, 0, ROWS * k)
    for (let i = 0; i <= ROWS; i++) c.strokeRect(0.15, 0.16 + i * k, COLS * k, 0)
    const cell = ([cx, cy]: number[], fill: string) => {
      c.fillStyle = fill
      c.fillRect(x(cx) - k * 0.44, y(cy) - k * 0.44, k * 0.88, k * 0.88)
    }
    for (const f of FIXED) cell(f, '#8b9cb8')
    const t = point === 1 ? END : clock, known = t > KNOW
    if (!known) cell(old(), '#8b9cb8')
    if (t > SEE + 0.3) cell(real(), known ? accent : Math.sin(clock * 9) > -0.2 ? BAD : PANEL)
    // The plan, before and after
    c.lineWidth = 0.055
    c.strokeStyle = t > KNOW + 0.5 ? GOOD : t > SEE + 0.3 ? BAD : '#2f7fe0'
    c.setLineDash([0.14, 0.08])
    c.beginPath()
    if (t > KNOW + 0.5) route(stop()).forEach(([cx, cy], i) => (i ? c.lineTo(x(cx), y(cy)) : c.moveTo(x(1), y(PATH_ROW)), c.lineTo(x(cx), y(cy))))
    else c.moveTo(x(1), y(PATH_ROW)), c.lineTo(x(16), y(PATH_ROW))
    c.stroke()
    c.setLineDash([])
    const [rc, rr] = where(t)
    c.fillStyle = INK
    c.beginPath()
    c.arc(x(rc), y(rr), k * 0.42, 0, 7)
    c.fill()
    c.font = `650 .2px ${SANS}`
    c.textBaseline = 'middle'
    c.fillStyle = known ? GOOD : t > SEE + 0.3 ? BAD : INK
    c.fillText(known ? 'belief revised, new route' : t > SEE + 0.3 ? 'map: clear.  sensor: rock.' : 'following the stored map', 0.16, h - 0.17)
  }, 150)
  const board = prop(root), boardKit = new Kit(), MAP = new THREE.Vector3(-2.75, 3.45, -2.9)
  boardKit.box('dark', [MW + 0.14, MH + 0.14, 0.1], put(MAP.x, MAP.y, MAP.z - 0.07), 1)
  map.mesh.position.copy(MAP)
  board.group.add(boardKit.build(own), map.mesh)

  // How it decided
  const GWID = 4.6, why = display(GWID, MH, (c, w, h) => {
    c.fillStyle = PANEL
    c.fillRect(0, 0, w, h)
    const t = clock, node = (s: string, x: number, y: number, at: number, fill: string, ink = '#ffffff') => {
      const k = span(t, at, at + 0.35)
      if (k === 0) return
      c.font = `650 .19px ${SANS}`
      const wide = c.measureText(s).width + 0.24
      c.globalAlpha = k
      c.fillStyle = fill
      c.beginPath()
      c.roundRect(x - wide / 2, y - 0.17, wide, 0.34, 0.06)
      c.fill()
      c.fillStyle = ink
      c.textAlign = 'center'
      c.fillText(s, x, y + 0.01)
      c.globalAlpha = 1
    }
    const link = (x0: number, y0: number, x1: number, y1: number, at: number) => {
      const k = span(t, at, at + 0.4)
      c.strokeStyle = INK
      c.lineWidth = 0.026
      c.beginPath()
      c.moveTo(x0, y0)
      c.lineTo(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k)
      if (k > 0) c.stroke()
    }
    c.textBaseline = 'middle'
    const L = 1.32
    link(0.68, 0.42, L, 1.02, 1.5)
    link(2.0, 0.42, L, 1.02, 1.7)
    link(L, 1.02, L, 1.56, 2.8)
    link(L, 1.56, L, 2.1, 3.8)
    node('map: clear', 0.68, 0.32, 0.6, '#7788a8')
    node('sensor: rock', 2.0, 0.32, 1.0, '#2f7fe0')
    node('conflict', L, 1.02, 2.1, BAD)
    node('belief: blocked', L, 1.56, 3.2, accent, INK)
    node('new route', L, 2.1, 4.2, GOOD)
    // The trace beside it
    c.textAlign = 'left'
    c.font = `500 .155px ${MONO}`
    ;['read map', 'scan ahead', 'compare', 'record revision', 'plan again'].forEach((s, i) => {
      const at = [0.6, 1.0, 2.1, 3.2, 4.2][i], k = span(t, at, at + 0.3)
      c.globalAlpha = k
      c.fillStyle = SOFT
      c.fillText(String(i + 1), 2.86, 0.4 + i * 0.42)
      c.fillStyle = INK
      c.fillText(s, 3.08, 0.4 + i * 0.42)
      c.globalAlpha = 1
    })
  }, 150)
  const reason = prop(root), reasonKit = new Kit(), WHY = new THREE.Vector3(2.75, 3.45, -2.9)
  reasonKit.box('dark', [GWID + 0.14, MH + 0.14, 0.1], put(WHY.x, WHY.y, WHY.z - 0.07), 1)
  why.mesh.position.copy(WHY)
  reason.group.add(reasonKit.build(own), why.mesh)

  const v = new THREE.Vector3(), spot = new THREE.Vector3(), LIFT = new THREE.Vector3(0.3, 0.25, 0.2)
  let heading = 0
  return {
    root,
    seconds: [9.5, 8],
    mark: (k) => (k ? spot.set(WHY.x + GWID / 2, WHY.y + 0.3, WHY.z) : spot.copy(rock.position).add(LIFT)),
    play(k) {
      point = k
      clock = 0
      if (k === 0) run++
    },
    update(time, dt) {
      const before = clock
      clock += dt
      const t = point === 1 ? END : clock
      board.update(true, dt)
      reason.update(point === 1, dt)
      map.show(point === 1 ? `done${run}` : `${run} ${Math.floor(Math.min(clock, END) * 20)}`)
      why.show(Math.floor(Math.min(clock, 5) * 24))

      // The world changed while nobody was looking.
      const drop = point === 0 ? span(clock, 0, 0.7) : 1
      sit(rock, real()[0], real()[1])
      rock.position.y += (1 - drop) * 2.2
      if (point === 0 && before < 0.6 && clock >= 0.6) puff.burst(rock.position, 26, 0.9, '#d9a066')
      puff.update(dt)

      const [c, r] = where(t), [c2, r2] = where(t + 0.05)
      const moving = Math.hypot(c2 - c, r2 - r) > 0.004
      if (moving) heading = near(heading, Math.atan2(-(r2 - r), c2 - c), 9, dt)
      else if (t < 0.1) heading = 0
      const x = cellX(c), z = cellZ(r)
      rover.position.set(x, GROUND.y + 0.2 + height(x, z), z)
      rover.rotation.set(0, heading, 0)
      rover.position.y += moving ? Math.abs(Math.sin(time * 14)) * 0.012 : 0

      // Look: a fan that stops at whatever it meets
      const looking = point === 0 && clock > 0.5 && clock < GO
      cone.visible = looking
      if (looking) {
        const reach = 2.35, wide = 0.34 + 0.12 * Math.sin(time * 5), from = v.set(x + Math.cos(heading) * 0.38, rover.position.y + 1, z - Math.sin(heading) * 0.38)
        const p = cone.geometry.attributes.position as THREE.BufferAttribute
        p.setXYZ(0, from.x, from.y, from.z)
        for (const [i, s] of [[1, 1], [2, -1]]) {
          const px = x + Math.cos(heading + s * wide) * reach, pz = z - Math.sin(heading + s * wide) * reach
          p.setXYZ(i, px, GROUND.y + 0.28 + height(px, pz), pz)
        }
        p.needsUpdate = true
        cone.material.color.set(clock > SEE + 0.2 && clock < KNOW ? FAIL : accent)
      }
    },
  }
}
