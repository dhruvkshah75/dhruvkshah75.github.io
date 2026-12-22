import * as THREE from 'three'
import { seeded } from '../../random.ts'
import { Kit, put } from '../kit.ts'
import { DIM, INK, LIGHT, MONO, PANEL, PASS, SANS, SCREEN, display, ease, glow, planned, prop, sparks, type BuildGear } from './gear.ts'

const COLORS = ['#e0605c', '#2f7fe0', '#12a06a', '#f0a02c']
/** Each player flies its own loop around the arena. */
const LOOPS = [{ rx: 3.3, rz: 1.55, x: 0, z: 0, v: 0.5, a: 0 }, { rx: 2.6, rz: 1.1, x: 0.5, z: 0.1, v: -0.62, a: 2 }, { rx: 3.5, rz: 1.75, x: 0, z: 0, v: -0.42, a: 4 }, { rx: 2.1, rz: 1.45, x: -0.7, z: -0.1, v: 0.7, a: 1 }]
const WALLS = [[0, 0, 1.5, 0.42], [-2.1, 0, 0.4, 0.4], [2.1, 0, 0.4, 0.4]]
/** The server speaks this often. */
const TICK = 0.1

/**
 * What is solid runs today: the server and its health check. The rest is still a hologram. On the second
 * point the plan becomes real: players send inputs, one server decides, every screen agrees.
 */
