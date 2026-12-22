import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { seeded } from '../../random.ts'
import { Queue, type Worker } from '../../sim/queue.ts'
import { Kit, flatUV, put } from '../kit.ts'
import { SANS, display, ease, glow, onDeck, span, sparks, type BuildGear } from './gear.ts'

const AMBER = new THREE.Color(1.7, 0.95, 0.35), GREEN = new THREE.Color(0.35, 1.7, 0.95), RED = new THREE.Color(2.4, 0.28, 0.16), WHITE = new THREE.Color(1.1, 1.5, 1.9)
const MAX = 6

/**
 * A real queue at work. Python scripts arrive as containers on the cargo deck, and robots carry them
 * off and run them. More robots launch as the pile grows; if one dies, its container goes back in line.
 */
export const taskflow: BuildGear = (materials, color) => {
  const root = new THREE.Group()
  const random = seeded(8)
  const own = { ...materials, paint: materials.paint.clone() }
  own.paint.color.copy(color)

  // The cargo deck: the pile on it is the queue. Low guide rails keep it in place.
  const ROWS = 4, COLS = 3, STEP = new THREE.Vector2(1.16, 0.5)
  const berth = (i: number, out: THREE.Vector3) => {
    const col = COLS - 1 - (i % COLS), p = onDeck(-15.200 + col * 5.55, 0.5 + Math.floor(i / COLS) * STEP.y, 0.05)
    return out.copy(p)
  }
  const deck = new Kit()
  for (let c = 0; c < COLS; c++) {
    const p = onDeck(-15.200 + c * 5.55)
    deck.box('metal', [1.12, 0.24, 0.8], put(p.x, p.y + 0.13, p.z + 0.02), 0.9)
    for (const s of [-1, 1]) deck.box('paint', [0.05, 0.16, 0.8], put(p.x + s * 0.57, p.y + 0.3, p.z + 0.02), 1)
  }
  // Hatches the robots launch from
  const homes = Array.from({ length: MAX }, (_, i) => onDeck(1.5 + (i % 3) * 5.8, 0, i < 3 ? 0.14 : -0.14))
  for (const p of homes.slice(0, 3)) {
    deck.add('metal', new THREE.CylinderGeometry(0.44, 0.48, 0.08, 6), 0.9, put(p.x, p.y + 0.04, p.z - 0.14))
    deck.add('dark', new THREE.CylinderGeometry(0.34, 0.34, 0.1, 6), 0.8, put(p.x, p.y + 0.04, p.z - 0.14))
  }
  root.add(deck.build(own))
  /** Where each robot works: two loose rows above the bay. */
  const posts = Array.from({ length: MAX }, (_, i) => new THREE.Vector3(0.9 + (i % 3) * 1.9 + (i < 3 ? 0.4 : 0), i < 3 ? 3.45 : 2.05, i < 3 ? 0.1 : 0.7))

  // A robot: white shell, dark visor, a thruster on each side, two arms that hold a container
  const robot = new Kit()
  robot.add('hull', flatUV(new RoundedBoxGeometry(0.86, 0.56, 0.6, 3, 0.18)), 1, put(0, 0.12, 0))
  robot.add('dark', new RoundedBoxGeometry(0.68, 0.27, 0.1, 2, 0.05), 0.4, put(0, 0.15, 0.28))
  robot.box('paint', [0.88, 0.05, 0.62], put(0, -0.06, 0), 1)
  for (const s of [-1, 1]) {
    robot.add('foil', new THREE.CylinderGeometry(0.1, 0.12, 0.42, 16), 0.9, put(s * 0.53, 0.12, -0.02))
    robot.add('dark', new THREE.CylinderGeometry(0.075, 0.12, 0.12, 14, 1, true), 1.6, put(s * 0.53, -0.14, -0.02))
    robot.rod('metal', new THREE.Vector3(s * 0.42, -0.05, 0.05), new THREE.Vector3(s * 0.56, -0.36, 0.12), 0.035, 1, 8)
    robot.box('dark', [0.06, 0.2, 0.2], put(s * 0.55, -0.45, 0.12), 1.8)
  }
  const robotBody = robot.build(own)
  const eyes = new Kit().box('glow', [0.13, 0.075, 0.02], put(-0.15, 0.16, 0.335)).box('glow', [0.13, 0.075, 0.02], put(0.15, 0.16, 0.335))
  const eyeShape = (eyes.build({ glow: materials.glow }).children[0] as THREE.Mesh).geometry
  // The leader carries the flag.
  const flag = new Kit().rod('metal', new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.72, 0), 0.018).box('paint', [0.4, 0.25, 0.02], put(0.21, 0.58, 0), 1).build(own)
  root.add(flag)

  // A container
  const crate = new Kit()
  crate.add('paint', flatUV(new RoundedBoxGeometry(1.06, 0.46, 0.7, 2, 0.04)), 1)
  for (const s of [-1, 1]) crate.box('dark', [0.06, 0.48, 0.72], put(s * 0.47, 0, 0), 1.3)
  for (let i = -3; i <= 3; i++) crate.box('paint', [0.05, 0.4, 0.72], put(i * 0.115, 0, 0), 0.72)
  const crateBody = crate.build(own)
  const mark = display(0.36, 0.22, (c, w, h) => {
    c.fillStyle = '#10161d'
    c.font = `800 .2px ${SANS}`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('.py', w / 2, h * 0.5)
  }, 220, { transparent: true })
  mark.show('drawn')
  mark.mesh.position.z = 0.366
  crateBody.add(mark.mesh)

  const queue = new Queue(2, MAX, () => 2.6 + random() * 1.4)
  type Bot = { body: THREE.Group; eye: THREE.MeshBasicMaterial; bar: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; at: THREE.Vector3; drift: THREE.Vector3; spin: THREE.Vector3; gone: number; slot: number; down: boolean }
  const bots = new Map<number, Bot>()
  const crates = new Map<number, { body: THREE.Object3D; at: THREE.Vector3 }>()
  const flagAt = new THREE.Vector3(0, 3, 0)
  const fire = sparks()
  root.add(fire.points)
  const fillBar = new THREE.PlaneGeometry(0.6, 0.05).translate(0.3, 0, 0)

  function addBot(w: Worker) {
    const body = robotBody.clone(), eye = glow(WHITE)
    const bar = new THREE.Mesh(fillBar, glow(AMBER))
    bar.position.set(-0.3, 0.325, 0.303)
    body.add(new THREE.Mesh(eyeShape, eye), bar)
    root.add(body)
    const bot: Bot = { body, eye, bar, at: homes[w.slot].clone(), drift: new THREE.Vector3(), spin: new THREE.Vector3(), gone: 0, slot: w.slot, down: false }
    bots.set(w.id, bot)
    return bot
  }
  function addCrate(id: number) {
    const body = crateBody.clone()
    root.add(body)
    // Uploads come in from the left.
    const c = { body, at: new THREE.Vector3(-13 - random() * 4, 0.6 + random() * 2, 3 + random() * 2) }
    crates.set(id, c)
    return c
  }
  /** Shrinks something on its way out. It goes before it is so small that only the ink of its outline is left. */
  const shrink = (body: THREE.Object3D, size: number) => {
    body.scale.setScalar(size)
    body.visible = size > 0.12
  }
  const finished: { body: THREE.Object3D; at: THREE.Vector3; t: number }[] = []
  queue.onDone = (task) => {
    const c = crates.get(task.id)
    if (c) finished.push({ body: c.body, at: c.at, t: 0 })
    crates.delete(task.id)
  }
  queue.push(3)

  let point = 0, clock = 0, trickle = 0
  const spot = new THREE.Vector3(), want = new THREE.Vector3(), post = new THREE.Vector3(), hold = new THREE.Vector3(), pick = berth(0, new THREE.Vector3()).add(new THREE.Vector3(0.1, 0.46, 0.1))

  return {
    root,
    seconds: [8, 11, 9],
    // The leader's flag, or a robot at work
    mark: (k) => (k === 2 ? spot.copy(flagAt).add(hold.set(0.3, 0.6, 0)) : spot.copy([...bots.values()].find((b) => b.slot === k + 1 && !b.down)?.at ?? posts[k + 1]).add(hold.set(0.55, 0.3, 0.3))),
    play(k) {
      point = k
      clock = 0
      trickle = 0
      if (k === 1) queue.push(9)
      if (k === 2 && queue.waiting.length < 3) queue.push(4)
    },
    update(time, dt) {
      const before = clock
      clock += dt
      // One script at a time, a sudden pile of them, or enough to keep everyone busy
      if ((trickle -= dt) < 0) {
        if (queue.waiting.length < (point === 1 ? 0 : 3)) queue.push(1)
        trickle = point === 0 ? 1.7 : 1.1
      }
      if (point === 2 && before < 1.6 && clock >= 1.6) {
        const w = queue.crash(queue.workers.find((x) => x.leader && x.state !== 'down')), bot = w && bots.get(w.id)
        if (bot) {
          bot.down = true
          bot.drift.set(0.5 + random() * 0.5, 0.55, 1.2)
          bot.spin.set(1.1, 0.8, 2.2)
          fire.burst(bot.at, 70, 2.6)
        }
      }
      queue.step(dt)
      fire.update(dt)

      const seen = new Set<number>()
      let led = false
      for (const w of queue.workers) {
        seen.add(w.id)
        const bot = bots.get(w.id) ?? addBot(w)
        if (w.state === 'down') continue
        post.copy(posts[w.slot])
        const p = w.progress
        let speed = 5
        if (w.state === 'starting') want.lerpVectors(homes[w.slot], post, ease(p))
        else if (w.state === 'idle') want.copy(post).setY(post.y + Math.sin(time * 1.3 + w.slot) * 0.06)
        else {
          const c = crates.get(w.task!.id) ?? addCrate(w.task!.id)
          // Out to the pile for the next one, and back
          const k = span(p, 0, 0.18) - span(p, 0.22, 0.42)
          want.copy(post).lerp(pick, k)
          want.y += Math.sin(k * Math.PI) * 0.7 + Math.sin(time * 1.3 + w.slot) * 0.05
          speed = 8
          if (p > 0.18) c.at.lerp(hold.set(0, -0.46, 0.12).applyEuler(bot.body.rotation).add(bot.at), 1 - Math.exp(-18 * dt))
        }
        const running = w.state === 'working' ? Math.min(Math.max((p - 0.42) / 0.55, 0), 1) : 0
        bot.bar.scale.x = Math.max(running, 0.001)
        bot.bar.material.color.copy(running > 0.97 ? GREEN : AMBER)
        bot.at.lerp(want, 1 - Math.exp(-speed * dt))
        const lean = want.sub(bot.at)
        bot.body.rotation.set(THREE.MathUtils.clamp(lean.z * 0.4, -0.4, 0.4), Math.sin(time * 0.4 + w.slot) * 0.12, THREE.MathUtils.clamp(-lean.x * 0.3, -0.45, 0.45))
        bot.eye.color.copy(w.state !== 'working' ? WHITE : running > 0.97 ? GREEN : running > 0 ? AMBER : WHITE)
        bot.body.position.copy(bot.at)
        bot.body.scale.setScalar(w.state === 'starting' ? 0.3 + 0.7 * ease(p * 1.6) : 1)
        if (w.leader) {
          led = true
          flagAt.lerp(hold.set(0.24, 0.36, -0.08).applyEuler(bot.body.rotation).add(bot.at), 1 - Math.exp(-14 * dt))
          flag.rotation.copy(bot.body.rotation)
        }
      }
      flag.position.copy(flagAt)
      flag.scale.setScalar(Math.max(0.001, flag.scale.x + ((led ? 1 : 0) - flag.scale.x) * (1 - Math.exp(-7 * dt))))

      for (const [id, bot] of bots) {
        if (bot.down) {
          bot.at.addScaledVector(bot.drift, dt)
          bot.body.position.copy(bot.at)
          bot.body.rotation.x += bot.spin.x * dt
          bot.body.rotation.y += bot.spin.y * dt
          bot.body.rotation.z += bot.spin.z * dt
          bot.eye.color.copy(RED).multiplyScalar(Math.sin(time * 9) > 0 ? 1 : 0.25)
          bot.bar.scale.x = 0.001
          if (random() < dt * 9) fire.burst(bot.at, 3, 1.2)
        }
        if (seen.has(id)) continue
        // Off shift: back down the hatch. A dead one is lost to space.
        bot.gone += dt
        if (!bot.down) bot.body.position.lerpVectors(bot.at, homes[bot.slot], ease(bot.gone / 1.1))
        shrink(bot.body, 1 - ease((bot.gone - 0.5) / 0.7))
        if (bot.gone > 1.2) {
          root.remove(bot.body)
          bots.delete(id)
        }
      }
      queue.waiting.forEach((task, i) => {
        const c = crates.get(task.id) ?? addCrate(task.id)
        c.at.lerp(berth(Math.min(i, ROWS * COLS - 1), want), 1 - Math.exp(-3.2 * dt))
      })
      for (const [id, c] of crates) {
        c.body.position.copy(c.at)
        const far = Math.min(1, Math.max(0, -c.at.x - 4.5) / 5)
        c.body.rotation.set(Math.sin(time * 0.6 + id) * 0.5 * far, Math.sin(time * 0.5 + id * 2) * 0.6 * far, 0)
      }
      for (let i = finished.length - 1; i >= 0; i--) {
        // Done: straight up and away
        const f = finished[i]
        f.t += dt
        f.body.position.copy(f.at).add(want.set(0, f.t * f.t * 1.5, -f.t * 2.4))
        shrink(f.body, 1 - ease((f.t - 0.3) / 0.8))
        if (f.t > 1.1) {
          root.remove(f.body)
          finished.splice(i, 1)
        }
      }
    },
  }
}
