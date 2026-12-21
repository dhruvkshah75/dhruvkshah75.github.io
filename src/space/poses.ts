import { rest, type Pose } from './world.ts'

/** Which part of space a page is in. Going from one to another is a jump, not a camera move. */
export type Place = 'orbit' | 'hole' | 'record' | 'pole'

export const PAGES = ['top', 'about', 'projects', 'taskflow', 'latentzip', 'oxidrop', 'gamesync', 'groundtruth', 'cfast', 'experience', 'contact', 'end'] as const
export const FIRST_PROJECT = 3

export const placeOf = (page: number): Place => (page < 9 ? 'orbit' : page === 9 ? 'hole' : page === 10 ? 'record' : 'pole')

// One entry per project: which side the machine is on (1 right, -1 left) and how the camera leans.
const SHOTS = [
  { side: 1, yaw: -11, pitch: 14, y: 1.6 },
  { side: -1, yaw: 10, pitch: 11, y: 2.2 },
  { side: 1, yaw: -9, pitch: 9, y: 2.4 },
  { side: -1, yaw: 12, pitch: 13, y: 2.1 },
  { side: 1, yaw: -8, pitch: 10, y: 2.5 },
  { side: -1, yaw: 9, pitch: 12, y: 2.3 },
]

/** The scene for a page. `aspect` is width over height of the window. */
export function poseFor(page: number, aspect: number): Pose {
  const tall = aspect < 0.85
  // Between a phone and a wide desktop, back away so the ring always fits.
  const back = tall ? 1 : Math.max(1, 1.55 / aspect)
  const p: Pose = { ...rest }
  if (page === 0) {
    Object.assign(p, { word: 1, tilt: 5, sy: 0.1, sunAz: 38, sunEl: -15, north: 5, alt: 38, key: 3.4, dist: 40 * back })
    if (tall) Object.assign(p, { fov: 34, dist: 30 / aspect, pitch: 27, sy: 0.13, tilt: 15, alt: 44, sunAz: 26, sunEl: -17 })
  } else if (page === 1) {
    Object.assign(p, { y: -20, pitch: 50, dist: 150, fov: 34, sx: 0.235, sy: -0.03, alt: 20, tilt: 0, north: -1, east: 2, sunEl: -40, sunAz: 66, cloud: 0.25, pole: 0 })
    if (tall) Object.assign(p, { dist: 205, sx: 0.1, sy: 0.3, pitch: 60, east: -1, north: 4 })
  } else if (page === 2) {
    // Turned by half a module, so three come to rest on each side of the title.
    Object.assign(p, { apart: 1, spin: 30, pitch: 50, dist: 88 * back, fov: 30, sy: -0.025, alt: 70, tilt: 2, north: -7, east: -9, lights: 0.55, cloud: 0.6, sunEl: -45, sunAz: 58, key: 3.4, pole: 0 })
    if (tall) Object.assign(p, { dist: 74 / aspect, fov: 34, pitch: 58, sy: 0.26, alt: 100, tilt: 0, north: -2 })
  } else if (page < 9) {
    const i = page - FIRST_PROJECT, shot = SHOTS[i]
    Object.assign(p, {
      apart: 1, clear: 1, spin: -60 * i, [`n${i}`]: 1,
      z: 17, y: shot.y, yaw: shot.yaw, pitch: shot.pitch, dist: 25 * back, fov: 30, sx: 0.18 * shot.side, sy: 0.015,
      // Dawn breaks behind the machine, never behind the words.
      tilt: 7, key: 3.3, sunAz: 58 * shot.side, keyAz: 64 * shot.side, sunEl: -17, north: 1, east: -13 * shot.side, lights: 0.7, pole: shot.side > 0 ? 1 : 0,
    })
    if (tall) Object.assign(p, { sx: 0, sy: 0.3, y: shot.y + 0.35, dist: 27.500 / aspect, fov: 30, yaw: shot.yaw * 0.6, tilt: 15, pole: 0, sunAz: 40 * shot.side })
  } else if (page === 9) {
    Object.assign(p, { station: 0, earth: 0, stars: 0, pole: 0, hole: 1, fov: 40, sx: 0.235, sy: 0.02, holeZoom: 1.42 * Math.max(1, 1.5 / aspect) })
    if (tall) Object.assign(p, { sx: 0.03, sy: 0.285, holeZoom: 1.16 / aspect })
  } else if (page === 10) {
    Object.assign(p, { station: 0, earth: 0, pole: 0, record: 1, dist: 20, pitch: 0, sx: 0.215, sy: 0, recordSize: 3.35 * Math.min(1, aspect / 1.4) })
    if (tall) Object.assign(p, { sx: 0.03, sy: 0.2, recordSize: 4.5 * aspect })
  } else {
    // Look north and up: the pole star sits dead centre and everything else goes round it.
    Object.assign(p, { station: 0, yaw: -7.12, pitch: 3.55, fov: 62, sx: 0, sy: 0.15, alt: 26, tilt: 1, north: 6, sunEl: -30, sunAz: 30, trail: 1.25, turn: 0.028, pole: 1.7, stars: 0.95, lights: 0.8 })
    if (tall) Object.assign(p, { fov: 74, sy: 0.12 })
  }
  return p
}
