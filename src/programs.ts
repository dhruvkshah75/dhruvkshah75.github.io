// The six project panels. Each is a tiny model of what its project does, drawn on a
// 64 x 80 grid of status lights. tick() runs about ten times a second; poke() is a click.

export const LED = {
  off: 0x000000,
  dim: 0x15233a,
  low: 0x2a4566,
  slate: 0x4a7cb4,
  ice: 0xe4f0ff,
  alarm: 0xff4a2e,
} as const

/** Each project has its own light: on its panel, and in the spot above it. */
export const hues: Record<string, number> = {
  taskflow: 0x4f9dff,
  latentzip: 0x8f9bff,
  oxidrop: 0xff8250,
  gamesync: 0x3fd9a0,
  groundtruth: 0xff7a98,
  cfast: 0x35cfe6,
}

export const COLS = 64
export const ROWS = 80

/** RGBA bytes, bottom row first, ready to be a texture. */
export class Grid {
  readonly data = new Uint8Array(COLS * ROWS * 4).fill(255)

  /** y runs down from the top. */
  rect(x: number, y: number, w: number, h: number, color: number) {
    const x0 = Math.max(0, Math.round(x))
    const x1 = Math.min(COLS, Math.round(x + w))
    const y0 = Math.max(0, Math.round(y))
    const y1 = Math.min(ROWS, Math.round(y + h))
    for (let j = y0; j < y1; j++)
      for (let i = x0; i < x1; i++) {
        const k = ((ROWS - 1 - j) * COLS + i) * 4
        this.data[k] = color >> 16
        this.data[k + 1] = (color >> 8) & 255
        this.data[k + 2] = color & 255
      }
  }

  clear() {
    this.rect(0, 0, COLS, ROWS, LED.off)
  }

  box(x: number, y: number, w: number, h: number, color: number, inside: number = LED.off) {
    this.rect(x, y, w, h, color)
    this.rect(x + 1, y + 1, w - 2, h - 2, inside)
  }

  glyph(x: number, y: number, rows: string[], color: number) {
    rows.forEach((row, j) => [...row].forEach((c, i) => c === '#' && this.rect(x + i, y + j, 1, 1, color)))
  }
}

export interface Program {
  tick(g: Grid): void
  poke(x: number, y: number): void
}

const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]
const CHECK = ['....#', '...##', '#.##.', '###..', '.#...']
const CROSS = ['#...#', '.#.#.', '..#..', '.#.#.', '#...#']
const CROWN = ['#.#.#', '#####', '#####']

/** Tasks queue up, workers scale with the queue, a crashed worker's task is retried. */
function taskflow(): Program {
  const HUE = hues.taskflow
  const kinds = [LED.ice, HUE, LED.slate, 0x8fd8ff]
  const queue: number[] = Array.from({ length: 9 }, () => pick(kinds))
  const workers = Array.from({ length: 6 }, (_, i) => ({ up: i < 2, down: 0, task: 0, left: 0, total: 1 }))
  const slot = (i: number) => ({ x: 4 + (i % 2) * 29, y: 32 + Math.floor(i / 2) * 15 })
  let leader = 0
  let done = 0
  let t = 0
  return {
    tick(g) {
      t++
      if (queue.length < 24 && Math.random() < 0.3 + 0.28 * Math.sin(t / 38)) queue.push(pick(kinds))
      if (t % 4 === 0) {
        const want = Math.min(6, Math.max(1, Math.ceil(queue.length / 3)))
        const up = workers.filter((w) => w.up).length
        const spare = up < want ? workers.find((w) => !w.up && !w.down) : undefined
        const idle = up > want ? workers.findLast((w) => w.up && !w.task) : undefined
        if (spare) spare.up = true
        if (idle) idle.up = false
      }
      for (const w of workers) {
        if (w.down) w.down--
        if (w.task && --w.left <= 0) {
          w.task = 0
          done++
        } else if (w.up && !w.task && queue.length) {
          w.task = queue.shift()!
          w.left = w.total = 14 + Math.floor(Math.random() * 16)
        }
      }
      if (!workers[leader].up) leader = Math.max(0, workers.findIndex((w) => w.up))

      g.clear()
      for (let i = 0; i < 28; i++) g.rect(4 + i * 2, 3, 1, 1, i < done % 29 ? HUE : LED.dim)
      queue.forEach((c, i) => g.rect(4 + (i % 8) * 7, 21 - Math.floor(i / 8) * 7, 6, 5, c))
      for (let x = 4; x < 60; x += 3) g.rect(x, 28, 1, 1, LED.low)
      workers.forEach((w, i) => {
        const { x, y } = slot(i)
        if (w.down) {
          g.box(x, y, 27, 13, LED.alarm)
          g.glyph(x + 11, y + 4, CROSS, LED.alarm)
        } else if (w.up) {
          g.box(x, y, 27, 13, LED.low)
          if (w.task) g.rect(x + 2, y + 2, 23 * (1 - w.left / w.total) + 1, 9, w.task)
          if (i === leader) g.glyph(x + 20, y + 3, CROWN, w.task && w.left / w.total < 0.25 ? LED.off : LED.ice)
        } else for (let k = 0; k < 27; k += 2) g.rect(x + k, y + 12, 1, 1, LED.dim)
      })
    },
    poke(x, y) {
      const hit = workers.find((w, i) => {
        const s = slot(i)
        return w.up && x >= s.x && x < s.x + 27 && y >= s.y && y < s.y + 13
      })
      if (hit) {
        if (hit.task) queue.unshift(hit.task)
        Object.assign(hit, { up: false, task: 0, down: 24 })
      } else while (queue.length < 24) queue.push(pick(kinds))
    },
  }
}

