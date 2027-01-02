// oxidrop: files go from a laptop to a phone through the air. On the way they fold into paper planes, and when they arrive
// they are files again and appear in the list on the phone.
import { Group, Matrix4, Quaternion, Vector3 } from 'three'
import { DARK, Kit, PLATE, type V3 } from '../ink/kit.ts'
import { Structure } from '../ink/stage.ts'
import { INK, MONO, PAPER, block, rim, screen, tick, write } from './screen.ts'
import { card, clamp, ease, ground, part, type MakeThing } from './thing.ts'

const FILES = ['photo.jpg', 'notes.txt', 'song.mp3', 'slides.pdf', 'video.mp4'] as const
const FLIGHT = 3.4, COUNT = 3, EVERY = FLIGHT / COUNT
const LAP = { x: -18, z: 1, turn: 0.34, w: 31, d: 20, h: 20, lean: 0.2 }, PHONE = { x: 23, z: 3, turn: -0.34, w: 16, h: 31, lean: 0.17 }

function laptop(k: Kit) {
  const { w, d } = LAP
  // The lower half, with its keys
  k.by(new Matrix4().makeRotationX(-Math.PI / 2), () => void k.prism(card(w, d, 1.5), 0, 1.2, { soft: 30 }))
  const key = (x: number, z: number, wide = 1.62) => k.use({ weight: 0.7 }, () => k.box(x, 1.2, z, wide, 0.22, 1.35))
  for (let r = 0; r < 4; r++) for (let i = 0; i < 14; i++) key(-w / 2 + 2.9 + i * 1.94, -6.3 + r * 1.75)
  key(-9.7, 0.7, 3.5); key(0, 0.7, 11.6); key(9.7, 0.7, 3.5)
  const pad: V3[] = [[-4.6, 1.21, 8.4], [4.6, 1.21, 8.4], [4.6, 1.21, 3], [-4.6, 1.21, 3]]
  pad.forEach((p, i) => k.mark(p, pad[(i + 1) % 4], [0, 1, 0], 1))
  k.use({ mode: PLATE, shade: 0.1 }, () => { for (const f of [1, -1]) k.face([[f * 14.2 - 0.7, 1.21, 1], [f * 14.2 + 0.7, 1.21, 1], [f * 14.2 + 0.7, 1.21, -7], [f * 14.2 - 0.7, 1.21, -7]]) })
  k.use({ mode: DARK }, () => k.box(0, 0.7, -d / 2 + 0.3, 22, 0.9, 0.9))
}

/** A sheet of paper that is more or less folded into a plane: 0 is flat, 1 is ready to fly. It points along x. */
function sheet(k: Kit, f: number) {
  const mix = (a: V3, b: V3, lift = 0): V3 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f + Math.sin(f * Math.PI) * lift, a[2] + (b[2] - a[2]) * f]
  const nose = mix([4.6, 0, 0], [6.2, 0, 0]), keel = mix([-4.6, 0, 0], [-4, -1.9, 0]), wide = 3.6
  for (const s of [1, -1]) {
    const top = mix([-4.6, 0, s * 1.2], [-4, 0.2, s * 0.2]), tip = mix([-4.6, 0, s * wide], [-4, 0.8, s * 4]), corner = mix([4.6, 0, s * wide], [1.5, 0.36, s * 1.8], 2.2)
    k.use({ shade: 0.45 }, () => {
      k.face(s > 0 ? [nose, top, tip, corner] : [nose, corner, tip, top])
      k.face(s > 0 ? [nose, keel, top] : [nose, top, keel])
    })
    for (const [a, b] of [[nose, corner], [corner, tip], [tip, top], [top, keel]] as const) k.wire(a, b, 1.4)
    if (f > 0.05) { k.wire(nose, top, 0.9 * f); k.wire(nose, keel, 1.2 * f) }
  }
  if (f < 0.9) for (let i = 0; i < 6; i++) { const x = 3 - i * 1.15, z = 2.5; k.wire([x, 0.04 + f, -z * (1 - f * 0.6)], [x, 0.04 + f, (i === 5 ? 0.4 : z) * (1 - f * 0.6)], 1.1 * (1 - f)) }
}

