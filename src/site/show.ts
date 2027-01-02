// Everything that is drawn: what belongs to which page, and what happens between two of them. There are four ways to get
// from one page to another:
//   gate    the doors with the name on them swing open, and the next page lies behind
//   build   the lines of one drawing leave their places and build the next one
//   open    a drawing on the plate of all projects grows until it fills its own page
//   flight  the camera flies through the city
// Nothing is drawn while nothing moves.
import { cubicBezier } from 'animejs'
import { Vector3, type Object3D } from 'three'
import { ink } from '../ink/ink.ts'
import type { V3 } from '../ink/kit.ts'
import { Stage, Structure, type Clip } from '../ink/stage.ts'
import { aim, AT, between, FOV, FRAME, PLACE, shoot, SOFT, type Region, type Shot, type View } from '../city/view.ts'
import { createCity, GROUND_AT, placeAt, type Site } from '../city/world.ts'
import { plot } from '../city/sites/plot.ts'
import { stack } from '../city/sites/stack.ts'
import { works } from '../city/sites/works.ts'
import { INKS } from '../shared/inks.ts'
import { desktop } from '../things/desktop.ts'
import { land } from '../things/land.ts'
import { network } from '../things/network.ts'
import { press } from '../things/press.ts'
import { queue } from '../things/queue.ts'
import { terminal } from '../things/terminal.ts'
import type { Thing } from '../things/thing.ts'
import { transfer } from '../things/transfer.ts'
import type { Trip } from './deck.ts'
import { createGate, RESTING } from './gate.ts'
import { collect, createMorph, strokes } from './morph.ts'

const THINGS = { taskflow: queue, latentzip: network, oxidrop: transfer, groundtruth: land, cfast: terminal, droptray: desktop, pageparse: press }
const CITY = { about: stack, experience: works, contact: plot }
/** The moment at which each drawing says the most, for when it does not move. */
const POSE: Record<string, number> = { taskflow: 0, latentzip: 6.8, oxidrop: 0.4, groundtruth: 5.8, cfast: 7, droptray: 3, pageparse: 3.1, about: 0, experience: 6, contact: 2 }

/** One drawing in the window: what it is, from where one sees it, the part of the window that it may fill, and how much ink it has. */
interface Part { id: string; root: Object3D; own: Structure[]; shot: Shot; clip?: Clip; wet: boolean; sun: number; dim?: number; thin?: number }

const ease = cubicBezier(0.6, 0.02, 0.16, 1), swing = cubicBezier(0.45, 0, 0.2, 1)
const span = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)))
const soft = (t: number, a: number, b: number) => { t = span(t, a, b); return t * t * (3 - 2 * t) }
const snap = (t: number) => 1 - (1 - t) ** 4
const colour = (hex: string) => new Vector3(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255))
const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()
/** Lets the browser do something else for a moment. */
const pause = () => new Promise<void>((done) => ('requestIdleCallback' in window ? requestIdleCallback(() => done(), { timeout: 200 }) : setTimeout(done, 16)))

