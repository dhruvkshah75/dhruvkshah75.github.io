// The one canvas that everything is drawn on. It draws three pictures: where the sun does not reach, what the water
// reflects, and what one sees.
import { BufferAttribute, type BufferGeometry, LinearSRGBColorSpace, DepthTexture, DoubleSide, FloatType, GLSL3, type InstancedBufferGeometry, Group, LinearFilter, Matrix4, Mesh, NearestFilter, OrthographicCamera, PerspectiveCamera, RedFormat, Scene, ShaderMaterial, ShapeGeometry, Vector3, WebGLRenderer, WebGLRenderTarget, type Object3D, type Shape } from 'three'
import { faceMaterial, ink, lineMaterial, own, pieces, shadeMaterial, type Own } from './ink.ts'
import { Kit } from './kit.ts'
import { leafMaterial, type Plants } from './plants.ts'

/** A part of the window in CSS pixels, from the top left. */
export interface Clip { x: number; y: number; width: number; height: number }

/** What is drawn when: faces, lines, leaves and water, and things that are only there for their shadow. */
export const FACES = 0, LINES = 1, LEAVES = 2, WATER = 3, SHADOWS = 4

/** A mesh that also knows how it is drawn for its shadow and for its reflection. */
class Inked extends Mesh {
  shade?: ShaderMaterial
  tone?: ShaderMaterial
  override copy(source: this, recursive?: boolean) {
    super.copy(source, recursive)
    this.shade = source.shade
    this.tone = source.tone
    return this
  }
}

/** A drawing that is put together from a few parts, which can move on their own. */
export class Structure extends Group {
  readonly own: Own = own()
  private faces: ShaderMaterial
  private tone = faceMaterial(this.own, 'TONED')
  private lines = lineMaterial(this.own)
  private shade = shadeMaterial(this.own)
  private leaves = leafMaterial(this.own)

  /** `rising` is for things that come out of the ground. It costs a little more to draw them. */
  constructor(rising = false) {
    super()
    this.faces = faceMaterial(this.own, rising ? 'RISING' : '')
  }

  /** Adds what the kit has collected, to this or to a part of it. */
  part(kit: Kit, into: Object3D = this) {
    const g = kit.faces(), group = new Group()
    if (kit.triangles) {
      const faces = new Inked(g, this.faces)
      faces.shade = this.shade
      faces.tone = this.tone
      faces.layers.set(FACES)
      group.add(faces)
    }
    if (kit.lines) {
      const lines = new Mesh(kit.edges(g.boundingSphere), this.lines)
      lines.layers.set(LINES)
      lines.renderOrder = 2
      group.add(lines)
    }
    into.add(group)
    return group
  }

  /** Draws it in another colour. */
  tint(colour: Vector3) {
    this.own.uInk.value = colour
  }

  /** What is made anew for every picture, because it bends or folds. There is room for so many faces and lines. */
  live(into: Object3D = this, room = 400) {
    const group = new Group(), faces = new Inked(Kit.room(room), this.faces), lines = new Mesh(Kit.roomForLines(room), this.lines)
    faces.shade = this.shade
    faces.tone = this.tone
    faces.layers.set(FACES)
    lines.layers.set(LINES)
    lines.renderOrder = 2
    faces.frustumCulled = lines.frustumCulled = false
    group.add(faces, lines)
    into.add(group)
    return { group, draw: (kit: Kit) => kit.fill(faces.geometry, lines.geometry as InstancedBufferGeometry) }
  }

  /** Gives back the memory that it takes. */
  free() {
    this.traverse((o) => { if (o instanceof Mesh) (o.geometry as BufferGeometry).dispose() })
    for (const m of [this.faces, this.lines, this.shade, this.tone, this.leaves]) m.dispose()
  }

  /** Without its walls it is a drawing that one can look through. */
  solid(on: boolean) {
    this.traverse((o) => { if (o instanceof Inked) o.visible = on })
  }

