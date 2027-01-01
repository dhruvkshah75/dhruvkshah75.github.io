// The stage on which one page changes into the next.
//
// It lies above the whole site and is only there while a change is going on. Each change gets a picture of the page that
// goes and one of the page that comes, and a share from 0 to 1 that follows the scroll. At 0 it must look just like the
// first page, and at 1 just like the second. Lengths are pixels of the page: (0, 0, 0) is the middle of the screen, x goes
// to the right, y up, and z toward the viewer.
import { CanvasTexture, Color, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, PerspectiveCamera, Vector2, Vector3, WebGLRenderer, type Scene, type Texture } from 'three'
import type { Colours } from '../robot/colours.ts'
import type { Page } from '../shared/pages.ts'
import type { Place } from './board.ts'
import { paint, type Live } from './picture.ts'

/** What every change gets to work with. */
export interface Kit {
  w: number
  h: number
  /** How far the camera stands away. At z = 0 a pixel of the page is then just as large as it was. */
  far: number
  camera: PerspectiveCamera
  /** For the shaders, see shine.ts: both pages, the size, the colours, and what there is to be mirrored. */
  shared: Shared
}
export type Shared = ReturnType<typeof share>

/** Finds out where parts of a page are on the screen, and how round they are. */
export type Parts = (selector: string) => Place[]
export interface Change {
  scene: Scene
  /** Called before it starts, for a change that wants to take the pages apart along their own lines. */
  begin?(old: Parts, next: Parts): void
  set(t: number): void
  dispose?(): void
}
export interface Plan {
  make(kit: Kit): Change
  /** How long it takes when it runs by itself. */
  seconds: number
  /** When the next page takes over: the menu then belongs to it, and the page under the stage is exchanged. Half way, if nothing is said. */
  swap?: number
  /** From then on, and nearly to the end, there is nothing but the ground at the top, where the menu is. */
  bare?: number
  /** It does not need a picture of the page that goes, as it moves that page itself. */
  live?: boolean
}

const share = (around: { value: Texture | null }, c: Colours) => ({
  a: { value: null as Texture | null }, b: { value: null as Texture | null }, size: { value: new Vector2() }, far: { value: 1 }, dots: { value: 1 }, around,
  ...(Object.fromEntries((['mist', 'forest', 'violet', 'ink', 'moss', 'glow'] as const).map((name) => {
    // As they are on the page. Nothing is converted on the way.
    const { r, g, b } = new Color().setStyle(c[name], NoColorSpace)
    return [name, { value: new Vector3(r, g, b) }]
  })) as Record<'mist' | 'forest' | 'violet' | 'ink' | 'moss' | 'glow', { value: Vector3 }>),
})

/** A page cannot be finer than this many dots, or its picture would take too long. */
const DOTS = 5.6e6
/** So many pictures are kept: the page one is on and its neighbours, and where pages are longer than the screen both ends of one. */
const KEPT = 4

interface Picture {
  page: Page
  /** How far down the page was scrolled. */
  down: number
  g: CanvasRenderingContext2D
  texture: CanvasTexture
  /** What the drawing on it was like: see `state`. Empty while there is no picture yet. */
  as: string
  used: number
}

/** Tells whether a picture of the page is still right: a drawing that runs is a different one every time, and one that stands still is as it was after so many runs. */
const state = (body: HTMLElement) =>
  [...body.querySelectorAll<HTMLElement>('[data-sketch]')].map(({ childElementCount, dataset }) => `${childElementCount} ${dataset.on === 'true' ? performance.now() : dataset.runs}`).join() || 'still'

export type Stage = ReturnType<typeof createStage>

