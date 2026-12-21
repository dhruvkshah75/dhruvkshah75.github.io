/** The photo: a small dawn landscape, `w` by `h` pixels, as rgba bytes. */
export function photo(w: number, h: number) {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  c.canvas.width = w
  c.canvas.height = h
  c.scale(w / 36, h / 24)
  const sky = c.createLinearGradient(0, 0, 0, 16)
  for (const [at, color] of [[0, '#20396b'], [0.45, '#7a6f9c'], [0.75, '#e79a72'], [1, '#ffd9a0']] as const) sky.addColorStop(at, color)
  c.fillStyle = sky
  c.fillRect(0, 0, 36, 24)
  c.fillStyle = '#fff3d2'
  c.beginPath()
  c.arc(24, 11, 2.6, 0, 7)
  c.fill()
  const ridge = (color: string, points: number[]) => {
    c.fillStyle = color
    c.beginPath()
    c.moveTo(0, 24)
    points.forEach((y, i) => c.lineTo((i / (points.length - 1)) * 36, y))
    c.lineTo(36, 24)
    c.fill()
  }
  ridge('#6f6b95', [12, 9, 11, 7, 10, 13, 12, 14, 12, 13])
  ridge('#3f4f78', [15, 13, 10, 13, 15, 16, 14, 12, 14, 16])
  ridge('#2a6a76', [18, 18, 17.500, 17.500, 18, 18])
  c.fillStyle = 'rgba(255,214,160,.75)'
  for (const [x, y, w] of [[21, 18, 6], [22, 20, 4], [20, 21, 7], [23, 22, 3]]) c.fillRect(x, y, w, 0.8)
  ridge('#14283a', [19, 20.500, 22, 23.500, 24, 24, 24, 23, 22, 20.500])
  return c.getImageData(0, 0, w, h).data
}
