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

/** Lays soft random lumps over a picture: small noise, blown up. */
function lumps(c: CanvasRenderingContext2D, random: () => number, cells: number, alpha: number) {
  const n = canvas(cells)
  const img = n.createImageData(cells, cells)
  for (let i = 0; i < img.data.length; i += 4) {
    const v = random() * 255
    img.data.set([v, v, v, 255], i)
  }
  n.putImageData(img, 0, 0)
  c.globalAlpha = alpha
  c.drawImage(n.canvas, 0, 0, c.canvas.width, c.canvas.height)
  c.globalAlpha = 1
}

/** Quilted white cloth, the outer layer of real modules: stitched pads, creases, a few printed labels. */
export function blanketTextures(size = 1024) {
  const random = seeded(21)
  const color = canvas(size), height = canvas(size)
  const px = height.createImageData(size, size), tint = color.createImageData(size, size)
  const rows = 6, h = size / rows
  for (let row = 0; row < rows; row++) {
    const cuts = [0]
    while (cuts.at(-1)! < size) cuts.push(Math.min(size, cuts.at(-1)! + Math.round(110 + random() * 150)))
    if (size - cuts.at(-2)! < 70) cuts.splice(-2, 1)
    for (let k = 0; k < cuts.length - 1; k++) {
      const x0 = cuts[k], x1 = cuts[k + 1], tone = 222 + random() * 22, warm = random() * 9, sag = random() * 6
      const y0 = Math.round(row * h), y1 = Math.round((row + 1) * h)
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const u = ((x - x0) / (x1 - x0)) * 2 - 1, v = ((y - y0) / (y1 - y0)) * 2 - 1
          const puff = (1 - u ** 6) * (1 - v ** 6)
          const crease = Math.sin(u * 9 + v * 4 + sag) * Math.sin(v * 7 - u * 3 + sag * 2) * (1 - puff * 0.55)
          const i = (y * size + x) * 4, z = 70 + puff * 118 + crease * 15
          px.data[i] = px.data[i + 1] = px.data[i + 2] = z
          const edge = Math.min(1, puff * 3.2)
          tint.data[i] = tone * (0.72 + 0.28 * edge)
          tint.data[i + 1] = (tone - warm * 0.4) * (0.72 + 0.28 * edge)
          tint.data[i + 2] = (tone - warm) * (0.73 + 0.27 * edge)
          px.data[i + 3] = tint.data[i + 3] = 255
        }
    }
  }
  height.putImageData(px, 0, 0)
  color.putImageData(tint, 0, 0)
  lumps(height, random, 64, 0.2)
  lumps(height, random, 200, 0.12)
  lumps(color, random, 24, 0.045)
  // Printed part numbers and the odd tag
  for (let i = 0; i < 16; i++) {
    const x = random() * size * 0.9, y = random() * size * 0.96
    color.fillStyle = random() < 0.25 ? 'rgba(214,112,38,.9)' : 'rgba(48,52,60,.62)'
    if (random() < 0.4) color.fillRect(x, y, 16 + random() * 18, 9)
    else for (let k = 0; k < 3; k++) color.fillRect(x, y + k * 6, 14 + random() * 34, 2.2)
  }
  return { map: texture(color, true), normalMap: normals(height, 3.4) }
}

/** Radiator: white panel with a fine rib every few centimetres. */
export function ribNormal(size = 256) {
  const c = canvas(size)
  for (let x = 0; x < size; x++) {
    const v = 128 + 110 * Math.max(0, Math.sin((x / size) * Math.PI * 32)) ** 3
    c.fillStyle = `rgb(${v},${v},${v})`
    c.fillRect(x, 0, 1, size)
  }
  return normals(c, 1.6)
}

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
    if (kind < 0.03 && w > 40 && h > 40) {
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

/** Solar cells: deep blue with silver lines, no two quite the same shade. */
export function solarTexture(size = 512) {
  const random = seeded(5)
  const c = canvas(size)
  const n = 8, s = size / n
  c.fillStyle = '#aeb9c6'
  c.fillRect(0, 0, size, size)
  for (let i = 0; i < n * n; i++) {
    const x = (i % n) * s, y = Math.floor(i / n) * s, v = random()
    const g = c.createLinearGradient(x, y, x + s, y + s)
    g.addColorStop(0, `rgb(${22 + v * 14},${48 + v * 22},${112 + v * 34})`)
    g.addColorStop(1, `rgb(${10 + v * 8},${26 + v * 14},${70 + v * 26})`)
    c.fillStyle = g
    c.beginPath()
    c.roundRect(x + 1.6, y + 1.6, s - 3.2, s - 3.2, 8)
    c.fill()
    c.fillStyle = 'rgba(190,205,225,.30)'
    for (const k of [0.25, 0.5, 0.75]) c.fillRect(x + 2, y + s * k, s - 4, 1.2)
    c.fillStyle = 'rgba(214,170,112,.55)'
    c.fillRect(x + s * 0.5 - 1, y + 2, 2, s - 4)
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
