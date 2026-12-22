import * as THREE from 'three'

// Sends out all hardware that shares a material in one go, however many parts it is in. The models stay what they are, groups of
// meshes that move, open, come and go; only their meshes are no longer drawn one by one, and not one more time each for the shadows.

type Plain = THREE.MeshStandardMaterial | THREE.MeshBasicMaterial
const source = new WeakMap<THREE.Material, Plain>()
/** The same material in another colour. Both can still be drawn together. */
export function tinted<T extends Plain>(material: T, color: THREE.Color): T {
  const own = material.clone() as T
  own.color.copy(color)
  source.set(own, material)
  return own
}

/** Materials of what is only small: fittings, bolts, pipes, stripes. Together they are most of the work and hardly any of the shade. */
const SMALL = ['dark', 'foil', 'wire', 'copper', 'paint']

interface Part {
  mesh: THREE.Mesh
  /** The mesh and everything it hangs from. */
  line: THREE.Object3D[]
  batch: THREE.BatchedMesh
  id: number
  on: boolean
  at: THREE.Matrix4
}

export function createBatches(scene: THREE.Scene) {
  const groups = new Map<string, THREE.Mesh[]>()
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || !o.frustumCulled) return
    const { material: m, geometry: g } = o
    if (!(m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshBasicMaterial) || m.transparent) return
    const key = [(source.get(m) ?? m).uuid, o.castShadow, o.receiveShadow, !!g.index, ...Object.keys(g.attributes).sort()].join()
    const list = groups.get(key)
    if (list) list.push(o)
    else groups.set(key, [o])
  })

  const meshes: THREE.BatchedMesh[] = [], parts: Part[] = []
  for (const list of groups.values()) {
    if (list.length < 2) continue
    const shapes = new Map(list.map((o) => [o.geometry, -1]))
    let corners = 0, faces = 0
    for (const g of shapes.keys()) {
      corners += g.attributes.position.count
      faces += g.index?.count ?? 0
    }
    const own = list[0].material as Plain, batch = new THREE.BatchedMesh(list.length, corners, faces, source.get(own) ?? own)
    batch.castShadow = list[0].castShadow
    batch.userData = { casts: list[0].castShadow, small: SMALL.includes(list[0].name) }
    batch.receiveShadow = list[0].receiveShadow
    batch.frustumCulled = false // it looks at each part by itself
    for (const g of shapes.keys()) shapes.set(g, batch.addGeometry(g))
    for (const mesh of list) {
      const id = batch.addInstance(shapes.get(mesh.geometry)!), line: THREE.Object3D[] = []
      for (let o: THREE.Object3D | null = mesh; o; o = o.parent) line.push(o)
      batch.setVisibleAt(id, false)
      if (list.some((o) => source.has(o.material as Plain))) batch.setColorAt(id, source.has(mesh.material as Plain) ? (mesh.material as Plain).color : new THREE.Color(1, 1, 1))
      // Seen by no camera any more, but still there to be moved and hidden
      mesh.layers.mask = 0
      parts.push({ mesh, line, batch, id, on: false, at: new THREE.Matrix4().set(...(Array(16).fill(NaN) as Parameters<THREE.Matrix4['set']>)) })
    }
    scene.add(batch)
    meshes.push(batch)
  }
  scene.matrixWorldAutoUpdate = false

  return {
    meshes,
    /** Puts every part where its mesh is now. `only` leaves out all that does not belong to that group. */
    sync(only: THREE.Object3D | null = null) {
      for (const p of parts) {
        const on = (!only || p.line.includes(only)) && p.line.every((o) => o.visible)
        if (on !== p.on) p.batch.setVisibleAt(p.id, (p.on = on))
        if (!on || p.at.equals(p.mesh.matrixWorld)) continue
        p.batch.setMatrixAt(p.id, p.at.copy(p.mesh.matrixWorld))
      }
    },
  }
}
export type Batches = ReturnType<typeof createBatches>