/** A photo shrinks to a few numbers and comes back. The bars are the measured average sizes. */
function latentzip(): Program {
  const W = 56
  const H = 46
  // The photo: a moon over hills and water.
  const photo = (u: number, v: number): number => {
    const far = 27 + 4 * Math.sin(u / 8)
    const near = 32 + 5 * Math.sin(u / 6 + 2.2)
    const moon = Math.hypot(u - 37, v - 15)
    if (v > 38) return Math.abs(u - 37) < 9 - (v % 3) * 2 && v % 2 ? LED.ice : (v + Math.floor(u / 6)) % 4 ? 0x14263c : LED.slate
    if (v > near) return 0x0d1a2a
    if (v > far) return 0x1f3a58
    if (moon < 8.5) return Math.hypot(u - 34.500, v - 13) < 2 || Math.hypot(u - 40, v - 18) < 1.600 ? 0xb4c6dc : LED.ice
    if (moon < 12) return 0x46688f
    if ((u * 7 + v * 13) % 71 === 0) return LED.ice
    return v < 9 ? 0x101f36 : v < 18 ? 0x193354 : 0x2b5078
  }
  // Fixed, mostly-zero values: what the encoder leaves behind.
  const latent = Array.from({ length: 80 }, (_, i) => ((i * 37) % 11 < 3 ? pick([LED.ice, hues.latentzip, 0x6fb7e8]) : LED.dim))
  let t = 0
  return {
    tick(g) {
      t = (t + 1) % 130
      // 1 = full photo, 0 = latent
      const open = t < 34 ? 1 : t < 56 ? 1 - (t - 34) / 22 : t < 90 ? 0 : t < 112 ? (t - 90) / 22 : 1
      const w = Math.round(12 + (W - 12) * open)
      const h = Math.round(10 + (H - 10) * open)
      const x0 = Math.round(32 - w / 2)
      const y0 = Math.round(28 - h / 2)
      g.clear()
      for (const [cx, cy] of [[x0 - 2, y0 - 2], [x0 + w + 1, y0 - 2], [x0 - 2, y0 + h + 1], [x0 + w + 1, y0 + h + 1]]) {
        const sx = cx < x0 ? 1 : -1
        const sy = cy < y0 ? 1 : -1
        for (let k = 0; k < 4; k++) {
          g.rect(cx + sx * k, cy, 1, 1, hues.latentzip)
          g.rect(cx, cy + sy * k, 1, 1, hues.latentzip)
        }
      }
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const block = open > 0.75 ? 1 : open > 0.4 ? 3 : 6
          const u = Math.floor(((i / w) * W) / block) * block
          const v = Math.floor(((j / h) * H) / block) * block
          g.rect(x0 + i, y0 + j, 1, 1, open > 0 ? photo(u, v) : latent[(Math.floor(j / 1.25) * 10 + Math.floor(i / 1.2)) % 80])
        }
      for (const [i, len, color] of [
        [0, 56, LED.low],
        [1, 37, LED.slate],
        [2, 26, hues.latentzip],
      ])
        g.rect(4, 59 + i * 6, len, 4, color)
    },
    poke() {
      if (t < 34 || t >= 112) t = 34
      else if (t < 90) t = 90
    },
  }
}

