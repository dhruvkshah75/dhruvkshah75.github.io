import * as THREE from 'three'
import { Cluster } from '../cluster.ts'
import { hues, programs } from '../programs.ts'
import { Arcs, Beacons, Smoke, Sparks } from './effects.ts'
import { Film, type Pose } from './film.ts'
import { Lead, Modules, Plate, shaft, socket, Street, Units } from './fixtures.ts'
import { Floor } from './floor.ts'
import { Lens } from './lens.ts'
import { Pace } from './pace.ts'
import { backRow, Ceiling, Hall, Panel, ROW } from './racks.ts'
import { boxOf, clamp01, lerp, light, NIGHT, smooth, UNIT, type Down } from './surface.ts'
import { Watchdog } from './watchdog.ts'

const FOV = 35

interface Storey {
  floor: Floor
  /** Vertical extent on the page, for skipping what is out of sight. */
  top: number
  bottom: number
  down: Down
  things: THREE.Object3D[]
  /** Where the watchdog waits: x, z, heading. */
  post: THREE.Vector3
  shaft?: THREE.Mesh
}

const down = (tint: THREE.ColorRepresentation): Down => ({ uDown: { value: new THREE.Vector4() }, uDownTint: { value: new THREE.Color(tint) } })

export class World {
  readonly film: Film
  cluster: Cluster | null = null
  /** Set by the page: the cluster changed in a way worth telling. */
  onStatus: (text: string) => void = () => {}