  /** It is drawn as before, but throws no shadow. */
  shadowless() {
    this.traverse((o) => { if (o instanceof Inked) o.layers.set(LEAVES) })
  }

  /** It throws its shadow as before, but is not seen itself. */
  unseen(on: boolean) {
    this.traverse((o) => { if (o instanceof Inked) o.layers.set(on ? SHADOWS : FACES) })
  }

  /** Adds the same thing once more, drawn the way this one is. It takes no more memory. */
  share(group: Group, into: Object3D = this) {
    const copy = group.clone()
    for (const mesh of copy.children as Mesh[]) {
      if (mesh instanceof Inked) Object.assign(mesh, { material: this.faces, shade: this.shade, tone: this.tone })
      else mesh.material = this.lines
    }
    into.add(copy)
    return copy
  }

  plants(plants: Plants, into: Object3D = this) {
    const leaves = new Mesh(plants.geometry(), this.leaves)
    leaves.layers.set(LEAVES)
    into.add(leaves)
    if (plants.crowns.length) {
      const kit = new Kit()
      for (const [x, y, z, r] of plants.crowns) kit.at(x, y, z, () => void kit.lathe([[0.02, -r * 0.8], [r * 0.8, -r * 0.5], [r, 0], [r * 0.7, r * 0.55], [0.02, r * 0.8]], 7))
      const shadow = new Inked(kit.faces(), this.faces)
      shadow.shade = this.shade
      shadow.tone = this.tone
      shadow.layers.set(SHADOWS)
      into.add(shadow)
    }
    return leaves
  }
}

const waterVertex = /* glsl */ `
out vec3 vWorld;
out float vAway;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.);
  vWorld = w.xyz;
  vec4 v = viewMatrix * w;
  vAway = -v.z;
  gl_Position = projectionMatrix * v;
}
`
const waterFragment = /* glsl */ `
precision highp float;
in vec3 vWorld;
in float vAway;
out vec4 color;
uniform vec3 uInk, uPaper;
uniform vec2 uRes, uHaze, uAcross;
uniform float uTime, uFill;
uniform sampler2D uMirror;
${pieces.FRAME}${pieces.HATCH}${pieces.STROKES}
void main() {
  vec2 at = (gl_FragCoord.xy - uOrigin) / uRes;
  float m = framed(at, vWorld) * uFill;
  if (m <= 0.) { color = vec4(uPaper, 1.); return; }
  // Strokes lie across the view, however one looks at it.
  float away = dot(vWorld.xz, vec2(-uAcross.y, uAcross.x)), side = dot(vWorld.xz, uAcross), w = fwidth(away);
  float n1 = texture(uNoise, vec2(side * .021, away * .07) + vec2(uTime * .004, 0.)).r;
  float n2 = texture(uNoise, vec2(side * .06 - uTime * .012, away * .29)).g;
  float n3 = texture(uNoise, vec2(side * .017 + uTime * .006, away * .83)).g;
  float r = texture(uMirror, at + vec2((n2 - .5) * .012, (n3 - .5) * .006)).r;
  float haze = smoothstep(uHaze.x, uHaze.y, vAway);
  // Long soft patches where the wind touches it, and what it reflects, broken by bright streaks.
  float calm = smoothstep(.52, .8, n1) * .2 + .035;
  float streak = smoothstep(.3, .46, n3 + (n2 - .5) * .35);
  float dark = calm * smoothstep(.34, .6, n2) + r * .86 * mix(.28, 1., streak);
  dark = mix(dark, dark * .5, haze);
  float i = hatch(away + (n1 - .5) * w * 9., w, clamp(dark, 0., .97) * m);
  color = vec4(mix(uPaper, uInk, i), 1.);
}
`

