// The colours of the site as style.css has them, for everything that is drawn on a canvas: the robot and the drawings.
import { Color } from 'three'
import type { Look } from '../drawings/kit.ts'

const NAMES = ['mist', 'forest', 'violet', 'ink', 'moss', 'glow', 'eye', 'shell', 'plates', 'stripe', 'trim', 'arm'] as const
export type Colours = Record<(typeof NAMES)[number], string>

export function colours(): Colours {
  const css = getComputedStyle(document.documentElement)
  return Object.fromEntries(NAMES.map((name) => [name, css.getPropertyValue(`--${name}`).trim()])) as Colours
}

/** A colour on the way from one to the other, as #rrggbb. */
export const blend = (a: string, b: string, t: number) =>
  '#' + [1, 3, 5].map((k) => Math.round(parseInt(a.slice(k, k + 2), 16) * (1 - t) + parseInt(b.slice(k, k + 2), 16) * t).toString(16).padStart(2, '0')).join('')

/** The colours of the drawings. All of them are on the forest panel, and what they write there is mist. */
export function looks(c: Colours): Record<string, Look> {
  const type = { most: 14, display: "expanded 780 SIZE 'Hubot Sans'", text: "560 SIZE 'Hubot Sans'" }
  const look = { ...type, ground: c.forest, ink: c.mist, soft: c.moss, pop: c.glow, paper: c.mist, word: c.mist }
  // Where there are screens and windows, their frames are dark, and so is what is on them.
  const framed = { ...look, ink: c.ink }
  return {
    taskflow: look, latentzip: look, oxidrop: framed, cfast: look, droptray: framed, pageparse: look,
    // What is on the map is drawn on light paper.
    groundtruth: { ...framed, soft: blend(c.violet, c.mist, 0.6), pop: c.violet },
  }
}

/** The paints of the robot and the arm, in the order of scripts/robot.py and arm.py: colour, how strongly it shines, how blurred that is, whether it is metal (1) or
 *  brushed metal (a little less), and how much brighter it is made, so that a strong colour stays one in the shade. */
export function paints(c: Colours): [colour: string, strong: number, blurred: number, metal: number, bright?: number][] {
  return [
    [c.shell, 1, 0.7, 0],
    [c.plates, 0.8, 1, 0],
    [c.trim, 0.9, 1, 0, 1.45],
    [blend(c.ink, c.forest, 0.2), 0.45, 2.6, 0], // dark
    [blend(c.ink, c.forest, 0.06), 0.3, 4, 0], // rubber
    [blend(c.mist, '#d4d4d4', 0.6), 1, 2, 1], // steel
    [blend(c.violet, '#ffd9b0', 0.4), 1, 2.6, 1], // copper
    [blend(c.ink, '#000000', 0.45), 1.15, 0.2, 0], // glass
    [blend(c.forest, c.ink, 0.35), 0.2, 3, 0], // board
    [c.violet, 0, 0, 0], // glow
    [blend(c.ink, '#000000', 0.62), 1.3, 0.2, 0], // lens
    [c.arm, 0.95, 0.8, 0, 1.1],
    [blend(c.mist, '#b6bac6', 0.72), 1, 3.4, 0.6], // brushed steel
  ]
}

/** The arm wears the same paints, but its rings, cups, hoses and lamps are not violet. That belongs to the robot and to what can be pressed. */
export const armed = (c: Colours): Colours => ({ ...c, trim: c.forest, violet: c.arm })

/** The light of its lamps and eyes: darker, and in the middle of an eye. Both are brighter than white. */
export function glow(c: Colours, light = c.eye) {
  const at = new Color(light).multiplyScalar(1.25), middle = at.clone().lerp(new Color(1.6, 1.5, 1.4), 0.17)
  return [at, middle] as const
}
