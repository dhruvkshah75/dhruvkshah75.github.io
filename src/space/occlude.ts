import * as THREE from 'three'

const DEPTH = 1024
const WIDTH = 1024

// Shared by all models, so that they are built only once
const plain = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
const look = new THREE.ShaderMaterial({
  uniforms: { tDepth: { value: null as THREE.Texture | null }, uLook: { value: new THREE.Matrix4() }, uFrom: { value: new THREE.Vector3() }, uStart: { value: 0 }, uHeight: { value: 1 } },
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true, depthTest: false, depthWrite: false,
  vertexShader: /* glsl */ `
    uniform sampler2D tDepth;
    uniform mat4 uLook;
    uniform vec3 uFrom;
    uniform float uStart, uHeight;
    varying vec2 vSeen;
    void main() {
      vec3 n = normalize(mat3(modelMatrix) * normal);
      vec3 at = (uLook * vec4((modelMatrix * vec4(position, 1.)).xyz + n * .035 + uFrom * .02, 1.)).xyz * .5 + .5;
      float facing = max(dot(n, uFrom), 0.);
      vSeen = vec2(facing * step(at.z, texture2D(tDepth, at.xy).r), facing);
      float id = float(gl_VertexID) + uStart;
      gl_Position = vec4((vec2(mod(id, ${WIDTH}.), floor(id / ${WIDTH}.)) + .5) / vec2(${WIDTH}., uHeight) * 2. - 1., 0., 1.);
      gl_PointSize = 1.;
    }`,
  fragmentShader: `varying vec2 vSeen; void main() { gl_FragColor = vec4(vSeen, 0., 1.); }`,
})

/**
 * Works out how much open space each corner of a model can see and stains it darker the less that is, so
 * parts sit in their own soft shade. The model is drawn once from each of many directions and every
 * corner is checked against the result; it is done once, on the graphics card, and costs nothing later.
 */
export function occlude(renderer: THREE.WebGLRenderer, model: THREE.Object3D, strength = 0.8, directions = 56) {
  model.updateMatrixWorld(true)
  const meshes: THREE.Mesh[] = []
  model.traverse((o) => o instanceof THREE.Mesh && o.castShadow && o.geometry.attributes.color && meshes.push(o))
  const total = meshes.reduce((n, m) => n + m.geometry.attributes.position.count, 0)
  const height = Math.ceil(total / WIDTH)
  const seen = new THREE.WebGLRenderTarget(WIDTH, height, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
  const view = new THREE.WebGLRenderTarget(DEPTH, DEPTH, { depthTexture: new THREE.DepthTexture(DEPTH, DEPTH, THREE.UnsignedIntType) })
  const ball = new THREE.Box3().setFromObject(model).getBoundingSphere(new THREE.Sphere())
  const camera = new THREE.OrthographicCamera(-ball.radius, ball.radius, ball.radius, -ball.radius, 0, ball.radius * 2)

  const solids = new THREE.Scene(), corners = new THREE.Scene()
  const { uniforms } = look
  uniforms.tDepth.value = view.depthTexture
  uniforms.uHeight.value = height
  let start = 0
  for (const m of meshes) {
    const solid = new THREE.Mesh(m.geometry, plain)
    // The same corners without the faces, so that each is counted once
    const bare = new THREE.BufferGeometry()
    for (const name of ['position', 'normal']) bare.setAttribute(name, m.geometry.attributes[name])
    const points = new THREE.Points(bare, look), first = start
    points.onBeforeRender = () => {
      look.uniforms.uStart.value = first
      look.uniformsNeedUpdate = true
    }
    for (const o of [solid, points]) {
      o.matrixAutoUpdate = false
      o.matrix.copy(m.matrixWorld)
      o.frustumCulled = false
    }
    solids.add(solid)
    corners.add(points)
    start += m.geometry.attributes.position.count
  }

  renderer.setRenderTarget(seen)
  renderer.clear()
  const auto = renderer.autoClear
  for (let i = 0; i < directions; i++) {
    // Directions spread evenly over a sphere
    const y = 1 - (2 * (i + 0.5)) / directions, a = i * 2.39996, r = Math.sqrt(1 - y * y)
    uniforms.uFrom.value.set(Math.cos(a) * r, y, Math.sin(a) * r)
    camera.position.copy(ball.center).addScaledVector(uniforms.uFrom.value, ball.radius)
    camera.up.set(0, Math.abs(y) > 0.9 ? 0 : 1, Math.abs(y) > 0.9 ? 1 : 0)
    camera.lookAt(ball.center)
    camera.updateMatrixWorld()
    uniforms.uLook.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    renderer.setRenderTarget(view)
    renderer.autoClear = true
    renderer.render(solids, camera)
    renderer.setRenderTarget(seen)
    renderer.autoClear = false
    renderer.render(corners, camera)
  }
  renderer.autoClear = auto
  const out = new Uint16Array(WIDTH * height * 4)
  renderer.readRenderTargetPixels(seen, 0, 0, WIDTH, height, out)
  renderer.setRenderTarget(null)

  let k = 0
  for (const m of meshes) {
    const color = m.geometry.attributes.color as THREE.BufferAttribute
    for (let i = 0; i < color.count; i++, k += 4) {
      const open = THREE.DataUtils.fromHalfFloat(out[k]) / Math.max(THREE.DataUtils.fromHalfFloat(out[k + 1]), 1e-3)
      const shade = 1 - strength * (1 - open) ** 1.3
      color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade)
    }
    color.needsUpdate = true
  }
  seen.dispose()
  view.depthTexture!.dispose()
  view.dispose()
}
