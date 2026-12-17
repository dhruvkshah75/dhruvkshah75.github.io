// The drive's shadow on the paper. A shadow map this far from the wall gives
// a hard, uniform slab; a softbox gives a soft one that fades at its edges.
// So the drive's silhouette is drawn as seen from the light, blurred, and
// projected back onto the wall behind it. The light it comes from can move
// between sections without relighting the drive itself.
import * as THREE from "three";

const QUAD_VS = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// one direction of a separable gaussian; spread widens the taps each pass
const BLUR_FS = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uStep;
varying vec2 vUv;
void main() {
  float s = texture2D(tMap, vUv).r * 0.227027;
  s += (texture2D(tMap, vUv + uStep).r + texture2D(tMap, vUv - uStep).r) * 0.1945946;
  s += (texture2D(tMap, vUv + uStep * 2.0).r + texture2D(tMap, vUv - uStep * 2.0).r) * 0.1216216;
  s += (texture2D(tMap, vUv + uStep * 3.0).r + texture2D(tMap, vUv - uStep * 3.0).r) * 0.054054;
  s += (texture2D(tMap, vUv + uStep * 4.0).r + texture2D(tMap, vUv - uStep * 4.0).r) * 0.016216;
  gl_FragColor = vec4(s, s, s, 1.0);
}`;

const WALL_VS = /* glsl */ `
uniform mat4 uLightVP;
varying vec3 vLight;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vec4 l = uLightVP * world;
  vLight = l.xyz / l.w;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const WALL_FS = /* glsl */ `
uniform sampler2D tMask;
uniform vec3 uColor;
uniform float uOpacity;
varying vec3 vLight;
void main() {
  vec2 uv = vLight.xy * 0.5 + 0.5;
  // fade out toward the edge of the light's view, so nothing is ever clipped
  vec2 edge = smoothstep(vec2(0.0), vec2(0.06), uv) * smoothstep(vec2(0.0), vec2(0.06), 1.0 - uv);
  float m = texture2D(tMask, uv).r * edge.x * edge.y;
  float a = smoothstep(0.0, 0.85, m) * uOpacity;
  gl_FragColor = vec4(uColor, a);
  #include <colorspace_fragment>
  gl_FragColor.rgb *= gl_FragColor.a;
}`;

export function createSoftShadow(renderer, { color, size = 15, res = 256, wallZ = -12 }) {
  const opts = { depthBuffer: true, stencilBuffer: false };
  const mask = new THREE.WebGLRenderTarget(res, res, opts);
  const a = new THREE.WebGLRenderTarget(res / 2, res / 2, { depthBuffer: false });
  const b = new THREE.WebGLRenderTarget(res / 2, res / 2, { depthBuffer: false });

  const cam = new THREE.OrthographicCamera(-size, size, size, -size, 0.1, 160);
  const silhouette = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const blur = new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: BLUR_FS, uniforms: { tMap: { value: null }, uStep: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur);
  quad.frustumCulled = false;
  const quadScene = new THREE.Scene();
  quadScene.add(quad);
  const quadCam = new THREE.Camera();

  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 300),
    new THREE.ShaderMaterial({
      vertexShader: WALL_VS, fragmentShader: WALL_FS,
      uniforms: { tMask: { value: b.texture }, uColor: { value: new THREE.Color(color) }, uOpacity: { value: 0.3 }, uLightVP: { value: new THREE.Matrix4() } },
      transparent: true, depthWrite: false, premultipliedAlpha: true,
    }),
  );
  wall.position.z = wallZ;
  wall.renderOrder = -1;

  const vp = new THREE.Matrix4();
  const clear = new THREE.Color();
  // spreads per pass, in texels of the half-size target: together a wide, smooth falloff
  const SPREADS = [1.3, 2.2, 3.2];

  return {
    wall, targets: { mask, a, b }, cam,
    set opacity(v) { wall.material.uniforms.uOpacity.value = v; },
    // dir: unit vector toward the light; target: what the light is centred on
    update(scene, target, dir) {
      cam.position.copy(target).addScaledVector(dir, 70);
      cam.lookAt(target);
      cam.updateMatrixWorld();
      vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      wall.material.uniforms.uLightVP.value.copy(vp);

      const prevTarget = renderer.getRenderTarget();
      const prevOverride = scene.overrideMaterial;
      const prevShadow = renderer.shadowMap.autoUpdate;
      const prevClearAlpha = renderer.getClearAlpha();
      renderer.getClearColor(clear);
      wall.visible = false;
      renderer.shadowMap.autoUpdate = false;
      scene.overrideMaterial = silhouette;
      renderer.setClearColor(0x000000, 1);
      renderer.setRenderTarget(mask);
      renderer.clear();
      renderer.render(scene, cam);
      scene.overrideMaterial = prevOverride;
      renderer.shadowMap.autoUpdate = prevShadow;
      wall.visible = true;

      // blur: mask → a (horizontal) → b (vertical), then b → a → b with wider steps
      let src = mask.texture;
      const px = 1 / (res / 2);
      for (const s of SPREADS) {
        blur.uniforms.tMap.value = src;
        blur.uniforms.uStep.value.set(px * s, 0);
        renderer.setRenderTarget(a); renderer.render(quadScene, quadCam);
        blur.uniforms.tMap.value = a.texture;
        blur.uniforms.uStep.value.set(0, px * s);
        renderer.setRenderTarget(b); renderer.render(quadScene, quadCam);
        src = b.texture;
      }
      renderer.setRenderTarget(prevTarget);
      renderer.setClearColor(clear, prevClearAlpha);
    },
  };
}