  private readonly renderer: THREE.WebGLRenderer
  private readonly lens: Lens
  private readonly pace: Pace
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 120)
  private readonly canvas: HTMLCanvasElement
  private readonly calm: boolean

  private readonly hall: Hall
  private readonly ceiling: Ceiling
  private readonly dog: Watchdog
  private readonly dogClip = { value: new THREE.Vector3(1, 0, 40) }
  private readonly sparks = new Sparks()
  private readonly arcs = new Arcs()
  private readonly smoke = new Smoke()
  private readonly beacons = new Beacons()
  private readonly storeys: Storey[] = []
  private readonly panels = new Map<string, { panel: Panel; storey: Storey; el: Element; back: ReturnType<typeof backRow> }>()
  private readonly modules: Modules
  private readonly units: Units
  private readonly lead: Lead
  private readonly sockets: { el: Element; mesh: THREE.Mesh; plate: Plate; on: { value: number }; at: THREE.Vector3 }[]
  private readonly street: Street

  private readonly pose: Pose = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: FOV }
  private readonly home: Pose = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: FOV }
  private readonly pointer = { x: 0, y: 0, sx: 0, sy: 0, seen: false, still: 9 }
  private at = 0
  private posted = 0
  private pressing = 0
  private delight = 0
  private readonly spot = new THREE.Vector3()
  private vh = 9
  private vw = 14.4
  private far = 14
  private last = 0
  private end = 0
  private readonly shown = new Float32Array(ROW).fill(1)
  private said = ''

  constructor(canvas: HTMLCanvasElement, calm: boolean) {
    this.canvas = canvas
    this.calm = calm
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' })
    this.renderer.toneMapping = THREE.NoToneMapping
    this.pace = new Pace(this.renderer.getContext() as WebGL2RenderingContext, Math.min(devicePixelRatio, innerWidth < 900 ? 1.75 : 1.5))
    this.renderer.setPixelRatio(this.pace.ratio)
    this.scene.background = NIGHT
    this.lens = new Lens(this.renderer)

    const storey = (tint: THREE.ColorRepresentation, shine: number, make: (s: Storey) => THREE.Object3D[], spot = true) => {
      const d = down(tint)
      const s: Storey = { floor: new Floor(shine, d), top: 0, bottom: 0, down: d, things: [], post: new THREE.Vector3() }
      s.things = make(s)
      if (spot) s.things.push((s.shaft = shaft(d)))
      this.storeys.push(s)
      this.scene.add(s.floor.group, ...s.things)
      return s
    }

    // the server hall
    let hall!: Hall
    storey('#ffffff', 1, (s) => {
      hall = new Hall(s.floor.clip)
      return [hall.mesh, hall.mirror]
    }, false)
    this.hall = hall
    this.ceiling = new Ceiling(this.storeys[0].floor.clip)
    this.dog = new Watchdog(this.dogClip)
    this.film = new Film({ hall, ceiling: this.ceiling, dog: this.dog, sparks: this.sparks, smoke: this.smoke, beacons: this.beacons })
    this.scene.add(this.ceiling.group, this.dog.group, this.sparks.lines, this.arcs.mesh, this.smoke.mesh, this.beacons.group)

    // skills
    let modules!: Modules
    storey('#a9d0ff', 1, (s) => {
      modules = new Modules(document.querySelectorAll('[data-module]').length, document.querySelectorAll('[data-case]').length, s.down)
      return [modules.group]
    })
    this.modules = modules

    // one storey per project, each under its own light
    document.querySelectorAll<HTMLElement>('[data-rack]').forEach((el, i) => {
      const slug = el.dataset.rack!
      const s = storey(new THREE.Color(hues[slug]).lerp(new THREE.Color('#ffffff'), 0.35), 1, (s) => {
        const panel = new Panel(programs[slug](), s.floor.clip, s.down, i * 0.017)
        const back = backRow(s.floor.clip, s.down, 14)
        this.panels.set(slug, { panel, storey: s, el, back })
        return [panel.mesh, panel.mirror, back.mesh, back.mirror]
      })
      this.panels.get(slug)!.storey = s
    })

    let units!: Units
    storey('#ffdcbc', 1, (s) => {
      units = new Units(document.querySelectorAll('[data-unit]:not([data-unit="open"])').length, s.down)
      return [units.group]
    })
    this.units = units

    let lead!: Lead
    this.sockets = []
    storey('#9ccaff', 1, (s) => {
      lead = new Lead(s.down)
      document.querySelectorAll('[data-jack]').forEach((el) => {
        const on = { value: 0 }
        this.sockets.push({ el, on, mesh: socket(on, s.down), plate: new Plate(s.down), at: new THREE.Vector3() })
      })
      return [lead.group, ...this.sockets.flatMap((k) => [k.mesh, k.plate.mesh])]
    })
    this.lead = lead

    // outside: no building left, only the street
    const outside = new Floor(0)
    this.street = new Street(outside)
    this.storeys.push({ floor: outside, top: 0, bottom: 0, down: down('#fff'), things: [this.street.group], post: new THREE.Vector3() })
    this.scene.add(this.street.group)

    addEventListener('pointermove', (e) => {
      this.pointer.x = e.clientX
      this.pointer.y = e.clientY
      this.pointer.still = 0
      this.pointer.seen = e.pointerType === 'mouse'
    }, { passive: true })
    this.layout()
    new ResizeObserver(() => this.layout()).observe(document.body)
    new ResizeObserver(() => this.layout()).observe(canvas)
  }

  /**
   * Draw every floor once behind the loader. Compiling is not enough: drivers finish preparing
   * a material the first time it is drawn, which would be a hitch on the way down the page.
   */
  async compile() {
    this.hall.facing = true
    this.dog.beams = 1
    this.dog.floor = this.storeys[0].floor
    this.dog.pose(0, 0)
    const before: [THREE.Object3D, boolean, boolean][] = []
    this.scene.traverse((o) => {
      before.push([o, o.visible, o.frustumCulled])
      o.visible = true
      o.frustumCulled = false
    })
    await this.renderer.compileAsync(this.scene, this.camera)
    this.lens.render(this.scene, this.camera)
    for (const [o, visible, culled] of before) {
      o.visible = visible
      o.frustumCulled = culled
    }
    this.hall.facing = this.ceiling.visible = false
    this.beacons.set(0)
  }

  /** Draw a few frames unseen, to start with as many pixels as this device can keep moving. */
  calibrate() {
    this.pace.calibrate(() => this.frame(1 / 60))
    this.sharpen()
  }

  private sharpen() {
    this.renderer.setPixelRatio(this.pace.ratio)
    this.lens.resize(this.canvas.width, this.canvas.height)
  }

  start() {
    this.said = ''
    this.last = performance.now()
    requestAnimationFrame(this.loop)
  }

  /** Read the page and stand everything where the page says it goes. */
  layout() {
    const w = this.canvas.clientWidth
    const h = this.canvas.clientHeight
    if (!w || !h) return
    if (w / UNIT !== this.vw || h / UNIT !== this.vh || !this.end) {
      this.renderer.setSize(w, h, false)
      this.lens.resize(this.canvas.width, this.canvas.height)
    }
    this.vw = w / UNIT
    this.vh = h / UNIT
    this.far = this.vh / 2 / Math.tan((FOV * Math.PI) / 360)
    this.camera.aspect = this.film.aspect = w / h
    this.end = -document.documentElement.scrollHeight / UNIT

    const { hall } = this
    hall.layout(boxOf(document.querySelector('[data-wall]')!))
    this.ceiling.layout(hall)
    const racks = Math.max(4, Math.min(ROW, Math.floor(this.vw / hall.rack / 2) * 2))
    if (this.cluster?.racks.length !== racks) {
      this.film.cast(racks)
      hall.spell(racks < 8 ? ['Dhruv', 'Shah'] : ['Dhruv Shah'], racks)
      this.cluster = null
      if (!this.film.playing) this.handOver()
    }
    const hit = hall.xOf(this.film.hit)
    this.beacons.layout([hit - hall.rack * 10.4, hit - hall.rack * 2.1], hall.floor + hall.height * 1.16, hall.aisle / 2 + 0.3)

    const sections = [...document.querySelectorAll('[data-floor]')]
    sections.forEach((s, i) => {
      const storey = this.storeys[i]
      const box = boxOf(s)
      storey.top = box.y + box.h / 2
      storey.bottom = box.y - box.h / 2
      const rack = s.querySelector('[data-rack]')
      const mark = boxOf(rack ?? s.querySelector('[data-ground]')!)
      storey.floor.y = rack ? mark.y - mark.h / 2 : mark.y
      // in one column the words come right below the rack: end the floor before they start
      const words = rack && boxOf(s.querySelector('.project__text')!)
      const below = !!words && words.y + words.h / 2 < storey.floor.y
      const strip = below ? 0.9 : storey.floor.y - storey.bottom
      storey.floor.reach = Math.min(this.far * 0.78, (this.far * 2 * strip) / this.vh)
      const post = s.querySelector<HTMLElement>('[data-post]')!
      // on a phone the dog waits closer to us, in the gap under the name
      const step = i === 0 && this.vw < 9 ? 2.1 : 1
      storey.post.set(boxOf(post).x, Number(post.dataset.post) * step, (Number(post.dataset.face) * Math.PI) / 180)
      if (storey.shaft) {
        const under = boxOf(s.querySelector('[data-spot]') ?? s)
        const high = Math.min(storey.top - 0.3 - storey.floor.y, this.vh * 1.05)
        const z = 1.1
        storey.down.uDown.value.set(under.x, storey.floor.y + high, z, 13)
        storey.shaft.scale.set(high * 0.5, high, high * 0.5)
        storey.shaft.position.set(under.x, storey.floor.y + high / 2, z)
      }
    })

    const m = new THREE.Matrix4()
    for (const { panel, storey, el, back } of this.panels.values()) {
      const box = boxOf(el)
      panel.layout(box, storey.floor.y)
      // measured on the page, seen a few units further back, hence a little wider
      const words = boxOf(el.closest('[data-floor]')!.querySelector('.project__text')!)
      back.quiet.value.set(words.x - words.w / 2 > 0 ? (words.x - words.w / 2) * 1.4 : -99, words.x + words.w / 2 < 0 ? (words.x + words.w / 2) * 1.4 : 99)
      const rw = Math.min(box.w / 2, 2.2)
      const rh = rw * 3.5
      for (let k = 0; k < back.mesh.count; k++) {
        const deep = k % 2
        const x = (k - back.mesh.count / 2) * rw * 1.02 + (deep ? 0.3 : 0) + rw / 2
        m.makeScale(rw, rh, 2).setPosition(x, storey.floor.y + rh / 2, deep ? -9.5 : -6.2)
        back.mesh.setMatrixAt(k, m)
        back.mirror.setMatrixAt(k, m)
      }
      back.mesh.instanceMatrix.needsUpdate = back.mirror.instanceMatrix.needsUpdate = true
      back.mirror.position.y = 2 * storey.floor.y
    }

    this.modules.layout([...document.querySelectorAll('[data-module]')].map(boxOf), [...document.querySelectorAll('[data-case]')].map(boxOf))

    const work = this.storeys[this.storeys.length - 3]
    this.units.layout([...document.querySelectorAll('[data-unit]:not([data-unit="open"])')].map(boxOf), boxOf(document.querySelector('[data-unit="open"]')!), work.floor.y)

    const contact = this.storeys[this.storeys.length - 2]
    for (const s of this.sockets) {
      const b = boxOf(s.el)
      s.mesh.scale.set(b.w, b.h, 0.24)
      s.mesh.position.set(b.x, b.y, -0.05)
      s.at.set(b.x, b.y + 0.02, 0.24)
      s.plate.layout(boxOf(s.el.closest('.jack')!), -0.06)
    }
    // long enough to reach the last socket, hanging clear of all of them
    const lowest = this.sockets[this.sockets.length - 1].at
    const hang = lowest.x - Math.min(1.35, this.vw * 0.1)
    this.lead.layout(hang, contact.top - 0.3, Math.hypot(lowest.x - hang, contact.top - 0.3 - lowest.y) * 1.05)

    const lamp = boxOf(document.querySelector('[data-lamp]')!)
    const street = this.storeys[this.storeys.length - 1]
    street.top = contact.bottom
    street.bottom = this.end
    const letters = boxOf(document.querySelector('[data-lit]')!)
    street.floor.y = letters.y + letters.h * 0.34
    this.street.layout(lamp.x, lamp.y, street.floor.y)
    street.post.set(lamp.x - 0.5, 0.75, (-116 * Math.PI) / 180)
  }

  /** The film is over (or was skipped): the same picture, now run by the live cluster. */
  handOver() {
    const { hall } = this
    hall.facing = false
    this.ceiling.visible = false
    light.uWall.value.w = 1
    this.dog.haze = 0.4
    // skipped half way, the dog may be far down the aisle: bring it to the edge of the frame
    const reach = this.vw / 2 + 2
    this.dog.x = Math.max(-reach, Math.min(reach, this.dog.x))
    const n = this.film.racks
    const first = ROW / 2 - n / 2
    const cluster = (this.cluster = new Cluster(n, this.film.hit - first))
    this.shown.fill(1)
    cluster.onSignal = (s) => {
      if (s.kind === 'elected') return
      const top = hall.floor + hall.height * 0.985
      this.arcs.send(new THREE.Vector3(hall.xOf(s.from + first), top, 0.12), new THREE.Vector3(hall.xOf(s.to + first), top, 0.12), s.seconds, s.kind === 'copy')
    }
  }

  /** A click on the page. Returns true if it landed on something alive. */
  strike(x: number, y: number): boolean {
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2((x / this.canvas.clientWidth) * 2 - 1, 1 - (y / this.canvas.clientHeight) * 2), this.camera)
    if (this.dog.group.visible && ray.ray.distanceToPoint(this.dog.middle(this.spot)) < 0.42 * this.dog.scale) {
      this.delight = 2.2
      return true
    }
    if (this.at !== 0) return false
    const at = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Vector3())
    if (!at || at.y < this.hall.floor || at.y > this.hall.floor + this.hall.height) return false
    this.crash(Math.floor(at.x / this.hall.rack + ROW / 2), at)
    return true
  }

  /** Crash one rack of the row, or the leader. */
  crash(rack: number | 'leader', at?: THREE.Vector3) {
    const { cluster, hall } = this
    if (!cluster || this.film.playing) return
    const first = ROW / 2 - cluster.racks.length / 2
    const i = rack === 'leader' ? cluster.leader : rack - first
    if (!cluster.racks[i]?.up) return
    const x = at?.x ?? hall.xOf(i + first)
    const y = at?.y ?? hall.floor + hall.height * 0.55
    cluster.crash(i)
    if (this.calm) return
    this.sparks.burst(x, y, 0.2, 90, 5)
    light.uFlash.value.set(x, y, 0.8, 9)
  }

  poke(slug: string, u: number, v: number) {
    this.panels.get(slug)?.panel.poke(u, v)
  }

  /** Slide a skill module out, or none (-1). */
  pull(module: number) {
    this.modules.hot = module
  }

  plugInto(i: number) {
    this.lead.target = i < 0 ? null : this.sockets[i].at
  }

  private loop = (now: number) => {
    requestAnimationFrame(this.loop)
    const gap = (now - this.last) / 1000
    this.last = now
    this.pace.begin()
    this.frame(clamp01(gap / 0.05) * 0.05)
    if (this.pace.end(gap)) this.sharpen()
  }

  frame(dt: number) {
    const t = (light.uTime.value += dt)
    const scroll = scrollY / UNIT
    const { home, pose, pointer, far, vh, film } = this
    const ease = Math.min(1, dt * 9)
    pointer.sx += (pointer.x - pointer.sx) * ease
    pointer.sy += (pointer.y - pointer.sy) * ease
    pointer.still += dt
    const px = (pointer.sx / UNIT / this.vw) * 2 - 1
    const py = 1 - (pointer.sy / UNIT / vh) * 2

    // At the top the camera is on a crane looking down at the floor; it levels out on the way.
    const centre = -(scroll + vh / 2)
    const crane = vh * 0.2 * (1 - smooth(0, vh * 0.8, scroll))
    home.pos.set(0, centre + crane, Math.sqrt(far * far - crane * crane))
    home.look.set(0, centre, 0)

    if (film.playing) film.frame(dt, pose, home)
    const live = !film.playing
    if (live) {
      const sway = this.calm || !pointer.seen ? 0 : 0.16
      pose.pos.copy(home.pos)
      pose.pos.x += px * sway
      pose.pos.y += py * sway * 0.6
      pose.look.copy(home.look)
      pose.fov = FOV
      light.uFogStart.value = far * 0.95
      light.uFlash.value.w *= 0.0006 ** dt
      light.uAmbient.value = lerp(light.uAmbient.value, 0.55, Math.min(1, dt * 2))
      const lx = pointer.seen ? (px * this.vw) / 2 : Math.sin(t * 0.3) * this.vw * 0.22
      const ly = centre + (pointer.seen ? (py * vh) / 2 : vh * 0.12)
      light.uLamp.value.set(lx, ly, 2.1, lerp(light.uLamp.value.w, 1.1, Math.min(1, dt * 2)))
      this.runCluster(dt)
    }
    if (live || film.free) this.guideDog(dt, t, centre, px, py)

    this.camera.position.copy(pose.pos)
    this.camera.lookAt(pose.look)
    if (this.camera.fov !== pose.fov) this.camera.fov = pose.fov
    this.camera.updateProjectionMatrix()
    this.lens.white = film.white
    this.lens.film = film.look

    this.storeys.forEach((s, i) => {
      const visible = live ? s.top + 0.5 > centre - vh * 0.75 && s.bottom - 1 < centre + vh * 0.75 : i === 0
      s.floor.group.visible = visible
      s.things.forEach((o) => (o.visible = visible))
      if (visible) s.floor.update(this.camera.position, !live)
    })
    const inHall = this.storeys[0].floor.group.visible
    this.arcs.mesh.visible = this.smoke.mesh.visible = inHall
    if (!live) this.dog.floor = this.storeys[0].floor

    if (live) for (const { panel, storey } of this.panels.values()) if (storey.floor.group.visible) panel.frame(dt, this.calm)
    if (this.modules.group.visible) this.modules.frame(dt)
    if (this.lead.group.visible) {
      this.sockets.forEach((s) => (s.on.value = lerp(s.on.value, this.lead.target === s.at ? 1 : 0, ease)))
      if (pointer.seen && pointer.still < 0.05 && !this.lead.target)
        this.lead.brush((px * this.vw) / 2, centre + (py * vh) / 2, (pointer.x - pointer.sx) / UNIT, -(pointer.y - pointer.sy) / UNIT)
      if (!this.calm || this.lead.target) this.lead.frame(dt)
    }

    this.sparks.frame(dt, this.hall.floor)
    const ground = this.dog.floor!
    this.dog.visible = live ? !!this.storeys.find((s) => s.floor === ground)?.things[0].visible : true
    if (this.dog.group.visible) this.dog.pose(dt, t)
    // on the street there is no polished floor to be seen in
    if (ground === this.storeys[this.storeys.length - 1].floor) this.dogClip.value.set(1, ground.y, -99)
    else this.dogClip.value.copy(ground.clip.value)
    // the same height as the bars in the stylesheet, less a pixel for rounding
    const bars = film.look === 1 ? Math.floor(Math.max(0.115 * innerHeight, 64) * this.renderer.getPixelRatio()) - 1 : 0
    this.lens.render(this.scene, this.camera, bars)
  }

  /** The watchdog's own life: put racks back up, keep you company, sit when there is nothing to do. */
  private guideDog(dt: number, t: number, centre: number, px: number, py: number) {
    const { dog, storeys, hall, cluster, pointer, vh } = this
    // the storey whose floor is, or is about to be, in the lower half of the screen
    let here = storeys.findIndex((s) => s.bottom < centre - vh * 0.12)
    if (here < 0) here = storeys.length - 1
    if (here !== this.at || !dog.floor) {
      const down = here > this.at
      if (dog.floor) dog.floor.body.value.w = 0
      this.at = here
      this.posted = 0
      this.pressing = 0
      const s = storeys[here]
      dog.floor = s.floor
      dog.scale = here ? Math.max(0.95, Math.min(1.9, this.vw * 0.135)) : this.heroScale()
      // it takes the stairs, and comes in from the nearer side
      const side = s.post.x < 0 ? -1 : 1
      dog.x = side * (this.vw / 2 + dog.scale)
      dog.z = s.post.y + (down ? 0.2 : -0.2)
      dog.yaw = side < 0 ? 0 : Math.PI
      dog.speed = 2
      dog.sit = 0
      if (this.calm) {
        dog.x = s.post.x
        dog.z = s.post.y
        dog.yaw = s.post.z
        dog.sit = 1
        dog.speed = 0
      }
    }
    const { post } = storeys[here]
    dog.eyes = lerp(dog.eyes, 1, Math.min(1, dt * 2))
    if (!here) dog.scale = lerp(dog.scale, this.heroScale(), Math.min(1, dt * 2))
    this.delight = Math.max(0, this.delight - dt)

    const first = ROW / 2 - (cluster?.racks.length ?? 0) / 2
    const down = here === 0 && cluster ? cluster.racks.findIndex((r) => !r.up) : -1
    if (down >= 0 && cluster && !this.calm) {
      const x = hall.xOf(down + first)
      const wound = hall.floor + hall.height * 0.55
      this.smoke.rise(x, wound, 0.15, 7, dt)
      dog.sit = Math.max(0, dog.sit - dt * 5)
      dog.beams = lerp(dog.beams, 0.8, Math.min(1, dt * 5))
      const press = smooth(0.25, 0.5, this.pressing) * (1 - smooth(0.6, 0.85, this.pressing))
      dog.gaze.set(x, this.pressing > 0.1 ? hall.floor + 0.62 * dog.scale : wound, 0)
      dog.bow = lerp(dog.bow, 0.12 - press * 0.1, Math.min(1, dt * 9))
      const near = dog.goTo(x, 0.72 * dog.scale - press * 0.1 * dog.scale, Math.PI / 2, dt, true)
      if (near || this.pressing > 0) this.pressing += dt
      if (this.pressing > 0.52) {
        cluster.restart(down)
        this.delight = 1.6
        this.pressing = 0
      }
      this.posted = 0
      return
    }

    dog.beams = lerp(dog.beams, here === storeys.length - 1 ? 0.15 : 0.1, Math.min(1, dt * 3))
    // pleased with itself: front down, tail going
    const play = this.delight > 0 && this.posted > 0
    dog.joy = lerp(dog.joy, this.delight > 0 ? 1 : 0, Math.min(1, dt * 6))
    dog.bow = lerp(dog.bow, play ? -0.3 : 0, Math.min(1, dt * 8))
    const arrived = this.calm || dog.goTo(post.x, post.y, post.z, dt)
    this.posted = arrived ? this.posted + dt : 0
    dog.sit = clamp01(dog.sit + (this.posted > 0.5 && !play ? dt * 2.4 : -dt * 4))
    if (this.calm) dog.sit = 1

    const g = dog.gaze
    if (pointer.seen && pointer.still < 5) this.spot.set((px * this.vw) / 2, centre + (py * vh) / 2, 3.4)
    else this.spot.set(dog.x + Math.sin(t * 0.37) * 5, dog.floor!.y + (0.75 + 0.3 * Math.sin(t * 0.53)) * dog.scale, 7)
    g.lerp(this.spot, Math.min(1, dt * 5))
  }

  /** True to the racks, except on a phone, where it would stand in front of the name. */
  private heroScale() {
    return (this.hall.rack / 0.6) * (this.vw < 9 ? 0.6 : 1)
  }

  private runCluster(dt: number) {
    const { cluster, hall } = this
    if (!cluster) return
    if (!this.calm || cluster.alive < cluster.racks.length || cluster.leader < 0) cluster.tick(dt)
    const n = cluster.racks.length
    const first = ROW / 2 - n / 2
    const majority = Math.floor(n / 2) + 1
    for (let i = 0; i < ROW; i++) {
      const r = cluster.racks[i - first]
      if (!r) {
        hall.set(i, 1, 0, 1, 0, 0, 0)
        continue
      }
      const want = r.up && r.synced && cluster.quorum ? 1 : 0
      this.shown[i] += (want - this.shown[i]) * Math.min(1, dt * (want ? 6 : 14))
      const leads = cluster.leader === i - first
      hall.set(i, r.up ? 1 : 0, r.up ? 0 : 1, r.boot, this.shown[i], leads ? 1 : 0, !leads && cluster.leader < 0 && r.votes > 0 ? r.votes / majority : 0)
    }
    hall.upload()
    light.uWall.value.w = lerp(light.uWall.value.w, cluster.quorum ? 1 : 0.15, Math.min(1, dt * 4))

    const up = cluster.alive
    const said = !cluster.quorum
      ? `${up} of ${n} racks up. No majority, so no leader.`
      : cluster.leader < 0
        ? `Leader lost. Holding a vote, term ${cluster.term}.`
        : `Rack ${cluster.leader + 1} leads, term ${cluster.term}. ${up === n ? `All ${n}` : `${up} of ${n}`} racks up.`
    if (said !== this.said) this.onStatus((this.said = said))
  }
}
