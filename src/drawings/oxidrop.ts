// oxidrop: a file on a laptop is sent through the air in pieces and put together again on a phone. Nothing in
// between but the network they share.
import { block, clamp, mix, part, pop, write, type Drawing, type Paper } from './kit.ts'

const N = 6, LOOP = 6.4
/** Three small pictures: a photo, a song and a text. */
const FILES = [
  { name: 'photo.jpg', rows: ['......', '..oo..', '..oo..', '.x....', 'xxx.x.', 'xxxxxx'] },
  { name: 'song.mp3', rows: ['..xxxx', '..x..x', '..x..x', '..x..x', 'ooo.oo', 'ooo.oo'] },
  { name: 'notes.txt', rows: ['xxxx..', 'o.....', 'xxxxx.', 'xxx...', 'o.....', 'xxxxxx'] },
]

export const oxidrop = (): Drawing => {
  let laptop = { x: 0, y: 0, w: 0 }, phone = { x: 0, y: 0, w: 0, h: 0 }, tile = 0, small = 0, tall = true
  return {
    fit({ w, h, em }) {
      tall = h > w * 0.95
      const size = tall ? Math.min(w * 0.6, h * 0.36) : Math.min(w * 0.42, h * 0.72)
      laptop = { x: tall ? w * 0.4 : w * 0.28, y: tall ? h * 0.7 : h * 0.52, w: size }
      phone = { x: tall ? w * 0.72 : w * 0.79, y: tall ? h * 0.27 : h * 0.47, w: size * (tall ? 0.5 : 0.52), h: size * (tall ? 0.94 : 0.98) }
      tile = (size * 0.46) / N
      small = (phone.w * 0.74) / N
      if (tall) phone.y = Math.max(phone.y, phone.h / 2 + clamp(h * 0.09, 66, 100) + em)
    },
    draw(paper: Paper, time) {
      const { look, em, p } = paper, t = time % LOOP, file = FILES[Math.floor(time / LOOP) % FILES.length], { x, y, w } = laptop
      const g = p.drawingContext as CanvasRenderingContext2D
      const sending = part(t, 0.7, 1) * (1 - part(t, 4.1, 4.5))

      // The signal, spreading from the laptop
      const from = { x: x + w * 0.3, y: y - w * 0.36 }, toward = Math.atan2(phone.y - from.y, phone.x - from.x)
      g.lineCap = 'butt'
      for (let i = 0; i < 4; i++) {
        const r = ((time * 0.55 + i / 4) % 1) * w * 1.25
        g.strokeStyle = look.pop
        g.lineWidth = clamp(w * 0.055 * (1 - r / (w * 1.25)), 0, 40) * sending
        if (g.lineWidth < 0.4) continue
        g.beginPath()
        g.arc(from.x, from.y, r + w * 0.05, toward - 0.62, toward + 0.62)
        g.stroke()
      }

      // Laptop and phone
      const high = w * 0.62
      block(paper, look.ink, x, y - high * 0.1, w, high)
      block(paper, look.paper, x, y - high * 0.1, w * 0.9, high * 0.84)
      block(paper, look.ink, x, y + high * 0.46, w * 1.24, w * 0.075)
      const caught = part(t, 4.2, 4.5) * (1 - part(t, 4.7, 5.2))
      block(paper, look.ink, phone.x, phone.y - caught * em * 0.5, phone.w, phone.h)
      block(paper, look.paper, phone.x, phone.y - caught * em * 0.5, phone.w * 0.88, phone.h * 0.92)

      let there = 0
      for (let i = 0; i < N * N; i++) {
        const c = i % N, r = Math.floor(i / N), kind = file.rows[r][c]
        const start = 0.9 + i * 0.075, go = part(t, start, start + 0.62), gone = part(t, LOOP - 0.5, LOOP - 0.1)
        if (go >= 1) there++
        const colour = kind === 'o' ? look.pop : kind === 'x' ? look.ink : look.soft
        const a = { x: x + (c - (N - 1) / 2) * tile, y: y - high * 0.1 + (r - (N - 1) / 2) * tile }
        const b = { x: phone.x + (c - (N - 1) / 2) * small, y: phone.y - caught * em * 0.5 + (r - (N - 1) / 2) * small }
        // The space it leaves behind on the laptop stays marked.
        if (go > 0.02) block(paper, look.soft, a.x, a.y, tile * 0.22 * (1 - gone))
        const come = pop(part(t, i * 0.006, 0.3 + i * 0.006))
        const arc = Math.sin(go * Math.PI) * w * (tall ? 0.16 : 0.26)
        block(paper, colour, mix(a.x, b.x, go) - (tall ? arc * 1.1 : 0), mix(a.y, b.y, go) - arc, mix(tile, small, go) * 0.97 * come * (1 - gone), undefined, go * Math.PI * 2)
      }
      const done = there / (N * N), at = { x: laptop.x - w * 0.62, y: laptop.y + high * 0.46 + em * 2.6 }
      const size = Math.min(em * 1.9, w * 0.115)
      write(paper, file.name, look.word, at.x, at.y, size, 'left', 'display')
      write(paper, done >= 1 ? 'Received' : `${Math.round(done * 100)}%`, look.word, laptop.x + w * 0.62, at.y, size, 'right', 'display')
    },
  }
}
