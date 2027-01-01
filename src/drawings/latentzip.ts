// LatentZip: a photo crumbles into its pixels, and they fall into three jars. For the same quality JPEG needs the most
// of them, WebP fewer, and .lz the fewest. Then the .lz jar is opened, and the same picture is put together again from
// what was in it. The jars are filled to scale: an .lz file is 53% smaller than JPEG and 28% smaller than WebP.
import { seeded } from '../shared/random.ts'
import { block, clamp, mix, part, pop, write, type Drawing, type Look, type Paper } from './kit.ts'

const LOOP = 11.2, ACROSS = 6
/** How many pixels each jar takes. */
const COUNT = [54, Math.round((54 * 0.47) / 0.72), Math.round(54 * 0.47)], NAMES = ['JPEG', 'WebP', '.lz'], LZ = 2
const COLS = 12, ROWS = 10, FROM = 1, EACH = 0.026, FALL = 0.72, OPEN = 7
const WORDS: [number, string][] = [[1, 'One photo'], [4.9, 'Pack it'], [OPEN, 'Compare'], [8.75, 'Open the .lz'], [LOOP, 'Same picture']]

/** Which jar each falling pixel goes to, and its place in there. All three fill at the same speed, each until it has enough. */
const DROPS: { jar: number; seat: number }[] = []
for (let seat = 0; seat < COUNT[0]; seat++) for (const jar of [0, 1, 2]) if (seat < COUNT[jar]) DROPS.push({ jar, seat })
/** When the last pixel of each jar has come down. */
const FULL = COUNT.map((n, jar) => FROM + DROPS.findIndex((d) => d.jar === jar && d.seat === n - 1) * EACH + FALL)

/** Mountains and a sun, painted once and then only copied. */
function paint(look: Look, w: number, h: number) {
  const canvas = document.createElement('canvas'), scale = Math.min(2, devicePixelRatio)
  canvas.width = Math.max(COLS, Math.round((w * scale) / COLS) * COLS)
  canvas.height = Math.max(ROWS, Math.round((h * scale) / ROWS) * ROWS)
  const g = canvas.getContext('2d', { willReadFrequently: true })!, u = Math.min(w, h * 1.2), rim = u * 0.035
  g.scale(canvas.width / w, canvas.height / h)
  const shape = (colour: string, points: number[][]) => {
    g.fillStyle = colour
    g.beginPath()
    for (const [x, y] of points) g.lineTo(x * w, y * h)
    g.fill()
  }
  g.fillStyle = look.paper
  g.beginPath()
  g.roundRect(0, 0, w, h, rim * 2)
  g.fill()
  g.beginPath()
  g.roundRect(rim, rim, w - rim * 2, h - rim * 2, rim)
  g.clip()
  g.fillStyle = look.soft
  g.fillRect(0, 0, w, h)
  g.fillStyle = look.pop
  g.beginPath()
  g.arc(w * 0.67, h * 0.36, u * 0.15, 0, 7)
  g.fill()
  shape(look.ink, [[-0.1, 1], [0, 0.72], [0.14, 0.5], [0.24, 0.6], [0.4, 0.34], [0.58, 0.63], [0.7, 0.53], [0.86, 0.7], [1, 0.58], [1.1, 1]])
  // Snow on the highest one
  shape(look.paper, [[0.4, 0.34], [0.468, 0.449], [0.432, 0.432], [0.402, 0.486], [0.374, 0.436], [0.335, 0.448]])
  g.fillStyle = look.ground
  g.beginPath()
  g.moveTo(-1, h)
  g.lineTo(-1, h * 0.8)
  g.bezierCurveTo(w * 0.25, h * 0.62, w * 0.45, h * 0.95, w * 0.7, h * 0.78)
  g.bezierCurveTo(w * 0.82, h * 0.7, w * 0.93, h * 0.72, w + 1, h * 0.76)
  g.lineTo(w + 1, h)
  g.fill()
  for (const [x, y, s] of [[0.17, 0.86, 1.1], [0.28, 0.9, 0.8]]) shape(look.pop, [[x, y - (u * 0.2 * s) / h], [x + (u * 0.055 * s) / w, y], [x - (u * 0.055 * s) / w, y]])
  return canvas
}