export const gamesync: BuildGear = (materials, color) => {
  const root = new THREE.Group()
  const random = seeded(31)
  const own = { ...materials, paint: materials.paint.clone() }
  own.paint.color.copy(color)
  const own2 = { ...own, led: glow(color, 0.5) }
  const accent = `#${color.getHexString()}`
  const BOARD = new THREE.Vector3(0, 1.75, 0.55), BW = 8.6, BD = 4.5

  // The server
  const tower = new THREE.Vector3(0, 0, -2.5), kit = new Kit()
  kit.box('metal', [2.5, 4.4, 0.9], put(tower.x, 2.3, tower.z), 1)
  kit.box('paint', [2.52, 0.12, 0.92], put(tower.x, 4.5, tower.z), 1)
  for (let i = 0; i < 5; i++) kit.box('metal', [2.2, 0.06, 0.04], put(tower.x, 0.6 + i * 0.36, tower.z + 0.46), 0.8)
  kit.box('wire', [0.05, 0.6, 0.05], put(tower.x + 0.95, 4.8, tower.z))
  root.add(kit.build(own))
  const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), glow(PASS, 1.8))
  beacon.position.set(tower.x + 0.95, 5.12, tower.z)
  root.add(beacon)
  let point = 0, clock = 0, beat = 9
  const score = [0, 0, 0, 0]
  const panel = display(2.2, 1.75, (c, w, h) => {
    c.fillStyle = SCREEN
    c.fillRect(0, 0, w, h)
    c.textBaseline = 'middle'
    if (point === 0) {
      c.fillStyle = '#eef2f8'
      c.font = `500 .22px ${MONO}`
      c.fillText('GET /health', 0.18, 0.4)
      c.globalAlpha = beat < 1.3 ? Math.min(1, beat * 5) : 1
      c.fillStyle = '#4fd8a0'
      c.font = `700 .5px ${MONO}`
      c.fillText('200', 0.17, 0.92)
      c.font = `700 .3px ${MONO}`
      c.fillText('OK', 1.25, 0.98)
      c.globalAlpha = 1
      c.fillStyle = DIM
      c.font = `500 .17px ${MONO}`
      c.fillText('game: planned', 0.18, h - 0.28)
    } else {
      c.font = `700 .24px ${SANS}`
      COLORS.forEach((ink, i) => {
        const y = 0.32 + i * 0.37
        c.fillStyle = ink
        c.fillRect(0.18, y - 0.1, 0.2, 0.2)
        c.fillStyle = '#eef2f8'
        c.fillText(`player ${i + 1}`, 0.52, y)
        c.textAlign = 'right'
        c.fillText(String(score[i]), w - 0.2, y)
        c.textAlign = 'left'
      })
    }
  }, 170)
  panel.mesh.position.set(tower.x, 3.42, tower.z + 0.47)
  root.add(panel.mesh)

  // What is planned: the arena and a screen for each player
  const seats = [-5.3, -2.95, 2.95, 5.3].map((x) => new THREE.Vector3(x, 3.75, -1.9)), SW = 2.05, SH = 1.3
  const dashes = planned([{ at: BOARD, size: [BW, 0.18, BD] }, ...WALLS.map(([x, z, w, d]) => ({ at: new THREE.Vector3(BOARD.x + x, BOARD.y + 0.3, BOARD.z + z), size: [w, 0.4, d] as [number, number, number] })), ...seats.map((at) => ({ at, size: [SW, SH, 0.12] as [number, number, number] }))])
  root.add(dashes)

  const game = prop(root), field = new Kit()
  field.box('dark', [BW, 0.16, BD], put(BOARD.x, BOARD.y, BOARD.z), 0.9)
  for (let i = 1; i < 12; i++) field.box('led', [0.014, 0.01, BD], put(BOARD.x - BW / 2 + (i * BW) / 12, BOARD.y + 0.085, BOARD.z))
  for (let i = 1; i < 6; i++) field.box('led', [BW, 0.01, 0.014], put(BOARD.x, BOARD.y + 0.085, BOARD.z - BD / 2 + (i * BD) / 6))
  for (const [x, z, w, d] of WALLS) field.box('paint', [w, 0.42, d], put(BOARD.x + x, BOARD.y + 0.29, BOARD.z + z), 1)
  for (const s of [-1, 1]) {
    field.box('metal', [BW + 0.2, 0.3, 0.1], put(BOARD.x, BOARD.y + 0.05, BOARD.z + (s * (BD + 0.1)) / 2), 1)
    field.box('metal', [0.1, 0.3, BD + 0.2], put(BOARD.x + (s * (BW + 0.1)) / 2, BOARD.y + 0.05, BOARD.z), 1)
  }
  seats.forEach((p) => {
    field.box('dark', [SW + 0.14, SH + 0.14, 0.12], put(p.x, p.y, p.z - 0.08), 0.7)
    field.box('wire', [0.05, p.y - SH / 2 - 1.2, 0.05], put(p.x, (p.y - SH / 2 + 1.2) / 2, p.z - 0.1))
  })
  game.group.add(field.build(own2))
  const ship = new THREE.ConeGeometry(0.2, 0.62, 4).rotateY(Math.PI / 4).scale(1, 1, 0.55).rotateX(Math.PI / 2)
  const ships = COLORS.map((ink) => {
    const mesh = new THREE.Mesh(ship, glow(ink, 1.35))
    game.group.add(mesh)
    return { mesh, at: new THREE.Vector3(), last: new THREE.Vector3(), out: 0, wait: 0.6 + random() * 1.5 }
  })
  const bullets = Array.from({ length: 10 }, () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.34), glow('#ffffff', 2.2))
    game.group.add(mesh)
    return { mesh, from: new THREE.Vector3(), to: new THREE.Vector3(), t: 2, by: 0, on: 0 }
  })
  const hits = sparks(80, 0.12)
  game.group.add(hits.points)
  /** The state as the server last sent it. Every screen draws this and nothing else. */
  const drawState = (c: CanvasRenderingContext2D, w: number, h: number, me: number) => {
    c.fillStyle = PANEL
    c.fillRect(0, 0, w, h)
    const k = w / BW, x = (v: number) => w / 2 + (v - BOARD.x) * k, y = (v: number) => h / 2 + (v - BOARD.z) * k * 1.12
    c.fillStyle = accent
    for (const [wx, wz, ww, wd] of WALLS) c.fillRect(x(BOARD.x + wx - ww / 2), y(BOARD.z + wz - wd / 2), ww * k, wd * k)
    ships.forEach((s, i) => {
      if (s.out > 0) return
      c.save()
      c.translate(x(s.at.x), y(s.at.z))
      c.rotate(Math.atan2(s.at.z - s.last.z, s.at.x - s.last.x))
      c.fillStyle = COLORS[i]
      c.beginPath()
      c.moveTo(0.13, 0)
      c.lineTo(-0.08, 0.075)
      c.lineTo(-0.08, -0.075)
      c.fill()
      c.restore()
    })
    c.fillStyle = INK
    for (const b of bullets) if (b.t < 1) c.fillRect(x(b.mesh.position.x) - 0.02, y(b.mesh.position.z) - 0.02, 0.04, 0.04)
    c.lineWidth = 0.09
    c.strokeStyle = COLORS[me]
    c.strokeRect(0, 0, w, h)
  }
  const screens = seats.map((p, i) => {
    const s = display(SW, SH, (c, w, h) => drawState(c, w, h, i), 110)
    s.mesh.position.set(p.x, p.y, p.z)
    game.group.add(s.mesh)
    return s
  })

  // Inputs on their way in, and the state on its way back to everyone
  const mail = Array.from({ length: 24 }, () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), new THREE.MeshBasicMaterial())
    root.add(mesh)
    return { mesh, from: new THREE.Vector3(), to: new THREE.Vector3(), t: 2 }
  })
  const send = (from: THREE.Vector3, to: THREE.Vector3, ink: string) => {
    const l = mail.find((x) => x.t >= 1)
    if (!l) return
    l.from.copy(from)
    l.to.copy(to)
    l.t = 0
    l.mesh.material.color.set(ink)
  }
  const door = new THREE.Vector3(tower.x, 4.6, tower.z + 0.3)
  let tick = 0, ticks = 0
  const spot = new THREE.Vector3()
  const v = new THREE.Vector3()
  const ping = () => {
    beat = 0
    send(new THREE.Vector3(-6.2, 4.4, -1), v.set(tower.x - 1.2, 3.6, tower.z + 0.6), LIGHT)
  }

  return {
    root,
    seconds: [6.5, 11],
    mark: (k) => (k ? spot.set(BOARD.x + BW / 2 - 0.2, BOARD.y + 0.2, BOARD.z - 0.4) : spot.set(tower.x + 1.1, 3.5, tower.z + 0.5)),
    play(k) {
      point = k
      clock = 0
      if (k === 0) ping()
      else score.fill(0)
    },
    update(time, dt) {
      const before = clock
      clock += dt
      if (point === 0 && Math.floor(before / 2.4) !== Math.floor(clock / 2.4)) ping()
      beat += dt
      beacon.scale.setScalar(1 + 0.9 * Math.max(0, 1 - Math.abs(beat - 1.05) * 4))
      game.update(point === 1, dt)
      dashes.visible = game.level < 0.6
      panel.show(point ? score.join() : `h${Math.min(Math.floor(beat * 12), 16)}`)

      if (point === 1) {
        ships.forEach((s, i) => {
          const l = LOOPS[i], a = l.a + time * l.v
          s.last.copy(s.at)
          s.at.set(BOARD.x + l.x + Math.cos(a) * l.rx, BOARD.y + 0.34, BOARD.z + l.z + Math.sin(a) * l.rz)
          s.out = Math.max(0, s.out - dt)
          s.mesh.position.copy(s.at)
          v.copy(s.at).sub(s.last)
          if (v.lengthSq() > 1e-8) s.mesh.rotation.set(0, Math.atan2(v.x, v.z), 0)
          s.mesh.scale.setScalar(s.out > 0 ? Math.max(0.001, ease(1 - s.out * 1.4)) : 1)
          if ((s.wait -= dt) < 0 && s.out === 0 && clock > 1.2) {
            s.wait = 1.3 + random() * 1.6
            // Fire at whoever is nearest, where they will be when the shot lands.
            const others = ships.map((o, k) => ({ o, k })).filter(({ o, k }) => k !== i && o.out === 0).sort((p, q) => p.o.at.distanceTo(s.at) - q.o.at.distanceTo(s.at))
            const b = bullets.find((x) => x.t >= 1)
            if (!b || !others[0]) return
            const { k } = others[0], t = LOOPS[k], ahead = t.a + (time + 0.5) * t.v
            b.from.copy(s.at)
            b.to.set(BOARD.x + t.x + Math.cos(ahead) * t.rx, s.at.y, BOARD.z + t.z + Math.sin(ahead) * t.rz)
            b.t = 0
            b.by = i
            b.on = k
          }
        })
        if ((tick += dt) > TICK) {
          tick %= TICK
          ticks++
          screens.forEach((s) => s.show(ticks))
          if (ticks % 6 === 0) seats.forEach((p, i) => send(p, door, COLORS[i]))
          if (ticks % 6 === 3) seats.forEach((p) => send(door, p, LIGHT))
        }
      }
      for (const b of bullets) {
        const flying = b.t < 1
        b.t += dt / 0.5
        b.mesh.visible = b.t < 1
        b.mesh.position.lerpVectors(b.from, b.to, Math.min(b.t, 1))
        b.mesh.lookAt(v.copy(b.to).applyMatrix4(root.matrixWorld))
        if (flying && b.t >= 1 && ships[b.on].out === 0) {
          ships[b.on].out = 1
          score[b.by]++
          hits.burst(b.to, 26, 1.5, COLORS[b.on])
        }
      }
      hits.update(dt)
      for (const l of mail) {
        l.t += dt / 0.55
        l.mesh.visible = l.t < 1
        l.mesh.position.lerpVectors(l.from, l.to, ease(l.t))
        l.mesh.position.y += Math.sin(Math.min(l.t, 1) * Math.PI) * 0.35
        l.mesh.rotation.y = l.t * 4
      }
    },
  }
}
