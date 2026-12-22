import * as THREE from 'three'
import { Kit, put } from '../kit.ts'
import { BAD, DIM, GOOD, INK, MONO, PANEL, SANS, SCREEN, SOFT, WAIT, display, near, prop, span, type BuildGear } from './gear.ts'

/** Six samples: what goes in, what should come out, and how the run went. */
const TESTS = [
  { in: '3 5', out: '8', ms: 31, mb: 3.4 },
  { in: '10 4', out: '14', ms: 46, mb: 3.4 },
  { in: '0 0', out: '0', ms: 15, mb: 3.3 },
  { in: '9 9', out: '18', ms: 62, mb: 3.6 },
  { in: '-2 7', out: '5', ms: 31, mb: 3.4 },
  { in: '1e9 1', out: '1000000001', ms: 93, mb: 4.1 },
]
const START = 2.1, GAP = 0.86
const X = (i: number) => -1.75 + i * 1.42

/** An engine test stand. Samples are loaded one per engine, then a single command fires them in turn. */
export const cfast: BuildGear = (materials, color, lamp) => {
  const root = new THREE.Group()
  const own = { ...materials, paint: materials.paint.clone() }
  own.paint.color.copy(color)
  const accent = `#${color.getHexString()}`
  let point = 0, clock = 0, run = 0
  /** Every other run the fifth answer is wrong, as it is before the bug is found. */
  const wrong = (i: number) => i === 4 && run % 2 === 1
  const burn = (i: number) => 0.3 + TESTS[i].ms / 130
  const loadedAt = (i: number) => 1.5 + i * 0.5
  const firedAt = (i: number) => START + i * GAP

  const stand = new Kit(), mid = (X(0) + X(5)) / 2, BEAM = 1.95
  stand.box('metal', [8.7, 0.22, 0.8], put(mid, BEAM, 0), 1)
  stand.box('paint', [8.72, 0.07, 0.82], put(mid, BEAM + 0.12, 0), 1)
  for (const x of [-1.2, 1.8, 4.6]) stand.box('metal', [0.26, 1.4, 0.5], put(x, 1.2, -0.05), 0.95)
  for (let i = 0; i < 6; i++) {
    stand.box('metal', [0.7, 0.24, 0.62], put(X(i), BEAM + 0.26, 0), 1)
    for (const s of [-1, 1]) stand.box('wire', [0.04, 0.95, 0.04], put(X(i) + s * 0.5, BEAM + 0.62, -0.2))
  }
  root.add(stand.build(own))

  // One engine: pump, chamber, bell
  const bell = [[0.12, 0], [0.11, 0.09], [0.17, 0.26], [0.27, 0.52], [0.36, 0.84], [0.4, 1.02]].map(([x, y]) => new THREE.Vector2(x, y))
  const engine = new Kit()
  engine.add('foil', new THREE.LatheGeometry([...bell, ...bell.map((v) => new THREE.Vector2(v.x - 0.025, v.y)).reverse()], 32), 1, put(0, 0.42, 0))
  for (const [y, r] of [[0.36, 0.215], [0.66, 0.318]]) engine.add('metal', new THREE.TorusGeometry(r, 0.022, 6, 32).rotateX(Math.PI / 2), 1, put(0, 0.42 + y, 0))
  engine.add('metal', new THREE.CylinderGeometry(0.2, 0.26, 0.3, 24), 1, put(0, 0.28, 0))
  engine.add('dark', new THREE.SphereGeometry(0.13, 18, 12), 1, put(-0.31, 0.24, 0.05))
  engine.add('paint', new THREE.CylinderGeometry(0.09, 0.09, 0.36, 14), 1, put(0.31, 0.24, 0.05))
  const plume = new THREE.CylinderGeometry(0.5, 0.36, 1, 28, 24, true).translate(0, 0.5, 0)
  const engines = TESTS.map((_, i) => {
    const g = new THREE.Group()
    g.position.set(X(i), BEAM + 0.34, 0)
    const fire = new THREE.Mesh(
      plume,
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { uT: { value: 0 }, uP: { value: 0 }, uBad: { value: 0 } },
        vertexShader: `uniform float uT, uP; varying float vY, vRim;
          void main() {
            vec3 p = position;
            vY = p.y;
            p.xz *= (1. - .62 * vY * vY + .07 * sin(vY * 30. - uT * 14.) * (1. - vY)) * (.72 + .28 * uP);
            p.xz += vec2(sin(vY * 9. - uT * 21.), cos(vY * 11. - uT * 17.)) * .014 * vY;
            vec4 mv = modelViewMatrix * vec4(p, 1.);
            vRim = abs(dot(normalize(normalMatrix * vec3(normal.x, 0., normal.z)), normalize(-mv.xyz)));
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `uniform float uT, uP, uBad; varying float vY, vRim;
          void main() {
            float diamonds = .55 + .45 * pow(.5 + .5 * cos(vY * 46.), 3.) * (1. - vY);
            float fade = pow(1. - vY, 1.7) * smoothstep(0., .04, vY);
            vec3 hot = mix(vec3(.55, .82, 1.5), vec3(1.5, .62, .22), smoothstep(.0, .75, vY));
            hot = mix(hot, vec3(1.5, .25, .08), uBad);
            float flick = .88 + .12 * sin(uT * 71. + vY * 30.);
            gl_FragColor = vec4(hot * fade * diamonds * flick * vRim * vRim * 2.1 * uP, 1.);
          }`,
      }),
    )
    fire.position.y = 1.42
    // On paper the flame is two flat washes, one inside the other.
    fire.material.userData.onPaper = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: fire.material.uniforms, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `uniform float uT, uP; out float vY, vRim;
        void main() {
          vec3 p = position;
          vY = p.y;
          p.xz *= (1. - .70 * vY * vY + .10 * sin(vY * 14. - uT * 14.) * (1. - vY)) * (.72 + .28 * uP);
          p.xz += vec2(sin(vY * 9. - uT * 21.), 0.) * .03 * vY;
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          vRim = abs(normalize(normalMatrix * vec3(normal.x, 0., normal.z)).z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform float uP, uBad; in float vY, vRim; layout(location = 0) out vec4 oFlat; layout(location = 1) out vec4 oForm;
        void main() {
          float inner = step(.62 + vY * .55, vRim), a = step(.02, uP) * smoothstep(1., .82, vY);
          vec3 c = mix(mix(vec3(.96, .52, .16), vec3(.86, .23, .20), uBad), mix(vec3(1., .83, .36), vec3(.98, .60, .45), uBad), inner);
          oFlat = vec4(c * a, a);
          oForm = vec4(0.);
        }`,
    })
    g.add(fire)
    g.add(engine.build(own))
    root.add(g)
    const plate = display(1.24, 0.92, (c, w, h) => {
      const t = TESTS[i], loaded = point === 1 || clock > loadedAt(i) + 0.75
      const done = point === 1 && clock > firedAt(i) + burn(i) + 0.1, busy = point === 1 && !done && clock > firedAt(i)
      const verdict = wrong(i) ? BAD : GOOD
      c.fillStyle = PANEL
      c.fillRect(0, 0, w, h)
      c.strokeStyle = done ? verdict : busy ? WAIT : '#b9c7de'
      c.lineWidth = 0.07
      c.strokeRect(0, 0, w, h)
      c.textBaseline = 'middle'
      if (done) {
        c.fillStyle = verdict
        c.font = `750 .36px ${SANS}`
        c.fillText(wrong(i) ? 'WA' : 'AC', 0.12, 0.28)
        c.fillStyle = INK
        c.font = `600 .175px ${SANS}`
        c.fillText(`${t.ms} ms`, 0.13, 0.58)
        c.fillText(`${t.mb} MB`, 0.13, 0.78)
      } else if (loaded) {
        c.font = `500 .15px ${MONO}`
        for (const [k, label, value] of [[0, 'in', t.in], [1, 'out', t.out]] as const) {
          c.fillStyle = SOFT
          c.fillText(label, 0.11, 0.24 + k * 0.26)
          c.fillStyle = INK
          c.fillText(value, value.length > 6 ? 0.42 : 0.46, 0.24 + k * 0.26, w - 0.5)
        }
        c.fillStyle = '#dfe7f3'
        c.fillRect(0.11, 0.7, w - 0.22, 0.1)
        c.fillStyle = accent
        if (busy) c.fillRect(0.11, 0.7, (w - 0.22) * Math.min(1, (clock - firedAt(i)) / burn(i)), 0.1)
      } else {
        c.fillStyle = '#b3c1d8'
        c.font = `650 .3px ${SANS}`
        c.textAlign = 'center'
        c.fillText(String(i + 1), w / 2, h / 2)
        c.textAlign = 'left'
      }
    }, 170)
    plate.mesh.position.set(X(i), BEAM - 0.32, 0.62)
    root.add(plate.mesh)
    return { g, fire, plate }
  })

  // Where the samples come from: the problem page in a browser
  const PW = 3.1, PH = 3.0, at = new THREE.Vector3(-4.5, 3.5, 0.1)
  const page = prop(root), pageKit = new Kit()
  pageKit.box('dark', [PW + 0.14, PH + 0.14, 0.12], put(at.x, at.y, at.z - 0.08), 0.9)
  pageKit.box('metal', [0.3, 1.1, 0.3], put(at.x, 1.25, -0.1), 1)
  const web = display(PW, PH, (c, w, h) => {
    c.fillStyle = PANEL
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#dde7f5'
    c.fillRect(0, 0, w, 0.36)
    ;['#e0605c', '#f0a02c', '#12a06a'].forEach((ink, i) => ((c.fillStyle = ink), c.fillRect(0.14 + i * 0.2, 0.13, 0.11, 0.11)))
    c.fillStyle = INK
    c.textBaseline = 'middle'
    c.font = `600 .17px ${SANS}`
    c.fillText('codeforces.com', 0.9, 0.19)
    c.font = `750 .27px ${SANS}`
    c.fillText('A. Sum', 0.18, 0.66)
    c.font = `500 .165px ${SANS}`
    c.fillStyle = SOFT
    c.fillText('time limit 1 second', 0.18, 0.98)
    c.fillText('memory limit 256 megabytes', 0.18, 1.2)
    TESTS.forEach((t, i) => {
      const x = 0.18 + (i % 2) * 1.42, y = 1.44 + Math.floor(i / 2) * 0.5, sent = clock > loadedAt(i)
      c.fillStyle = sent ? '#f0f3f8' : '#dbe7f8'
      c.fillRect(x, y, 1.32, 0.42)
      c.fillStyle = sent ? '#b3c1d8' : INK
      c.font = `500 .15px ${MONO}`
      c.fillText(t.in, x + 0.1, y + 0.22)
    })
  }, 160)
  web.mesh.position.copy(at)
  page.group.add(pageKit.build(own), web.mesh)

  // Where they are run from
  const term = prop(root), termKit = new Kit()
  termKit.box('dark', [PW + 0.14, PH + 0.14, 0.12], put(at.x, at.y, at.z - 0.08), 0.9)
  termKit.box('metal', [0.3, 1.1, 0.3], put(at.x, 1.25, -0.1), 1)
  const shell = display(PW, PH, (c, w, h) => {
    c.fillStyle = SCREEN
    c.fillRect(0, 0, w, h)
    c.textBaseline = 'middle'
    c.font = `500 .18px ${MONO}`
    const cmd = 'cfast test a.cpp'.slice(0, Math.floor(clock * 26))
    c.fillStyle = '#eef2f8'
    c.fillText(`$ ${cmd}`, 0.16, 0.3)
    if (clock > 0.9) (c.fillStyle = DIM), c.fillText(clock > 1.8 ? 'compiled a.cpp' : 'compiling a.cpp', 0.16, 0.62)
    let passed = 0
    TESTS.forEach((t, i) => {
      if (clock < firedAt(i) + burn(i) + 0.1) return
      const y = 0.96 + i * 0.27, ok = !wrong(i)
      if (ok) passed++
      c.fillStyle = DIM
      c.fillText(String(i + 1), 0.16, y)
      c.fillStyle = ok ? '#4fd8a0' : '#ff7a72'
      c.fillText(ok ? 'AC' : 'WA', 0.46, y)
      c.fillStyle = '#eef2f8'
      c.textAlign = 'right'
      c.fillText(`${t.ms} ms`, 1.72, y)
      c.fillText(`${t.mb} MB`, 2.7, y)
      c.textAlign = 'left'
    })
    if (clock > firedAt(5) + burn(5) + 0.5) (c.fillStyle = passed === 6 ? '#4fd8a0' : '#ff7a72'), c.fillText(`${passed} of 6 passed`, 0.16, h - 0.2)
  }, 160)
  shell.mesh.position.copy(at)
  term.group.add(termKit.build(own), shell.mesh)

  // Samples in flight
  const card = new THREE.BoxGeometry(0.62, 0.36, 0.05)
  const cards = TESTS.map(() => {
    const mesh = new THREE.Mesh(card, new THREE.MeshBasicMaterial({ color: accent }))
    root.add(mesh)
    return mesh
  })
  const spot = new THREE.Vector3(X(5) + 0.62, BEAM - 0.3, 0.7)
  const from = new THREE.Vector3(), via = new THREE.Vector3(-2.9, 2.0, 0.8), to = new THREE.Vector3()

  return {
    root,
    seconds: [7, 9.5],
    mark: () => spot,
    play(k) {
      point = k
      clock = 0
      if (k === 1) run++
    },
    update(time, dt) {
      clock += dt
      page.update(point === 0, dt)
      term.update(point === 1, dt)
      web.show(Math.floor(Math.min(clock, 5) * 8))
      shell.show(`${run} ${Math.floor(Math.min(clock, 8.6) * 24)}`)
      cards.forEach((c, i) => {
        const t = (clock - loadedAt(i)) / 0.85
        c.visible = point === 0 && t > 0 && t < 1
        from.set(at.x - 0.6 + (i % 2) * 1.42, at.y - 0.15 - Math.floor(i / 2) * 0.5, 0.35)
        to.set(X(i), BEAM - 0.32, 0.72)
        c.position.copy(from).lerp(via, span(t, 0, 0.45)).lerp(to, span(t, 0.45, 1))
        c.position.y += Math.sin(span(t, 0.45, 1) * Math.PI) * 0.5
        c.rotation.z = Math.sin(t * Math.PI) * -0.25
      })
      // The note follows whichever sample is being loaded or run.
      let now = 0
      for (let i = 0; i < 6; i++) if (clock > (point ? firedAt(i) : loadedAt(i) + 0.4)) now = i
      spot.x = near(spot.x, X(now) + 0.62, 7, dt)
      lamp.color.set(0xffb070)
      lamp.intensity = 0
      engines.forEach((e, i) => {
        const t = clock - firedAt(i), on = point === 1 ? span(t, 0, 0.1) * (1 - span(t, burn(i), burn(i) + 0.16)) : 0
        const cough = wrong(i) ? (Math.sin(time * 41) * Math.sin(time * 23) > -0.15 ? 1 : 0.2) : 1
        const u = e.fire.material.uniforms
        u.uT.value = time + i * 3.1
        u.uP.value = on * cough
        u.uBad.value = wrong(i) ? 1 : 0
        e.fire.visible = on > 0.01
        e.fire.scale.y = 2.1 + burn(i) * 0.5 + Math.sin(time * 33 + i) * 0.1
        if (on * 9 > lamp.intensity) {
          lamp.intensity = on * 9
          root.localToWorld(lamp.position.set(X(i), 4.1, 0.6))
        }
        e.g.position.x = X(i) + (on > 0.1 ? Math.sin(time * 90 + i) * 0.008 : 0)
        const state = point === 0 ? (clock > loadedAt(i) + 0.75 ? 'in' : 'no') : t < 0 ? 'in' : t < burn(i) + 0.1 ? Math.floor(t * 30) : `done${run % 2}`
        e.plate.show(state)
      })
    },
  }
}
