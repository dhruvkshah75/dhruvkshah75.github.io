// Reads robot.bin and arm.bin, which scripts/robot.py and scripts/arm.py write. Unpacked, each is
//
//   uint32  length of the JSON that follows
//   JSON    [{ name, unit, vertices, indices }]
//   then, for each group, one value after another for all of its points: the place (x, y and z, each as low, middle and
//   high bytes), the normal folded onto an octahedron (2), how open the point lies, its paint, and the light on it (3);
//   and the low and high bytes of its triangle corners.
//
// Every value is kept as the step from the one before, and every corner as how far back its point was first used.
import { BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute, Vector3 } from 'three'

export type Group = 'body' | 'neck' | 'head' | 'face' | 'inside' | 'eye' | 'fan'
export interface Part {
  geometry: BufferGeometry
  /** Its places are whole numbers; this turns them into centimetres. */
  unit: number
}

export async function loadParts<Name extends string>(url: string) {
  const response = await fetch(url)
  if (!response.ok || !response.body) throw new Error(`${url}: ${response.status}`)
  const data = await new Response(response.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer(), length = new DataView(data).getUint32(0, true)
  const groups: { name: Name; unit: number; vertices: number; indices: number }[] = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, length)))
  const parts = {} as Record<Name, Part>, bytes = new Uint8Array(data)
  let at = 4 + length
  const plane = (n: number) => bytes.subarray(at, (at += n))
  for (const { name, unit, vertices: n, indices } of groups) {
    // 16 bytes for each point: its place in the first 6, and from byte 8 on the rest
    const buffer = new ArrayBuffer(n * 16), places = new Int16Array(buffer), rest = new Uint8Array(buffer)
    for (let k = 0; k < 3; k++) {
      const low = plane(n), middle = plane(n), high = plane(n)
      for (let i = 0, value = 0; i < n; i++) {
        const step = low[i] | (middle[i] << 8) | (high[i] << 16)
        places[i * 8 + k] = value += step & 1 ? -(step + 1) / 2 : step / 2
      }
    }
    for (let k = 8; k < 15; k++) {
      const steps = plane(n)
      for (let i = 0, value = 0; i < n; i++) rest[i * 16 + k] = value += steps[i]
    }
    const low = plane(indices), high = plane(indices), corners = new Uint16Array(indices)
    for (let i = 0, next = 0; i < indices; i++) {
      const corner = (corners[i] = next - (low[i] | (high[i] << 8)))
      if (corner === next) next++
    }
    const wide = new InterleavedBuffer(places, 8), signed = new InterleavedBuffer(new Int8Array(buffer), 16), plain = new InterleavedBuffer(rest, 16)
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new InterleavedBufferAttribute(wide, 3, 0))
    geometry.setAttribute('fold', new InterleavedBufferAttribute(signed, 2, 8, true))
    geometry.setAttribute('open', new InterleavedBufferAttribute(plain, 1, 10, true))
    geometry.setAttribute('paint', new InterleavedBufferAttribute(plain, 1, 11))
    geometry.setAttribute('light', new InterleavedBufferAttribute(plain, 3, 12, true))
    geometry.setIndex(new BufferAttribute(corners, 1))
    parts[name] = { geometry, unit }
  }
  return parts
}

/** Where the parts turn, in centimetres from the middle of the head. The same numbers are in scripts/robot.py. */
export const NECK = new Vector3(0, -8, -0.5), HINGE = new Vector3(0, 1.2, -1), EYE = new Vector3(4.15, 0.35, 4), FAN = new Vector3(0, 4, 3.4)