export const waterMaterial = (fill = { value: 1 }, colour: { value: Vector3 } = ink.uInk) =>
  new ShaderMaterial({
    glslVersion: GLSL3, vertexShader: waterVertex, fragmentShader: waterFragment, side: DoubleSide,
    uniforms: { ...pieces.shared(['uInk', 'uPaper', 'uRes', 'uOrigin', 'uDots', 'uPitch', 'uHaze', 'uFrame', 'uSoft', 'uPlace', 'uNoise', 'uMirror', 'uTime']), uAcross: across, uFill: fill, uInk: colour },
  })
const across = { value: new Vector3(1, 0, 0) as unknown as { x: number; y: number } }

/** A sheet of water with the outline of `shape`, which is drawn in x and z. */
export function water(shape: Shape, fill?: { value: number }, colour?: { value: Vector3 }) {
  const g = new ShapeGeometry(shape, 1), p = g.getAttribute('position') as BufferAttribute
  for (let k = 0; k < p.count; k++) p.setXYZ(k, p.getX(k), 0, p.getY(k))
  const mesh = new Mesh(g, waterMaterial(fill, colour))
  mesh.layers.set(WATER)
  return mesh
}

export class Stage {
  readonly renderer: WebGLRenderer
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(24, 1, 1, 900)
  /** The sun sees a square around `sunAt` that reaches so far to each side. */
  readonly sunAt = new Vector3()
  sunReach = 40
  /** From where to where the sun sees, counted from a place 200 away from `sunAt`. The closer, the finer a shadow can be. */
  sunSpan: readonly [number, number] = [20, 420]
  /** What is upright for the sun. */
  readonly sunUp = new Vector3(0, 1, 0)
  /** Set this when something has moved that throws a shadow. */
  stale = true
  private sun = new OrthographicCamera(-1, 1, 1, -1, 1, 500)
  /** One for the city and one for everything else, so that the city keeps its shadows while something in front of it moves. */
  private shades: { target: WebGLRenderTarget; at: Matrix4 }[]
  private shade = 0
  private mirror = new WebGLRenderTarget(4, 4, { format: RedFormat, minFilter: LinearFilter, magFilter: LinearFilter })
  private width = 1
  private height = 1
  /** How fine the reflection is. 0 leaves it out. */
  mirrored = 0.5

  constructor(canvas: HTMLCanvasElement, { shade = 2048, smooth = true }: { shade?: number; smooth?: boolean } = {}) {
    this.renderer = new WebGLRenderer({ canvas, antialias: smooth, alpha: false, stencil: false, powerPreference: 'high-performance' })
    this.renderer.autoClear = false
    // The shaders give the colours as they are to be seen.
    this.renderer.outputColorSpace = LinearSRGBColorSpace
    this.renderer.info.autoReset = false
    this.shades = [0, 1].map(() => {
      const depth = new DepthTexture(shade, shade, FloatType)
      depth.minFilter = depth.magFilter = NearestFilter
      return { target: new WebGLRenderTarget(shade, shade, { depthTexture: depth }), at: new Matrix4() }
    })
    ink.uShadeSize.value = shade
    this.shadows(0)
    ink.uMirror.value = this.mirror.texture
    this.sun.layers.set(FACES)
    this.sun.layers.enable(SHADOWS)
  }

  size(width: number, height: number, dots: number) {
    this.width = width
    this.height = height
    this.renderer.setPixelRatio(dots)
    this.renderer.setSize(width, height, false)
    const w = this.renderer.domElement.width, h = this.renderer.domElement.height
    ink.uRes.value.set(w, h)
    ink.uDots.value = dots
    this.mirror.setSize(Math.max(4, Math.round(w * this.mirrored)), Math.max(4, Math.round(h * this.mirrored)))
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }
  get view() { return { width: this.width, height: this.height } }

  /** Chooses whose shadows are meant from now on: 0 or 1. */
  shadows(which: number) {
    this.shade = which
    ink.uShade.value = this.shades[which].target.depthTexture
    ink.uShadeAt.value.copy(this.shades[which].at)
  }

