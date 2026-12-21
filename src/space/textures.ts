import * as THREE from 'three'
import { seeded } from '../random.ts'

const canvas = (w: number, h = w) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d', { willReadFrequently: true })!
}

const texture = (c: CanvasRenderingContext2D, color = false) => {
  const t = new THREE.CanvasTexture(c.canvas)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  if (color) t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** Turns a height image into a normal map. Edges wrap, so the result tiles. */
function normals(height: CanvasRenderingContext2D, strength: number) {
  const { width: w, height: h } = height.canvas
  const src = height.getImageData(0, 0, w, h).data
  const out = canvas(w, h)
  const img = out.createImageData(w, h)
  const at = (x: number, y: number) => src[(((y + h) % h) * w + ((x + w) % w)) * 4]
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 4) {
      const dx = ((at(x - 1, y) - at(x + 1, y)) / 255) * strength
      const dy = ((at(x, y + 1) - at(x, y - 1)) / 255) * strength
      const l = 127.5 / Math.hypot(dx, dy, 1)
      img.data[i] = 127.5 + dx * l
      img.data[i + 1] = 127.5 + dy * l
      img.data[i + 2] = 127.5 + l
      img.data[i + 3] = 255
    }
  out.putImageData(img, 0, 0)
  return texture(out)
}

type Rect = [x: number, y: number, w: number, h: number]

/** Spacecraft skin: plates cut into smaller plates, with seams, rivets, vents and a little wear. */
export function hullTextures(size = 1024) {
  const random = seeded(11)
  const color = canvas(size), height = canvas(size), rough = canvas(size)
  const plates: Rect[] = []
  const cut = (r: Rect, depth: number) => {
    const [x, y, w, h] = r
    if (depth > 0 && (depth > 3 || random() < 0.72) && Math.max(w, h) > 46) {
      const s = [0.25, 0.333, 0.5, 0.5, 0.667, 0.75][Math.floor(random() * 6)]
      if (w > h * (0.7 + random() * 0.6)) {
        const a = Math.round((w * s) / 8) * 8
        cut([x, y, a, h], depth - 1)
        cut([x + a, y, w - a, h], depth - 1)
      } else {
        const a = Math.round((h * s) / 8) * 8
        cut([x, y, w, a], depth - 1)
        cut([x, y + a, w, h - a], depth - 1)
      }
    } else plates.push(r)
  }
  cut([0, 0, size, size], 6)

  const grey = (v: number) => `rgb(${v},${v},${v})`
  for (const [x, y, w, h] of plates) {
    const tone = 214 + random() * 34, warm = random() * 7
    color.fillStyle = `rgb(${tone},${tone - warm * 0.4},${tone - warm})`
    color.fillRect(x, y, w, h)
    const lift = 128 + random() * 34
    height.fillStyle = grey(lift)
    height.fillRect(x, y, w, h)
    rough.fillStyle = grey(112 + random() * 66)
    rough.fillRect(x, y, w, h)
    const kind = random()
    if (kind < 0.09 && w > 40 && h > 40) {
      // Louvred vent
      const n = Math.floor(h / 12)
      for (let i = 1; i < n; i++) {
        color.fillStyle = 'rgba(20,22,26,.8)'
        color.fillRect(x + 9, y + i * 12 - 3, w - 18, 5)
        height.fillStyle = grey(56)
        height.fillRect(x + 9, y + i * 12 - 3, w - 18, 5)
      }
    } else if (kind < 0.2 && Math.min(w, h) > 60) {
      // Round access cover
      const r = Math.min(w, h) * 0.3
      for (const [c, s] of [[color, 'rgba(40,44,50,.55)'], [height, grey(60)]] as const) {
        c.strokeStyle = s
        c.lineWidth = 2.5
        c.beginPath()
        c.arc(x + w / 2, y + h / 2, r, 0, 7)
        c.stroke()
      }
    } else if (kind < 0.27) {
      color.fillStyle = 'rgba(52,57,64,.92)'
      color.fillRect(x + 3, y + 3, w - 6, h - 6)
    }
    if (random() < 0.55 && w > 34 && h > 34)
      for (let i = 0; i < 2; i++)
        for (let d = 9; d < (i ? h : w) - 5; d += 14)
          for (const side of [6, (i ? w : h) - 6]) {
            const [rx, ry] = i ? [x + side, y + d] : [x + d, y + side]
            height.fillStyle = grey(212)
            height.fillRect(rx - 1, ry - 1, 2.5, 2.5)
            color.fillStyle = 'rgba(60,64,70,.35)'
            color.fillRect(rx - 1, ry - 1, 2, 2)
          }
  }
  for (const [x, y, w, h] of plates) {
    color.strokeStyle = 'rgba(38,42,48,.85)'
    color.lineWidth = 2
    color.strokeRect(x, y, w, h)
    height.strokeStyle = grey(40)
    height.lineWidth = 3
    height.strokeRect(x, y, w, h)
    rough.strokeStyle = grey(220)
    rough.lineWidth = 3
    rough.strokeRect(x, y, w, h)
  }
  // Thruster soot and handling marks, very light.
  for (let i = 0; i < 260; i++) {
    const x = random() * size, y = random() * size, l = 20 + random() * 120
    color.strokeStyle = `rgba(70,62,54,${0.015 + random() * 0.05})`
    color.lineWidth = 1 + random() * 9
    color.beginPath()
    color.moveTo(x, y)
    color.lineTo(x + (random() - 0.5) * 12, y + l)
    color.stroke()
  }
  return { map: texture(color, true), normalMap: normals(height, 2.2), roughnessMap: texture(rough) }
}

