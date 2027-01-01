// To the list of projects: the page is a sign made of slats, as at an old railway station. They come apart, each turns
// over, and they close up again. Each of the seven lower ones carries one project.
import { BoxGeometry, Group, Mesh, Scene, ShaderMaterial, Vector4 } from 'three'
import { arch, ease, mix, over, shine, span } from './shine.ts'
import { sheet } from './props.ts'
import type { Change, Kit } from './stage.ts'

const vertex = /* glsl */ `
  uniform vec4 cut;
  varying vec3 vAt, vNormal, vSide;
  varying vec2 vOn;
  void main() {
    vSide = normal;
    vOn = position.xy;
    // Which place of the next page lies on top, or below, whichever of them turns to the front
    vAt = (modelMatrix * vec4(position, 1.)).xyz;
    vNormal = mat3(modelMatrix) * (normal / cut.zww);
    gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
    vOn = vec2(position.x + .5, abs(normal.y) > .5 ? .5 + position.z * sign(normal.y) : .5 - position.y);
  }`

const fragment = /* glsl */ `${shine}
  uniform vec4 cut;
  uniform float apart;
  varying vec3 vAt, vNormal, vSide;
  varying vec2 vOn;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(vec3(0., 0., far) - vAt);
    vec2 on = vOn * cut.zw;
    vec3 c = abs(vSide.x) > .5 ? violet : vSide.z > .5 ? old(cut.xy + on) : abs(vSide.y) > .5 ? next(cut.xy + on) : forest;
    // The long edges are rounded off a little, and catch the light.
    if (abs(vSide.x) < .5) {
      float d = min(on.y, cut.w - on.y), bend = smoothstep(cut.w * .07, 0., d) * apart;
      n = normalize(n + normalize(vec3(0., vAt.y, 0.) * 0. + cross(n, vec3(1., 0., 0.))) * bend * (on.y < cut.w * .5 ? -.8 : .8));
    }
    gl_FragColor = vec4(lit(c, n, v, 1.), 1.);
  }`

export function slats({ w, h, far, shared, parts }: Kit): Change {
  const scene = new Scene(), stack = new Group(), box = new BoxGeometry(1, 1, 1), apart = { value: 0 }
  // The lower slats are cut along the projects, and the rest in pieces of about the same size.
  const rows = parts('.names > li:not(.bar)').filter((r) => r.y + r.h < h + 4), first = rows[0]?.y ?? 0, cuts: [number, number][] = []
  if (rows.length > 3 && first < h * 0.6) {
    const above = Math.max(1, Math.round(first / rows[0].h))
    for (let i = 0; i < above; i++) cuts.push([(i * first) / above, ((i + 1) * first) / above])
    rows.forEach((r, i) => cuts.push([r.y, rows[i + 1]?.y ?? h]))
  } else for (let i = 0; i < 9; i++) cuts.push([(i * h) / 9, ((i + 1) * h) / 9])
  const all = cuts.map(([top, end]) => {
    const tall = end - top
    const mesh = new Mesh(box, new ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: { ...shared, apart, cut: { value: new Vector4(0, top, w, tall) } } }))
    mesh.scale.set(w, tall, tall)
    mesh.frustumCulled = false
    stack.add(mesh)
    return { mesh, tall, y: h / 2 - top - tall / 2 }
  })
  scene.add(sheet(shared, 'c = mist;'), stack)

  return {
    scene,
    set(t) {
      const open = ease(span(t, 0, 0.42)) * (1 - ease(span(t, 0.6, 1)))
      apart.value = Math.min(1, open * 4)
      stack.rotation.set(0.2 * open, -0.62 * open, 0.05 * open)
      stack.position.set(w * 0.02 * open, 0, -far * 0.42 * open)
      all.forEach(({ mesh, tall, y }, i) => {
        const at = span(t, 0.14 + (i / all.length) * 0.34, 0.5 + (i / all.length) * 0.34), way = i % 2 ? 1 : -1
        mesh.position.set(way * w * 0.045 * open, y * mix(1, 1.5, open), -tall / 2 + arch(at) * tall * 0.9)
        mesh.rotation.x = (way * Math.PI * over(at, 0.7)) / 2
      })
    },
    dispose() {
      box.dispose()
      for (const { mesh } of all) mesh.material.dispose()
    },
  }
}
