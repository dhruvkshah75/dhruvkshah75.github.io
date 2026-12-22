import * as THREE from 'three'
import { photo } from '../../photo.ts'
import type { OnPaper } from '../draft.ts'
import { seeded } from '../../random.ts'
import { Kit, put } from '../kit.ts'
import { INK, LIGHT, SANS, display, near, plate, prop, type BuildGear } from './gear.ts'

const W = 60, H = 40, N = W * H, T = 0.0767
/** File sizes from the project's own results: .lz is 53% smaller than JPEG and 28% smaller than WebP. */
const SIZES = [100, 47 / 0.72, 47]
/** Tiles across and deep in each pile. */
const ACROSS = 8, DEEP = 3

/**
 * One photo, cut into tiles. The tiles pile up as three files, or fade to zeros until only a few are
 * left to pack into a small block, or open out of that block again on two machines at once.
 */
export const latentzip: BuildGear = (materials, color) => {
  const root = new THREE.Group()
  const random = seeded(12)
  const own = { ...materials, paint: materials.paint.clone(), glass: materials.glass.clone() }
  own.glass.opacity = 0.09
  own.paint.color.copy(color)
  const data = photo(W, H)
  const tint = (i: number) => new THREE.Color().setRGB(data[i * 4] / 255, data[i * 4 + 1] / 255, data[i * 4 + 2] / 255, THREE.SRGBColorSpace)

  /** A frame `w` by `h` around a middle point, standing on the deck. */
  const frame = (kit: Kit, x: number, y: number, w: number, h: number) => {
    for (const s of [-1, 1]) {
      kit.box('metal', [w + 0.3, 0.11, 0.16], put(x, y + (s * (h + 0.16)) / 2, -0.02), 1)
      kit.box('metal', [0.11, h + 0.3, 0.16], put(x + (s * (w + 0.16)) / 2, y, -0.02), 1)
      kit.box('paint', [0.34, 0.13, 0.18], put(x + s * (w / 2 - 0.02), y + h / 2 + 0.08, -0.02), 1)
      kit.box('wire', [0.05, y - h / 2 - 0.55, 0.05], put(x + s * w * 0.32, (y - h / 2 + 0.45) / 2, -0.1), 1)
    }
    kit.box('dark', [w + 0.06, h + 0.06, 0.03], put(x, y, -0.07), 1.2)
  }

  // The photo
  const at = new THREE.Vector3(-3.25, 2.95, 0)
  const easel = prop(root), easelKit = new Kit()
  frame(easelKit, at.x, at.y, W * T, H * T)
  easel.group.add(easelKit.build(own))
  // While the tiles are away making files, the photo itself stays up.
  const print = display(W * T, H * T, (c, w, h) => {
    const img = photo(360, 240), sheet = new OffscreenCanvas(360, 240)
    sheet.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(img), 360, 240), 0, 0)
    c.drawImage(sheet, 0, 0, w, h)
  }, 80)
  print.show('photo')
  print.mesh.position.copy(at).setZ(-T / 2 - 0.004)
  easel.group.add(print.mesh)

  // Three files, drawn to scale
  const piles = prop(root), pileKit = new Kit(), spots = [0.95, 2.95, 4.95]
  const counts = SIZES.map((s) => Math.floor((s / SIZES.reduce((a, b) => a + b)) * N))
  const wide = ACROSS * T, deep = DEEP * T, base = 1.4
  spots.forEach((x, k) => {
    pileKit.box('metal', [wide + 0.42, 0.14, deep + 0.42], put(x, base - 0.08, 0), 1)
    pileKit.box('metal', [0.16, 0.8, 0.16], put(x, base - 0.5, 0), 1)
    // A glass tube with metal caps
    pileKit.box('glass', [wide + 0.16, 3.7, deep + 0.16], put(x, base + 1.84, 0), 1)
    pileKit.box('metal', [wide + 0.26, 0.08, deep + 0.26], put(x, base + 3.72, 0), 1)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) pileKit.box('metal', [0.03, 3.7, 0.03], put(x + sx * (wide / 2 + 0.08), base + 1.84, sz * (deep / 2 + 0.08)), 1.1)
    const name = plate(['JPEG', 'WebP', '.lz'][k], 0.4)
    name.position.set(x, base - 0.27, 1.15)
    piles.group.add(name)
  })
  piles.group.add(pileKit.build(own))
  const amounts = SIZES.map((s, k) => {
    const n = display(1.1, 0.42, (c, w, h) => {
      c.fillStyle = LIGHT
      c.font = `700 .36px ${SANS}`
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(k ? `${Math.round(s)}%` : '100%', w / 2, h * 0.54)
    }, 150, { transparent: true })
    n.show(k)
    n.mesh.material.userData.plan = { color: INK, shape: true } satisfies OnPaper
    n.mesh.position.set(spots[k], base + 4.06, 0.2)
    piles.group.add(n.mesh)
    return n.mesh
  })

  // The coder that packs what is left, and the block it makes
  const coder = prop(root), coderKit = new Kit(), slot = new THREE.Vector3(1.35, 1.75, 0)
  coderKit.box('metal', [1.5, 1.25, 0.95], put(slot.x, 1.14, 0), 1)
  coderKit.box('dark', [1.0, 0.1, 0.5], put(slot.x, 1.79, 0), 0.8)
  coderKit.box('paint', [1.52, 0.12, 0.97], put(slot.x, 1.55, 0), 1)
  coderKit.box('dark', [0.2, 0.56, 0.56], put(slot.x + 0.76, 1.1, 0), 0.8)
  coder.group.add(coderKit.build(own))
  const block = new THREE.Vector3(), CUBE = 8
  const lz = plate('.lz', 0.42)
  root.add(lz)

  // Two machines
  const pair = prop(root), pairKit = new Kit(), SW = 42, SH = 28, ST = 0.083
  const screens = [new THREE.Vector3(-3.4, 3.0, 0), new THREE.Vector3(3.4, 3.0, 0)]
  screens.forEach((p, k) => {
    frame(pairKit, p.x, p.y, SW * ST, SH * ST)
    const name = plate(['AMD server', 'Intel laptop'][k], 0.34)
    name.position.set(p.x, p.y - (SH * ST) / 2 - 0.42, 0.2)
    pair.group.add(name)
  })
  pair.group.add(pairKit.build(own))

  // Where each tile belongs in each arrangement
  const seat = Array.from({ length: N }, (_, i) => i)
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[seat[i], seat[j]] = [seat[j], seat[i]]
  }
  const PILE = [new THREE.Color('#93a3bd'), new THREE.Color('#5f7fb8'), color.clone()]
  let kept = 0
  const tiles = Array.from({ length: N }, (_, i) => {
    const x = i % W, y = Math.floor(i / W), own = tint(i)
    // What survives is where the picture changes: ridges, the shore, the sun.
    const next = Math.min(i + 1, N - 1), under = Math.min(i + W, N - 1)
    const edge = Math.abs(data[i * 4] - data[next * 4]) + Math.abs(data[i * 4 + 1] - data[under * 4 + 1]) + Math.abs(data[i * 4 + 2] - data[under * 4 + 2])
    const live = edge > 34 + random() * 70
    // Piles
    let n = seat[i], k = 0
    while (k < 2 && n >= counts[k]) n -= counts[k++]
    const pile = new THREE.Vector3(spots[k] + ((n % ACROSS) - (ACROSS - 1) / 2) * T, base + (Math.floor(n / (ACROSS * DEEP)) + 0.5) * T, ((Math.floor(n / ACROSS) % DEEP) - (DEEP - 1) / 2) * T)
    // Two half-size copies of the picture
    const s = i % 2, m = Math.floor(i / 2), on = m < SW * SH, sx = m % SW, sy = Math.floor(m / SW)
    const copy = new THREE.Vector3(screens[s].x + (sx - (SW - 1) / 2) * ST, screens[s].y + ((SH - 1) / 2 - sy) * ST, 0)
    return {
      home: new THREE.Vector3(at.x + (x - (W - 1) / 2) * T, at.y + ((H - 1) / 2 - y) * T, 0),
      photo: own, live, slot: live ? kept++ : 0, pile, kind: k, rank: n / counts[k], copy, on, from: sy / SH, copied: tint(Math.floor((sy / SH) * H) * W + Math.floor((sx / SW) * W)),
      col: x / W, r: random(), p: new THREE.Vector3(at.x, 1, 0), s: 0, c: own.clone(),
    }
  })
  const gap = 0.142
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(T, T, T), new THREE.MeshBasicMaterial(), N + 40)
  mesh.frustumCulled = false
  mesh.setColorAt(0, new THREE.Color())
  root.add(mesh)
  // The hyperprior's hint: a handful of coarse tiles that go along
  const hint = Array.from({ length: 40 }, (_, i) => ({ x: (i % 8) - 3.5, y: 2 - Math.floor(i / 8), p: new THREE.Vector3(at.x, 1, 0), s: 0 }))
  const HINT = new THREE.Color('#ffc24d'), ZERO = new THREE.Color('#c9d6ea')

  let point = 0, clock = 0
  const spot = new THREE.Vector3()
  const want = new THREE.Vector3(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), size = new THREE.Vector3(), c = new THREE.Color()
  const packed = (n: number, out: THREE.Vector3) => out.set(((n % CUBE) - (CUBE - 1) / 2) * gap, (Math.floor(n / (CUBE * CUBE)) + 0.5) * gap, ((Math.floor(n / CUBE) % CUBE) - (CUBE - 1) / 2) * gap).add(block)

  return {
    root,
    seconds: [8, 9.5, 8],
    mark: (k) => (k === 0 ? spot.set(spots[2] + 0.38, base + 1.7, 0.2) : k === 1 ? spot.set(slot.x + 0.8, 1.35, 0.4) : spot.set(screens[1].x + 1.85, screens[1].y, 0.1)),
    play(k) {
      point = k
      clock = 0
    },
    update(_time, dt) {
      clock += dt
      easel.update(point < 2, dt)
      print.mesh.visible = point === 0
      piles.update(point === 0, dt)
      coder.update(point === 1, dt)
      pair.update(point === 2, dt)
      block.set(point === 2 ? 0 : 4.3, point === 2 ? 1.1 : 0.95, 0.1)
      amounts.forEach((n, k) => (n.visible = clock > 5 + k * 0.25))
      const done = point === 2 ? clock > 0.6 : point === 1 && clock > 6.6
      lz.position.copy(block).add(want.set(0, -0.3, 0.72))
      lz.scale.setScalar(Math.max(0.001, near(lz.scale.x, done ? 1 : 0, 7, dt)))

      tiles.forEach((t, i) => {
        let s = 1, rate = 7
        c.copy(t.photo)
        want.copy(t.home)
        if (point === 0) {
          if (clock > 1 + t.rank * 3.2 + t.r * 0.3) {
            want.copy(t.pile)
            c.lerp(PILE[t.kind], 0.82)
          }
        } else if (point === 1) {
          const read = clock > 1.2 + t.col * 1.9
          const go = 4 + t.col * 1.2 + t.r * 0.7
          if (read && !t.live) {
            s = clock > 7 ? 0.001 : 0.3
            c.copy(ZERO)
          } else if (read) {
            c.lerp(color, 0.88).multiplyScalar(1.25)
            if (clock > go + 0.42) packed(t.slot, want), (s = 1.75)
            else if (clock > go) want.copy(slot), (rate = 9)
          }
        } else if (!t.on) s = 0.001
        else if (clock < 1 + t.from * 2.6 + t.r * 0.5) {
          packed(t.slot % kept, want)
          s = t.live ? 1.75 : 0.001
          c.copy(color)
        } else {
          want.copy(t.copy)
          s = ST / T
          c.copy(t.copied)
        }
        const k = 1 - Math.exp(-rate * dt)
        t.p.lerp(want, k)
        t.s += (s - t.s) * k
        t.c.lerp(c, k)
        // Tiles on the move turn over as they go.
        const far = Math.min(t.p.distanceTo(want), 1.2)
        q.setFromAxisAngle(want.set(0.4, 1, 0.2).normalize(), far * 3 * (t.r - 0.5))
        mesh.setMatrixAt(i, m.compose(t.p, q, size.setScalar(Math.max(t.s, 0.001))))
        mesh.setColorAt(i, t.c)
      })
      q.identity()
      hint.forEach((h, i) => {
        const out = point === 1 && clock > 2.6, gone = clock > 5.4
        want.set(at.x + 1.15 + h.x * 0.2, at.y + 0.95 + h.y * 0.2, 0.45)
        if (gone) want.copy(clock > 5.9 ? block : slot)
        const k = 1 - Math.exp(-6 * dt)
        if (!out) h.p.set(at.x + h.x * 0.3, at.y + h.y * 0.3, 0.2)
        h.p.lerp(want, k)
        h.s += ((out && clock < 6.2 ? 2.3 : 0) - h.s) * k
        mesh.setMatrixAt(N + i, m.compose(h.p, q, size.setScalar(Math.max(h.s, 0.001))))
        mesh.setColorAt(N + i, HINT)
      })
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    },
  }
}
