// droptray: a desktop with a few apps and files. When one starts to drag a file, a small tray slides in next to it. Files are
// thrown into it, it stays there while one changes to another app, and then a file is dragged out of it again.
import { Group, Vector3, type Object3D } from 'three'
import { Kit, type V2 } from '../ink/kit.ts'
import { Structure } from '../ink/stage.ts'
import { INK, PAPER, block, rim, screen, write } from './screen.ts'
import { card, clamp, click, ease, ground, part, type MakeThing } from './thing.ts'

const W = 60, H = 37, LEAN = 0.2, LOOP = 13
/** The windows: how large, where they lie on the screen, and what they are called. */
const WINDOWS = [
  { w: 27, h: 20, x: -14, y: 5.5, name: 'Files' },
  { w: 25, h: 18.5, x: 9.5, y: 6.6, name: 'Photos' },
  { w: 24, h: 17, x: -5, y: -6.6, name: 'Editor' },
  { w: 29, h: 23, x: -8, y: 0.5, name: 'Mail' },
] as const
const TRAY = { w: 9, h: 23.5, x: 23.2, y: -5.6 }, SLOT = (i: number): V2 => [TRAY.x, TRAY.y + 6.6 - i * 7.1]

/** The pictures on the three files: a photo, a text, and code. */
function file(c: CanvasRenderingContext2D, kind: number, x: number, y: number, s: number) {
  const w = s * 0.8, h = s
  block(c, x - w / 2, y - h / 2, w, h, s * 0.06, PAPER)
  rim(c, x - w / 2, y - h / 2, w, h, s * 0.06, s * 0.045)
  if (kind === 0) {
    c.fillStyle = INK
    c.beginPath(); c.arc(x + w * 0.2, y - h * 0.18, s * 0.09, 0, 7); c.fill()
    c.beginPath(); c.moveTo(x - w * 0.4, y + h * 0.36); c.lineTo(x - w * 0.12, y - h * 0.06); c.lineTo(x + w * 0.08, y + h * 0.16); c.lineTo(x + w * 0.2, y + h * 0.04); c.lineTo(x + w * 0.4, y + h * 0.36); c.fill()
  } else for (let i = 0; i < 5; i++) block(c, x - w * 0.34 + (kind === 2 && i % 3 ? w * 0.14 : 0), y - h * 0.33 + i * h * 0.155, kind === 1 ? w * (i === 4 ? 0.36 : 0.68) : w * [0.4, 0.5, 0.3, 0.44, 0.22][i], h * 0.05)
}