export async function createShow(canvas: HTMLCanvasElement, pages: HTMLElement[], { still = false, weak = false, exact = false, made = (_: number) => {} } = {}) {
  const ids = pages.map((p) => p.id), home = pages[0], overview = ids.indexOf('projects'), box = canvas.parentElement!
  const inkOf = (id: string) => colour(INKS[id] ?? INKS.home)
  ink.uInk.value.copy(inkOf('home'))
  ink.uPaper.value.copy(colour(css('--paper')))
  const stage = new Stage(canvas, { smooth: !weak, shade: weak ? 1024 : 2048 }), { scene } = stage

  // What takes time is done in small steps, so that the page answers in between.
  const COUNT = 1 + Object.keys(CITY).length + Object.keys(THINGS).length + 9
  let done = 0
  const step = () => { made(Math.min(1, 0.12 + (0.88 * ++done) / COUNT)); return pause() }

  // The city, with the three places in it that belong to a page
  await pause()
  const city = await createCity(stage, pause), cityOwn: Structure[] = [], sites = new Map<string, Site>(), owns = new Map<string, Structure[]>()
  const gather = (root: Object3D) => { const all: Structure[] = []; root.traverse((o) => { if (o instanceof Structure) all.push(o) }); return all }
  for (const [id, build] of Object.entries(CITY)) {
    await step()
    const site = build(placeAt(id as keyof typeof CITY), stage)
    city.all.add(site.root)
    sites.set(id, site)
    owns.set(id, gather(site.root))
  }
  cityOwn.push(...gather(city.all))
  // The projects, each on paper of its own and in its own ink
  for (const [id, make] of Object.entries(THINGS)) {
    await step()
    const thing = make(), all = gather(thing.root), own = inkOf(id)
    for (const s of all) s.tint(own)
    thing.root.visible = false
    scene.add(thing.root)
    sites.set(id, thing)
    owns.set(id, all)
  }
  const roots = [city.all, ...Object.keys(THINGS).map((id) => sites.get(id)!.root)] as Object3D[]
  await Promise.all(["500 20px 'Overpass Mono Variable'", "700 20px 'Overpass Mono Variable'", "600 20px 'Overpass Variable'", "600 20px 'Hepta Slab Variable'"].map((f) => document.fonts.load(f, 'abc 123')))
  for (const id of Object.keys(THINGS)) (sites.get(id) as Thing).forget?.()
  const gate = createGate(home.querySelector<HTMLElement>('.name')!, colour(css('--text')).toArray() as [number, number, number])
  scene.add(gate.root)
  roots.push(gate.root)
  const morph = createMorph(), leaving = strokes(), coming = strokes()
  const tower = sites.get('about') as Site & { apart(v: number): void; anchors(): V3[] }

  // --- Where everything is, for the size of the window -------------------------------------------------------------------
  let tall = false, built = false, first: Shot, doorway: Shot
  // So many dots make up a pixel of the page while one reads, and while one is on the way, which is much more work. And the
  // most that this machine can do of each.
  let dots = 1, fast = 1, most = 2, mostFast = 2
  const dot = new Vector3()
  const size = () => ({ width: innerWidth, height: home.clientHeight || innerHeight })
  const shapes = [...pages[overview].querySelectorAll<HTMLElement>('.shape')]

  /** The picture of a page: one drawing, or the seven of the plate. */
  function picture(index: number, scrolled = false): Part[] {
    const id = ids[index], { width, height } = size()
    if (index === overview) return shapes.map((el) => {
      const slug = el.dataset.of!, r = el.getBoundingClientRect(), y = r.top + (scrolled ? pages[index].scrollTop : 0), h = scrolled ? stage.view.height : height, { view } = sites.get(slug)!
      const region: Region = { left: r.left / width, right: r.right / width, top: y / h, bottom: (y + r.height) / h }
      const shot = shoot({ ...view, reach: (view.reach ?? 60) * 0.94 }, region, width, h, [0, 1, 0, 1], [1e-4, 1e-4, 1e-4, 1e-4])
      return { id: slug, root: sites.get(slug)!.root, own: owns.get(slug)!, shot, clip: { x: r.left - 6, y: y - 10, width: r.width + 12, height: r.height + 20 }, wet: !!sites.get(slug)!.wet, sun: 58 }
    })
    const site = sites.get(id)!, view: View = tall ? { ...site.view, ...site.tall } : site.view, inCity = id in CITY
    const part = (shot: Shot): Part[] => [{ id, root: inCity ? city.all : site.root, own: inCity ? cityOwn : owns.get(id)!, shot, wet: inCity || !!site.wet, sun: inCity ? 130 : 60 }]
    if (tall) {
      // Above the words
      const end = pages[index].querySelector('.view')!.clientHeight / height
      return part(shoot(view, { left: 0.03, right: 0.97, top: 0.085, bottom: end - 0.015 }, width, height, [0, 1, 1 - end + 0.008, 1], inCity ? [0.05, 0.05, 0.06, 0.05] : [1e-4, 1e-4, 0.03, 1e-4]))
    }
    // Beside the words, and on one page with words on its other side too
    const words = pages[index].querySelector('.text')!.getBoundingClientRect().right / width, left = words + 0.028
    if (id === 'about') {
      const shot = shoot(view, { left: left - 0.05, right: 0.89, top: 0.115, bottom: 0.95 }, width, height, [words - 0.04, 1, 0, 1], [0.11, 0.06, 0.09, 0.05]), rem = parseFloat(getComputedStyle(document.documentElement).fontSize) / width
      // The ink ends where the words about the tech stack begin.
      aim(stage, shot)
      stage.camera.updateMatrixWorld()
      shot[FRAME + 1] = (dot.set(...tower.anchors()[0]).project(stage.camera).x + 1) / 2 + 4.1 * rem
      shot[SOFT + 1] = 3.2 * rem
      return part(shot)
    }
    return part(shoot(view, { left, right: 0.975, top: 0.09, bottom: 0.92 }, width, height, [words + (inCity ? 0.01 : -0.04), 1, 0, 1], inCity ? [0.1, 0.05, 0.09, 0.05] : [0.05, 1e-4, 1e-4, 1e-4]))
  }

  function measure() {
    const { width, height } = size()
    tall = width <= height || width <= 760
    // On the way out of the first page one sees the city from far out on the water, its tallest tower between the names.
    const inked = (query: string) => [...home.querySelectorAll(query)].map((s) => { const r = document.createRange(); r.selectNodeContents(s); return r.getBoundingClientRect() })
    const words = inked('h1 span'), names = words[0]?.top === words[1]?.top ? words : inked('.measure span')
    const split = names.length === 2 ? (names[0].right + names[1].left) / 2 : width / 2, far = 600
    first = shoot({ at: [0, 50, -100], wide: (width / height) * 260, high: 260, turn: 0, tilt: 0, far: 1, reach: 2400, rim: 10, haze: [1.3, 3.2] }, { left: 0, right: 1, top: 0, bottom: 1 }, width, height, [0, 1, 0, 1], [0.01, 0.01, 0.01, 0.01])
    first[0] = first[3] = 56 - (split / width - 0.5) * Math.tan((first[6] * Math.PI) / 360) * 2 * far * (width / height)
    first[2] = first[5] + far
    first[23] = far
    doorway = Float64Array.from(first)
    doorway.set([0, 0, 40, 0, 0, 0, 25], 0)
    doorway.set([60, 400, 40], 21)
  }

  /** Fits the canvas to the window, or to a page that is longer. */
  function fit(height: number, wanted = dots) {
    const { width } = size(), fine = Math.max(0.75, Math.min(wanted, 4000 / height))
    if (stage.view.width === width && stage.view.height === height && Math.abs(ink.uDots.value - fine) < 0.01) return
    canvas.style.height = `${height}px`
    stage.size(width, height, fine)
  }
  function resize() {
    dots = weak ? 1 : Math.min(most, Math.max(1.5, devicePixelRatio))
    fast = Math.min(dots, mostFast)
    stage.mirrored = weak ? 0 : innerWidth < 760 ? 0.34 : 0.5
    fit(size().height)
    measure()
    built = false
  }

  // --- Drawing ------------------------------------------------------------------------------------------------------------
  const only = (root: Object3D) => { for (const r of roots) r.visible = r === root }
  /** From where the shadows of the city were drawn the last time. */
  let lit = ''
  /**
   * Draws a part: how much of its hatching (dim) and of its lines (thin) there is. `calm` says that nothing in the city has
   * moved since the last time, so that its shadows can stay.
   */
  function paint(p: Part, { over = true, dim = 1, thin = 1, bare = false, calm = false, sun = p.sun, sunX = p.shot[AT], shot = p.shot, clip = p.clip } = {}) {
    only(p.root)
    for (const s of p.own) { s.own.uDim.value = dim * (p.dim ?? 1); s.own.uThin.value = thin * (p.thin ?? 1) }
    aim(stage, shot)
    if (p.root === city.all) {
      const light = `${sun} ${sunX.toFixed(1)}`
      city.fade(dim)
      stage.shadows(0)
      stage.sunAt.set(sunX, 20, -40)
      stage.stale = !calm || light !== lit
      lit = light
    } else {
      stage.shadows(1)
      stage.sunAt.set(0, 12, 0)
      stage.stale = true
    }
    stage.sunReach = sun
    stage.draw({ wet: p.wet && !bare, over, bare, clip })
  }

  function put(el: HTMLElement, at: V3) {
    const { width, height } = stage.view
    dot.set(...at).project(stage.camera)
    el.style.setProperty('--x', `${(((dot.x + 1) / 2) * width).toFixed(1)}px`)
    el.style.setProperty('--y', `${(((1 - dot.y) / 2) * height).toFixed(1)}px`)
  }
  /** Puts the words that belong to a part of a drawing next to it. */
  function words(index: number) {
    const id = ids[index], el = pages[index], site = sites.get(id) as Thing | undefined
    document.documentElement.style.setProperty('--ink', INKS[id] ?? INKS.home)
    if (!index || index === overview || tall) return
    if (!busy) fit(size().height)
    aim(stage, picture(index)[0].shot)
    stage.camera.updateMatrixWorld()
    if (id === 'about') { tower.apart(1); el.querySelectorAll<HTMLElement>('.stack > div').forEach((d, i) => put(d, tower.anchors()[i])) }
    if (site?.labels) el.querySelectorAll<HTMLElement>('.tags b').forEach((b, i) => put(b, site.labels!()[i]))
  }

  // --- What moves while one reads ---------------------------------------------------------------------------------------------
  const clocks = new Map<string, number>()
  function set(id: string, t: number, dt = 1 / 60) {
    clocks.set(id, t)
    sites.get(id)?.step?.(t, dt)
  }
  const run = (id: string, dt: number) => set(id, (clocks.get(id) ?? 0) + dt, dt)
  /** Those that are as they should look when they stand still. */
  const posed = new Set<string>()
  function begin(id: string) {
    posed.delete(id)
    sites.get(id)?.enter?.(false)
    set(id, 0)
  }
  function pose(id: string) {
    posed.add(id)
    sites.get(id)?.enter?.(true)
    if (id === 'taskflow') for (let i = 0; i < 130; i++) sites.get(id)!.step!(i / 30, 1 / 30)
    set(id, POSE[id] ?? 0)
  }

  let current = 0, parts: Part[] = [], frame = 0, last = 0, playing = !still, seen = 0, slow = 0, active = performance.now(), busy = false
  const moves = (i: number) => i > 0 && i !== overview
  /** A machine that cannot keep up gets fewer dots. */
  function keep(gap: number) {
    if (gap > 250) return
    seen++
    if (gap > 25) slow++
    if (seen < 45) return
    if (slow > 27 && dots > 1) { dots = most = Math.max(1, dots * 0.8); fast = Math.min(fast, dots); fit(stage.view.height) }
    seen = slow = 0
  }
  function tick(now: number) {
    frame = 0
    if (!playing || busy || below || !moves(current) || document.hidden) return
    const gap = now - last, dt = Math.min(0.05, gap / 1000), inCity = ids[current] in CITY
    // Water and cranes are slow: half of the pictures are enough for them.
    if (inCity && gap < 28) return void (frame = requestAnimationFrame(tick))
    last = now
    keep(inCity ? gap / 2 : gap)
    run(ids[current], dt)
    ink.uTime.value += dt
    paint(parts[0], { over: false, calm: ids[current] === 'about' })
    // After a while in which nobody has done anything it rests.
    if (now - active < 60000) frame = requestAnimationFrame(tick)
  }
  function wake() {
    active = performance.now()
    if (frame || busy || below || !playing || !moves(current)) return
    last = performance.now() - 16
    frame = requestAnimationFrame(tick)
  }
  for (const name of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'touchstart']) addEventListener(name, wake, { passive: true })
  document.addEventListener('visibilitychange', wake)
  // The graphics card may drop everything, for example while a laptop sleeps. Then it is drawn once more.
  canvas.addEventListener('webglcontextrestored', () => { lit = ''; if (!busy) rest(current) })

  // --- The first page -----------------------------------------------------------------------------------------------------------------
  // The name stands a little out of the paper and throws a shadow. The pointer moves the light, and as long as it does not
  // move nothing is drawn. How far the light comes from the side and from above is counted for one step towards the viewer.
  const DAY = ink.uSun.value.clone(), MORNING = new Vector3(-2.7, 0.5, 1), NOON = new Vector3(-1.05, 1.15, 1), light = NOON.clone(), goal = NOON.clone()
  let lifted = 1
  /** Draws the doors with the name: how far they are open, and how far the letters stand out. */
  function doors(v: number, up: number, shot: Shot, over: boolean) {
    if (!built) { gate.build({ x: 0, y: 0, z: 40, fov: doorway[FOV] }, size().width, size().height); built = true }
    gate.open(v, up)
    only(gate.root)
    aim(stage, shot)
    ink.uInk.value.copy(inkOf('home'))
    ink.uSun.value.copy(light).normalize()
    stage.shadows(1)
    stage.sunAt.set(0, 0, 0)
    stage.sunReach = v ? 30 : gate.reach
    stage.sunSpan = [164, 236]
    // What is level on the page is level for the sun as well. So the lower edge of a shadow is as straight as that of its letter.
    const way = ink.uSun.value
    stage.sunUp.set(1, 0, 0).addScaledVector(way, -way.x).cross(way).negate()
    stage.stale = true
    stage.draw({ wet: false, over })
    stage.sunSpan = [20, 420]
    stage.sunUp.set(0, 1, 0)
    way.copy(DAY)
  }
  function shine(now: number) {
    frame = 0
    if (busy || current) return
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000)
    last = now
    lifted = Math.min(1, lifted + dt / 1.5)
    light.lerp(goal, 1 - Math.exp(-dt * (lifted < 1 ? 2.6 : 6)))
    const there = light.distanceTo(goal) < 0.004
    if (there) light.copy(goal)
    doors(0, RESTING * snap(lifted), doorway, false)
    if (!there || lifted < 1) frame = requestAnimationFrame(shine)
  }
  function follow() {
    if (frame || busy || current || still) return
    last = performance.now()
    frame = requestAnimationFrame(shine)
  }
  addEventListener('pointermove', (e) => {
    if (current || e.pointerType === 'touch') return
    goal.set((e.clientX / innerWidth - 0.5) * 3, 1.45 - e.clientY / innerHeight, 1)
    follow()
  }, { passive: true })
  document.documentElement.addEventListener('pointerleave', () => { goal.copy(NOON); follow() })

  // --- The plate with all projects ----------------------------------------------------------------------------------------------
  let pointed = ''
  const near = new Map<string, number>()
  function plate(dt: number) {
    let moving = false
    stage.clear()
    for (const p of parts) {
      const goal = !pointed ? 0 : p.id === pointed ? 1 : -1, at = near.get(p.id) ?? 0, next = at + Math.sign(goal - at) * Math.min(Math.abs(goal - at), dt * 5.5)
      near.set(p.id, next)
      if (next !== goal) moving = true
      paint(regarded(p))
    }
    return moving
  }
  /** The one that is pointed at comes a little closer and plays. The others step back. */
  function regarded(p: Part): Part {
    const at = near.get(p.id) ?? 0, up = Math.max(0, at), down = Math.max(0, -at), shot = Float64Array.from(p.shot)
    shot[FOV] *= 1 - 0.07 * up * up * (3 - 2 * up)
    return { ...p, shot, dim: 1 - 0.82 * down, thin: 1 - 0.5 * down }
  }
  function point(slug: string) {
    if (pointed === slug || current !== overview || busy) return
    // The one that one leaves stops where it is.
    if (pointed) posed.add(pointed)
    pointed = slug
    if (slug && !still) begin(slug)
    cancelAnimationFrame(frame)
    last = performance.now()
    const play = (now: number) => {
      frame = 0
      if (busy || current !== overview) return
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (pointed && !still) run(pointed, dt)
      ink.uTime.value += dt
      if (plate(still ? 1 : dt) || (pointed && !still)) frame = requestAnimationFrame(play)
    }
    frame = requestAnimationFrame(play)
  }
  for (const a of pages[overview].querySelectorAll<HTMLAnchorElement>('.places a')) {
    const slug = a.hash.slice(1)
    a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') point(slug) })
    a.addEventListener('pointerleave', () => point(''))
    a.addEventListener('focus', () => { if (a.matches(':focus-visible')) point(slug) })
    a.addEventListener('blur', () => point(''))
  }

  // --- The footer -------------------------------------------------------------------------------------------------------------------
  // The page glides there, see deck.ts. The drawing of the last page stays behind as a picture, and the canvas goes along to
  // the footer. Nothing is drawn on the way, so that it runs smoothly. When one is almost there, the city and its bridge rise
  // out of the water, and stay until one is back at the top.
  const bottom = pages.at(-1)!, screen = bottom.querySelector<HTMLElement>('.screen')!, panorama = bottom.querySelector<HTMLElement>('.panorama')!, photo = document.createElement('canvas')
  let below = false, risen = 0, lift = 0
  function skyline(at = risen) {
    risen = at
    const { width, height } = size(), up = ease(risen)
    const view: View = { at: [tall ? 70 : 46, 42, -30], wide: tall ? 330 : 600, high: tall ? 210 : 190, turn: -7, tilt: 4.6, far: tall ? 1.9 : 1, reach: 2400, rim: 10, haze: [1.25, 2.8] }
    const shot = shoot(view, tall ? { left: 0, right: 1, top: 0.6, bottom: 0.93 } : { left: 0, right: 1, top: 0.43, bottom: 0.9 }, width, height, [-1, 2, -1, 1], [0.05, 0.05, 0.05, 0.02])
    // The eye sinks while the city rises.
    shot[1] += (1 - up) * 34
    ink.uInk.value.copy(colour(INKS.footer))
    city.bridge.visible = true
    city.rise(risen)
    for (const id of Object.keys(CITY)) sites.get(id)!.root.position.y = GROUND_AT - 110 * (1 - up)
    paint({ id: 'footer', root: city.all, own: cityOwn, shot, wet: true, sun: 520 }, { over: false, sunX: 46 })
    city.bridge.visible = false
    city.rise(1)
    for (const id of Object.keys(CITY)) sites.get(id)!.root.position.y = GROUND_AT
  }
  /** How far down one has to be for it to begin. */
  const seenAt = () => Math.min(bottom.querySelector('footer')!.offsetTop, bottom.scrollHeight - bottom.clientHeight) * 0.9
  function raise(now: number) {
    lift = 0
    if (!below) return
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000), goal = still || risen || bottom.scrollTop > seenAt() ? 1 : 0
    last = now
    risen = still ? 1 : Math.min(1, risen + (goal * dt) / 1.9)
    fit(size().height, risen === goal ? dots : fast)
    skyline()
    if (risen !== goal) lift = requestAnimationFrame(raise)
  }
  function scrolled() {
    if (busy || current !== pages.length - 1) return
    const now = bottom.scrollTop > 1
    if (now !== below) {
      below = now
      document.documentElement.classList.toggle('below', below)
      cancelAnimationFrame(frame)
      frame = 0
      if (below) {
        paint(parts[0], { over: false })
        photo.width = canvas.width
        photo.height = canvas.height
        photo.getContext('2d')!.drawImage(canvas, 0, 0)
        screen.prepend(photo)
        panorama.append(canvas)
        risen = 0
        last = performance.now()
        raise(last)
      } else {
        ink.uInk.value.copy(inkOf(ids[current]))
        fit(size().height)
        paint(parts[0], { over: false })
        screen.prepend(canvas)
        photo.remove()
        wake()
      }
    } else if (below && !lift && !still && risen < 1 && bottom.scrollTop > seenAt()) {
      last = performance.now()
      lift = requestAnimationFrame(raise)
    }
  }
  bottom.addEventListener('scroll', scrolled, { passive: true })
  /** Back to the page above it, without a picture of that. */
  function leave() {
    below = false
    cancelAnimationFrame(lift)
    lift = 0
    document.documentElement.classList.remove('below')
    photo.remove()
  }

  // --- Being there ----------------------------------------------------------------------------------------------------------------
  function rest(index: number, fresh = false) {
    busy = false
    current = index
    pointed = ''
    leave()
    near.clear()
    canvas.style.visibility = 'visible'
    // The drawing belongs to the page now, and scrolls along with it.
    const holder = index ? pages[index].querySelector<HTMLElement>('.screen') ?? pages[index] : box
    if (canvas.parentElement !== holder) holder.prepend(canvas)
    document.documentElement.style.setProperty('--ink', INKS[ids[index]] ?? INKS.home)
    if (!index) {
      fit(size().height)
      if (fresh && !still) { lifted = 0; light.copy(MORNING) }
      doors(0, RESTING * lifted, doorway, false)
      follow()
      return
    }
    const { height } = size()
    fit(index === overview ? Math.max(height, pages[index].scrollHeight) : height)
    parts = picture(index, true)
    ink.uInk.value.copy(inkOf(ids[index]))
    if (index === overview) {
      for (const p of parts) if (!posed.has(p.id)) pose(p.id)
      plate(1)
      return
    }
    if (still) pose(ids[index])
    paint(parts[0], { over: false })
    if (fresh && !still) appear()
    else wake()
    scrolled()
  }
  /** Somebody comes straight to this page: the drawing is inked before it begins to move. */
  function appear() {
    const from = performance.now(), ink = (now: number) => {
      frame = 0
      if (busy || below) return
      const t = soft((now - from) / 700, 0, 1)
      if (t < 1) { paint(parts[0], { over: false, dim: t, thin: Math.min(1, t * 1.6) }); frame = requestAnimationFrame(ink) }
      else wake()
    }
    frame = requestAnimationFrame(ink)
  }

  // --- On the way -------------------------------------------------------------------------------------------------------------------
  /** Where there is still enough ink on one side of a picture, from -1 to 1. */
  const border = (shot: Shot, side: number, inwards: number) => (shot[FRAME + side] + inwards * shot[SOFT + side] * 0.5) * 2 - 1
  /** Takes the lines of a picture as they are now. */
  function take(into: typeof leaving, picture: Part[]) {
    into.count = 0
    into.inks.length = 0
    for (const p of picture) {
      aim(stage, p.shot)
      only(p.root)
      const c = p.clip, { width, height } = stage.view
      const within = c ? { left: (c.x / width) * 2 - 1, right: ((c.x + c.width) / width) * 2 - 1, top: 1 - (c.y / height) * 2, bottom: 1 - ((c.y + c.height) / height) * 2 } : { left: border(p.shot, 0, 1), right: border(p.shot, 1, -1), bottom: border(p.shot, 2, 1), top: border(p.shot, 3, -1) }
      collect(into, p.root, stage.camera, p.root === city.all ? inkOf(p.id) : p.own[0].own.uInk.value, within)
    }
  }

  function build(a: Part[], b: Part[], way: 1 | -1): Trip {
    take(leaving, a)
    take(coming, b)
    morph.set(leaving, coming, way, innerWidth < 760 ? 1700 : 2600)
    const show = (p: Part, dim: number, thin: number, over: boolean) => {
      if (p.root === city.all) ink.uInk.value.copy(inkOf(p.id))
      paint(p, { dim, thin, over, bare: dim <= 0 })
    }
    return {
      seconds: 1.3, swap: 0.6,
      draw(t) {
        const old = 1 - soft(t, 0, 0.2), fresh = soft(t, 0.77, 1)
        stage.clear()
        if (t < 0.75) a.forEach((p, i) => { show(p, old, 1 - soft(t, 0, 0.13), true); morph.draw(stage, t, 0, i) })
        if (t > 0.25) b.forEach((p, i) => { show(p, fresh, soft(t, 0.84, 1), true); morph.draw(stage, t, 1, i) })
      },
    }
  }

  /** From the plate to the page of one of its drawings. Backwards it is the same. */
  function open(plates: Part[], page: Part, back: boolean): Trip {
    const mine = plates.find((p) => p.id === page.id)!, others = plates.filter((p) => p !== mine), { width, height } = size(), from = mine.clip!
    let before = 0
    return {
      seconds: 1.1, swap: back ? 0.66 : 0.5,
      draw(t) {
        const u = back ? 1 - t : t, go = back ? 1 - ease(t) : ease(t), left = 1 - soft(u, 0, 0.3), grown = soft(u, 0.16, 0.34)
        if (!still) run(page.id, Math.max(0, t - before) * 1.1)
        before = t
        stage.clear()
        if (left > 0) for (const p of others) paint(p, { dim: left, thin: left })
        const shot = between(mine.shot, page.shot, go, { open: 0 }), late = soft(go, 0.86, 1)
        // The border of the page only matters when the drawing is almost in its place.
        for (let i = FRAME; i < SOFT + 4; i++) shot[i] = mine.shot[i] + (page.shot[i] - mine.shot[i]) * late
        const clip = { x: from.x * (1 - grown), y: from.y * (1 - grown), width: from.width + (width - from.width) * grown, height: from.height + (height - from.height) * grown }
        paint(mine, { shot, clip })
      },
    }
  }

  function flight(a: Part, b: Part): Trip {
    const far = Math.abs(a.shot[3] - b.shot[3]) / 95, A = inkOf(a.id), B = inkOf(b.id)
    return {
      seconds: Math.min(1.75, 1.3 + far * 0.1), swap: 0.68,
      draw(t) {
        const go = ease(t)
        ink.uInk.value.lerpVectors(A, B, soft(t, 0.2, 0.8))
        if (a.id === 'about') tower.apart(1 - snap(span(t, 0, 0.4)))
        if (b.id === 'about') tower.apart(snap(span(t, 0.6, 1)))
        const shot = between(a.shot, b.shot, go, { back: 14 + Math.min(120, 24 * far), up: Math.min(30, 6 * far) })
        paint(a, { over: false, shot, sunX: shot[AT] })
      },
    }
  }

  function enter(target: Part[], back: boolean): Trip {
    const toCity = target[0].root === city.all, own = inkOf(target[0].id), start = inkOf('home'), day = new Vector3(DAY.x / DAY.z, DAY.y / DAY.z, 1)
    // It begins with the letters and the light as they are, also when the name is still on its way out of the paper.
    const from = back ? NOON.clone() : light.clone(), up = RESTING * (back ? 1 : snap(lifted))
    if (back) goal.copy(NOON)
    lifted = 1
    return {
      seconds: 1.8, swap: back ? 0.93 : 0.74,
      draw(t) {
        const u = back ? 1 - t : t
        if (toCity) {
          const go = ease(span(u, 0.1, 1)), side = soft(u, 0.44, 0.78), late = soft(u, 0.5, 0.98), p = target[0], shot = between(first, p.shot, go, { up: 5, back: 24, open: 0 })
          // Once one has passed the doors the ink closes in: first at the sides, where the words will be, and then around the place.
          for (let i = FRAME; i < shot.length; i++) shot[i] = first[i] + (p.shot[i] - first[i]) * (i < PLACE ? side : late)
          shot[PLACE] = p.shot[PLACE]
          shot[PLACE + 1] = p.shot[PLACE + 1]
          shot[PLACE + 2] = first[PLACE + 2] * (p.shot[PLACE + 2] / first[PLACE + 2]) ** late
          if (p.id === 'about') tower.apart(snap(span(u, 0.66, 1)))
          ink.uInk.value.lerpVectors(start, own, late)
          // Until the ink closes in one sees the whole city, and nothing in it moves.
          paint(p, { over: false, shot, sun: late < 0.5 ? 520 : p.sun, calm: u < 0.6 })
        } else {
          stage.clear()
          for (const p of target) paint(p)
        }
        const z = 40 - 66 * soft(u, 0.2, 0.98)
        if (z < -14) return
        const shot = Float64Array.from(doorway)
        shot[2] = z
        shot[5] = z - 40
        light.lerpVectors(from, day, soft(u, 0, 0.3))
        doors(swing(span(u, 0.03, 0.86)), up + (1 - up) * soft(u, 0, 0.2), shot, true)
      },
    }
  }

  function travel(from: number, to: number): Trip {
    const A = ids[from], B = ids[to]
    busy = true
    pointed = ''
    cancelAnimationFrame(frame)
    frame = 0
    // What one sees now, in the window and not in the page
    const down = below ? 0 : pages[from].scrollTop
    leave()
    if (canvas.parentElement !== box) box.prepend(canvas)
    canvas.style.visibility = 'visible'
    fit(size().height, fast)
    const a = from === overview ? picture(from).map(regarded) : from ? picture(from) : []
    if (down && (tall || from === pages.length - 1) && from !== overview) for (const p of a) { p.shot = Float64Array.from(p.shot); p.shot[8] -= down / size().height }
    if (from === overview) near.clear()
    if (to === overview) for (const slug of Object.keys(THINGS)) { if (slug === A) posed.add(slug); else pose(slug) }
    // A drawing that one opens goes on with what it does. Everywhere else it starts from the beginning.
    else if (to && !(from === overview && !(B in CITY))) { begin(B); if (B in CITY) set(B, POSE[B]) }
    pages[to].scrollTop = 0
    const b = to ? picture(to) : []
    if (!from || !to) return enter(from ? a : b, !to)
    if (A in CITY && B in CITY) return flight(a[0], b[0])
    if (from === overview && !(B in CITY)) return open(a, b[0], false)
    if (to === overview && !(A in CITY)) return open(b, a[0], true)
    return build(a, b, to > from ? 1 : -1)
  }

  /** Draws the way out of the first page a few times. It gets as many dots as can be drawn sixty times a second. */
  function measureSpeed() {
    const gl = stage.renderer.getContext(), dot = new Uint8Array(4), about = picture(ids.indexOf('about'))[0]
    let best = Infinity
    for (let i = 0; i < 4; i++) {
      const from = performance.now()
      paint(about, { over: false, shot: first, sun: 520, calm: true })
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot)
      if (i) best = Math.min(best, performance.now() - from)
    }
    if (best > 10) fast = mostFast = Math.max(1, dots * Math.sqrt(10 / best))
  }

  resize()
  if (!weak) {
    // The graphics card gets everything that it needs, so that the first way does not have to wait for it.
    await stage.prepare()
    for (const p of [...picture(overview), ...picture(ids.indexOf('about'))]) { await step(); paint(p, { over: false }) }
    if (!exact) measureSpeed()
  }
  stage.clear()
  made(1)
  return {
    stage, travel, rest, words, resize, moves, skyline,
    get playing() { return playing },
    play(on: boolean) { playing = on; wake() },
  }
}
export type Show = Awaited<ReturnType<typeof createShow>>
