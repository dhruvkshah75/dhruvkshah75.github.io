// What every project drawing is made with. Each stands by itself on paper, at the middle of its own ground.
import { Matrix4 } from 'three'
import { arc, Kit, PLAIN, type V2, type V3 } from '../ink/kit.ts'
import type { Site } from '../city/world.ts'

export type Thing = Site & {
  /** Places that have a label. */
  labels?(): V3[]
  /** The typefaces have arrived: whatever is written on it has to be written again. */
  forget?(): void
}
export type MakeThing = () => Thing

/** Plain ground that only shows the shadows on it. */
export const ground = (k: Kit, size = 90) => k.use({ mode: PLAIN, shade: 0.2 }, () => k.face([[-size, 0, size], [size, 0, size], [size, 0, -size], [-size, 0, -size]]))

/** Turns what is built upright so that it lies along x, or looks at the viewer. */
export const alongX = (x: number, y: number, z: number) => new Matrix4().makeRotationZ(-Math.PI / 2).setPosition(x, y, z)
export const forward = (x: number, y: number, z: number) => new Matrix4().makeRotationX(Math.PI / 2).setPosition(x, y, z)

export const clamp = (t: number) => Math.min(1, Math.max(0, t))
export const ease = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t) }
/** From 0 to 1 between two moments. */
export const part = (t: number, a: number, b: number) => ease((t - a) / (b - a))
/** Sets off at once and stops hard, like something that falls into its place. */
export const click = (t: number) => 1 - (1 - clamp(t)) ** 4
/** A wheel with teeth, flat in x and y. */
export function gear(k: Kit, r: number, teeth: number, thick: number, spokes = 5) {
  const outline: V2[] = [], deep = Math.min(0.62, (r * 2.4) / teeth)
  for (let i = 0; i < teeth; i++) for (const [t, q] of [[0, r - deep], [0.22, r - deep], [0.34, r], [0.62, r], [0.74, r - deep]] as const) { const a = ((i + t) / teeth) * Math.PI * 2; outline.push([Math.cos(a) * q, Math.sin(a) * q]) }
  const holes: V2[][] = [], inner = r * 0.3, outer = r - deep - r * 0.16
  if (r > 1.6) for (let i = 0; i < spokes; i++) {
    const a = ((i + 0.14) / spokes) * Math.PI * 2, b = ((i + 0.86) / spokes) * Math.PI * 2, n = 5
    holes.push([...Array.from({ length: n + 1 }, (_, j): V2 => { const t = a + ((b - a) * j) / n; return [Math.cos(t) * outer, Math.sin(t) * outer] }), ...Array.from({ length: n + 1 }, (_, j): V2 => { const t = b - 0.12 - ((b - a - 0.24) * j) / n; return [Math.cos(t) * inner, Math.sin(t) * inner] })])
  }
  k.prism(outline, 0, thick, { holes, soft: 10 })
  k.by(new Matrix4().makeRotationX(Math.PI / 2), () => void k.lathe([[r * 0.16, thick], [r * 0.16, thick + 0.35]], 10))
}

/** A rectangle with round corners, with its middle at 0. */
export const card = (w: number, h: number, r: number, n = 6): V2[] => {
  const X = w / 2 - r, Y = h / 2 - r, q = Math.PI / 2
  return [...arc(X, -Y, r, -q, 0, n), ...arc(X, Y, r, 0, q, n), ...arc(-X, Y, r, q, 2 * q, n), ...arc(-X, -Y, r, 2 * q, 3 * q, n)]
}
