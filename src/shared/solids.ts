// Reads the files that scripts/pack.mjs writes.
import { BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute } from 'three'

export interface Solid {
  geometry: BufferGeometry
  /** Its points are whole numbers; this turns them into units of the scene. */
  unit: number
}

export async function loadSolids(url: string): Promise<Record<string, Solid>> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  const data = await response.arrayBuffer()
  const length = new DataView(data).getUint32(0, true)
  const parts: { name: string; unit: number; vertices: number; indices: number; wide: boolean }[] = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, length)))
  const solids: Record<string, Solid> = {}
  let at = 4 + length
  for (const { name, unit, vertices, indices, wide } of parts) {
    const points = new InterleavedBuffer(new Int16Array(data, at, vertices * 6), 6)
    const bytes = new InterleavedBuffer(new Int8Array(data, at, vertices * 12), 12)
    at += vertices * 12
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new InterleavedBufferAttribute(points, 3, 0))
    geometry.setAttribute('normal', new InterleavedBufferAttribute(bytes, 3, 8, true))
    geometry.setAttribute('paint', new InterleavedBufferAttribute(bytes, 1, 11))
    geometry.setIndex(new BufferAttribute(wide ? new Uint32Array(data, at, indices) : new Uint16Array(data, at, indices), 1))
    at += Math.ceil((indices * (wide ? 4 : 2)) / 4) * 4
    solids[name] = { geometry, unit }
  }
  return solids
}
