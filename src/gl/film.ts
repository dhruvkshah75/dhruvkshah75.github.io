// The opening scene. Everything in it is placed by time, so it can be paused, sought,
// skipped or replayed. When it ends, the live cluster takes over from the same picture.
import * as THREE from 'three'
import type { Beacons, Smoke, Sparks } from './effects.ts'
import { ROW, type Ceiling, type Hall } from './racks.ts'
import { clamp01, lerp, light, smooth } from './surface.ts'
import type { Watchdog } from './watchdog.ts'

const CUT = { fault: 3, blow: 4.35, dark: 4.95, wake: 6.05, run: 6.85, charge: 8.45, fix: 9.35, press: 10.45, surge: 11, end: 13.6 }

const LINES: [from: number, to: number, text: string][] = [
  [0.5, 2.8, '3:07 am. Everything is running.'],
  [3.25, 4.85, 'Then a server dies.'],
  [6.15, 8.3, 'The watchdog hears it first.'],
  [9.75, 11.3, 'It turns it off and on again.'],
  [11.8, 13.4, 'Nobody had to wake up.'],
]

export interface Pose {
  pos: THREE.Vector3
  look: THREE.Vector3
  fov: number
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
/** Repeatable random per rack. */
const luck = (i: number) => Math.abs(Math.sin(i * 91.7) * 4375.5) % 1
/** A short second flash. */
const bump = (t: number) => (t < 0 ? 0 : Math.exp(-t * 22))

export class Film {
  time = 0
  playing = false
  /** Full-frame flash, read by the final pass. */
  white = 0
  /** 1 while it looks like film (grain, dark corners), easing to 0 at the end. */
  look = 0
  /** The dog has done its part and may take itself to its post. */
  free = false
  onLine: (text: string | null) => void = () => {}
  onEnd: () => void = () => {}

  /** The rack that fails. */
  hit = ROW / 2 + 2
  racks = 12
  /** Width over height of the picture: a tall one gets a wider lens. */
  aspect = 1.6
  private line = -1
  private readonly fired = new Set<string>()

  private readonly hall: Hall
  private readonly ceiling: Ceiling
  private readonly dog: Watchdog
  private readonly sparks: Sparks
  private readonly smoke: Smoke
  private readonly beacons: Beacons

  constructor(set: { hall: Hall; ceiling: Ceiling; dog: Watchdog; sparks: Sparks; smoke: Smoke; beacons: Beacons }) {
    this.hall = set.hall
    this.ceiling = set.ceiling
    this.dog = set.dog
    this.sparks = set.sparks
    this.smoke = set.smoke
    this.beacons = set.beacons
  }

  /** How many racks will be on screen at the end; the one that fails is among them. */
  cast(racks: number) {
    this.racks = racks
    this.hit = ROW / 2 + Math.min(2, racks / 2 - 1)
  }

  start() {
    this.time = 0
    this.playing = true
    this.free = false
    this.line = -1
    this.fired.clear()
  }

  skip() {
    if (this.playing) this.time = CUT.end
  }

  private once(name: string, at: number, act: () => void) {
    if (this.time < at || this.fired.has(name)) return
    this.fired.add(name)
    // seeking past something should not set it off late
    if (this.time < at + 0.4) act()
  }

