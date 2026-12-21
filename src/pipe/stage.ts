import * as THREE from 'three'

export type Tone = 'dark' | 'light'

/** What a page draws behind its words. */
export interface Scene {
  tone: Tone
  /** Where the page's bar stands, 0 to 1 across the window. */
  readonly bar: number
  resize(width: number, height: number): void
  update(time: number, dt: number): void
  draw(): void
  /** The page's button, or a click on the scene. */
  act?(): void
}

/** The pointer, shared by every scene: -1 to 1 both ways, and an eased copy. */
export const pointer = { x: 0, y: 0, ex: 0, ey: 0, on: false }

/** While a page is opening its camera swings into place. 1 is still outside, 0 is at rest. */
export const swing = { k: 0 }

export function createStage(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.setScissorTest(true)
  let scale = 1
  let width = 1
  let height = 1
  let scenes: Scene[] = []

  /** The opening between two pages, as fractions of the window. `inside` shows through it. */
  const door = { left: 0, right: 1, reach: 1, outside: -1, inside: -1, incoming: -1, swing: 0 }

  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5) * scale)
    renderer.setSize(width, height, false)
    for (const s of scenes) s.resize(width, height)
  }

  function draw(time: number, dt: number) {
    pointer.ex = THREE.MathUtils.damp(pointer.ex, pointer.x, 4, dt)
    pointer.ey = THREE.MathUtils.damp(pointer.ey, pointer.y, 4, dt)
    const show = (i: number) => {
      swing.k = i === door.incoming ? door.swing : 0
      scenes[i].update(time, dt)
      scenes[i].draw()
    }
    if (door.outside >= 0) {
      renderer.setScissor(0, 0, width, height)
      show(door.outside)
    }
    const w = (door.right - door.left) * width, y = ((1 - door.reach) / 2) * height
    if (door.inside < 0 || w <= 0 || door.reach <= 0) return
    // Between two dark pages, or two light ones, the opening needs edges to be seen.
    if (door.outside >= 0 && scenes[door.outside].tone === scenes[door.inside].tone) {
      renderer.setScissor(door.left * width - 5, y, w + 10, door.reach * height)
      renderer.setClearColor(scenes[door.inside].tone === 'dark' ? '#fff' : '#000')
      renderer.clear()
    }
    renderer.setScissor(door.left * width, y, w, door.reach * height)
    show(door.inside)
  }

  return {
    renderer, door, resize, draw,
    set scenes(list: Scene[]) {
      scenes = list
      resize()
    },
    get scenes() {
      return scenes
    },
    /** Draws every scene once, a single pixel of it, so nothing has to be built when its page opens. */
    warm() {
      renderer.setScissor(0, 0, 1, 1)
      for (const s of scenes) {
        s.update(0, 0)
        s.draw()
      }
    },
    ease(by: number) {
      scale = Math.max(0.55, scale * by)
      resize()
    },
  }
}
export type Stage = ReturnType<typeof createStage>
