// Keeps the picture moving: fewer pixels when frames are late, more when there is room.

/** GPU time queries are optional in WebGL; without them only late frames are used. */
interface TimerQuery {
  readonly TIME_ELAPSED_EXT: number
  readonly GPU_DISJOINT_EXT: number
}

const STEADY = 1.6

export class Pace {
  ratio: number
  private cap: number
  private readonly gl: WebGL2RenderingContext
  private readonly timer: TimerQuery | null
  private query: WebGLQuery | null = null
  private open = false
  private gpu = 0
  private late = 0
  private steady = 0

  constructor(gl: WebGL2RenderingContext, cap: number) {
    this.gl = gl
    this.cap = this.ratio = cap
    this.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerQuery | null
  }

  /** Before anyone is watching: draw a few frames flat out and start near the right size. */
  calibrate(draw: () => void) {
    const { gl } = this
    const pixel = new Uint8Array(4)
    const cost = () => {
      const from = performance.now()
      draw()
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      return performance.now() - from
    }
    // the first frames pay for setting up, and the fastest one shows what the device can do
    for (let i = 0; i < 5; i++) cost()
    const best = Math.min(cost(), cost(), cost(), cost())
    if (best > 13) this.ratio = Math.max(0.65, this.ratio * Math.sqrt(12 / best))
  }

  begin() {
    if (!this.timer || this.query) return
    this.query = this.gl.createQuery()
    if (!this.query) return
    this.gl.beginQuery(this.timer.TIME_ELAPSED_EXT, this.query)
    this.open = true
  }

  /** Call once per frame with the time since the last one. True if `ratio` changed. */
  end(gap: number): boolean {
    const { gl, timer } = this
    if (this.open) {
      gl.endQuery(timer!.TIME_ELAPSED_EXT)
      this.open = false
    } else if (this.query && gl.getQueryParameter(this.query, gl.QUERY_RESULT_AVAILABLE)) {
      if (!gl.getParameter(timer!.GPU_DISJOINT_EXT)) {
        const ms = gl.getQueryParameter(this.query, gl.QUERY_RESULT) / 1e6
        this.gpu += (ms - this.gpu) * (this.gpu ? 0.25 : 1)
      }
      gl.deleteQuery(this.query)
      this.query = null
    }

    // a tab coming back from the background is not a slow device
    if (gap > 0.25) return false
    if (gap > 1 / 46) {
      this.late++
      this.steady = 0
    } else {
      this.late = Math.max(0, this.late - 0.34)
      this.steady += gap
    }
    if (this.late > 14 && this.ratio > 0.65) {
      // remember what was too much, so it does not climb straight back
      this.cap = Math.min(this.cap, this.ratio * 0.95)
      this.ratio = Math.max(0.65, this.ratio * 0.84)
      this.late = this.steady = 0
      return true
    }
    if (this.steady > STEADY && this.gpu > 0 && this.gpu < 10 && this.ratio < this.cap - 0.01) {
      this.ratio = Math.min(this.cap, this.ratio * 1.14)
      this.steady = 0
      return true
    }
    return false
  }
}