/** A small sign for a file: a sheet with a corner that is turned down. */
function paper(c: CanvasRenderingContext2D, x: number, y: number, s: number, colour: string) {
  c.strokeStyle = colour
  c.lineWidth = s * 0.1
  c.beginPath()
  for (const [i, j] of [[0, 0], [0.5, 0], [0.8, 0.3], [0.8, 1], [0, 1]]) c.lineTo(x + i * s, y + j * s)
  c.closePath()
  c.moveTo(x + 0.5 * s, y)
  c.lineTo(x + 0.5 * s, y + 0.3 * s)
  c.lineTo(x + 0.8 * s, y + 0.3 * s)
  c.stroke()
}

export const transfer: MakeThing = () => {
  const root = new Group(), still = new Structure(), g = new Kit()
  ground(g)
  still.part(g)
  root.add(still)
  let now = 0
  const sent = () => Math.max(0, Math.floor(now / EVERY + 0.02)), arrived = () => Math.max(0, Math.floor((now - FLIGHT * 0.95) / EVERY) + 1)

  // The laptop: what it sends is marked, and a bar says how far it is.
  const lap = new Structure(), k = new Kit(), base = new Group(), lid = new Group(), kl = new Kit()
  laptop(k)
  lap.part(k, base)
  kl.prism(card(LAP.w, LAP.h, 1.5).map(([x, y]) => [x, y + LAP.h / 2] as const), -0.9, 0, { soft: 30, side: { shade: -0.1 } })
  lap.part(kl, lid)
  const sw = LAP.w - 1.8, sh = LAP.h - 1.8
  const display = screen(lap.own, sw, sh, (c) => {
    block(c, 0, 0, sw, sh, 0.5, INK)
    const line = (text: string, x: number, y: number, size = 1.7, weight = 500, align: CanvasTextAlign = 'left', colour = PAPER) => write(c, text, x, y, size, { font: MONO, weight, colour, align })
    line('oxidrop', 1.6, 2.9, 2.1, 700)
    block(c, 1.6, 3.9, sw - 3.2, 0.14, 0, PAPER)
    const n = sent()
    FILES.forEach((name, i) => {
      const y = 6.2 + i * 2.35, on = n % FILES.length === i
      if (on) block(c, 1.2, y - 1.75, sw - 2.4, 2.3, 0.3, PAPER)
      paper(c, 2, y - 1.45, 1.6, on ? INK : PAPER)
      line(name, 4.4, y, 1.7, on ? 700 : 500, 'left', on ? INK : PAPER)
      if (on) { const u = (now / EVERY) % 1, x = sw - 11.4; rim(c, x, y - 1.25, 8.6, 1.2, 0.2, 0.18, INK); block(c, x + 0.25, y - 1, 8.1 * u, 0.7, 0, INK) }
    })
  }, 26, 24)
  display.mesh.position.set(0, LAP.h / 2, 0.02)
  lid.add(display.mesh)
  lid.position.set(0, 1.2, -LAP.d / 2 + 0.6)
  lid.rotation.x = -LAP.lean
  base.add(lid)
  base.position.set(LAP.x, 0, LAP.z)
  base.rotation.y = LAP.turn
  lap.add(base)
  root.add(lap)

  // The phone, and what has arrived on it
  const phone = new Structure(), kp = new Kit(), stand = new Kit(), body = new Group(), foot = new Group(), { w, h } = PHONE
  kp.prism(card(w, h, 2.5), -1.7, 0, { soft: 30, side: { shade: -0.12 } })
  phone.part(kp, body)
  stand.box(0, 0, -1, 12, 1.1, 8)
  stand.use({ shade: -0.2 }, () => stand.beam([0, 0.8, -4.2], [0, 17, -5.6], 2, 0.8))
  phone.part(stand, foot)
  const pw = w - 1.5, ph = h - 1.5
  const list = screen(phone.own, pw, ph, (c) => {
    rim(c, 0.1, 0.1, pw - 0.2, ph - 0.2, 1.9, 0.2)
    block(c, pw / 2 - 1.9, 0.9, 3.8, 1, 0.5)
    write(c, 'Received', 1.3, 5.1, 2)
    const n = arrived(), from = Math.max(0, n - 5)
    for (let i = from; i < n; i++) {
      // The newest is at the top.
      const y = 7.1 + (n - 1 - i) * 3.95
      paper(c, 1.4, y, 2.2, INK)
      write(c, FILES[i % FILES.length], 4.1, y + 1.7, 1.45, { weight: 600 })
      c.fillStyle = INK
      c.beginPath()
      c.arc(pw - 2.1, y + 1.15, 0.95, 0, 7)
      c.fill()
      tick(c, pw - 2.1, y + 1.15, 0.85, PAPER)
      block(c, 1.3, y + 3, pw - 2.6, 0.1)
    }
    block(c, pw / 2 - 2.4, ph - 1.3, 4.8, 0.4, 0.2)
  })
  list.mesh.position.z = 0.02
  body.add(list.mesh)
  body.position.y = h / 2 + 1
  body.rotation.x = -PHONE.lean
  foot.add(body)
  foot.position.set(PHONE.x, 0, PHONE.z)
  foot.rotation.y = PHONE.turn
  phone.add(foot)
  root.add(phone)

  // The signal between them
  const rings = Array.from({ length: 3 }, () => {
    const s = new Structure(), r = new Kit(), n = 18
    r.wires(Array.from({ length: n + 1 }, (_, i): V3 => { const t = -0.62 + 0.16 + (1.24 * i) / n; return [Math.cos(t), Math.sin(t), 0] }), 1.9)
    s.part(r)
    s.position.set(LAP.x + 14, 23.5, -4)
    root.add(s)
    return s
  })
  const sky = new Structure(), flying = Array.from({ length: COUNT }, () => sky.live(sky, 16)), kit = new Kit()
  root.add(sky)

  const facing = (turn: number, lean: number) => new Quaternion().setFromRotationMatrix(new Matrix4().makeRotationY(turn).multiply(new Matrix4().makeRotationX(Math.PI / 2 - lean)).multiply(new Matrix4().makeRotationY(Math.PI / 2)))
  const start = facing(LAP.turn, LAP.lean), end = facing(PHONE.turn, PHONE.lean)
  const from = new Vector3(LAP.x - 1, 12, LAP.z - 4), to = new Vector3(PHONE.x - 0.6, 17, PHONE.z + 1.4), p = new Vector3(), n = new Vector3(), x = new Vector3(), y = new Vector3(), z = new Vector3(), m = new Matrix4(), q = new Quaternion()
  const along = (u: number, out: Vector3) => { out.lerpVectors(from, to, u); out.y += Math.sin(u * Math.PI) * 21; out.z += Math.sin(u * Math.PI) * 9; return out }
  function show(time: number) {
    now = time
    display.show(`${sent()} ${Math.floor(((now / EVERY) % 1) * 22)}`)
    list.show(String(arrived()))
    flying.forEach((f, i) => {
      const at = time / FLIGHT - i / COUNT, u = at - Math.floor(at)
      f.group.visible = at >= 0 && u < 0.97
      if (!f.group.visible) return
      // It comes out of the screen as a file, folds, flies, and opens again just before it is there.
      const way = ease(u) * 0.5 + u * 0.5, fold = part(u, 0.12, 0.3) * (1 - part(u, 0.72, 0.9)), loose = 1 - part(u, 0.05, 0.24), caught = part(u, 0.74, 0.92)
      kit.clear()
      sheet(kit, fold)
      f.draw(kit)
      along(way, p)
      along(Math.min(1, way + 0.02), n)
      x.copy(n).sub(p).normalize()
      z.set(0, 1, 0).cross(x).normalize().negate()
      y.crossVectors(z, x)
      q.setFromRotationMatrix(m.makeBasis(x, y, z))
      if (loose > 0) q.slerp(start, loose)
      if (caught > 0) q.slerp(end, caught)
      f.group.position.copy(p)
      f.group.quaternion.copy(q)
      f.group.scale.setScalar(Math.max(0.01, part(u, 0, 0.09) * (1 - 0.72 * part(u, 0.88, 0.97))))
    })
    rings.forEach((r, i) => {
      const u = (time * 0.5 + i / rings.length) % 1
      r.scale.setScalar(5 + u * 20)
      r.own.uLine.value = Math.min(1, u * 6) * clamp((1 - u) * 1.5)
    })
  }
  show(4)
  return {
    root, forget() { display.forget(); list.forget(); show(now) },
    view: { at: [1, 18, 1], wide: 72, high: 48, turn: 6, tilt: 12, far: 2.3, reach: 60, rim: 16 },
    step: (t) => show(t + 3.6),
  }
}
