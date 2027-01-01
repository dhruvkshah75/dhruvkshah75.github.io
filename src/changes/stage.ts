// The stage on which one page changes into the next.
//
// It lies above the whole site and is only there while a change is going on. Each change gets a picture of the page that
// goes and one of the page that comes, and a share from 0 to 1 that follows the scroll. At 0 it must look just like the
// first page, and at 1 just like the second. Lengths are pixels of the page: (0, 0, 0) is the middle of the screen, x goes
// to the right, y up, and z toward the viewer.
import { CanvasTexture, Color, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, PerspectiveCamera, Vector2, Vector3, WebGLRenderer, type Scene, type Texture } from 'three'
import type { Colours } from '../robot/colours.ts'
import type { Page } from '../shared/pages.ts'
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
  /** Where the parts of the next page are, for a change that wants to cut it up along them. */
  parts(selector: string): { x: number; y: number; w: number; h: number }[]
}
export type Shared = ReturnType<typeof share>

export interface Change {
  scene: Scene
  set(t: number): void
  dispose?(): void
}
export interface Plan {
  make(kit: Kit): Change
  /** How long it takes when it runs by itself. */
  seconds: number
  /** When the page underneath may be exchanged, because nothing of it can be seen. */
  swap?: number
  /** In between there is nothing but the ground at the top, where the menu is. */
  bare?: boolean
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
  end: boolean
  g: CanvasRenderingContext2D
  texture: CanvasTexture
  /** What the drawing on it was like: see `state`. Empty while there is no picture yet. */
  as: string
  used: number
}

/** Changes whenever a drawing on the page has run since, or has only now been put there. */
const state = (body: HTMLElement) => [...body.querySelectorAll<HTMLElement>('[data-sketch]')].map((el) => `${el.childElementCount} ${el.dataset.runs ?? 0}`).join() || 'still'

export type Stage = ReturnType<typeof createStage>

export function createStage(plans: Record<string, Plan>, colours: Colours, around: { value: Texture | null }, live: Live) {
  const canvas = document.createElement('canvas')
  canvas.className = 'changes'
  canvas.setAttribute('aria-hidden', 'true')
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setClearColor(0, 0)
  const camera = new PerspectiveCamera(40, 1, 1, 10), shared = share(around, colours)
  document.body.append(canvas)

  let w = 0, h = 0, scale = 1, count = 0, lost = false
  let pictures: Picture[] = []
  const made = new Map<string, Change>()
  /** Which change is on, between which pages. */
  let now = ''

  function resize() {
    const width = canvas.clientWidth, height = canvas.clientHeight
    if (width === w && height === h) return
    w = width
    h = height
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
    for (const p of pictures) p.texture.dispose()
    pictures = []
    now = ''
  }

  /** The picture of a page: how it looks when one comes to it, or when one leaves it at its end. */
  function picture(page: Page, end: boolean) {
    const body = page.el.querySelector<HTMLElement>('.body')!, long = body.offsetHeight - h
    if (long < 8) end = false
    let p = pictures.find((p) => p.page === page && p.end === end)
    if (!p) {
      p = pictures.length < KEPT ? undefined : pictures.reduce((a, b) => (a.used < b.used ? a : b))
      if (p) Object.assign(p, { page, end, as: '' })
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
        p = { page, end, g: sheet.getContext('2d')!, texture, as: '', used: 0 }
        pictures.push(p)
      }
    }
    p.used = ++count
    // The robot never stands still for long.
    const as = page.index ? state(body) : String(count)
    if (p.as !== as) {
      paint(body, p.g, scale, end ? long : 0, getComputedStyle(page.el).getPropertyValue('--bg'), live)
      p.texture.needsUpdate = true
      p.as = as
    }
    return p.texture
  }

  function change(name: string, to: Page) {
    let c = made.get(name)
    if (!c) {
      const body = to.el.querySelector('.body')!
      c = plans[name].make({
        w, h, far: shared.far.value, camera, shared,
        parts: (selector) => {
          const origin = body.getBoundingClientRect()
          return [...body.querySelectorAll(selector)].map((el) => {
            const box = el.getBoundingClientRect()
            return { x: box.left - origin.left, y: box.top - origin.top, w: box.width, h: box.height }
          })
        },
      })
      made.set(name, c)
    }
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
    /** Draws the change `name` from one page to another at `t`, and shows it. */
    draw(name: string, from: Page, to: Page, t: number) {
      resize()
      const key = `${name} ${from.index} ${to.index}`
      if (key !== now) {
        now = key
        before = 0
        if (!plans[name].live) shared.a.value = picture(from, true)
        shared.b.value = picture(to, false)
      }
      camera.position.set(0, 0, shared.far.value)
      camera.rotation.set(0, 0, 0)
      camera.up.set(0, 1, 0)
      camera.updateProjectionMatrix()
      const c = change(name, to)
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
      if (!plans[name].live) shared.a.value = picture(from, true)
      shared.b.value = picture(to, false)
      await renderer.compileAsync(change(name, to).scene, camera)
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
