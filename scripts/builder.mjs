// Makes src/builder/scene.bin: the robot arm and the letters of the name.
//
//   node scripts/builder.mjs FOLDER_WITH_STL FONT.woff2 [FOLDER_WITH_TOOLS]
//
// The arm was modelled in Claude 3D Builds and exported as one STL per moving part and colour, each with its
// joint at the origin (millimetres, Z up, front toward -Y). fontkit reads the letters from the typeface
// and meshoptimizer leaves out triangles that nobody would miss; both are only needed here, not by the site.
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import * as THREE from 'three'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { pack, solid } from './pack.mjs'

const [folder, fontFile, tools = '.'] = process.argv.slice(2)
const need = createRequire(resolve(tools, 'x.js'))
const fontkit = need('fontkit'), { MeshoptSimplifier } = need('meshoptimizer')
await MeshoptSimplifier.ready

/** The order is that of PAINTS in src/builder/hero.ts. */
const PAINTS = ['lime', 'burgundy', 'rose', 'lens', 'glint', 'letter', 'edge']
/** 100 mm of the model is one unit of the scene. */
const MM = 0.01
/** Letters are this tall and this thick, in units. The thickness is what the closed hand fits. */
const TALL = 3, THICK = 0.742

/** Fewer triangles, with no point further than `error` units from where it was. */
function thin(g, error) {
  const welded = mergeVertices(new THREE.BufferGeometry().setAttribute('position', g.attributes.position), 1e-4)
  const corners = Uint32Array.from(welded.index.array)
  const [kept] = MeshoptSimplifier.simplify(corners, welded.attributes.position.array, 3, 0, error, ['ErrorAbsolute'])
  return welded.setIndex(new THREE.BufferAttribute(kept, 1))
}

const parts = new Map()
for (const file of readdirSync(folder).filter((f) => f.endsWith('.stl'))) {
  const [part, colour] = file.split('.')
  const bytes = readFileSync(`${folder}/${file}`)
  const g = new STLLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length))
  // From Z up and front toward -Y to Y up and front toward +Z
  g.rotateX(-Math.PI / 2).scale(MM, MM, MM)
  // The two glints on the eye are a part of their own, so the eye can look around.
  const name = colour === 'glint' ? 'glint' : part
  if (!parts.has(name)) parts.set(name, [])
  g.computeBoundingSphere()
  // Small round things, like the glints on the eye, are allowed less
  parts.get(name).push([thin(g, Math.min(0.006, g.boundingSphere.radius * 0.01)), PAINTS.indexOf(colour)])
}
const solids = [...parts].map(([name, pieces]) => solid(name, pieces))

const font = fontkit.openSync(fontFile)
const letters = {}
const em = TALL / (font.glyphForCodePoint(72).bbox.maxY / font.unitsPerEm)
for (const char of 'DHRUVSA') {
  const glyph = font.glyphForCodePoint(char.charCodeAt(0)), box = glyph.bbox, k = em / font.unitsPerEm
  const middle = ((box.minX + box.maxX) / 2) * k
  const path = new THREE.ShapePath()
  for (const { command, args } of glyph.path.commands) {
    const at = args.map((v, i) => v * k - (i % 2 ? 0 : middle))
    if (command !== 'closePath') path[command](...at)
  }
  // Holes run the other way round from outlines in this font.
  const turns = path.subPaths.map((s) => THREE.ShapeUtils.area(s.getPoints()))
  const outer = Math.sign(turns.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a)))
  const shape = new THREE.Shape(path.subPaths.find((_, i) => Math.sign(turns[i]) === outer).getPoints(9))
  shape.holes = path.subPaths.filter((_, i) => Math.sign(turns[i]) !== outer).map((s) => new THREE.Path(s.getPoints(9)))
  const bevel = 0.045
  const g = new THREE.ExtrudeGeometry(shape, { depth: THICK - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 9 })
  g.translate(0, 0, -(THICK - bevel * 2) / 2)
  // Front and back get one paint, the sides another.
  const flat = g.index ? g.toNonIndexed() : g, p = flat.attributes.position, face = [], side = []
  for (let i = 0; i < p.count; i += 3) {
    const flatFront = Math.abs(p.getZ(i) - p.getZ(i + 1)) + Math.abs(p.getZ(i) - p.getZ(i + 2)) < 1e-5 && Math.abs(p.getZ(i)) > THICK / 2 - 1e-3
    for (let k = i; k < i + 3; k++) (flatFront ? face : side).push(p.getX(k), p.getY(k), p.getZ(k))
  }
  const from = (list) => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(list, 3))
  solids.push(solid(char, [[from(face), PAINTS.indexOf('letter')], [from(side), PAINTS.indexOf('edge')]], 28))
  letters[char] = { width: +((box.maxX - box.minX) * k).toFixed(3), left: +(box.minX * k).toFixed(3), advance: +(glyph.advanceWidth * k).toFixed(3) }
}
pack('src/builder/scene.bin', solids)
console.log('LETTERS =', JSON.stringify(letters))