export const latentzip = (): Drawing => {
  const random = seeded(8)
  /** Small differences between the pixels, so that they do not lie like bricks. */
  const loose = DROPS.map(() => ({ x: random() - 0.5, turn: random() * 1.6 - 0.8, out: random() }))
  /** The order in which the photo crumbles: from the bottom up. */
  const order = Array.from({ length: COLS * ROWS }, (_, i) => i).map((i) => ({ i, at: ROWS - Math.floor(i / COLS) + random() * 1.9 })).sort((a, b) => a.at - b.at).map(({ i }) => i)
  const gone = Array(COLS * ROWS).fill(0) as number[]
  order.forEach((i, k) => (gone[i] = FROM + Math.min(k, DROPS.length + 2) * EACH))
  /** Where each pixel of the .lz jar goes, spread evenly, and when every tile of the photo comes back around it. */
  const spots = Array.from({ length: COUNT[LZ] }, (_, k) => ({ c: ((k % 5) + 0.5) * (COLS / 5) - 0.5, r: (Math.floor(k / 5) + 0.5) * (ROWS / Math.ceil(COUNT[LZ] / 5)) - 0.5 }))
  const rises = (k: number) => OPEN + 0.25 + (COUNT[LZ] - 1 - k) * 0.034
  const back = gone.map((_, i) => Math.min(...spots.map((s, k) => rises(k) + 0.55 + Math.hypot(s.c - (i % COLS), s.r - Math.floor(i / COLS)) * 0.055)))

  let photo: HTMLCanvasElement | null = null, painted = '', colours: string[] = [], x0 = 0, y0 = 0, W = 0, H = 0, left = 0, line = 0
  let jars: { x: number }[] = [], floor = 0, jw = 0, jh = 0, grain = 0

  const seat = (jar: number, n: number, off: { x: number }) => {
    const row = Math.floor(n / ACROSS), col = n % ACROSS
    return { x: jars[jar].x + (col - (ACROSS - 1) / 2 + (row % 2 ? 0.16 : -0.16) + off.x * 0.2) * grain * 0.96, y: floor - jw * 0.06 - (row + 0.5) * grain * 0.93 }
  }
  /** The glass of a jar, as a path. */
  function glass(g: CanvasRenderingContext2D, x: number) {
    const top = floor - jh, neck = jh * 0.09, r = jw * 0.2, n = jw * 0.38, b = jw / 2
    g.beginPath()
    g.moveTo(x - n, top)
    g.lineTo(x - n, top + neck * 0.7)
    g.quadraticCurveTo(x - b, top + neck, x - b, top + neck * 2.1)
    g.lineTo(x - b, floor - r)
    g.quadraticCurveTo(x - b, floor, x - b + r, floor)
    g.lineTo(x + b - r, floor)
    g.quadraticCurveTo(x + b, floor, x + b, floor - r)
    g.lineTo(x + b, top + neck * 2.1)
    g.quadraticCurveTo(x + b, top + neck, x + n, top + neck * 0.7)
    g.lineTo(x + n, top)
  }

  return {
    fit({ w, h, em, look }) {
      left = clamp(w * 0.085, 18, 64)
      line = h - em * 2.1
      const wide = w - left * 2, top = clamp(h * 0.105, 26, 100), foot = em * 6, room = h - top - foot, tall = h > w * 0.8, ratio = 1.3
      floor = h - foot
      // The photo stands above the jars, or beside them on a wide page.
      const across = tall ? wide : wide * 0.6, high = room * (!tall ? 0.94 : h > w * 1.2 ? 0.53 : 0.46)
      jw = Math.min((across / 3) * 0.8, high / 1.66)
      jh = jw * 1.6
      grain = (jw * 0.88) / ACROSS
      jars = [0, 1, 2].map((i) => ({ x: (tall ? left : w - left - across) + across * ((i + 0.5) / 3) }))
      H = Math.min(tall ? room - jh - Math.max(em * 2.4, jh * 0.16) : room * 0.86, (tall ? wide * 0.86 : wide * 0.36) / ratio)
      W = H * ratio
      x0 = tall ? (w - W) / 2 : left
      y0 = tall ? top : top + (room - H) / 2
      const key = `${Math.round(W)} ${Math.round(H)} ${look.ground}`
      if (key !== painted && W > 1) {
        photo = paint(look, W, H)
        painted = key
        const g = photo.getContext('2d', { willReadFrequently: true })!, tw = photo.width / COLS, th = photo.height / ROWS
        const rgb = (c: string) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)), ink = rgb(look.ink)
        // The sky is nearly the colour of the glass, so its pixels are made stronger.
        const sky = `rgb(${rgb(look.soft).map((v, k) => Math.round(mix(v, ink[k], 0.42))).join()})`
        const own = [[sky, rgb(look.soft)], [look.pop, rgb(look.pop)], [look.ink, ink]] as const
        // Whatever has the colour of the background or the frame is shown light, or it could not be seen in the glass.
        colours = gone.map((_, i) => {
          const dot = g.getImageData(((i % COLS) + 0.5) * tw, (Math.floor(i / COLS) + 0.5) * th, 1, 1).data
          return own.find(([, is]) => is.every((v, k) => Math.abs(v - dot[k]) < 12))?.[0] ?? look.paper
        })
      }
    },
    draw(paper: Paper, time) {
      const { look, em, p } = paper, t = time % LOOP, g = p.drawingContext as CanvasRenderingContext2D
      if (!photo) return
      const clean = part(t, LOOP - 0.55, LOOP - 0.1), rim = Math.max(2, jw * 0.035)

      // An empty frame waits where the photo was.
      const empty = part(t, 2.6, 3.2) * (1 - part(t, 8.3, 8.7))
      if (empty > 0) {
        g.globalAlpha = empty
        g.setLineDash([em * 0.55, em * 0.45])
        g.lineWidth = Math.max(2, em * 0.13)
        g.strokeStyle = look.soft
        g.beginPath()
        g.roundRect(x0 + 2, y0 + 2, W - 4, H - 4, em * 0.8)
        g.stroke()
        g.setLineDash([])
        g.globalAlpha = 1
      }
      // The photo: whole, or tile by tile while it falls apart and comes back
      const tw = photo.width / COLS, th = photo.height / ROWS, tile = W / COLS, deep = H / ROWS
      if (t < FROM || t > 9) {
        const come = time < 1 ? pop(part(t, 0, 0.45)) : 1
        g.drawImage(photo, x0 + (W * (1 - come)) / 2, y0 + (H * (1 - come)) / 2, W * come, H * come)
      } else gone.forEach((at, i) => {
        const c = i % COLS, r = Math.floor(i / COLS), s = t < OPEN ? (t < at ? 1 : 0) : pop(part(t, back[i], back[i] + 0.2))
        if (s > 0) g.drawImage(photo!, c * tw, r * th, tw, th, x0 + (c + (1 - s) / 2) * tile, y0 + (r + (1 - s) / 2) * deep, tile * s + 0.5, deep * s + 0.5)
      })

      // The glass from behind
      for (const { x } of jars) {
        glass(g, x)
        g.closePath()
        g.fillStyle = look.paper
        g.globalAlpha = 0.16
        g.fill()
        g.globalAlpha = 1
      }

      // The pixels: falling, lying in their jar, or on the way back up
      DROPS.forEach(({ jar, seat: n }, k) => {
        const k0 = (t - FROM - k * EACH) / FALL
        if (k0 <= 0) return
        const i = order[k], to = seat(jar, n, loose[k]), from = { x: x0 + ((i % COLS) + 0.5) * tile, y: y0 + (Math.floor(i / COLS) + 0.5) * deep }
        const mouth = { x: jars[jar].x + loose[k].x * jw * 0.3, y: floor - jh * 1.04 }
        let { x, y } = to, s = grain * 0.95, turn = loose[k].turn * 0.35
        if (k0 < 1) {
          // First to the mouth of the jar, then down inside it, faster and faster
          const via = 0.62, a = clamp(k0 / via), b = clamp((k0 - via) / (1 - via))
          x = k0 < via ? mix(from.x, mouth.x, part(a, 0, 1)) : mix(mouth.x, to.x, b)
          y = k0 < via ? mix(from.y, mouth.y, a * a) : mix(mouth.y, to.y, b * (0.6 + 0.4 * b))
          turn = mix(loose[k].turn * 5, turn, k0)
          s = mix(Math.min(tile, deep), s, a)
        }
        if (jar === LZ && t > OPEN) {
          const up = part(t, rises(n), rises(n) + 0.55), spot = spots[n]
          if (up >= 1) return
          x = mix(x, x0 + (spot.c + 0.5) * tile, up) + Math.sin(up * Math.PI) * (loose[k].out - 0.5) * jw * 0.5
          y = mix(y, y0 + (spot.r + 0.5) * deep, up)
          s = mix(s, tile, up)
          turn += up * Math.PI
        }
        block(paper, colours[i], x, y, s * (1 - clean), undefined, turn)
      })

      jars.forEach(({ x }, i) => {
        // A gleam, the edge of the glass, and the lid once the jar has its fill
        g.globalAlpha = 0.5
        block(paper, look.paper, x - jw * 0.37, floor - jh * 0.47, jw * 0.05, jh * 0.42)
        g.globalAlpha = 1
        glass(g, x)
        g.strokeStyle = look.ink
        g.lineWidth = rim
        g.lineJoin = 'round'
        g.lineCap = 'butt'
        g.stroke()
        const shut = part(t, FULL[i] + 0.08, FULL[i] + 0.34), off = i === LZ ? part(t, OPEN - 0.05, OPEN + 0.35) : clean
        if (shut > 0 && off < 1) {
          p.push()
          p.translate(x + off * jw * 0.5, floor - jh - jh * 0.03 - (1 - shut * shut) * jh * 0.35 - Math.sin(off * Math.PI * 0.6) * jh * 0.35)
          p.rotate(off * 0.9)
          g.globalAlpha = Math.min(1, shut * 3) * (1 - off)
          block({ ...paper, look: { ...look, most: jw * 0.07 } }, i === LZ ? look.pop : look.ink, 0, 0, jw * 0.88, jh * 0.095)
          g.globalAlpha = 1
          p.pop()
        }
        write(paper, NAMES[i], look.ink, x, floor + em * 1.35, Math.min(em * 1.5, jw * 0.32), 'center', 'display')
      })

      // How high the first jar is filled, and how much less the last one needs
      const told = part(t, 5.1, 5.6) * (1 - part(t, OPEN - 0.35, OPEN - 0.1))
      if (told > 0) {
        const level = floor - jw * 0.06 - (COUNT[0] / ACROSS) * grain * 0.93, low = floor - jw * 0.06 - Math.ceil(COUNT[LZ] / ACROSS) * grain * 0.93, a = jars[0].x + jw / 2 + rim, b = jars[2].x + jw * 0.4
        g.setLineDash([em * 0.45, em * 0.35])
        g.lineWidth = Math.max(2, em * 0.13)
        g.strokeStyle = look.ink
        g.beginPath()
        g.moveTo(a, level)
        g.lineTo(mix(a, b, told), level)
        g.stroke()
        g.setLineDash([])
        g.globalAlpha = part(told, 0.8, 1)
        write(paper, '−53%', look.ink, jars[2].x + jw * 0.04, mix(level, low, 0.5), jw * 0.225, 'center', 'display')
        g.globalAlpha = 1
      }
      write(paper, WORDS.find(([until]) => t < until)![1], look.word, left, line, Math.min(em * 1.9, paper.w * 0.085), 'left', 'display')
    },
  }
}