/** A file leaves the laptop in pieces and lands on the phone, over local Wi-Fi only. */
function oxidrop(): Program {
  const colors = [hues.oxidrop, LED.ice, 0x7fb8ff]
  const TOTAL = 72
  let color: number = hues.oxidrop
  let sent = 0
  let landed = 0
  let rest = 0
  let t = 0
  let flying: number[] = []
  const reset = () => {
    color = pick(colors.filter((c) => c !== color))
    sent = landed = rest = 0
    flying = []
  }
  return {
    tick(g) {
      t++
      flying = flying.map((p) => p + 0.075).filter((p) => p < 1 || (landed++, false))
      if (sent < TOTAL && t % 2 === 0) {
        flying.push(0)
        sent++
      }
      if (landed >= TOTAL && ++rest > 22) reset()

      g.clear()
      const wave = (t / 2) % 8
      for (let x = 8; x < COLS; x++)
        for (let y = 0; y < 50; y++) {
          const d = Math.hypot(x - 14, y - 52)
          if (d > 9 && d < 52 && (d - wave + 80) % 8 < 1 && x > 14) g.rect(x, y, 1, 1, d < 30 ? LED.low : LED.dim)
        }
      g.box(3, 48, 29, 21, LED.slate)
      g.rect(1, 69, 33, 3, LED.slate)
      g.rect(6, 64, 23, 2, LED.dim)
      g.rect(6, 64, (23 * sent) / TOTAL, 2, color)
      for (let i = 0; i < TOTAL - sent; i++) g.rect(7 + (i % 11) * 2, 61 - Math.floor(i / 11) * 2, 1, 1, color)
      g.box(41, 12, 19, 37, LED.slate)
      g.rect(48, 47, 5, 1, LED.off)
      for (let i = 0; i < landed; i++) g.rect(43 + (i % 6) * 2.5, 42 - Math.floor(i / 6) * 2.300, 2, 2, color)
      if (rest) g.glyph(48, 27, CHECK, LED.off)
      for (const p of flying) {
        const q = 1 - p
        g.rect(q * q * 18 + 2 * q * p * 18 + p * p * 49, q * q * 50 + 2 * q * p * 2 + p * p * 26, 3, 3, color)
      }
    },
    poke: reset,
  }
}

/** Two players in an arena. The faded squares are where a lagging client last saw them. */
function gamesync(): Program {
  const FIELD = { x0: 2, y0: 12, x1: 62, y1: 78 }
  const spot = () => ({ x: 5 + Math.random() * 50, y: 16 + Math.random() * 54 })
  const player = (color: number, ghost: number) => ({ ...spot(), to: spot(), color, ghost, score: 0, hurt: 0, trail: [] as { x: number; y: number }[] })
  const players = [player(hues.gamesync, 0x17503c), player(LED.ice, 0x3a4c63)]
  let shots: { x: number; y: number; vx: number; vy: number; by: number }[] = []
  let t = 0
  const shoot = (by: number) => {
    const from = players[by]
    const at = players[1 - by]
    const d = Math.hypot(at.x - from.x, at.y - from.y) || 1
    shots.push({ x: from.x + 2, y: from.y + 2, vx: ((at.x - from.x) / d) * 2.4, vy: ((at.y - from.y) / d) * 2.4, by })
  }
  return {
    tick(g) {
      t++
      players.forEach((p, i) => {
        const dx = p.to.x - p.x
        const dy = p.to.y - p.y
        const d = Math.hypot(dx, dy)
        if (d < 2) p.to = spot()
        else {
          p.x += (dx / d) * 1.1
          p.y += (dy / d) * 1.1
        }
        p.trail.push({ x: p.x, y: p.y })
        if (p.trail.length > 9) p.trail.shift()
        if (p.hurt) p.hurt--
        if ((t + i * 9) % 18 === 0) shoot(i)
      })
      shots = shots.filter((s) => {
        s.x += s.vx
        s.y += s.vy
        const foe = players[1 - s.by]
        if (Math.abs(s.x - foe.x - 2.5) < 3 && Math.abs(s.y - foe.y - 2.5) < 3) {
          foe.hurt = 6
          if (++players[s.by].score > 5) players.forEach((p) => (p.score = 0))
          return false
        }
        return s.x > FIELD.x0 && s.x < FIELD.x1 && s.y > FIELD.y0 && s.y < FIELD.y1
      })

      g.clear()
      g.box(1, 11, 62, 68, LED.dim)
      for (let x = 7; x < 62; x += 7) for (let y = 17; y < 78; y += 7) g.rect(x, y, 1, 1, LED.dim)
      for (let i = 0; i < 5; i++) {
        g.rect(2 + i * 5, 3, 4, 4, i < players[0].score ? hues.gamesync : LED.dim)
        g.rect(58 - i * 5, 3, 4, 4, i < players[1].score ? LED.ice : LED.dim)
      }
      for (const p of players) g.rect(p.trail[0].x, p.trail[0].y, 6, 6, p.ghost)
      for (const s of shots) g.rect(s.x, s.y, 2, 2, 0x9fe8ff)
      for (const p of players) {
        g.rect(p.x, p.y, 6, 6, p.hurt % 2 ? LED.alarm : p.color)
        g.rect(p.x + 1, p.y + 2, 1, 2, LED.off)
        g.rect(p.x + 4, p.y + 2, 1, 2, LED.off)
      }
    },
    poke(x, y) {
      players[0].to = { x: Math.min(55, Math.max(3, x - 3)), y: Math.min(71, Math.max(13, y - 3)) }
      shoot(0)
    },
  }
}

