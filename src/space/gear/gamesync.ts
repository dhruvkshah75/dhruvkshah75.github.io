import * as THREE from 'three'
import { seeded } from '../../random.ts'
import { RING_R } from '../station.ts'
import { Kit, bar, onRing, put, sweep } from '../kit.ts'
import { ease, glow, onHull, type BuildGear } from './gear.ts'

const deg = Math.PI / 180

/** Still being built: arms weld real frames in place, the planned rest is only a drawing in light. */
export const gamesync: BuildGear = (materials) => {
  const root = new THREE.Group()
  const random = seeded(31)
  const ring = (a: number, r: number, y: number, rx = 0, ry = 0, rz = 0) => onRing(RING_R, a * deg, r, y, rx, ry, rz)

  // What stands so far: a deck, four frames, a few plates
  const built = new Kit()
  built.add('hull', sweep(bar(11.35, 12.65, 0.56, 0.68, 0.03), -23 * deg, 23 * deg, 20, RING_R), 0.62)
  const frame = (a: number, tone: number) => {
    for (const [r, w] of [[11.45, 0.1], [12.55, 0.1]]) built.box('hull', [w, 2.1, w], ring(a, r, 1.7), tone)
    built.box('hull', [0.1, 0.1, 1.2], ring(a, 12, 2.72), tone)
    built.box('dark', [0.05, 0.05, 1.42], ring(a, 12, 1.7, 1.02), 1.8)
  }
  for (const a of [-20, -13.5, -7, -0.5]) frame(a, 0.86)
  for (const r of [11.45, 12.55]) for (const y of [1.7, 2.72]) built.add('hull', sweep(bar(r - 0.045, r + 0.045, y - 0.045, y + 0.045), -20 * deg, -0.5 * deg, 10, RING_R), 0.8)
  for (const [a0, a1, y0, y1] of [[-19.500, -14, 0.75, 1.62], [-19.500, -14, 1.78, 2.64], [-13, -7.500, 0.75, 1.62]]) built.add('hull', sweep(bar(12.5, 12.6, y0, y1, 0.02), a0 * deg, a1 * deg, 4, RING_R), 0.95)
  built.add('hull', sweep(bar(11.6, 12.4, 2.76, 2.84, 0.02), -19.500 * deg, -14 * deg, 4, RING_R), 0.95)
  // The health beacon: the one endpoint that answers today
  const mast = onHull(-23.300, 0.6)
  built.add('dark', new THREE.CylinderGeometry(0.05, 0.08, 2.9, 12), 1.6, put(mast.x, 2.05, mast.z))
  built.add('hull', new THREE.CylinderGeometry(0.16, 0.16, 0.1, 20), 0.9, put(mast.x, 3.5, mast.z))
  root.add(built.build(materials))
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.15, 24, 16), glow('#5dffb0', 1))
  lamp.position.set(mast.x, 3.66, mast.z)
  root.add(lamp)
  const pings = Array.from({ length: 3 }, () => {
    const p = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 96), glow('#7dffc4', 1, { transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }))
    p.position.copy(lamp.position)
    p.rotation.x = -Math.PI / 2 + 0.25
    root.add(p)
    return { mesh: p, t: 9 }
  })

  // The plan, in light: the frames to come, and four players around the server core
  const holo = new THREE.LineBasicMaterial({ color: 0x7fb8ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })
  const lines: THREE.Vector3[] = []
  const at = (a: number, r: number, y: number) => new THREE.Vector3(0, 0, 0).applyMatrix4(ring(a, r, y))
  const plan = [6, 12.500, 19]
  for (const a of plan) {
    const c = [at(a, 11.45, 0.7), at(a, 12.55, 0.7), at(a, 12.55, 2.72), at(a, 11.45, 2.72)]
    c.forEach((p, i) => lines.push(p, c[(i + 1) % 4]))
    lines.push(c[0], c[2])
  }
  const run = [-0.5, ...plan]
  for (let i = 0; i < run.length - 1; i++) for (const r of [11.45, 12.55]) for (const y of [0.7, 1.7, 2.72]) for (let k = 0; k < 6; k++) lines.push(at(run[i] + ((run[i + 1] - run[i]) * k) / 6, r, y), at(run[i] + ((run[i + 1] - run[i]) * (k + 1)) / 6, r, y))
  root.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lines), holo))

  const core = at(9, 12, 4.5)
  const server = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.5)), new THREE.LineBasicMaterial({ color: 0xbfe0ff, transparent: true, blending: THREE.AdditiveBlending }))
  server.position.copy(core)
  root.add(server)
  const dart = new THREE.EdgesGeometry(new THREE.ConeGeometry(0.17, 0.52, 4).rotateX(Math.PI / 2))
  const players = [0xffb57a, 0x8fd0ff, 0x9bf0c6, 0xf2a0c0].map((color, i) => {
    const ship = new THREE.LineSegments(dart, new THREE.LineBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending }))
    // Where the server last said this player was
    const ghost = new THREE.LineSegments(dart, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending }))
    const link = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending }))
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), glow(color, 1.5))
    link.frustumCulled = false
    root.add(ship, ghost, link, spark)
    return { ship, ghost, link, spark, phase: i * 1.7, tick: i * 0.3, seen: new THREE.Vector3(), aim: new THREE.Vector3() }
  })

  // Two arms: shoulder, elbow, wrist, solved from where the torch should be
  const arm = (x: number) => {
    const foot = onHull(x, 0.68, 0.45)
    const part = (len: number, w: number) => new Kit().box('hull', [w, len, w], put(0, len / 2, 0), 0.92).add('dark', new THREE.CylinderGeometry(w * 0.8, w * 0.8, w * 1.5, 16).rotateZ(Math.PI / 2), 1.3).build(materials)
    const base = new THREE.Group(), upper = part(1.45, 0.15), lower = part(1.35, 0.11), torch = new Kit().add('foil', new THREE.CylinderGeometry(0.03, 0.055, 0.34, 10), 1, put(0, 0.17, 0)).build(materials)
    base.position.copy(foot)
    lower.position.y = 1.45
    torch.position.y = 1.35
    lower.add(torch)
    upper.add(lower)
    base.add(upper, new Kit().add('dark', new THREE.CylinderGeometry(0.2, 0.26, 0.16, 24), 1.2).build(materials))
    root.add(base)
    return { base, upper, lower, torch, target: new THREE.Vector3(), now: new THREE.Vector3(foot.x, 2, foot.z + 0.8), wait: random() * 2, hot: 0 }
  }
  const seams = [at(-0.5, 12.6, 1.1), at(-0.5, 12.6, 1.7), at(-0.5, 12.6, 2.6), at(-7, 12.6, 1.7), at(-7, 12.6, 2.6), at(-7, 12.6, 1), at(-13.500, 12.6, 1.7), at(2, 12.6, 0.8)]
  const arms = [arm(-10.500), arm(3)].map((a) => ({ ...a, seams: seams.filter((s) => s.distanceTo(a.base.position) < 3) }))

  // Sparks
  const COUNT = 140
  const sparkAt = new Float32Array(COUNT * 3), sparkColor = new Float32Array(COUNT * 3)
  const sparks = Array.from({ length: COUNT }, () => ({ v: new THREE.Vector3(), life: 0 }))
  const sparkGeometry = new THREE.BufferGeometry()
  sparkGeometry.setAttribute('position', new THREE.BufferAttribute(sparkAt, 3))
  sparkGeometry.setAttribute('color', new THREE.BufferAttribute(sparkColor, 3))
  const shower = new THREE.Points(sparkGeometry, new THREE.PointsMaterial({ size: 0.055, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
  shower.frustumCulled = false
  root.add(shower)
  const flash = new THREE.PointLight(0xbfe0ff, 0, 5, 2)
  root.add(flash)
  let nextSpark = 0, nextPing = 1
  const tip = new THREE.Vector3(), d = new THREE.Vector3()

  const ping = () => {
    const p = pings.reduce((a, b) => (a.t > b.t ? a : b))
    p.t = 0
  }

  return {
    root,
    anchors: [lamp.position.clone().add(new THREE.Vector3(0.1, 0.1, 0)), core.clone().add(new THREE.Vector3(0, 0.55, 0))],
    act() {
      ping()
      setTimeout(ping, 160)
    },
    update(time, dt) {
      if ((nextPing -= dt) < 0) {
        ping()
        nextPing = 2.6
      }
      let beat = 0
      for (const p of pings) {
        p.t += dt
        const k = p.t / 1.9
        p.mesh.visible = k < 1
        p.mesh.scale.setScalar(0.2 + ease(k) * 2.6)
        p.mesh.material.opacity = (1 - k) * 0.7
        beat = Math.max(beat, 1 - p.t * 2.2)
      }
      lamp.material.color.setRGB(0.18 + beat * 0.7, 0.9 + beat * 1.5, 0.5 + beat * 1)

      holo.opacity = 0.34 + Math.sin(time * 2.1) * 0.05 + (Math.sin(time * 23) > 0.97 ? -0.15 : 0)
      server.rotation.set(time * 0.3, time * 0.5, 0)
      players.forEach((p, i) => {
        const a = time * 0.5 + p.phase, b = time * 0.31 + p.phase * 1.3
        p.ship.position.set(core.x + Math.cos(a) * 2.5, core.y + Math.sin(b * 2) * 0.75, core.z + Math.sin(a) * 1.5)
        p.aim.set(core.x + Math.cos(a + 0.1) * 2.5, core.y + Math.sin((b + 0.06) * 2) * 0.75, core.z + Math.sin(a + 0.1) * 1.5)
        p.ship.up.set(0, 1, 0)
        p.ship.lookAt(p.aim.applyMatrix4(root.matrixWorld))
        p.tick += dt / 1.1
        if (p.tick > 1) {
          p.tick = 0
          p.seen.copy(p.ship.position)
          p.ghost.quaternion.copy(p.ship.quaternion)
        }
        p.ghost.position.lerp(p.seen, 1 - Math.exp(-14 * dt))
        const line = p.link.geometry.attributes.position as THREE.BufferAttribute
        line.setXYZ(0, p.ship.position.x, p.ship.position.y, p.ship.position.z)
        line.setXYZ(1, core.x, core.y, core.z)
        line.needsUpdate = true
        p.spark.position.lerpVectors(p.ship.position, core, p.tick < 0.5 ? p.tick * 2 : 2 - p.tick * 2)
        p.spark.visible = i % 2 ? p.tick < 0.5 : true
      })

      flash.intensity = 0
      for (const a of arms) {
        a.wait -= dt
        if (a.wait < 0) {
          a.target.copy(a.seams[Math.floor(random() * a.seams.length)])
          a.wait = 2.2 + random() * 1.6
        }
        a.now.lerp(a.target, 1 - Math.exp(-2.6 * dt))
        d.copy(a.now).sub(a.base.position)
        const reach = Math.min(Math.hypot(d.x, d.y, d.z + 0.3), 2.75), l1 = 1.45, l2 = 1.62
        const flat = Math.hypot(d.x, d.z + 0.3)
        a.base.rotation.y = Math.atan2(d.x, d.z + 0.3)
        const lift = Math.atan2(flat, d.y)
        const shoulder = Math.acos(THREE.MathUtils.clamp((l1 * l1 + reach * reach - l2 * l2) / (2 * l1 * reach), -1, 1))
        const elbow = Math.acos(THREE.MathUtils.clamp((l1 * l1 + l2 * l2 - reach * reach) / (2 * l1 * l2), -1, 1))
        a.upper.rotation.x = lift - shoulder
        a.lower.rotation.x = Math.PI - elbow
        a.hot = a.now.distanceTo(a.target) < 0.12 && a.wait > 0.5 ? 1 : 0
        if (!a.hot) continue
        a.torch.updateWorldMatrix(true, false)
        tip.set(0, 0.36, 0).applyMatrix4(a.torch.matrixWorld)
        root.worldToLocal(tip)
        flash.position.copy(tip)
        flash.intensity = 0.5 + random() * 1.8
        for (let i = 0; i < 2; i++) {
          const k = nextSpark++ % COUNT
          sparks[k].life = 0.5 + random() * 0.7
          sparks[k].v.set(random() - 0.5, random() - 0.35, random() * 0.9).multiplyScalar(2.4)
          tip.toArray(sparkAt, k * 3)
        }
      }
      sparks.forEach((s, i) => {
        s.life -= dt
        const k = Math.max(s.life, 0)
        for (let j = 0; j < 3; j++) sparkAt[i * 3 + j] += s.v.getComponent(j) * dt
        sparkColor.set([k * 2.4, k * k * 1.7, k * k * k * 1.4], i * 3)
      })
      sparkGeometry.attributes.position.needsUpdate = true
      sparkGeometry.attributes.color.needsUpdate = true
    },
  }
}
