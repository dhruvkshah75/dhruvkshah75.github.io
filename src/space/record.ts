import * as THREE from 'three'

/** "Hello" the way it is said in a few of the places the real record speaks for. */
const HELLOS = ['Hello', 'Namaste', 'Hola', 'Bonjour', 'Salaam', 'Konnichiwa', 'Jambo', 'Ciao', 'Annyeong', 'Merhaba', 'Olá', 'Shalom', 'Hallo', 'Xin chào', 'Sawubona', 'Ni hao', 'Vanakkam', 'Kem cho', 'Hej', 'Aloha', 'Salve', 'Zdravo', 'Selam', 'Ahoj']

/** Text pressed into the metal: white is raised, black is ink. */
function pressing(size: number) {
  const c = document.createElement('canvas').getContext('2d')!
  c.canvas.width = c.canvas.height = size
  c.fillStyle = '#808080'
  c.fillRect(0, 0, size, size)
  c.translate(size / 2, size / 2)
  const R = size / 2
  const around = (text: string, radius: number, px: number, weight: number, start: number, inward = false, spread = 0) => {
    c.font = `${weight} ${px}px "Hubot Sans Variable", sans-serif`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const widths = [...text].map((ch) => c.measureText(ch).width + spread)
    let a = start - ((inward ? -1 : 1) * widths.reduce((x, y) => x + y, 0)) / radius / 2
    ;[...text].forEach((ch, i) => {
      const half = widths[i] / radius / 2
      a += inward ? -half : half
      c.save()
      c.rotate(a)
      c.translate(0, inward ? radius : -radius)
      c.fillText(ch, 0, 0)
      c.restore()
      a += inward ? -half : half
    })
  }
  c.fillStyle = '#000'
  around('Say hello', R * 0.235, R * 0.075, 700, 0, false, 2)
  around('from Goa, planet Earth', R * 0.265, R * 0.036, 600, 0, true, 1)
  c.font = `600 ${R * 0.034}px "Hubot Sans Variable", sans-serif`
  c.textAlign = 'center'
  c.fillText('dhruv', 0, -R * 0.09)
  c.fillText('33⅓ rpm', 0, R * 0.105)
  c.strokeStyle = '#000'
  c.lineWidth = R * 0.0035
  for (const r of [0.05, 0.3, 0.308]) {
    c.beginPath()
    c.arc(0, 0, R * r, 0, 7)
    c.stroke()
  }
  // Greetings in the dead wax between the label and the grooves
  c.fillStyle = '#d8d8d8'
  const rows = [HELLOS.slice(0, 11), HELLOS.slice(11)]
  rows.forEach((words, k) => {
    const r = R * (0.352 + k * 0.05), px = R * 0.026
    words.forEach((w, i) => around(w, r, px, 600, ((i + k * 0.5) / words.length) * Math.PI * 2, false, 1))
  })
  const t = new THREE.CanvasTexture(c.canvas)
  t.anisotropy = 8
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  return t
}

/** Voyager's golden record, more or less: a gold-plated disc whose grooves catch the light. */
export function createRecord(size: number) {
  const uniforms = { tPress: { value: pressing(size) }, uTime: { value: 0 }, uFade: { value: 0 }, uSun: { value: new THREE.Vector3(0.6, 0.5, 0.6) } }
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    vertexShader: /* glsl */ `
      varying vec3 vP, vW, vN;
      void main() {
        vP = position;
        vN = normalize(mat3(modelMatrix) * normal);
        vec4 w = modelMatrix * vec4(position, 1.);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tPress;
      uniform float uFade;
      uniform vec3 uSun;
      uniform mat4 modelMatrix;
      varying vec3 vP, vW, vN;
      float hash(float x) { return fract(sin(x * 91.345) * 47453.545); }
      float grain(float x) { float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.), f * f * (3. - 2. * f)); }
      // Light reflected by a surface brushed along T: a streak across the brushing.
      float brushed(vec3 T, vec3 N, vec3 L, vec3 V, float tight) {
        vec3 H = normalize(L + V);
        float th = dot(T, H);
        return pow(max(1. - th * th, 0.), tight) * smoothstep(-.1, .4, dot(N, L));
      }
      void main() {
        float r = length(vP.xy);
        vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
        vec3 T = normalize(mat3(modelMatrix) * vec3(-vP.y, vP.x, 0.) + 1e-5);
        bool face = abs(vP.z) > .0185 && r < .992;
        vec3 gold = vec3(1., .63, .20);
        float grooves = smoothstep(.462, .47, r) * smoothstep(.972, .965, r);
        // Songs: bands of different loudness, with a thin gap between them.
        float song = r * 21.;
        float gap = smoothstep(.0, .05, abs(fract(song) - .5) * 2. < .93 ? 1. : 0.);
        float loud = grain(r * 260.) * .55 + grain(r * 91.) * .3 + hash(floor(song)) * .3;
        float px = fwidth(r);
        float fine = mix(.5 + .5 * sin(r * 1500.), .5, smoothstep(.0012, .003, px));
        vec4 press = texture2D(tPress, vP.xy * .5 + .5);
        float ink = smoothstep(.45, .2, press.r) * step(r, .335);
        float raised = smoothstep(.55, .8, press.r);

        float key = brushed(T, N, normalize(uSun), V, 260.) * 2.5 + brushed(T, N, normalize(uSun), V, 26.) * .55;
        float second = brushed(T, N, normalize(vec3(-.8, .25, .7)), V, 120.) * .55 + brushed(T, N, normalize(vec3(-.3, -.8, .5)), V, 34.) * .26;
        vec3 R = reflect(-V, N);
        float sky = smoothstep(-.5, .9, R.y) * .22 + pow(max(dot(R, normalize(uSun)), 0.), 24.) * 1.4;

        float groovy = (key + second) * mix(.62, 1.3, loud) * mix(.75, 1.1, fine) * mix(.35, 1., gap) + .075 + sky * .3;
        float smooth_ = sky * 1.3 + (key + second) * .22 + .11;
        float light = mix(smooth_, groovy, grooves) * .8;
        vec3 c = gold * light;
        c = mix(c, gold * gold * light * .5, smoothstep(.33, .337, r) * smoothstep(.468, .46, r)); // the darker ring round the label
        c += gold * raised * step(.33, r) * step(r, .46) * (.16 + light * .9);
        c = mix(c, c * .06, ink);
        if (!face) c = gold * (.25 + 1.2 * pow(max(dot(N, normalize(uSun)), 0.), 2.) + .4 * pow(1. - abs(dot(N, V)), 3.));
        c += vec3(1., .86, .62) * max(light - 1.1, 0.) * .5;
        gl_FragColor = vec4(c, uFade);
      }`,
  })
  const outline = new THREE.Shape().absarc(0, 0, 1, 0, Math.PI * 2)
  outline.holes.push(new THREE.Path().absarc(0, 0, 0.022, 0, Math.PI * 2, true))
  const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: 0.034, curveSegments: 128, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 }).translate(0, 0, -0.017), material)
  mesh.renderOrder = 2
  return { mesh, uniforms }
}
