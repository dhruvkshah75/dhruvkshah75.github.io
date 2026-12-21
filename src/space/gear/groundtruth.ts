import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js'
import { seeded } from '../../random.ts'
import { Kit, put } from '../kit.ts'
import { ease, glow, onHull, type BuildGear } from './gear.ts'

const SIZE = 1.62
const BLUE = new THREE.Color(0.28, 0.72, 1.15), CONFLICT = new THREE.Color(2.2, 0.75, 0.18), FRESH = new THREE.Color(1.2, 1.7, 2)

/** A scanner compares a real rock with the map it holds of it, and corrects the map where they disagree. */
export const groundtruth: BuildGear = (materials) => {
  const root = new THREE.Group()
  const random = seeded(77)
  const noise = new SimplexNoise({ random })
  const rockAt = new THREE.Vector3(1.9, 3.95, -0.1)

  // The world: a lump whose biggest features move when something happens to it
  type Shape = { at: THREE.Vector3; size: number; height: number }[]
  const shape = (): Shape => {
    const dir = () => new THREE.Vector3(random() - 0.5, (random() - 0.5) * 0.8, random() * 0.6 + 0.35).normalize()
    return [{ at: dir(), size: 0.62, height: 0.42 }, { at: dir(), size: 0.5, height: -0.34 }, { at: dir(), size: 0.38, height: 0.24 }]
  }
  const pits = Array.from({ length: 15 }, () => ({ at: new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(), size: 0.1 + random() ** 2 * 0.34 }))
  const surface = (d: THREE.Vector3, features: Shape) => {
    let r = 1 + noise.noise3d(d.x * 1.1, d.y * 1.4, d.z * 1.1) * 0.16 + noise.noise3d(d.x * 2.6, d.y * 2.6, d.z * 2.6) * 0.07
    for (const f of features) r += f.height * Math.exp(-(d.distanceToSquared(f.at)) / (f.size * f.size))
    return r
  }
  const fine = (d: THREE.Vector3) => {
    let r = noise.noise3d(d.x * 6, d.y * 6, d.z * 6) * 0.022 + noise.noise3d(d.x * 14, d.y * 14, d.z * 14) * 0.009
    for (const p of pits) {
      const k = d.distanceTo(p.at) / p.size
      if (k < 1.5) r += p.size * (k < 1 ? (k * k - 1) * 0.2 : 0.05 * (1.5 - k))
    }
    return r
  }
  const ball = (detail: number) => {
    const g = new THREE.IcosahedronGeometry(1, detail)
    g.deleteAttribute('uv')
    g.deleteAttribute('normal')
    return mergeVertices(g, 1e-4)
  }
  const directions = (g: THREE.BufferGeometry) => Array.from({ length: g.attributes.position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(g.attributes.position as THREE.BufferAttribute, i).normalize())

  const stone = ball(26), stoneDirs = directions(stone), grit = stoneDirs.map(fine)
  const rockColor = new Float32Array(stoneDirs.length * 3)
  stoneDirs.forEach((d, i) => {
    const v = 0.36 + noise.noise3d(d.x * 3, d.y * 3, d.z * 3) * 0.07 + grit[i] * 2.4
    rockColor.set([v * 1.04, v * 0.96, v * 0.88], i * 3)
  })
  stone.setAttribute('color', new THREE.BufferAttribute(rockColor, 3))
  const rock = new THREE.Mesh(stone, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }))
  rock.castShadow = rock.receiveShadow = true

  const cage = ball(8), cageDirs = directions(cage)
  const wires = new THREE.LineSegments(new THREE.WireframeGeometry(cage), new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }))
  // WireframeGeometry unrolls the edges, so keep which vertex each end belongs to.
  const wirePos = wires.geometry.attributes.position as THREE.BufferAttribute
  const key = (v: THREE.Vector3) => `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`
  const lookup = new Map(cageDirs.map((d, i) => [key(d), i]))
  const ends = Array.from({ length: wirePos.count }, (_, i) => lookup.get(key(new THREE.Vector3().fromBufferAttribute(wirePos, i).normalize()))!)
  const wireColor = new Float32Array(wirePos.count * 3)
  wires.geometry.setAttribute('color', new THREE.BufferAttribute(wireColor, 3))
  const body = new THREE.Group()
  body.position.copy(rockAt)
  body.add(rock, wires)
  root.add(body)

  let before = shape(), after = before, morph = 1
  let real = cageDirs.map((d) => surface(d, after))
  const belief = [...real], shown = [...real], heat = new Float32Array(cageDirs.length)
  let stoneFrom = stoneDirs.map((d) => surface(d, before)), stoneTo = stoneFrom
  const sculpt = (k: number) => {
    const p = stone.attributes.position as THREE.BufferAttribute
    stoneDirs.forEach((d, i) => {
      const r = (stoneFrom[i] + (stoneTo[i] - stoneFrom[i]) * k + grit[i]) * SIZE
      p.setXYZ(i, d.x * r, d.y * r, d.z * r)
    })
    p.needsUpdate = true
    stone.computeVertexNormals()
  }
  sculpt(1)

  // Scanner
  const foot = onHull(-15)
  const kit = new Kit()
  kit.add('hull', new THREE.CylinderGeometry(0.8, 0.92, 0.16, 48), 0.8, put(foot.x, 0.68, foot.z))
  kit.add('dark', new THREE.CylinderGeometry(0.3, 0.44, 0.95, 32), 1.2, put(foot.x, 1.2, foot.z))
  const bench = onHull(9, 0.66)
  kit.box('hull', [3.4, 0.14, 1], put(bench.x, bench.y, bench.z, 0, 0.16), 0.72)
  for (const x of [-1.2, 0, 1.2]) kit.add('dark', new THREE.CylinderGeometry(0.24, 0.3, 0.16, 28), 1.3, put(bench.x + x, bench.y + 0.12, bench.z - x * 0.16))
  root.add(kit.build(materials))
  const scanner = new Kit()
  scanner.box('hull', [0.62, 0.7, 1], put(0, 0, 0), 0.95)
  scanner.box('dark', [0.7, 0.2, 0.7], put(0, 0.12, 0.05), 1)
  scanner.add('dark', new THREE.CylinderGeometry(0.24, 0.27, 0.34, 32).rotateX(Math.PI / 2), 1.2, put(0, 0.08, 0.62))
  scanner.add('foil', new THREE.TorusGeometry(0.24, 0.03, 8, 40), 0.9, put(0, 0.08, 0.8))
  for (const s of [-1, 1]) scanner.box('solar', [0.5, 0.9, 0.03], put(s * 0.66, 0.05, -0.3, 0, s * 0.3), 1.2)
  const head = scanner.build(materials)
  head.position.set(foot.x, 2.05, foot.z)
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.2, 32), glow('#8fd4ff', 1.4))
  lens.position.set(0, 0.08, 0.8)
  head.add(lens)
  root.add(head)
  const fan = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uOn: { value: 1 } },
      vertexShader: `attribute vec2 aAt; varying vec2 vAt; void main() { vAt = aAt; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform float uOn; varying vec2 vAt; void main() { float edge = smoothstep(1., .96, abs(vAt.y)); gl_FragColor = vec4(vec3(.25, .62, 1.) * (.10 + .32 * pow(abs(vAt.y), 14.)) * edge * uOn * (.35 + .65 * vAt.x), 1.); }`,
    }),
  )
  fan.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3))
  fan.geometry.setAttribute('aAt', new THREE.Float32BufferAttribute([0, 0, 1, 1, 1, -1], 2))
  fan.frustumCulled = false
  root.add(fan)

  // The belief graph beside it: a node lights up when its fact is revised.
  const graphAt = new THREE.Vector3(5.1, 5.2, -0.4)
  const nodes = [[0, 0, 0], [-0.75, 0.42, 0.2], [0.62, 0.55, -0.1], [0.85, -0.38, 0.15], [-0.35, -0.72, 0], [-1.05, -0.35, -0.2], [0.2, 1.05, 0.1]].map((p, i) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(i ? 0.085 : 0.13, 20, 14), glow(BLUE))
    mesh.position.fromArray(p).add(graphAt)
    root.add(mesh)
    return { mesh, heat: 0 }
  })
  const links = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 5], [2, 6], [1, 6], [4, 5]].flatMap(([a, b]) => [nodes[a].mesh.position, nodes[b].mesh.position])
  root.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(links), new THREE.LineBasicMaterial({ color: 0x5b8fc4, transparent: true, opacity: 0.55 })))

  let clock = 1, revised = 0
  const v = new THREE.Vector3(), eye = new THREE.Vector3(), aim = new THREE.Vector3(), c = new THREE.Color()
  const change = () => {
    before = after
    after = shape()
    stoneFrom = stoneTo
    stoneTo = stoneDirs.map((d) => surface(d, after))
    real = cageDirs.map((d) => surface(d, after))
    morph = 0
  }

  return {
    root,
    anchors: [rockAt.clone().add(new THREE.Vector3(-1.1, 1.3, 0.4)), graphAt.clone().add(new THREE.Vector3(-0.75, 0.42, 0))],
    act() {
      change()
      clock = 0.4
    },
    update(time, dt) {
      clock += dt
      if (clock > 9.5) {
        clock = 0
        change()
      }
      if (morph < 1) {
        morph = Math.min(1, morph + dt / 0.9)
        sculpt(ease(morph))
      }
      body.rotation.set(Math.sin(time * 0.2) * 0.08, Math.sin(time * 0.13) * 0.35, 0.12)
      body.position.x = rockAt.x + (morph < 1 ? Math.sin(time * 60) * 0.03 * (1 - morph) : 0)
      body.updateMatrix()

      // One pass from left to right, seen from the scanner
      const pass = THREE.MathUtils.clamp((clock - 1.8) / 4.6, 0, 1), scanning = pass > 0 && pass < 1
      const sweep = (ease(pass) * 2 - 1) * 2.35
      eye.copy(head.position)
      aim.set(rockAt.x + sweep * 0.72, rockAt.y, rockAt.z + sweep * 0.7)
      head.lookAt(root.localToWorld(aim.clone()))
      eye.y += 0.08
      const fanAt = fan.geometry.attributes.position as THREE.BufferAttribute
      const out = v.copy(aim).sub(eye).normalize().multiplyScalar(0.8)
      fanAt.setXYZ(0, eye.x + out.x, eye.y + out.y, eye.z + out.z)
      for (const [i, s] of [[1, 1], [2, -1]]) fanAt.setXYZ(i, aim.x + (aim.x - eye.x) * 0.12, aim.y + s * 2.35, aim.z + (aim.z - eye.z) * 0.12)
      fanAt.needsUpdate = true
      fan.material.uniforms.uOn.value = scanning ? 0.85 + Math.sin(time * 40) * 0.1 : 0
      lens.material.color.setRGB(0.4, scanning ? 1.3 : 0.6, scanning ? 2 : 0.9)

      let fixes = 0
      cageDirs.forEach((d, i) => {
        v.copy(d).multiplyScalar(real[i] * SIZE).applyMatrix4(body.matrix)
        const passed = v.x - rockAt.x + (v.z - rockAt.z) * 0.95 < sweep * 1.45
        if (scanning && passed && Math.abs(belief[i] - real[i]) > 0.004) {
          if (Math.abs(belief[i] - real[i]) > 0.05) fixes++, (heat[i] = 1)
          belief[i] = real[i]
        }
        shown[i] += (belief[i] - shown[i]) * (1 - Math.exp(-9 * dt))
        heat[i] *= Math.exp(-1.3 * dt)
      })
      for (let i = 0; i < ends.length; i++) {
        const k = ends[i], d = cageDirs[k], r = (shown[k] + 0.045) * SIZE
        wirePos.setXYZ(i, d.x * r, d.y * r, d.z * r)
        const gap = Math.min(Math.abs(belief[k] - real[k]) * 5 * morph, 1)
        c.copy(BLUE).lerp(CONFLICT, gap).lerp(FRESH, heat[k]).toArray(wireColor, i * 3)
      }
      wirePos.needsUpdate = true
      wires.geometry.attributes.color.needsUpdate = true

      if (fixes && time - revised > 0.35) {
        revised = time
        nodes[1 + Math.floor(random() * (nodes.length - 1))].heat = 1
      }
      nodes.forEach((n, i) => {
        n.heat = Math.max(0, n.heat - dt / 1.6)
        n.mesh.material.color.copy(BLUE).lerp(CONFLICT, ease(n.heat * 1.4))
        n.mesh.scale.setScalar(1 + ease(n.heat) * 0.7 + Math.sin(time * 1.6 + i) * 0.04)
      })
    },
  }
}