/** Solar blanket: dark cells under a fine white grid, as on the real arrays. */
export function solarTexture(size = 512) {
  const random = seeded(5)
  const c = canvas(size)
  const n = 8, s = size / n
  c.fillStyle = '#d9d2c4'
  c.fillRect(0, 0, size, size)
  for (let i = 0; i < n * n; i++) {
    const x = (i % n) * s, y = Math.floor(i / n) * s, v = random()
    const g = c.createLinearGradient(x, y, x + s, y + s)
    g.addColorStop(0, `rgb(${46 + v * 16},${27 + v * 9},${30 + v * 12})`)
    g.addColorStop(1, `rgb(${27 + v * 10},${19 + v * 8},${34 + v * 14})`)
    c.fillStyle = g
    c.beginPath()
    c.roundRect(x + 2.5, y + 2.5, s - 5, s - 5, 7)
    c.fill()
    c.fillStyle = 'rgba(214,196,170,.34)'
    for (const k of [0.33, 0.66]) c.fillRect(x + 3, y + s * k, s - 6, 1.3)
  }
  return texture(c, true)
}

/** Crinkled foil. */
export function foilNormal(size = 256) {
  const random = seeded(3)
  const c = canvas(size)
  c.fillStyle = '#808080'
  c.fillRect(0, 0, size, size)
  for (let i = 0; i < 420; i++) {
    const x = random() * size, y = random() * size, r = 8 + random() * 34, a = random() * 7
    const g = c.createLinearGradient(x, y, x + Math.cos(a) * r, y + Math.sin(a) * r)
    const v = random() > 0.5 ? 255 : 0
    g.addColorStop(0, `rgba(${v},${v},${v},.24)`)
    g.addColorStop(1, `rgba(${v},${v},${v},0)`)
    c.fillStyle = g
    for (const ox of [-size, 0, size])
      for (const oy of [-size, 0, size]) {
        c.beginPath()
        for (let k = 0; k < 3; k++) c.lineTo(x + ox + Math.cos(a + (k - 1) * 1.1) * r * (k ? 1 : 0.1), y + oy + Math.sin(a + (k - 1) * 1.1) * r * (k ? 1 : 0.1))
        c.fill()
      }
  }
  return normals(c, 3.4)
}
