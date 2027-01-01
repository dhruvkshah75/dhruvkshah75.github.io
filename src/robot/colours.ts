// The colours of the site as style.css has them, for everything that is drawn on a canvas: the robot and the drawings.
import { Color } from 'three'
import type { Look } from '../drawings/kit.ts'

const NAMES = ['main', 'mid', 'tint', 'light', 'pale', 'dark', 'spark', 'eye', 'shell', 'panel', 'stripe', 'trim', 'arm'] as const
export type Colours = Record<(typeof NAMES)[number], string>

export function colours(): Colours {
  const css = getComputedStyle(document.documentElement)
  return Object.fromEntries(NAMES.map((name) => [name, css.getPropertyValue(`--${name}`).trim()])) as Colours
}

/** A colour on the way from one to the other, as #rrggbb. */
export const blend = (a: string, b: string, t: number) =>
  '#' + [1, 3, 5].map((k) => Math.round(parseInt(a.slice(k, k + 2), 16) * (1 - t) + parseInt(b.slice(k, k + 2), 16) * t).toString(16).padStart(2, '0')).join('')

/** The colours of each project's drawing. The first is that of the plate it is on, see page.ts. */
export function looks(c: Colours): Record<string, Look> {
  const type = { most: 14, display: "800 SIZE 'Commissioner Variable'", text: "600 SIZE 'Commissioner Variable'", pop: c.spark }
  const main = { ...type, ground: c.main, ink: c.pale, soft: c.mid, paper: c.light }, tint = { ...type, ground: c.tint, ink: c.main, soft: blend(c.tint, c.main, 0.3), paper: c.pale }
  return {
    taskflow: main, latentzip: tint, cfast: main, droptray: tint,
    oxidrop: { ...type, ground: c.arm, ink: c.dark, soft: blend(c.arm, c.pale, 0.4), pop: c.main, paper: c.pale },
    groundtruth: { ...type, ground: c.spark, ink: c.dark, soft: blend(c.spark, c.pale, 0.36), pop: c.light, paper: c.pale },
    pageparse: { ...main, paper: c.pale },
  }
}

/** The paints of the robot and the arm, in the order of scripts/robot.py and arm.py: colour, how strongly it shines, how blurred that is, whether it is metal (1) or
 *  brushed metal (a little less), and how much brighter it is made, so that a strong colour stays one in the shade. */
export function paints(c: Colours): [colour: string, strong: number, blurred: number, metal: number, bright?: number][] {
  return [
    [c.shell, 1, 0.7, 0],
    [c.panel, 0.8, 1, 0],
    [c.trim, 0.9, 1, 0, 1.45],
    [blend(c.dark, c.main, 0.2), 0.45, 2.6, 0], // dark
    [blend(c.dark, c.main, 0.06), 0.3, 4, 0], // rubber
    [blend(c.light, '#d4d4d4', 0.6), 1, 2, 1], // steel
    [blend(c.spark, '#ffd9b0', 0.4), 1, 2.6, 1], // copper
    [blend(c.dark, '#000000', 0.45), 1.15, 0.2, 0], // glass
    [blend(c.main, c.dark, 0.35), 0.2, 3, 0], // board
    [c.spark, 0, 0, 0], // glow
    [blend(c.dark, '#000000', 0.62), 1.3, 0.2, 0], // lens
    [c.arm, 0.95, 0.8, 0, 1.1],
    [blend(c.light, '#b6bac6', 0.72), 1, 3.4, 0.6], // brushed steel
  ]
}

/** The light of its lamps and eyes: darker, and in the middle of an eye. Both are brighter than white. */
export function glow(c: Colours) {
  const at = new Color(c.eye).multiplyScalar(1.25), middle = at.clone().lerp(new Color(1.6, 1.5, 1.4), 0.17)
  return [at, middle] as const
}