export function createStage(plans: Record<string, Plan>, colours: Colours, around: { value: Texture | null }, live: Live) {
  const canvas = document.createElement('canvas')
  canvas.className = 'changes'
  canvas.setAttribute('aria-hidden', 'true')
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setClearColor(0, 0)
  const camera = new PerspectiveCamera(40, 1, 1, 10), shared = share(around, colours)
  document.body.append(canvas)

  let w = 0, h = 0, fine = 0, scale = 1, count = 0, lost = false
  let pictures: Picture[] = []
  const made = new Map<string, Change>()
  /** Which change is on, between which pages. */
  let now = ''

  function resize() {
    const width = canvas.clientWidth, height = canvas.clientHeight
    if (width === w && height === h && fine === devicePixelRatio) return
    w = width
    h = height
    fine = devicePixelRatio
    scale = Math.min(2, devicePixelRatio, Math.sqrt(DOTS / (w * h)))
    ratio = scale
    renderer.setPixelRatio(ratio)
    renderer.setSize(w, h, false)
    const far = h / 2 / Math.tan((camera.fov * Math.PI) / 360)
    camera.aspect = w / h
    camera.near = far * 0.04
    camera.far = far * 8
    shared.size.value.set(w, h)
    shared.far.value = far
    shared.dots.value = scale
    for (const change of made.values()) change.dispose?.()
    made.clear()
    for (const p of pictures) {
      p.texture.dispose()
      p.g.canvas.width = 0
    }
    pictures = []
    now = ''
  }

  const bodyOf = (page: Page) => page.el.querySelector<HTMLElement>('.body')!
  /** How far down a page can be scrolled, at most so many pixels. */
  function limit(page: Page, down: number) {
    const long = page.el.querySelector<HTMLElement>('.stop')!.offsetHeight - h
    return long < 8 ? 0 : Math.round(Math.min(long, Math.max(0, down)))
  }
  const partsOf = (page: Page, down: number): Parts => (selector) => {
    const body = bodyOf(page), origin = body.getBoundingClientRect(), top = origin.top + limit(page, down)
    return [...body.querySelectorAll(selector)].map((el) => {
      const box = el.getBoundingClientRect()
      return { x: box.left - origin.left, y: box.top - top, w: box.width, h: box.height, round: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0 }
    })
  }

  /** The picture of a page, scrolled down by so many pixels. */
  function picture(page: Page, down: number) {
    const body = bodyOf(page)
    down = limit(page, down)
    let p = pictures.find((p) => p.page === page && p.down === down)
    if (!p) {
      p = pictures.length < KEPT ? undefined : pictures.reduce((a, b) => (a.used < b.used ? a : b))
      if (p) Object.assign(p, { page, down, as: '' })
      else {
        const sheet = document.createElement('canvas')
        sheet.width = Math.round(w * scale)
        sheet.height = Math.round(h * scale)
        const texture = new CanvasTexture(sheet)
        texture.colorSpace = NoColorSpace
        // The first row of it is the top of the page.
        texture.flipY = false
        texture.minFilter = LinearMipmapLinearFilter
        texture.magFilter = LinearFilter
        texture.anisotropy = 8
        p = { page, down, g: sheet.getContext('2d')!, texture, as: '', used: 0 }
        pictures.push(p)
      }
    }
    p.used = ++count
    // The robot never stands still for long.
    const as = page.index ? state(body) : String(count)
    if (p.as !== as) {
      paint(body, p.g, scale, down, getComputedStyle(page.el).getPropertyValue('--bg'), live)
      p.texture.needsUpdate = true
      p.as = as
    }
    return p.texture
  }

  function change(name: string) {
    let c = made.get(name)
    if (!c) made.set(name, (c = plans[name].make({ w, h, far: shared.far.value, camera, shared })))
    return c
  }

  // A machine that cannot keep up gets a coarser picture.
  let ratio = 1, before = 0, seen = 0, slow = 0
  function watch() {
    const time = performance.now(), gap = time - before
    before = time
    if (gap > 250 || ratio <= 0.8) return
    seen++
    if (gap > 24) slow++
    if (seen < 24) return
    if (slow > 12) renderer.setPixelRatio((ratio = Math.max(0.8, ratio * 0.72)))
    seen = slow = 0
  }

  canvas.addEventListener('webglcontextlost', () => {
    lost = true
    canvas.classList.remove('is-on')
  })

  return {
    canvas,
    get lost() { return lost },
    /**
     * Draws the change `name` from one page to another at `t`, and shows it. As a rule one leaves a page at its end and
     * comes to the next at its beginning; `left` and `right` are how far down one is if that is not so.
     */
    draw(name: string, from: Page, to: Page, t: number, left = Infinity, right = 0) {
      resize()
      const key = `${name} ${from.index} ${to.index}`, c = change(name)
      if (key !== now) {
        now = key
        before = 0
        if (!plans[name].live) shared.a.value = picture(from, left)
        shared.b.value = picture(to, right)
        c.begin?.(partsOf(from, left), partsOf(to, right))
      }
      camera.position.set(0, 0, shared.far.value)
      camera.rotation.set(0, 0, 0)
      camera.up.set(0, 1, 0)
      camera.updateProjectionMatrix()
      c.set(t)
      renderer.render(c.scene, camera)
      canvas.classList.add('is-on')
      watch()
    },
    rest() {
      if (!now) return
      now = ''
      canvas.classList.remove('is-on')
    },
    /** Gets everything ready for a change that may come next, while there is nothing else to do. */
    async prepare(name: string, from: Page, to: Page) {
      resize()
      if (now || lost) return
      if (!plans[name].live) shared.a.value = picture(from, Infinity)
      shared.b.value = picture(to, 0)
      await renderer.compileAsync(change(name).scene, camera)
      if (now || lost) return
      if (shared.a.value) renderer.initTexture(shared.a.value)
      renderer.initTexture(shared.b.value)
    },
    /** The pages have a new size, or look different. */
    forget() {
      for (const p of pictures) p.as = ''
    },
  }
}
