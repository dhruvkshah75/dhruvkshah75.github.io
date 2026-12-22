import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { createGlow, squeeze } from './glow.ts'

// Draws the scene in one of two ways, or both at once: lit, as a camera would see it, or drafted, as an
// architect would. Both come from the same models and the same camera, so one can turn into the other
// without anything moving. `plan` says how far the sheet of paper has been pulled across.

/** How a material looks on paper: `material.userData.plan`. Without one it keeps its own colour and picture. */
export interface OnPaper {
  color?: THREE.ColorRepresentation
  /** Keep its own colour, thinned like watercolour: 0 is full strength, 1 is bare paper. */
  wash?: number
  /** Draw the light parts of its picture as fine lines. */
  lines?: boolean
  /** How strongly the seams, rivets and ribs of its surface are inked, 0 to 1. */
  relief?: number
  /** Too thin for an outline: draw the part itself as one stroke. */
  stroke?: boolean
  /** Use only the shape of its picture, in this colour: for light text that has to turn to ink. */
  shape?: boolean
}

const toSRGB = /* glsl */ `vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }`

/** Stands in for a scene material while the sheet is drawn: flat colour in one buffer, shape in the other. */
function onPaper(o: THREE.Object3D, src: THREE.Material & { color?: THREE.Color; map?: THREE.Texture | null; normalMap?: THREE.Texture | null; size?: number }) {
  const given = src.userData.plan as OnPaper | undefined
  const color = given?.color ? new THREE.Color(given.color) : (src.color ?? new THREE.Color(1, 1, 1))
  const map = !given?.color || given.lines || given.shape ? src.map : null
  const relief = given?.relief && src.normalMap
  const solid = !src.transparent && !given?.stroke && !(o instanceof THREE.Points) && !(o instanceof THREE.Line)
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexColors: src.vertexColors,
    side: src.side,
    depthWrite: src.depthWrite,
    polygonOffset: src.polygonOffset,
    polygonOffsetFactor: src.polygonOffsetFactor,
    transparent: !solid,
    ...(solid ? { blending: THREE.NoBlending } : { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }),
    defines: { ...(map && { [given?.lines ? 'LINES' : given?.shape ? 'SHAPE' : 'MAP']: '' }), ...(solid && { SOLID: '' }), ...(relief && { RELIEF: '' }), ...(o instanceof THREE.Points && { DOTS: '' }) },
    uniforms: { uColor: { value: color }, uMap: { value: map ?? null }, uRelief: { value: relief || null }, uInk: { value: given?.relief ?? 0 }, uWash: { value: given?.wash ?? 0 }, uStain: { value: given?.color ? 1 : 0 }, uAlpha: { value: 1 }, uSize: { value: src.size ?? 1 }, uFocus: { value: 1 }, uScale: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float uSize, uScale;
      out vec3 vN, vTone;
      out vec2 vAt;
      #include <batching_pars_vertex>
      void main() {
        mat4 own = mat4(1.);
        #ifdef USE_INSTANCING
          own = instanceMatrix;
        #endif
        #ifdef USE_BATCHING
          own = getBatchingMatrix(getIndirectIndex(gl_DrawID));
        #endif
        vec4 p = own * vec4(position, 1.);
        vec3 n = mat3(own) * normal;
        vTone = vec3(1.);
        #ifdef USE_BATCHING_COLOR
          vTone *= getBatchingColor(getIndirectIndex(gl_DrawID)).rgb;
        #endif
        #ifdef USE_COLOR
          vTone *= color;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vTone *= instanceColor;
        #endif
        vN = normalMatrix * n;
        vAt = uv;
        vec4 mv = modelViewMatrix * p;
        gl_Position = projectionMatrix * mv;
        // What has been put away is only made very small. Its outline would still leave a dot, so it is left out.
        mat4 whole = modelMatrix * own;
        if (max(length(whole[0].xyz), max(length(whole[1].xyz), length(whole[2].xyz))) < .02) gl_Position = vec4(0., 0., 2., 1.);
        #ifdef DOTS
          gl_PointSize = uSize * uScale / -mv.z;
        #endif
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform sampler2D uMap, uRelief;
      uniform float uAlpha, uFocus, uInk, uWash, uStain;
      in vec3 vN, vTone;
      in vec2 vAt;
      layout(location = 0) out vec4 oFlat;
      layout(location = 1) out vec4 oForm;
      ${toSRGB}
      void main() {
        // The stain on a part only shows as a hint of tone, unless its colour means something.
        vec4 c = vec4(uColor * mix(vTone, .80 + .20 * vTone / max(max(vTone.r, vTone.g), max(vTone.b, .35)), uStain), uAlpha);
        #ifdef MAP
          c *= texture(uMap, vAt);
        #endif
        #ifdef DOTS
          if (length(gl_PointCoord - .5) > .5) discard;
          c.a = clamp(dot(vTone, vec3(1.)), 0., 1.);
        #endif
        #ifdef SHAPE
          c.a *= texture(uMap, vAt).a;
        #endif
        c.rgb = mix(toSRGB(clamp(c.rgb, 0., 1.)), vec3(1.), uWash);
        #ifdef LINES
          c.rgb = mix(c.rgb, vec3(.075, .175, .42), smoothstep(.10, .38, dot(texture(uMap, vAt).rgb, vec3(.333))) * .42);
        #endif
        #ifdef RELIEF
          // Wherever the surface is not level there is a seam, a rivet or a rib: ink it.
          float cut = length(texture(uRelief, vAt, -.7).xy * 2. - 1.);
          c.rgb = mix(c.rgb, vec3(.12, .24, .52), smoothstep(.12, .50, cut) * uInk);
        #endif
        #ifdef SOLID
          vec3 n = normalize(gl_FrontFacing ? vN : -vN);
          oFlat = vec4(c.rgb, 1.);
          // One over the distance runs straight across any flat face, so only real steps in depth show up as lines.
          oForm = vec4(n, gl_FragCoord.w * uFocus);
        #else
          oFlat = vec4(c.rgb * c.a, c.a);
          oForm = vec4(0.);
        #endif
      }`,
  })
}

/** Something to show as it really is in the middle of the drawing. `only` hides whatever shares its meshes. */
export interface Real {
  parts: THREE.Object3D[]
  only(on: boolean): void
}

/** What goes on moving in a drawing that stands still otherwise. `only` hides whatever shares its meshes. */
export interface Act {
  root: THREE.Object3D
  parts: THREE.Object3D[]
  /** Shows it alone, or all the rest without it. */
  only(on: boolean): void
  /** Where it stays, as shares of the window: left, right, top and bottom. */
  room: number[]
}

export function createDraft(renderer: THREE.WebGLRenderer) {
  const lit = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
  const sheet = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, count: 2 })
  sheet.textures[0].type = THREE.UnsignedByteType
  // While only a machine moves, everything else is drawn once and kept: the sheet without the machine, and the finished page.
  const base = sheet.clone(), page = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
  /** The machine that was left out of what is kept. */
  let kept: THREE.Object3D | null = null, wasReal = false
  /** Marks the one thing that is shown as it really is in the middle of the drawing. */
  const mask = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const glow = createGlow(renderer)
  // Once the picture rests, every frame is drawn a fraction of a dot to one side and added to the ones before. After a few of
  // them the picture is far finer than any smoothing could make it.
  const sum = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })
  const adding = { tFrom: { value: lit.texture }, uShare: { value: 1 } }
  const adder = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: adding, depthTest: false, depthWrite: false, transparent: true,
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: `uniform sampler2D tFrom; uniform float uShare; varying vec2 vUv;\n${squeeze}\nvoid main() { gl_FragColor = vec4(squeeze(min(texture2D(tFrom, vUv).rgb, 400.)), uShare); }`,
    }),
  )
  function add(from: THREE.WebGLRenderTarget, share: number) {
    adding.tFrom.value = from.texture
    adding.uShare.value = share
    const auto = renderer.autoClear
    renderer.autoClear = false
    renderer.setRenderTarget(sum)
    adder.render(renderer)
    renderer.autoClear = auto
  }
  /** After a change of size there is nothing on the screen. */
  let blank = true, added = 0

  const uniforms = {
    tLit: { value: lit.texture },
    tFlat: { value: sheet.textures[0] },
    tForm: { value: sheet.textures[1] },
    tMask: { value: mask.texture },
    tGlow: { value: glow.texture },
    uGlow: { value: 0 },
    uSqueezed: { value: 0 },
    uReal: { value: 0 },
    toneMappingExposure: { value: 1 },
    uPlan: { value: 0 },
    uFade: { value: 1 },
    uHaste: { value: 0 },
    uSize: { value: new THREE.Vector2(1, 1) },
    uPx: { value: 1 },
    uPaper: { value: new THREE.Vector2() },
    uLight: { value: new THREE.Vector3(-0.45, 0.8, 0.4).normalize() },
  }
  const quad = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: /* glsl */ `
        #include <tonemapping_pars_fragment>
        ${toSRGB}
        ${squeeze}
        uniform sampler2D tLit, tFlat, tForm, tMask, tGlow;
        uniform float uPlan, uPx, uFade, uReal, uGlow, uSqueezed, uHaste;
        uniform vec2 uSize, uPaper;
        uniform vec3 uLight;
        varying vec2 vUv;
        const vec3 INK = vec3(.09, .20, .46), HEAVY = vec3(.05, .115, .30);
        float speck(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        /** Tinted paper: cool at the top, warm toward the light, never plain white. */
        vec3 paperAt(vec2 uv) {
          vec3 c = mix(vec3(.905, .910, .890), vec3(.800, .870, .945), smoothstep(.05, 1., uv.y));
          return mix(c, vec3(.975, .925, .860), .62 * exp(-dot((uv - vec2(.80, .42)) * vec2(1.25, 1.7), (uv - vec2(.80, .42)) * vec2(1.25, 1.7)) * 3.2));
        }

        vec3 near(vec2 px) { vec3 c = texture2D(tLit, vUv + px / uSize).rgb; return uSqueezed > .5 ? c : squeeze(min(c, 400.)); }
        /** A picture on the move has one sample for every dot. The steps in it are smoothed along the edge they belong to, and only there. */
        vec3 smoothed() {
          vec3 c = near(vec2(0.)), a = near(vec2(-.5, .5)), b = near(vec2(.5)), d = near(vec2(-.5)), e = near(vec2(.5, -.5));
          float lc = bright(c), la = bright(a), lb = bright(b), ld = bright(d), le = bright(e);
          float low = min(min(la, lb), min(ld, le)), high = max(max(la, lb), max(ld, le));
          // No edge runs through here: a surface, or something as small as a rivet. That is made crisper instead. In haste, though, such a dot of the
          // hardware is there in one picture and gone in the next, so it may hardly stand out from the eight around it.
          if (high - low < max(.04, high * .16)) {
            vec3 mean = (a + b + d + e) * .25, around = (mean * 4. - c) / 3.;
            float most = (.02 + .10 * bright(around)) / max(abs(lc - bright(around)), 1e-4);
            return release(clamp(mix(c + (c - mean) * .55, around + (c - around) * min(most, 1.), uHaste * texture2D(tLit, vUv).a), 0., .9975));
          }
          low = min(low, lc);
          high = max(high, lc);
          vec2 way = vec2(ld + le - la - lb, la + ld - lb - le);
          way = clamp(way / (min(abs(way.x), abs(way.y)) + max((la + lb + ld + le) * .03, .008)), -8., 8.);
          vec3 inner = .5 * (near(way * -.1667) + near(way * .1667)), wide = .5 * inner + .25 * (near(way * -.5) + near(way * .5));
          float l = bright(wide);
          return release(l < low || l > high ? inner : wide);
        }
        /** The lit picture, a little sharper: the more there is still room for contrast, the more. */
        vec3 crisp() {
          vec3 c = near(vec2(0.)), a = near(vec2(0., 1.)), b = near(vec2(0., -1.)), d = near(vec2(-1., 0.)), e = near(vec2(1., 0.));
          float lc = bright(c), la = bright(a), lb = bright(b), ld = bright(d), le = bright(e);
          float low = min(lc, min(min(la, lb), min(ld, le))), high = max(lc, max(max(la, lb), max(ld, le)));
          float w = -sqrt(clamp(min(low, 1. - high) / max(high, 1e-4), 0., 1.)) * .155;
          return release(clamp((c + (a + b + d + e) * w) / (1. + 4. * w), 0., .9975));
        }

        vec4 form(vec2 px) { return texture2D(tForm, vUv + px / uSize); }
        /** x: thin lines, where faces meet. y: heavier ones, where one thing stands in front of another. */
        vec2 lines() {
          float w = max(.7, .62 * uPx), far = w * 1.25;
          vec4 c = form(vec2(0.)), l = form(vec2(-w, 0.)), r = form(vec2(w, 0.)), u = form(vec2(0., w)), d = form(vec2(0., -w));
          float scale = max(max(c.w, max(l.w, r.w)), max(max(u.w, d.w), 1e-4));
          // Only on the far side of a step, so an outline is one line and not two.
          float step1 = (max(l.w + r.w - 2. * c.w, 0.) + max(u.w + d.w - 2. * c.w, 0.)) / scale;
          float fold = max(length(l.xyz - r.xyz), length(u.xyz - d.xyz));
          float a = form(vec2(-far, -far)).w, b = form(vec2(far, far)).w, e = form(vec2(-far, far)).w, f = form(vec2(far, -far)).w;
          float step2 = max(max(a + b, e + f) - 2. * c.w, max(l.w + r.w, u.w + d.w) - 2. * c.w) / max(scale, max(max(a, b), max(e, f)));
          float thin = max(smoothstep(.30, .95, fold) * .50, smoothstep(.0016, .0080, step1) * .74);
          return vec2(thin, smoothstep(.08, .30, step2));
        }
        float rule(float x, float every, float wide) { return smoothstep(wide + .6, wide - .4, abs(mod(x + every * .5, every) - every * .5)); }

        void main() {
          float s = vUv.x * .94 + vUv.y * .06, front = mix(-.03, 1.22, uPlan);
          float paper = uPlan >= 1. ? 1. : uPlan <= 0. ? 0. : smoothstep(front - .0008, front - .0022, s);
          vec3 real = vec3(0.), page = vec3(1.);
          float cut = uReal > 0. ? texture2D(tMask, vUv).a * uReal : 0.;
          vec2 ink = uPlan > 0. ? lines() : vec2(0.);
          if (paper < 1. || cut > 0.) {
            real = toSRGB(ACESFilmicToneMapping(((uSqueezed > .5 || uPlan >= 1. ? crisp() : smoothed()) + texture2D(tGlow, vUv).rgb * uGlow) * uFade));
            // Ahead of the paper the drawing already shows, as lines of light on the real thing.
            float ahead = uPlan <= 0. ? 0. : smoothstep(front + .20, front, s) * step(front, s);
            real = mix(real, real * .55, ahead * .7) + vec3(.42, .72, 1.) * max(ink.x * .9, ink.y) * ahead;
          }
          if (paper > 0.) {
            vec2 at = gl_FragCoord.xy / uPx + uPaper;
            float grid = max(rule(at.x, 24., .5), rule(at.y, 24., .5)) * .055 + max(rule(at.x, 120., .5), rule(at.y, 120., .5)) * .085;
            page = paperAt(vUv) + (speck(floor(gl_FragCoord.xy)) - .5) * .014;
            // Stars, marked as a chart marks them: small crosses
            vec2 cell = floor(at / 74.), spot = (fract(at / 74.) - .5) * 74. - (vec2(speck(cell), speck(cell + 7.)) - .5) * 44.;
            float big = 2.2 + 3.2 * speck(cell + 3.);
            float star = step(.74, speck(cell + 11.)) * (smoothstep(1.1, .4, abs(spot.x)) * step(abs(spot.y), big) + smoothstep(1.1, .4, abs(spot.y)) * step(abs(spot.x), big));
            page = mix(page, INK, min(star, 1.) * .34);
            vec4 flat_ = texture2D(tFlat, vUv), f = form(vec2(0.));
            // Three tones, as a draughtsman would lay them: lit faces left white, the rest a light wash, the darkest hatched.
            float face = dot(normalize(f.xyz + 1e-5), uLight) * step(.01, dot(f.xyz, f.xyz));
            float shade = dot(f.xyz, f.xyz) < .01 ? 0. : smoothstep(.30, .22, face) * .055 + smoothstep(-.12, -.20, face) * .06;
            float hatch = dot(f.xyz, f.xyz) < .01 ? 0. : smoothstep(-.05, -.13, face) * rule(at.x + at.y, 5., .42) * .20;
            page = page * (1. - flat_.a) + flat_.rgb;
            // The grid runs over paper, sea and land, and stops at the hardware.
            page = mix(page, INK, grid * 1.15 * (1. - smoothstep(.0, .3, f.w)));
            page = mix(page, INK, min(shade + hatch, .4) * flat_.a);
            float dry = uPlan >= 1. ? 1. : smoothstep(.0, .05, front - s);
            page = mix(page, INK, ink.x * mix(.5, 1., dry));
            page = mix(page, HEAVY, ink.y * .92);
            if (uReal > 0.) {
              // It stands on the paper: a soft shadow first, then the thing itself.
              float shade = 0.;
              for (float i = 0.; i < 12.; i++) shade += texture2D(tMask, vUv + (vec2(-9., 15.) + vec2(cos(i * 2.4), sin(i * 2.4)) * (3. + i * 1.5)) * uPx / uSize).a;
              page *= 1. - shade / 12. * .34 * uReal;
              page = mix(page, real, cut);
            }
          }
          vec3 col = mix(real, page, paper);
          // The straight edge that pulls the paper across
          if (uPlan > 0. && uPlan < 1.) {
            float d = (s - front) * uSize.x / uPx;
            col = mix(col, vec3(.16, .42, .95), smoothstep(1.6, .8, abs(d)));
            col += vec3(.25, .5, 1.) * exp(-max(d, 0.) / 26.) * step(0., d) * .30;
            col -= vec3(.10, .08, .05) * exp(min(d, 0.) / 30.) * step(d, 0.);
          }
          gl_FragColor = vec4(col, 1.);
        }`,
    }),
  )

  const white = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
  /** Copies a part of one target, with its depth, to another one or to the screen. */
  function copy(from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget | null, x0: number, y0: number, x1: number, y1: number) {
    const gl = renderer.getContext() as WebGL2RenderingContext, { state } = renderer
    const buffer = (t: THREE.WebGLRenderTarget) => (renderer.properties.get(t) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer
    renderer.setRenderTarget(to)
    state.setScissorTest(false)
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, buffer(from))
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to && buffer(to))
    const all = from.textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i)
    all.forEach((one, i) => {
      gl.readBuffer(one)
      if (to) gl.drawBuffers(all.map((a) => (a === one ? a : gl.NONE)))
      gl.blitFramebuffer(x0, y0, x1, y1, x0, y0, x1, y1, gl.COLOR_BUFFER_BIT | (to && !i ? gl.DEPTH_BUFFER_BIT : 0), gl.NEAREST)
    })
    gl.readBuffer(all[0])
    if (to) gl.drawBuffers(all)
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
  }

  /** One for each way of drawing a material: single meshes, instances and batches. Shared, they would be prepared anew all the time. */
  const stands = Array.from({ length: 3 }, () => new WeakMap<THREE.Material, THREE.ShaderMaterial>())
  /** What `o` is drawn with on paper. */
  function standFor(o: THREE.Object3D, src: THREE.Material) {
    const stand = stands[o instanceof THREE.BatchedMesh ? 2 : o instanceof THREE.InstancedMesh ? 1 : 0]
    let m = stand.get(src)
    if (!m) stand.set(src, (m = (src.userData.onPaper as THREE.ShaderMaterial | undefined) ?? onPaper(o, src)))
    return m
  }
  const swapped: [THREE.Mesh, THREE.Material][] = []
  let scale = 1

  return {
    uniforms,
    /** Fine ink lines need their edges smoothed, unless there are more dots than the screen has anyway. */
    setSize(width: number, height: number, px: number, fine: boolean) {
      for (const t of [sheet, mask]) t.samples = fine ? 0 : 2
      lit.setSize(width, height)
      sheet.setSize(width, height)
      mask.setSize(width, height)
      base.setSize(width, height)
      page.setSize(width, height)
      kept = null
      sum.setSize(width, height)
      glow.setSize(width, height)
      blank = true
      added = 0
      uniforms.uSize.value.set(width, height)
      uniforms.uPx.value = px
      scale = height
    },
    /** Has the shader of `o` built, for one look or the other, without waiting for it. */
    prepare(o: THREE.Object3D, paper: boolean, scene: THREE.Scene, camera: THREE.Camera) {
      const mesh = o as THREE.Mesh, src = mesh.material as THREE.Material
      if (paper) mesh.material = standFor(o, src)
      renderer.compile(o, camera, scene)
      mesh.material = src
    },
    /** Gives back the memory that only the other look needs. It is taken again when it is called for. */
    free(paper: boolean) {
      for (const t of paper ? [sum] : [sheet, mask, base, page]) t.dispose()
      kept = null
    },
    /**
     * `sky` is what only a camera can see, `notes` what only the draughtsman adds. `focus` is the distance to what is being drawn. `real` is the
     * one thing in the drawing to show as it really is, and `how` much of it. `resting` counts the frames since the lit picture came to
     * rest. `act` is there while nothing but a machine moves.
     */
    render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, plan: number, sky: THREE.Object3D[], notes: THREE.Object3D, focus: number, real: Real | null = null, how = 0, resting = 0, act: Act | null = null) {
      uniforms.uPlan.value = plan
      uniforms.uReal.value = real ? how : 0
      if (real && how > 0) {
        const all: THREE.Object3D[] = []
        for (const part of real.parts)
          part.traverseVisible((o) => {
            if (!(o as THREE.Mesh).material || !o.layers.mask) return
            all.push(o)
            o.layers.enable(1)
          })
        real.only(true)
        const seen = camera.layers.mask, { shadowMap } = renderer, auto = shadowMap.autoUpdate
        camera.layers.set(1)
        renderer.setClearAlpha(0)
        if (plan >= 1) {
          // Only this one has to be lit while the rest is ink, so its picture is its mask as well.
          uniforms.tMask.value = lit.texture
          renderer.setRenderTarget(lit)
          renderer.render(scene, camera)
        } else {
          uniforms.tMask.value = mask.texture
          scene.overrideMaterial = white
          shadowMap.autoUpdate = false
          renderer.setRenderTarget(mask)
          renderer.render(scene, camera)
          scene.overrideMaterial = null
          shadowMap.autoUpdate = auto
        }
        real.only(false)
        camera.layers.mask = seen
        for (const o of all) o.layers.disable(1)
      }
      /** Draws what the camera sees as an architect would. */
      const ink = (target: THREE.WebGLRenderTarget) => {
        const was = sky.map((o) => o.visible)
        for (const o of sky) o.visible = false
        notes.visible = notes.scale.x > 0.01
        scene.traverseVisible((o) => {
          const mesh = o as THREE.Mesh, src = mesh.material as THREE.Material
          if (!src || !o.layers.test(camera.layers)) return
          const m = standFor(o, src)
          if (!src.userData.onPaper) {
            m.uniforms.uAlpha.value = src.opacity
            m.uniforms.uFocus.value = focus
            m.uniforms.uScale.value = (scale * 0.5) / Math.tan((camera.fov * Math.PI) / 360)
          }
          swapped.push([mesh, src])
          mesh.material = m
        })
        const { shadowMap } = renderer, auto = shadowMap.autoUpdate
        shadowMap.autoUpdate = false
        renderer.setRenderTarget(target)
        renderer.setClearAlpha(0)
        renderer.render(scene, camera)
        shadowMap.autoUpdate = auto
        for (const [o, m] of swapped) o.material = m
        swapped.length = 0
        notes.visible = false
        sky.forEach((o, i) => (o.visible = was[i]))
      }
      // While the paper is on its way each look is only drawn on its own side of the edge.
      const front = -0.03 + 1.25 * plan, half = plan > 0 && plan < 1, w = lit.width, h = lit.height
      const from = half ? Math.max(0, Math.floor(((front - 0.07) / 0.94) * w)) : 0, to = half ? Math.min(w, Math.ceil(((front + 0.21) / 0.94) * w)) : w
      for (const [target, x0, x1] of [[lit, from, w], [sheet, 0, to]] as const) {
        target.scissorTest = half
        target.scissor.set(x0, 0, Math.max(1, x1 - x0), h)
      }
      if (plan < 1) {
        const still = resting > 0 && plan === 0
        renderer.setRenderTarget(lit)
        renderer.render(scene, camera)
        // The first one takes the place of whatever was there before.
        if (still) add(lit, 1 / ++added)
        else added = 0
        // The first few alone are still rougher than what is on show, and after that not every step has to be seen.
        if (still && added % 4 && !blank) return
        const fine = added >= 4, from = fine ? sum : lit
        uniforms.tLit.value = from.texture
        uniforms.uSqueezed.value = fine ? 1 : 0
        glow.render(from.texture, w, h, fine)
        blank = false
      } else {
        uniforms.tLit.value = lit.texture
        uniforms.uSqueezed.value = 0
      }
      uniforms.uGlow.value = plan < 1 ? 0.132 : 0
      if (kept !== act?.root) kept = null
      if (plan > 0 && !act) ink(sheet)
      if (act) {
        const isReal = !!real && how > 0, whole = !kept || isReal || wasReal, { room, root, parts, only } = act
        const x0 = whole ? 0 : Math.max(0, Math.floor(room[0] * w)), x1 = whole ? w : Math.min(w, Math.ceil(room[1] * w))
        const y0 = whole ? 0 : Math.max(0, Math.floor((1 - room[3]) * h)), y1 = whole ? h : Math.min(h, Math.ceil((1 - room[2]) * h))
        if (!kept) {
          root.visible = false
          only(false)
          ink(base)
          root.visible = true
        }
        renderer.initRenderTarget(sheet)
        copy(base, sheet, x0, y0, x1, y1)
        for (const t of [sheet, page]) {
          t.scissorTest = true
          t.scissor.set(x0, y0, x1 - x0, y1 - y0)
        }
        const all: THREE.Object3D[] = [], seen = camera.layers.mask, auto = renderer.autoClear
        for (const p of parts)
          p.traverseVisible((o) => {
            if (!(o as THREE.Mesh).material || !o.layers.mask) return
            all.push(o)
            o.layers.enable(1)
          })
        only(true)
        camera.layers.set(1)
        renderer.autoClear = false
        ink(sheet)
        camera.layers.mask = seen
        for (const o of all) o.layers.disable(1)
        renderer.setRenderTarget(page)
        quad.render(renderer)
        renderer.autoClear = auto
        sheet.scissorTest = false
        copy(page, null, 0, 0, w, h)
        kept = root
        wasReal = isReal
        return
      }
      renderer.setRenderTarget(null)
      quad.render(renderer)
    },
  }
}