/** What is in each window. `gone` are the files that have been taken out of it. */
const INSIDE: ((c: CanvasRenderingContext2D, w: number, h: number, gone: boolean) => void)[] = [
  (c, _, h, gone) => {
    block(c, 7, 2.6, 0.12, h - 2.6)
    for (let i = 0; i < 5; i++) { block(c, 1.1, 4.4 + i * 2.1, 1, 0.9, 0.15); block(c, 2.6, 4.65 + i * 2.1, 3.2 - (i % 2), 0.42) }
    for (let i = 0; i < 8; i++) { const x = 10.2 + (i % 4) * 4.4, y = 6.6 + Math.floor(i / 4) * 6.4; if (i === 2 && gone) { rim(c, x - 1.3, y - 1.7, 2.6, 3.4, 0.2, 0.08); continue } if (i % 3 === 1) { block(c, x - 1.6, y - 1.2, 3.2, 2.5, 0.25); block(c, x - 1.6, y - 1.6, 1.5, 0.8, 0.2) } else file(c, i % 3 ? 2 : 1, x, y, 3.4); block(c, x - 1.3, y + 2.4, 2.6, 0.34) }
  },
  (c, w, _, gone) => {
    const s = (w - 3.2) / 3
    for (let i = 0; i < 6; i++) {
      const x = 1 + (i % 3) * (s + 0.6), y = 3.7 + Math.floor(i / 3) * (s * 0.82 + 0.6), v = s * 0.82
      rim(c, x, y, s, v, 0.2, 0.14)
      if (i === 1 && gone) continue
      c.save()
      c.beginPath(); c.rect(x, y, s, v); c.clip()
      c.fillStyle = INK
      if (i % 2) { c.beginPath(); c.arc(x + s * (0.3 + i * 0.07), y + v * 0.34, s * 0.11, 0, 7); c.fill(); c.beginPath(); c.moveTo(x, y + v); c.lineTo(x + s * 0.3, y + v * 0.5); c.lineTo(x + s * 0.5, y + v * 0.74); c.lineTo(x + s * 0.74, y + v * 0.42); c.lineTo(x + s, y + v * 0.8); c.lineTo(x + s, y + v); c.fill() }
      else for (let j = 0; j < 7; j++) c.fillRect(x + s * (0.08 + j * 0.13), y + v * (0.3 + 0.24 * Math.abs(Math.sin(j * 1.7 + i))), s * 0.085, v)
      c.restore()
    }
  },
  (c, _, h) => {
    block(c, 0, 2.6, 3, h)
    for (let i = 0; i < 9; i++) { block(c, 1, 4.25 + i * 1.5, 1, 0.3, 0, PAPER); block(c, 4.2 + [0, 1, 2, 2, 3, 3, 2, 1, 0][i] * 1.2, 4.2 + i * 1.5, [9, 7, 11, 6, 9, 5, 8, 10, 2][i], 0.44) }
  },
  (c, w, h, gone) => {
    write(c, 'To', 1.4, 5.3, 1.35)
    block(c, 4.4, 4.5, 9, 0.5)
    block(c, 1.2, 6.3, w - 2.4, 0.1)
    for (let i = 0; i < 5; i++) block(c, 1.4, 7.8 + i * 1.3, i === 4 ? 8 : w - 3.4 - (i % 2) * 3, 0.45)
    // A place to drop a file
    c.setLineDash(gone ? [] : [0.7, 0.5])
    rim(c, 1.4, h - 7.9, 13, 6.4, 0.4, 0.22)
    c.setLineDash([])
    if (!gone) write(c, 'Drop here', 7.9, h - 4.2, 1.35, { align: 'center' })
    block(c, w - 6.6, h - 3.6, 5.2, 2.1, 0.3)
    write(c, 'Send', w - 4, h - 2.1, 1.3, { align: 'center', colour: PAPER })
  },
]

