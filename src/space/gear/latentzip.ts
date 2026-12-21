import * as THREE from 'three'
import { seeded } from '../../random.ts'
import { Kit, bar, put, sweep } from '../kit.ts'
import { ease, glow, onHull, span, type BuildGear } from './gear.ts'
import { label } from './label.ts'

const W = 36, H = 24, N = W * H, TILE = 0.132
const LOOP = 12

/** The photo: a small dawn landscape, one pixel per tile. */
function photo() {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  c.canvas.width = W
  c.canvas.height = H
  const sky = c.createLinearGradient(0, 0, 0, 16)
  for (const [at, color] of [[0, '#20396b'], [0.45, '#7a6f9c'], [0.75, '#e79a72'], [1, '#ffd9a0']] as const) sky.addColorStop(at, color)
  c.fillStyle = sky
  c.fillRect(0, 0, W, H)
  c.fillStyle = '#fff3d2'
  c.beginPath()
  c.arc(24, 11, 2.6, 0, 7)
  c.fill()
  const ridge = (color: string, points: number[]) => {
    c.fillStyle = color
    c.beginPath()
    c.moveTo(0, H)
    points.forEach((y, i) => c.lineTo((i / (points.length - 1)) * W, y))
    c.lineTo(W, H)
    c.fill()
  }
  ridge('#6f6b95', [12, 9, 11, 7, 10, 13, 12, 14, 12, 13])
  ridge('#3f4f78', [15, 13, 10, 13, 15, 16, 14, 12, 14, 16])
  ridge('#2a6a76', [18, 18, 17.500, 17.500, 18, 18])
  c.fillStyle = 'rgba(255,214,160,.75)'
  for (const [x, y, w] of [[21, 18, 6], [22, 20, 4], [20, 21, 7], [23, 22, 3]]) c.fillRect(x, y, w, 0.8)
  ridge('#14283a', [19, 20.500, 22, 23.500, 24, 24, 24, 23, 22, 20.500])
  return c.getImageData(0, 0, W, H).data
}