  frame(dt: number, camera: Pose, home: Pose) {
    this.time += dt
    const T = this.time
    const { hall, dog, sparks } = this
    const { floor, height, aisle } = hall
    const x = hall.xOf(this.hit)
    const mid = aisle / 2
    const m = hall.rack / 0.6 // one metre
    const wound = floor + height * 0.56

    const spoken = LINES.findIndex(([from, to]) => T >= from && T < to)
    if (spoken !== this.line) {
      this.line = spoken
      this.onLine(spoken < 0 ? null : LINES[spoken][2])
    }

    // ---- light ----
    const since = T - CUT.blow
    const strike = since < 0 ? 0 : Math.exp(-since * 8) + 0.6 * bump(since - 0.2) + 0.45 * bump(since - 0.42) + 0.3 * bump(since - 5.3)
    light.uFlash.value.set(x, wound, 0.35 * m, strike * 15)
    this.white = since < 0 ? 0 : Math.exp(-since * 15) * 0.8
    const back = smooth(CUT.surge, CUT.surge + 1.3, T)
    light.uAmbient.value = T < CUT.dark ? 1 : Math.max(back, lerp(1, 0.1, smooth(0, 1, T - CUT.dark)))
    light.uFogStart.value = lerp(3, home.pos.z * 0.95, smooth(CUT.surge, CUT.end, T))
    light.uWall.value.w = back
    this.beacons.set(smooth(CUT.wake - 0.1, CUT.wake + 0.25, T) * (1 - smooth(CUT.surge, CUT.surge + 0.7, T)))
    this.look = 1 - smooth(CUT.end - 1, CUT.end, T)
    // strips die outwards from the fault, the last one right over the dog
    this.ceiling.set((i) => {
      const dies = CUT.dark + 0.12 + Math.abs(this.ceiling.xOf(i) - x) * 0.075
      if (T < dies) return T > CUT.blow && T < CUT.blow + 0.3 && Math.sin(T * 90 + i) > 0.2 ? 0.35 : 1
      if (T < dies + 0.16) return Math.sin(T * 150 + i) > 0 ? 1.3 : 0.05
      return back * 0.55
    })

    // ---- racks ----
    const u = hall.uniforms
    u.uBokeh.value = 0
    u.uSmear.value = T >= CUT.run && T < CUT.charge ? 0.4 : 0
    for (let i = 0; i < ROW * 2; i++) {
      const near = i >= ROW
      const dist = Math.abs((near ? ROW * 2 - 1 - i : i) - this.hit) + (near ? 0.8 : 0)
      const dies = CUT.dark + 0.05 + dist * 0.085 + luck(i) * 0.08
      let power = 1
      let alarm = 0
      let boot = 1
      let name = 0
      if (i === this.hit) {
        if (T > CUT.fault + 0.35 && T < CUT.blow) power = Math.sin(T * 47) * Math.sin(T * 29) > 0 ? 1 : 0.12
        if (T >= CUT.blow) power = 0
        alarm = T >= CUT.blow && T < CUT.press ? 1 : 0
      } else if (T > dies) {
        power = T < dies + 0.16 ? (Math.sin(T * 130 + i) > 0 ? 1 : 0.15) : 0
        alarm = T > CUT.wake ? 0.75 : 0
      }
      const wakes = i === this.hit ? CUT.press + 0.12 : CUT.surge + Math.abs(i - this.hit) * 0.075
      if (T >= wakes) {
        boot = clamp01((T - wakes) / 0.62)
        power = 1
        alarm = 0
        name = near ? 0 : smooth(0.7, 1, boot)
      }
      hall.set(i, power, alarm, boot, name, i === this.hit && (T < CUT.blow || T > CUT.surge) ? 1 : 0, 0)
    }
    hall.upload()

    // ---- sparks and smoke ----
    this.once('tick', CUT.fault + 0.8, () => sparks.burst(x + 0.1, wound, 0.15, 16, 2.4))
    this.once('blow', CUT.blow, () => sparks.burst(x, wound, 0.2, 170, 6.8))
    this.once('again', CUT.blow + 0.2, () => sparks.burst(x, wound, 0.2, 70, 4.2))
    for (const [k, at] of [CUT.run + 0.25, CUT.run + 0.7, CUT.run + 1.05, CUT.run + 1.4].entries())
      this.once(`rain${k}`, at, () => sparks.burst(dog.x + 1.6 * m, floor + height * 1.1, 0.5 + k * 0.4, 34, 2.6))
    this.once('spit', CUT.fix + 0.3, () => sparks.burst(x, wound, 0.2, 26, 2.6))
    if (T > CUT.fault + 0.5 && T < CUT.press) this.smoke.rise(x, wound, 0.15, T < CUT.blow ? 5 : 11, dt)

    // ---- the shots ----
    // Distances are for a full-size window, where a metre is two units; k fits them to this one.
    const k = m / 2
    const place = (v: THREE.Vector3, dx: number, y: number, z: number): THREE.Vector3 => v.set(x + dx * k, y, z)
    hall.facing = this.ceiling.visible = T < CUT.fault || (T >= CUT.dark && T < CUT.run) || (T >= CUT.charge && T < CUT.fix)
    this.ceiling.visible = T < CUT.surge
    this.free = T >= CUT.surge
    dog.scale = m
    dog.bow = 0
    if (!this.free) {
      dog.sit = 0
      dog.joy = 0
    }

    if (T < CUT.fault) {
      // patrol: it walks out of the vanishing point towards us
      const cam = -14.2 - T * 0.12
      place(camera.pos, cam, floor + 0.62 * m, mid - 0.42 * k)
      place(camera.look, cam + 6, floor + 0.74 * m, mid + 0.1 * k)
      camera.fov = 36
      dog.speed = 0.95
      dog.x = x + (cam + 8.6 - T * dog.speed * 2) * k
      dog.z = mid + 0.12 * k
      dog.yaw = Math.PI
      dog.eyes = 0.85
      dog.beams = 0.22
      place(dog.gaze, cam - 2, floor + (0.3 + 0.25 * Math.sin(T * 0.9)) * m, mid + 3.4 * k * Math.sin(T * 1.15 + 0.4))
    } else if (T < CUT.dark) {
      // the fault, close
      const p = (T - CUT.fault) / (CUT.dark - CUT.fault)
      const shake = since > 0 ? Math.exp(-since * 5) * 0.07 * k : 0
      place(camera.pos, -1.05 + 0.3 * p, wound + 0.42 * k, (2.5 - 0.35 * p) * k + shake * Math.sin(T * 90))
      place(camera.look, 0, wound - 0.05 * k + shake * Math.sin(T * 71), 0)
      camera.fov = 38
      dog.x = 1e3
    } else if (T < CUT.run) {
      // the blackout comes up the aisle behind it
      const at = -11.4
      place(camera.pos, at - 3.1 + (T - CUT.dark) * 0.16, floor + 0.46 * m, mid - 0.72 * k)
      place(camera.look, at + 1.1, floor + 0.62 * m, mid + 0.02 * k)
      camera.fov = 40
      dog.x = x + at * k
      dog.z = mid + 0.05 * k
      dog.speed = 0
      const woke = smooth(CUT.wake, CUT.wake + 0.3, T)
      const spin = easeInOut(clamp01((T - CUT.wake - 0.42) / 0.42))
      dog.yaw = Math.PI - spin * Math.PI
      dog.eyes = lerp(0.5, 1.7, woke)
      dog.beams = lerp(0.06, 1, woke)
      if (T < CUT.wake) place(dog.gaze, at - 6, floor + 0.5 * m, mid)
      else dog.gaze.set(x, wound, 0.4 * k)
      if (spin > 0.7) dog.bow = -0.1
    } else if (T < CUT.charge) {
      // flat out, the camera keeping up alongside
      const p = T - CUT.run
      const at = -15.6 + 7.9 * p + 0.5 * p * p
      dog.speed = lerp(3, 4.7, smooth(0, 0.4, p))
      dog.yaw = 0
      dog.x = x + at * k
      dog.z = 1.15 * k
      dog.eyes = 1.7
      dog.beams = 1
      place(dog.gaze, at + 9, floor + 0.55 * m, 0.8 * k)
      const jolt = 0.02 * k * Math.sin(T * 38)
      place(camera.pos, at + 0.9 - 0.7 * p, floor + 0.4 * m + jolt, (4.5 - 0.3 * p) * k)
      place(camera.look, at + 0.55, floor + 0.5 * m + jolt, 0.9 * k)
      camera.fov = 38
    } else if (T < CUT.fix) {
      // straight at us
      const p = (T - CUT.charge) / (CUT.fix - CUT.charge)
      const at = -11.2 + 9.2 * p
      place(camera.pos, -2.4, floor + 0.26 * m + 0.02 * k * Math.sin(T * 41) * p, mid + 0.46 * k)
      place(camera.look, -7, floor + 0.44 * m, mid + 0.02 * k)
      camera.fov = 42
      dog.speed = 4.7
      dog.yaw = 0
      dog.x = x + at * k
      dog.z = mid - 0.12 * k
      dog.eyes = 1.8
      dog.beams = 1
      place(dog.gaze, at + 8, floor + 0.45 * m, mid + 0.3 * k)
    } else if (T < CUT.surge) {
      // it slides to a stop, looks the server over, and presses the button
      const p = T - CUT.fix
      const slide = 1 - (1 - clamp01(p / 0.62)) ** 3
      const press = smooth(CUT.press - 0.32, CUT.press, T) * (1 - smooth(CUT.press + 0.12, CUT.press + 0.4, T))
      dog.x = x + lerp(-3.2, 0.02, slide) * k
      dog.z = (lerp(1.7, 1.42, slide) - press * 0.2) * k
      dog.speed = lerp(3.4, 0, clamp01(p / 0.5))
      dog.yaw = easeInOut(clamp01((p - 0.12) / 0.5)) * (Math.PI / 2)
      dog.bow = 0.16 * smooth(0.5, 0.8, p) - press * 0.05
      dog.eyes = 1.6
      dog.beams = 0.9
      dog.gaze.set(x, lerp(wound + 0.5 * k, floor + 0.62 * m, smooth(CUT.press - 0.4, CUT.press - 0.1, T)), 0)
      place(camera.pos, -2.5 + 0.18 * p, floor + 0.98 * m, (4.2 - 0.2 * p) * k)
      place(camera.look, -0.2, floor + 0.68 * m, 0.5 * k)
      camera.fov = 38
    } else {
      // the power comes back, and we see what it was keeping up
      const p = easeInOut(clamp01((T - CUT.surge) / (CUT.end - CUT.surge - 0.15)))
      place(camera.pos, -2.2, floor + 0.98 * m, 3.9 * k).lerp(home.pos, p)
      place(camera.look, -0.2, floor + 0.68 * m, 0.5 * k).lerp(home.look, p)
      camera.fov = lerp(38, home.fov, p)
    }

    // on an upright phone the same shots need a wider lens to hold the dog
    const widen = 1 + Math.max(0, 1 - this.aspect) * 0.62
    camera.fov = lerp(camera.fov * widen, home.fov, smooth(CUT.surge, CUT.end - 0.3, T))
    dog.haze = lerp(1, 0.4, smooth(CUT.surge, CUT.end, T))

    if (T >= CUT.end) {
      this.playing = false
      this.look = 0
      this.white = 0
      light.uAmbient.value = 1
      light.uFlash.value.w = 0
      this.beacons.set(0)
      hall.facing = false
      this.onLine(null)
      this.onEnd()
    }
  }
}