/** Top: the world. Bottom: what the agent believes. It walks, compares, and revises. */
function groundtruth(): Program {
  const N = 32
  const rooms = [0x23395a, LED.slate, 0x8fb4dc, 0xa64a63]
  const world: number[] = Array.from({ length: N }, () => pick(rooms))
  const belief: number[] = [...world]
  const cell = (i: number) => {
    const r = Math.floor(i / 8)
    return { x: 4 + (r % 2 ? 7 - (i % 8) : i % 8) * 7, y: r * 8 }
  }
  const flip = (map: number[], i: number) => (map[i] = pick(rooms.filter((r) => r !== map[i])))
  let at = 0
  let conflict = 0
  let t = 0
  flip(world, 5)
  flip(world, 19)
  return {
    tick(g) {
      t++
      if (t % 24 === 0) flip(world, Math.floor(Math.random() * N))
      if (conflict) {
        if (--conflict === 0) belief[at] = world[at]
      } else if (t % 2 === 0) {
        at = (at + 1) % N
        if (world[at] !== belief[at]) conflict = 12
      }
      g.clear()
      const { x, y } = cell(at)
      const frame = conflict ? LED.alarm : LED.ice
      if (conflict) g.rect(x + 2, 4 + y, 3, 42, conflict % 4 < 2 ? LED.alarm : LED.ice)
      for (const [map, top] of [
        [world, 4],
        [belief, 45],
      ] as const) {
        map.forEach((c, i) => {
          const p = cell(i)
          g.rect(p.x, top + p.y, 6, 7, c)
        })
        g.rect(x - 1, top + y - 1, 8, 9, frame)
        g.rect(x, top + y, 6, 7, map[at])
      }
      for (let i = 4; i < 60; i += 3) g.rect(i, 39, 1, 1, LED.low)
    },
    poke(x, y) {
      const map = y < 40 ? world : belief
      const top = y < 40 ? 4 : 45
      const i = map.findIndex((_, k) => {
        const c = cell(k)
        return x >= c.x && x < c.x + 7 && y >= top + c.y && y < top + c.y + 8
      })
      if (i >= 0) flip(map, i)
    },
  }
}

/** Compile, then run each sample: time bar, memory bar, verdict. */
function cfast(): Program {
  let compile = 0
  let tests: { need: number; ran: number; mem: number; ok: boolean }[] = []
  let rest = 0
  const start = (bug: boolean) => {
    compile = 18
    rest = 0
    const wrong = bug ? Math.floor(Math.random() * 6) : -1
    tests = Array.from({ length: 6 }, (_, i) => ({ need: 6 + Math.floor(Math.random() * 13), ran: 0, mem: 6 + Math.random() * 22, ok: i !== wrong }))
  }
  start(false)
  return {
    tick(g) {
      const running = compile ? undefined : tests.find((r) => r.ran < r.need)
      if (compile) compile--
      else if (running) running.ran++
      else if (++rest > 34) start(Math.random() < 0.4)
      const verdict = rest ? (tests.every((r) => r.ok) ? hues.cfast : LED.alarm) : LED.dim

      g.clear()
      for (let x = 4; x < 60; x++) if (!compile || (x + compile * 2) % 6 < 3) g.rect(x, 4, 1, 4, compile ? hues.cfast : rest ? verdict : LED.low)
      tests.forEach((r, i) => {
        const y = 14 + i * 11
        const done = r.ran >= r.need
        g.rect(4, y + 1, 5, 6, r === running ? LED.ice : LED.low)
        g.rect(12, y + 1, 36, 4, LED.dim)
        g.rect(12, y + 1, (36 * r.ran) / 20, 4, r.ok ? hues.cfast : LED.alarm)
        if (r.ran) g.rect(12, y + 6, (r.mem * r.ran) / r.need, 1, LED.slate)
        g.rect(51, y, 9, 8, done ? (r.ok ? hues.cfast : LED.alarm) : LED.dim)
        if (done) g.glyph(53, y + 1, r.ok ? CHECK : CROSS, LED.off)
      })
    },
    poke: () => start(Math.random() < 0.6),
  }
}

export const programs: Record<string, () => Program> = { taskflow, latentzip, oxidrop, gamesync, groundtruth, cfast }