  private drawShade() {
    const { sun, sunAt, sunReach: r } = this, way = ink.uSun.value
    sun.left = sun.bottom = -r
    sun.right = sun.top = r
    sun.position.copy(sunAt).addScaledVector(way, 200)
    sun.up.copy(this.sunUp)
    sun.lookAt(sunAt)
    sun.near = this.sunSpan[0]
    sun.far = this.sunSpan[1]
    sun.updateProjectionMatrix()
    sun.updateMatrixWorld()
    const { target, at } = this.shades[this.shade]
    ink.uShadeAt.value.copy(at.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse))
    this.renderer.setRenderTarget(target)
    this.renderer.clear()
    this.dressed('shade', () => this.renderer.render(this.scene, sun))
    this.stale = false
  }

  /** Draws the faces in another way: only for their shadow, or only how dark they are. */
  private dressed<T>(name: 'shade' | 'tone', draw: () => T, all = false) {
    const back: [Inked, Inked['material']][] = []
    this.scene[all ? 'traverse' : 'traverseVisible']((o) => {
      if (!(o instanceof Inked) || !o[name]) return
      back.push([o, o.material])
      o.material = o[name]
    })
    const made = draw()
    for (const [mesh, material] of back) mesh.material = material
    return made
  }

  /** Has the graphics card prepare everything that is in the scene, while the page still answers. */
  async prepare() {
    const { renderer, scene, camera } = this, ready = () => renderer.compileAsync(scene, camera)
    await ready()
    for (const [name, target] of [['shade', this.shades[0].target], ['tone', this.mirror]] as const) {
      renderer.setRenderTarget(target)
      const done = this.dressed(name, ready, true)
      renderer.setRenderTarget(null)
      await done
    }
  }

  /** Wipes the whole canvas. */
  clear() {
    const { renderer } = this, p = ink.uPaper.value, gl = renderer.getContext()
    renderer.setRenderTarget(null)
    renderer.setScissorTest(false)
    renderer.setClearColor(0xffffff, 1)
    gl.clearColor(p.x, p.y, p.z, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
  }

  /**
   * Draws one picture. With `clip` only inside of that part of the window, and with `over` on top of what is there already.
   * `bare` leaves out everything but what the faces hide. `wet` is whether there is water.
   */
  draw({ wet = true, clip, over = false, bare = false }: { wet?: boolean; clip?: Clip; over?: boolean; bare?: boolean } = {}) {
    const { renderer, scene, camera } = this
    camera.updateMatrixWorld()
    if (this.stale) this.drawShade()
    const e = camera.matrixWorld.elements, l = Math.hypot(e[0], e[2]) || 1
    across.value.x = e[0] / l
    across.value.y = e[2] / l
    if (!over) this.clear()
    if (wet && this.mirrored) {
      ink.uTone.value = 1
      camera.layers.set(FACES)
      camera.layers.enable(LEAVES)
      renderer.setRenderTarget(this.mirror)
      renderer.setClearColor(0x000000, 1)
      renderer.clear()
      this.dressed('tone', () => renderer.render(scene, camera))
      ink.uTone.value = 0
      renderer.setRenderTarget(null)
    }
    camera.layers.set(FACES)
    camera.layers.enable(LINES)
    camera.layers.enable(LEAVES)
    if (wet) camera.layers.enable(WATER)
    renderer.setRenderTarget(null)
    if (clip) {
      renderer.setScissor(clip.x, this.height - clip.y - clip.height, clip.width, clip.height)
      renderer.setScissorTest(true)
    }
    if (over) renderer.clearDepth()
    const gl = renderer.getContext()
    if (bare) {
      camera.layers.set(FACES)
      camera.layers.enable(LEAVES)
      renderer.state.buffers.color.setLocked(false)
      gl.colorMask(false, false, false, false)
      renderer.state.buffers.color.setMask(false)
      renderer.state.buffers.color.setLocked(true)
    }
    renderer.render(scene, camera)
    if (bare) {
      renderer.state.buffers.color.setLocked(false)
      renderer.state.buffers.color.setMask(true)
    }
    if (clip) renderer.setScissorTest(false)
  }
}