export const desktop: MakeThing = () => {
  const root = new Group(), still = new Structure(), g = new Kit(), all = new Group(), flat = new Structure()
  ground(g)
  g.box(0, 0, -3.5, 24, 1.2, 13)
  g.use({ shade: -0.15 }, () => g.beam([0, 1, -6.5], [0, 15, -8.5], 7, 1.4))
  still.part(g)
  root.add(still, flat)
  flat.add(all)
  all.position.set(0, H / 2 + 5.4, 0)
  all.rotation.x = -LEAN
  // The screen itself
  const k = new Kit()
  k.prism(card(W + 2, H + 2, 1.6), -1.9, 0, { soft: 30, side: { shade: -0.12 } })
  flat.part(k, all)
  const back = screen(flat.own, W, H, (c) => {
    rim(c, 0.1, 0.1, W - 0.2, H - 0.2, 0.6, 0.22)
    block(c, 0, 0, W, 2.3, 0)
    write(c, 'Activities', 1.2, 1.65, 1.3, { colour: PAPER })
    write(c, '10:24', W / 2, 1.65, 1.3, { colour: PAPER, align: 'center' })
    for (let i = 0; i < 3; i++) block(c, W - 2.2 - i * 1.7, 0.75, 0.9, 0.9, i === 1 ? 0.45 : 0.1, PAPER)
    // A quiet pattern on the background
    for (let i = 0; i < 26; i++) { c.fillStyle = INK; c.fillRect(1, H - 1.2 - i * 0.62, (W - 2) * Math.abs(Math.sin(i * 0.31 + 0.5)) * 0.9 + 3, 0.07) }
  }, 22)
  back.show('back')
  back.mesh.position.z = 0.03
  all.add(back.mesh)

  const gone = [false, false, false, false]
  const windows = WINDOWS.map(({ w, h, x, y, name }, i) => {
    const at = new Group(), s = new Structure(), kw = new Kit()
    kw.prism(card(w, h, 0.9), -0.55, 0, { soft: 30, side: { shade: -0.2 } })
    s.part(kw, at)
    const face = screen(s.own, w, h, (c) => {
      c.save()
      c.beginPath(); c.roundRect(0, 0, w, h, 0.9); c.clip()
      rim(c, 0.08, 0.08, w - 0.16, h - 0.16, 0.85, 0.2)
      block(c, 0, 0, w, 2.6)
      write(c, name, w / 2, 1.8, 1.35, { colour: PAPER, align: 'center' })
      for (let n = 0; n < 3; n++) { c.fillStyle = PAPER; c.beginPath(); c.arc(w - 1.4 - n * 1.3, 1.3, 0.36, 0, 7); c.fill() }
      INSIDE[i](c, w, h, gone[i])
      c.restore()
    })
    face.show('0')
    face.mesh.position.z = 0.02
    at.add(face.mesh)
    at.position.set(x, y, 1 + i)
    s.add(at)
    all.add(s)
    return { s, at, face, home: [x, y] as V2 }
  })

  // The tray, and the files that are thrown into it
  const tray = new Structure(), kt = new Kit(), box = new Group()
  kt.prism(card(TRAY.w, TRAY.h, 1.3), -0.9, 0, { soft: 30, side: { shade: -0.2 } })
  for (const s of [1, -1]) kt.box(s * (TRAY.w / 2 - 0.25), -TRAY.h / 2 + 0.7, 0.6, 0.5, TRAY.h - 1.4, 1.2)
  kt.box(0, -TRAY.h / 2, 0.6, TRAY.w - 0.6, 0.6, 1.2)
  tray.part(kt, box)
  const bed = screen(tray.own, TRAY.w - 0.5, TRAY.h - 0.5, (c) => {
    block(c, 0, 0, TRAY.w - 0.5, TRAY.h - 0.5, 1.1)
    for (let i = 0; i < 3; i++) { c.setLineDash([0.6, 0.45]); rim(c, 1.5, 1.35 + i * 7.1, TRAY.w - 3.5, 6, 0.4, 0.14, PAPER); c.setLineDash([]) }
  }, 24)
  bed.show('bed')
  bed.mesh.position.z = 0.02
  box.add(bed.mesh)
  tray.add(box)
  all.add(tray)
  const papers = new Structure(), ks = new Kit(), cards: Object3D[] = []
  ks.prism(card(4.5, 5.6, 0.35, 3), -0.35, 0, { soft: 30, side: { shade: -0.2 } })
  let first: Group | undefined
  const faces = [0, 1, 2].map((kind) => {
    const at = new Group()
    if (first) papers.share(first, at)
    else first = papers.part(ks, at)
    const face = screen(papers.own, 4.5, 5.6, (c) => file(c, kind, 2.25, 2.8, 5.5), 40)
    face.show('file')
    face.mesh.position.z = 0.02
    at.add(face.mesh)
    papers.add(at)
    cards.push(at)
    return face
  })
  all.add(papers)
  // The pointer
  const hand = new Structure(), kh = new Kit(), arrow = new Group()
  const tip: V2[] = [[0, 0], [0, -5], [1.2, -3.95], [2.05, -5.9], [2.95, -5.5], [2.1, -3.6], [3.6, -3.6]]
  kh.use({ weight: 1.5, shade: 0.3 }, () => kh.prism(tip, 0, 0.5))
  hand.part(kh, arrow)
  hand.add(arrow)
  hand.shadowless()
  all.add(hand)
  root.add(flat)

  /** Where the files come from: a place in one of the windows. */
  const FROM: V2[] = [[WINDOWS[1].x - 0.1, WINDOWS[1].y + 2.3], [WINDOWS[0].x - 13.5 + 19, WINDOWS[0].y + 10 - 6.6], [WINDOWS[2].x + 3, WINDOWS[2].y + 1.5]]
  const TAKE = [0.9, 2.2, 3.5], DROP: V2 = [WINDOWS[3].x - 14.5 + 7.9, WINDOWS[3].y - 11.5 + 4.7]
  const a = new Vector3(), b = new Vector3()
  function show(time: number) {
    const now = time % LOOP, open = click((now - 1) / 0.4) - part(now, 10.7, 11.1), over = click((now - 5.5) / 0.45) - part(now, 11.3, 11.7)
    // It comes up from the lower edge of the screen.
    box.position.set(TRAY.x, TRAY.y - ((1 - open) * TRAY.h) / 2, 6.6)
    box.scale.y = Math.max(0.001, open)
    tray.visible = open > 0.01
    const taken = [now > TAKE[1] + 0.1, now > TAKE[0] + 0.1, now > TAKE[2] + 0.1, now > 8.55].map((v) => v && now < 11.6)
    windows.forEach((w, i) => {
      // Another app comes to the front, over those that were there. The tray stays on top.
      if (taken[i] !== gone[i]) { gone[i] = taken[i]; w.face.show(gone[i] ? '1' : '0') }
      const up = i === 3 ? over : 0
      w.at.position.set(w.home[0], w.home[1], i === 3 ? 4.6 : 1 + i * 0.95)
      w.at.scale.setScalar(i === 3 ? Math.max(0.001, up) : 1)
      w.s.visible = i !== 3 || up > 0.01
    })
    cards.forEach((c, i) => {
      const t = now - TAKE[i], [fx, fy] = FROM[i], [sx, sy] = SLOT(i), out = i === 1 ? part(now, 7.4, 8.5) : 0
      // Thrown in a bow towards the viewer, turning once around itself
      const u = ease((t - 0.35) / 0.62), left = part(now, 10.45, 10.75)
      a.set(fx + (sx - fx) * u, fy + (sy - fy) * u + Math.sin(u * Math.PI) * 9, 4.4 + Math.sin(u * Math.PI) * 9 + u * 2.7)
      if (out) b.set(sx + (DROP[0] - sx) * out, sy + (DROP[1] - sy) * out + Math.sin(out * Math.PI) * 4, 7.2 + Math.sin(out * Math.PI) * 5 - out * 1.7), a.copy(b)
      c.visible = t > 0 && left < 1
      c.position.copy(a)
      c.rotation.set(0, 0, (1 - u) * 0.1 + Math.sin(u * Math.PI) * -0.9 + Math.sin(out * Math.PI) * 0.3)
      const lift = clamp(t / 0.16), land = clamp((t - 0.97) / 0.2)
      c.scale.setScalar((0.7 + 0.3 * lift) * (1 + Math.sin(land * Math.PI) * 0.1) * (1 - left))
    })
    // The pointer goes to each file, carries it, and lets go.
    const way: [number, V2][] = [[0, [16, -14]], [0.75, FROM[0]], [1.25, FROM[0]], [1.8, [SLOT(0)[0] - 4, SLOT(0)[1] + 4]], [2.1, FROM[1]], [2.55, FROM[1]], [3.1, [SLOT(1)[0] - 4, SLOT(1)[1] + 4]], [3.4, FROM[2]], [3.85, FROM[2]], [4.4, [SLOT(2)[0] - 4, SLOT(2)[1] + 4]], [5.3, [2, -14]], [7.1, SLOT(1)], [7.4, SLOT(1)], [8.5, DROP], [9.2, DROP], [10.4, [16, -14]], [LOOP, [16, -14]]]
    const i = Math.max(0, way.findIndex(([t]) => t > now) - 1), [t0, p] = way[i], [t1, q] = way[i + 1] ?? way[i], u = ease((now - t0) / Math.max(1e-3, t1 - t0))
    arrow.position.set(p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, 13.5)
  }
  show(0)
  return {
    root, forget() { back.forget(); back.show('back'); bed.forget(); bed.show('bed'); windows.forEach((w, i) => { w.face.forget(); w.face.show(gone[i] ? '1' : '0') }); faces.forEach((f) => { f.forget(); f.show('file') }) },
    view: { at: [0, 22.5, 0], wide: 72, high: 50, turn: 17, tilt: 9, far: 2.3, reach: 62, rim: 16 },
    step: (t) => show(t),
  }
}
