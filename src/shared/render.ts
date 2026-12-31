// The part of drawing a 3D scene that both heroes share.
import { WebGLRenderer } from 'three'

/**
 * True where the browser has no graphics card to use and works everything out on the processor. Everything that
 * moves is then drawn half as often, and edges are not smoothed, which is most of the work.
 */
export const gentle = (() => {
  const g = document.createElement('canvas').getContext('webgl2')
  if (!g) return true
  const info = g.getExtension('WEBGL_debug_renderer_info')
  const name = String(g.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : g.RENDERER))
  g.getExtension('WEBGL_lose_context')?.loseContext()
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)
})()

/** A renderer for a canvas with a see-through background. With `keep` a picture stays, so that parts of it can be drawn anew. */
export const createRenderer = (canvas: HTMLCanvasElement, keep = false) =>
  new WebGLRenderer({ canvas, antialias: !gentle, alpha: true, stencil: true, powerPreference: 'low-power', preserveDrawingBuffer: keep })

/**
 * Calls `step` and then `draw` for each picture for as long as `step` returns true, and then stops completely until
 * the next wake(). It also asks for a coarser picture when the machine cannot keep up. Without a
 * graphics card, `coarse` is how fine a moving picture is, and `pause` how many milliseconds lie between two.
 */
export function createLoop(renderer: WebGLRenderer, step: (time: number, dt: number) => boolean, draw: () => void, { coarse = 1, pause = 30 } = {}) {
  let ratio = gentle ? coarse : Math.min(2, devicePixelRatio), frame = 0, last = 0, on = true, seen = 0, slow = 0, fine = false
  renderer.setPixelRatio(ratio)

  function run(time: number) {
    frame = 0
    if (!on) return
    const gap = time - last
    // Half as often: the rest of the time it only waits for the next chance.
    if (gentle && gap < pause) return void (frame = requestAnimationFrame(run))
    last = time
    const more = step(time, Math.min(0.034, gap / 1000 || 0.016))
    if (fine === more) sharpen(!more)
    draw()
    if (!more) return
    watch(gap)
    frame = requestAnimationFrame(run)
  }
  /** What stands still is drawn once more at twice the size, so its edges are smooth there too. */
  function sharpen(next: boolean) {
    if (!gentle) return
    fine = next
    renderer.setPixelRatio(fine ? 2 : ratio)
  }
  function watch(gap: number) {
    // A quarter of a second is a covered window and not a slow machine.
    if (gap > 250 || ratio <= 0.75) return
    seen++
    if (gap > (gentle ? 48 : 26)) slow++
    if (seen < 40) return
    if (slow > 24) renderer.setPixelRatio((ratio = Math.max(0.75, ratio * 0.7)))
    seen = slow = 0
  }
  // A browser may take the graphics card away for a moment. What stood still has to be drawn again then.
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    step(performance.now(), 0.016)
    draw()
  })
  return {
    wake() {
      if (frame || !on) return
      last = performance.now() - 34
      frame = requestAnimationFrame(run)
    },
    /** Off while the next page covers the scene. */
    turn(next: boolean) {
      on = next
    },
    /** Draws one picture right away, unless pictures are being drawn already. */
    still() {
      if (frame) return
      step(performance.now(), 0.016)
      sharpen(true)
      draw()
    },
  }
}
