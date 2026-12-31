// Writes several solids into one small file that the browser can hand to the graphics card as it is.
//
//   uint32  length of the JSON that follows
//   JSON    [{ name, unit, vertices, indices, wide }], padded with spaces to a multiple of 4 bytes
//   then, for each part: vertices of 12 bytes (x y z as int16, a spare int16, normal as 3 int8, paint as uint8)
//   and its triangle corners as uint16 (or uint32 if `wide`), padded to a multiple of 4 bytes
//
// "paint" is an index into the colours that the scene uses. See src/shared/solids.ts for the reader.
import { writeFileSync } from 'node:fs'
import * as THREE from 'three'
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

/** One solid from pieces of [geometry, paint]. Edges sharper than `crease` degrees stay hard. */
export function solid(name, pieces, crease = 34) {
  const points = [], normals = [], paints = []
  for (const [geometry, paint] of pieces) {
    const g = toCreasedNormals(new THREE.BufferGeometry().setAttribute('position', (geometry.index ? geometry.toNonIndexed() : geometry).attributes.position), (crease * Math.PI) / 180)
    points.push(...g.attributes.position.array)
    normals.push(...g.attributes.normal.array)
    for (let i = 0; i < g.attributes.position.count; i++) paints.push(paint)
  }
  const unit = Math.max(...points.map(Math.abs)) / 32767
  const flat = new THREE.BufferGeometry()
  flat.setAttribute('position', new THREE.BufferAttribute(new Int16Array(points.map((v) => Math.round(v / unit))), 3))
  flat.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(normals.map((v) => Math.round(v * 127))), 3))
  flat.setAttribute('paint', new THREE.BufferAttribute(new Uint8Array(paints), 1))
  return { name, unit, geometry: mergeVertices(flat, 0) }
}

export function pack(file, solids) {
  const parts = [], blocks = []
  for (const { name, unit, geometry: g } of solids) {
    const n = g.attributes.position.count, wide = n > 65535, block = new DataView(new ArrayBuffer(n * 12))
    const { position, normal, paint } = g.attributes
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        block.setInt16(i * 12 + k * 2, position.array[i * 3 + k], true)
        block.setInt8(i * 12 + 8 + k, normal.array[i * 3 + k])
      }
      block.setUint8(i * 12 + 11, paint.array[i])
    }
    const corners = Buffer.from(new (wide ? Uint32Array : Uint16Array)(g.index.array).buffer)
    blocks.push(Buffer.from(block.buffer), corners, Buffer.alloc((4 - (corners.length % 4)) % 4))
    parts.push({ name, unit, vertices: n, indices: g.index.count, wide })
  }
  let head = JSON.stringify(parts)
  head += ' '.repeat((4 - (Buffer.byteLength(head) % 4)) % 4)
  const length = Buffer.alloc(4)
  length.writeUInt32LE(Buffer.byteLength(head))
  const out = Buffer.concat([length, Buffer.from(head), ...blocks])
  writeFileSync(file, out)
  const triangles = parts.reduce((sum, p) => sum + p.indices / 3, 0)
  console.log(`${file}: ${parts.length} parts, ${triangles} triangles, ${(out.length / 1024).toFixed(0)} KB`)
}