export const latentzip: BuildGear = (materials) => {
  const root = new THREE.Group()
  const random = seeded(12)
  const kit = new Kit()

  // Telescope on its mount
  const mount = onHull(-15.500)
  kit.add('hull', new THREE.CylinderGeometry(0.85, 0.95, 0.16, 48), 0.8, put(mount.x, 0.68, mount.z))
  kit.add('dark', new THREE.CylinderGeometry(0.7, 0.7, 0.26, 48), 1.1, put(mount.x, 0.74, mount.z))
  root.add(kit.build(materials))
  const scope = new Kit()
  scope.add('hull', new THREE.CylinderGeometry(0.66, 0.66, 1.7, 48, 1, true), 0.96, put(0, 0.35, 0))
  scope.add('foil', new THREE.CylinderGeometry(0.6, 0.52, 0.7, 48), 0.85, put(0, -0.8, 0))
  scope.add('dark', new THREE.CylinderGeometry(0.61, 0.61, 1.6, 48, 1, true).scale(-1, 1, 1), 0.35, put(0, 0.42, 0))
  for (const y of [1.18, 0.5, -0.4]) scope.add('hull', new THREE.TorusGeometry(0.67, 0.035, 10, 48).rotateX(Math.PI / 2), 0.6, put(0, y, 0))
  scope.box('dark', [1.24, 0.03, 0.04], put(0, 1.12, 0), 0.8)
  scope.box('dark', [0.04, 0.03, 1.24], put(0, 1.12, 0), 0.8)
  scope.add('dark', new THREE.CylinderGeometry(0.13, 0.13, 0.16, 20), 1.2, put(0, 1.1, 0))
  for (const s of [-1, 1]) scope.box('hull', [0.1, 1.5, 0.4], put(s * 0.8, -0.35, 0), 0.7)
  const tube = scope.build(materials)
  const mirror = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 40, 12, 0, 7, 0, 0.42).rotateX(Math.PI).translate(0, 1.42, 0),
    new THREE.MeshStandardMaterial({ color: 0xffd9a8, metalness: 1, roughness: 0.06, side: THREE.DoubleSide, envMapIntensity: 2.4 }),
  )
  tube.add(mirror)
  tube.position.set(mount.x, 1.75, mount.z)
  root.add(tube)

  // Encoder: a slot in the deck with light in it
  const slot = onHull(3.5, 0.66)
  const press = new Kit()
  press.add('hull', sweep(bar(11.55, 12.45, 0.55, 0.86, 0.06), -0.075, 0.19, 8, 12), 0.85)
  press.add('dark', sweep(bar(11.9, 12.1, 0.84, 0.875), -0.05, 0.165, 8, 12), 0.6)
  root.add(press.build(materials))
  const seam = new THREE.Mesh(sweep(bar(11.97, 12.03, 0.86, 0.885), -0.045, 0.16, 8, 12), glow('#8fd0ff', 1))
  root.add(seam)

  // The same photo as three files, drawn to scale: JPEG 100, WebP 65, .lz 47.
  const blocks = new Kit()
  const tall = 2.1
  const files = ([['JPEG', 1, 13.8], ['WebP', 0.47 / 0.72, 18.2], ['.lz', 0.47, 22.6]] as const).map(([name, size, d]) => {
    const p = onHull(d, 0.6, 0.05), turn = (d * Math.PI) / 180
    if (name !== '.lz') blocks.box('hull', [0.62, tall * size, 0.62], put(p.x, p.y + (tall * size) / 2, p.z, 0, turn), name === 'JPEG' ? 0.42 : 0.6)
    blocks.box('dark', [0.78, 0.08, 0.78], put(p.x, p.y, p.z, 0, turn), 1)
    const text = label(name, 0.36)
    text.position.set(p.x + Math.sin(turn) * 0.46, p.y - 0.02, p.z + Math.cos(turn) * 0.46)
    text.rotation.y = turn
    root.add(text)
    blocks.box('dark', [0.98, 0.34, 0.06], put(p.x + Math.sin(turn) * 0.42, p.y - 0.03, p.z + Math.cos(turn) * 0.42, 0, turn), 0.35)
    return { p, turn, height: tall * size }
  })
  root.add(blocks.build(materials))
  const lz = files[2]
  const cage = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(0.64, lz.height, 0.64)),
    new THREE.LineBasicMaterial({ color: 0x9fd4ff, transparent: true, opacity: 0.7 }),
  )
  cage.position.set(lz.p.x, lz.p.y + lz.height / 2 + 0.04, lz.p.z)
  cage.rotation.y = lz.turn
  root.add(cage)

  // Tiles
  const data = photo()
  const screen = new THREE.Vector3(1.15, 3.55, -0.3)
  const colors: THREE.Color[] = [], live: boolean[] = [], home: THREE.Vector3[] = [], packed: THREE.Vector3[] = [], when: number[] = [], bend: number[] = []
  let kept = 0
  const side = 5
  for (let i = 0; i < N; i++) {
    const x = i % W, y = Math.floor(i / W)
    colors.push(new THREE.Color().setRGB(data[i * 4] / 255, data[i * 4 + 1] / 255, data[i * 4 + 2] / 255, THREE.SRGBColorSpace))
    // What survives is where the picture changes: edges of the hills and the sun.
    const next = Math.min(i + 1, N - 1), under = Math.min(i + W, N - 1)
    const edge = Math.abs(data[i * 4] - data[next * 4]) + Math.abs(data[i * 4 + 1] - data[under * 4 + 1]) + Math.abs(data[i * 4 + 2] - data[under * 4 + 2])
    live.push(edge > 30 + random() * 62)
    home.push(new THREE.Vector3(screen.x + (x - (W - 1) / 2) * TILE, screen.y + ((H - 1) / 2 - y) * TILE, screen.z))
    when.push(x / W)
    bend.push(random())
    const k = kept
    const at = new THREE.Vector3(((k % side) - 2) * 0.112, Math.floor(k / (side * side)) * 0.112 + 0.1, ((Math.floor(k / side) % side) - 2) * 0.112)
    at.applyAxisAngle(new THREE.Vector3(0, 1, 0), lz.turn).add(lz.p)
    packed.push(at)
    if (live[i]) kept++
  }
  const layers = Math.ceil(kept / (side * side))
  packed.forEach((p) => (p.y = lz.p.y + 0.09 + ((p.y - lz.p.y - 0.1) / (0.112 * layers)) * (lz.height - 0.04)))
  const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(TILE * 0.9, TILE * 0.9, 0.05), new THREE.MeshBasicMaterial(), N)
  tiles.frustumCulled = false
  root.add(tiles)
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(0.03, H * TILE + 0.5), glow('#a9dcff', 1.6, { transparent: true }))
  root.add(beam)
  const corners = new Kit()
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const x = screen.x + sx * (W * TILE * 0.5 + 0.14), y = screen.y + sy * (H * TILE * 0.5 + 0.14)
    corners.box('hull', [0.42, 0.035, 0.05], put(x - sx * 0.2, y, screen.z), 0.9)
    corners.box('hull', [0.035, 0.42, 0.05], put(x, y - sy * 0.2, screen.z), 0.9)
  }
  root.add(corners.build(materials))

  const NONZERO = new THREE.Color(0.42, 0.78, 1.12), ZERO = new THREE.Color(0.05, 0.07, 0.1)
  const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), size = new THREE.Vector3(), m = new THREE.Matrix4(), c = new THREE.Color(), axis = new THREE.Vector3(0.4, 1, 0.2).normalize()
  let clock = 0

  return {
    root,
    anchors: [files[1].p.clone().setY(2.1), onHull(1, 0.9), new THREE.Vector3(screen.x - 1.6, screen.y + 1.5, screen.z)],
    act() {
      clock = 1.8
    },
    update(time, dt) {
      clock = (clock + dt) % LOOP
      tube.rotation.set(0.62 + Math.sin(time * 0.21) * 0.08, 0, 0.42 + Math.sin(time * 0.17) * 0.12)
      const scan = (clock - 2) / 1.8, sweepBack = (clock - 8.2) / 2.2
      for (let i = 0; i < N; i++) {
        // 1. scanned: most of the picture turns into zeros
        const read = span(scan, when[i], when[i] + 0.12)
        // 2. what is left flies through the encoder into the block
        const go = 4.3 + when[i] * 0.7 + bend[i] * 0.5
        const pack = span(clock, go, go + 1.1)
        // 3. and back again
        const back = 7.9 + when[i] * 1.3 + bend[i] * 0.3
        const out = span(clock, back, back + 1)
        const colour = span(sweepBack, when[i], when[i] + 0.2)
        const inBlock = pack * (1 - out)
        pos.copy(home[i])
        if (live[i]) {
          pos.lerp(packed[i], inBlock)
          const arc = Math.sin(inBlock * Math.PI)
          pos.x += (slot.x - pos.x) * arc * 0.35
          pos.y += arc * (0.5 - bend[i] * 1.2)
          pos.z += arc * (0.9 + bend[i] * 0.9)
          quat.setFromAxisAngle(axis, arc * 5 * (bend[i] - 0.5))
        } else quat.identity()
        pos.z += Math.sin(time * 1.2 + home[i].x * 1.5 + home[i].y) * 0.025
        const zero = read * (1 - colour)
        const s = live[i] ? 1 - zero * 0.22 : Math.max(1 - zero * 0.84 - pack * (1 - colour), 0.001)
        size.set(s, s, live[i] ? 1 + zero * 1.2 * (1 - inBlock) + inBlock : s)
        tiles.setMatrixAt(i, m.compose(pos, quat, size))
        tiles.setColorAt(i, c.copy(colors[i]).lerp(live[i] ? NONZERO : ZERO, zero))
      }
      tiles.instanceMatrix.needsUpdate = true
      tiles.instanceColor!.needsUpdate = true
      const line = scan > 0 && scan < 1.1 ? scan : sweepBack > 0 && sweepBack < 1.1 ? sweepBack : -1
      beam.visible = line >= 0
      beam.position.set(screen.x + (line - 0.5) * W * TILE, screen.y, screen.z + 0.06)
      const busy = Math.max(ease(1 - Math.abs(clock - 5.4) / 1.2), ease(1 - Math.abs(clock - 8.7) / 1.2))
      seam.material.color.setRGB(0.25 + busy * 0.9, 0.5 + busy * 1.4, 0.8 + busy * 2)
    },
  }
}
