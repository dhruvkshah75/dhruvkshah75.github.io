// What several changes need on the stage.
import { BufferGeometry, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, type IUniform } from 'three'
import { shine } from './shine.ts'
import type { Shared } from './stage.ts'

/** A sheet over the whole screen. `body` says in GLSL what it shows: \`at\` is the place in pixels, and \`c\` the colour to fill in. */
export function sheet(shared: Shared, body: string, { uniforms = {}, behind = true }: { uniforms?: Record<string, IUniform>; behind?: boolean } = {}) {
  const [main, before = ''] = body.split('//---').reverse()
  const mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    vertexShader: /* glsl */ `varying vec2 at; uniform vec2 size; void main() { at = (vec2(position.x, -position.y) * .5 + .5) * size; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `${shine} varying vec2 at;\n${before}\nvoid main() { vec3 c = mist; float cover = 1.;\n${main}\n gl_FragColor = vec4(c * cover + (hash(at) - .5) / 170. * cover, cover); }`,
    uniforms: { ...shared, ...uniforms }, depthTest: !behind, depthWrite: false, premultipliedAlpha: true, transparent: !behind,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = behind ? -10 : 10
  return mesh
}

/** Many pieces of one shape, drawn at once. Each has its own numbers, which the shader turns into a place. */
export function pieces(shape: BufferGeometry, count: number, numbers: Record<string, [size: number, values: number[]]>) {
  const g = new InstancedBufferGeometry()
  g.index = shape.index
  for (const name of ['position', 'normal', 'uv']) if (shape.attributes[name]) g.setAttribute(name, shape.attributes[name])
  for (const [name, [size, values]] of Object.entries(numbers)) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(values), size))
  g.instanceCount = count
  return g
}

/**
 * A flat card whose corners the shader can round. `position` names the corner (and the front or the back), `uv` is the
 * direction in which its rounding goes, so a point lies at position.xy * (half the size - radius) + uv * radius.
 */
export function card(steps = 5) {
  const position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [], ring: [number, number, number, number][] = []
  for (const [x, y, from] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= steps; i++) {
    const a = ((from + i / steps) * Math.PI) / 2
    ring.push([x, y, Math.cos(a), Math.sin(a)])
  }
  for (const z of [0.5, -0.5]) {
    const middle = position.length / 3
    position.push(0, 0, z)
    normal.push(0, 0, z * 2)
    uv.push(0, 0)
    ring.forEach(([x, y, u, v], i) => {
      position.push(x, y, z)
      normal.push(0, 0, z * 2)
      uv.push(u, v)
      const a = middle + 1 + i, b = middle + 1 + ((i + 1) % ring.length)
      index.push(middle, ...(z > 0 ? [a, b] : [b, a]))
    })
  }
  ring.forEach(([x, y, u, v], i) => {
    const at = position.length / 3, [x2, y2, u2, v2] = ring[(i + 1) % ring.length]
    position.push(x, y, 0.5, x, y, -0.5, x2, y2, 0.5, x2, y2, -0.5)
    normal.push(u, v, 0, u, v, 0, u2, v2, 0, u2, v2, 0)
    uv.push(u, v, u, v, u2, v2, u2, v2)
    index.push(at, at + 1, at + 2, at + 2, at + 1, at + 3)
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  return g
}

/** For the vertex shaders: turning things. */
export const turning = /* glsl */ `
  mat3 about(vec3 axis, float a) {
    float s = sin(a), c = cos(a), o = 1. - c;
    vec3 k = normalize(axis);
    return mat3(c + k.x * k.x * o, k.y * k.x * o + k.z * s, k.z * k.x * o - k.y * s, k.x * k.y * o - k.z * s, c + k.y * k.y * o, k.z * k.y * o + k.x * s, k.x * k.z * o + k.y * s, k.y * k.z * o - k.x * s, c + k.z * k.z * o);
  }
  float between(float t, float from, float to) { return clamp((t - from) / (to - from), 0., 1.); }
  float ease(float t) { return t * t * t * (t * (t * 6. - 15.) + 10.); }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
`
