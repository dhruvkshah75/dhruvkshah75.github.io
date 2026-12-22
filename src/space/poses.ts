import { rest, SATELLITE, type Pose } from './world.ts'

/** Pages by number: 0 start, 1 about, 2 the drawing, 3 to 8 the projects, then experience, contact and the end. */
export const FIRST_PROJECT = 3, LAST_PROJECT = 8, EXPERIENCE = 9, CONTACT = 10

/** Where a page is set: over the Earth, over the Moon, or on the drawing board. */
export type Place = 'earth' | 'paper' | 'moon'
export const placeOf = (page: number): Place => (page >= 2 && page <= LAST_PROJECT ? 'paper' : page === EXPERIENCE || page === CONTACT ? 'moon' : 'earth')

/** Everything that belongs to a place and not to one page: what lies below, and the light. */
const SURROUNDINGS: Record<Exclude<Place, 'paper'>, Partial<Pose>> = {
  earth: { moon: 0, alt: 32, tilt: 9.5, swing: 0, turn: 0, north: -14, east: 0, day: 0.6, sunAz: 122, sunEl: 32 },
  // The Earth from the Moon: a small bright marble above the horizon.
  moon: { moon: 1, alt: 3600, tilt: 97, swing: -26, turn: 0, north: 6, east: -4, day: 0.95, sunAz: 96, sunEl: 20, key: 4, fill: 0.5 },
}

/** The view in which the station and the drawing of it change places: the closed ring, a little from above. */
export function modelView(aspect: number): Pose {
  const tall = aspect < 0.85
  return { ...rest, ...SURROUNDINGS.earth, pitch: tall ? 34 : 24, view: tall ? 30 / aspect : 21 * Math.max(1, 1.55 / aspect), fov: 24, sy: tall ? 0.2 : 0.02, tilt: 6, north: -7, day: 0.5 }
}

// One entry per project: how the camera leans, how high it looks, and how far from there the drawing ever
// reaches in any of its scenes: left, right, up and down.
export const SHOTS = [
  { yaw: -9, pitch: 9, y: 1.9, reach: [6.5, 6.7, 3.3, 3.6] },
  { yaw: 8, pitch: 8, y: 1.9, reach: [6.7, 6.7, 3.9, 3.4] },
  { yaw: -7, pitch: 8, y: 1.9, reach: [6.6, 6.8, 4.1, 3.5] },
  { yaw: 9, pitch: 23, y: 2.55, reach: [6.5, 6.7, 3.7, 4.3] },
  { yaw: -8, pitch: 25, y: 2.3, reach: [6.3, 6.6, 3.5, 4.1] },
  { yaw: 8, pitch: 9, y: 2.15, reach: [6.7, 6.7, 4.4, 3.6] },
]

/**
 * The scene for a page. `aspect` is width over height of the window. The words of a project leave a gap for its
 * drawing: `room` is its left, right, top and bottom, as shares of the window. Nothing of the drawing goes behind them.
 */
export function poseFor(page: number, aspect: number, room = [0.03, 0.69, 0.3, 0.9]): Pose {
  const tall = aspect < 0.85
  // Between a phone and a wide desktop, back away so everything still fits.
  const back = tall ? 1 : Math.max(1, 1.55 / aspect)
  const place = placeOf(page)
  const p: Pose = { ...rest, ...SURROUNDINGS[place === 'paper' ? 'earth' : place] }
  if (page === 0) {
    // Turned so that the satellite's port is at the back, to the right
    Object.assign(p, { word: 1, spin: 180, view: 17 * back, sy: 0.1 })
    if (tall) Object.assign(p, { fov: 34, view: 18.3 / aspect, pitch: 25, sy: 0.13, tilt: 3, alt: 44 })
  } else if (page === 1) {
    const [x, y, z] = SATELLITE
    Object.assign(p, { x, y, z, spin: 180, yaw: -22, pitch: 8, fov: 26, view: 12.2 * Math.max(1, 1.7 / aspect), sx: 0.13, sy: -0.02, satellite: 1, open: 1, tilt: 12.5, day: 0.5, east: 9, north: -34, sunAz: 134, key: 4, fill: 1.3 })
    if (tall) Object.assign(p, { fov: 40, view: Math.max(10.4 / (aspect * 0.92), 8.9 / (room[3] - room[2])), sx: 0.01, sy: 0.5 - (room[2] + room[3]) / 2, yaw: -14, tilt: 6 })
  } else if (page === 2) {
    // The ring on the drawing board, turned so that the first project starts at the top left.
    Object.assign(p, { plan: 1, fov: 14, spin: 210, pitch: 36, yaw: 0, apart: 0.7, view: 41.500 * Math.max(1, 1.6 / aspect), sy: 0.0, tilt: 5.2, alt: 60, north: -6.4, east: -7, key: 5, fill: 2.4 })
    if (tall) Object.assign(p, { view: Math.max(41 / aspect, 30 / (room[3] - room[2])), pitch: 46, sy: 0.5 - (room[2] + room[3]) / 2 })
  } else if (page <= LAST_PROJECT) {
    const i = page - FIRST_PROJECT, { yaw, pitch, y, reach: [l, r, u, d] } = SHOTS[i], [left, right, top, bottom] = room
    const view = Math.max((l + r) / (aspect * (right - left)), (u + d) / (bottom - top))
    Object.assign(p, { plan: 1, apart: 1, clear: 1, fov: 16, spin: -60 * i, [`n${i}`]: 1, z: 17, y, yaw: tall ? yaw * 0.6 : yaw, pitch, view, sx: (left + right) / 2 + (l - r) / 2 / (aspect * view) - 0.5, sy: 0.5 - (top + bottom) / 2 - (u - d) / 2 / view, tilt: 24.5 - pitch, north: -6, east: -24 + i * 8, key: 5, fill: 2.4 })
  } else if (page === EXPERIENCE) {
    // One joint of the ring, with a ship docked above it and another below
    Object.assign(p, { ships: 1, spin: -150, x: 0, y: 0, z: 12, yaw: 21, pitch: 5, view: 11.6 * Math.max(1, 1.87 / aspect), fov: 30, ...(aspect < 1.9 ? { sx: 0.26, swing: -32 } : { sx: 0.2 }), sy: 0 })
    if (tall) Object.assign(p, { view: 24, sx: 0, sy: 0.25 })
  } else if (page === CONTACT) {
    // The next joint along, where someone is about to arrive. The satellite stands on the far side, to the right.
    Object.assign(p, { dock: 0, spin: -150, x: 10.4, y: 1.5, z: 6, yaw: 41, pitch: 7, view: 9.6 * back, fov: 32, sx: 0.23, sy: -0.13, swing: -50, tilt: 94 })
    if (tall) Object.assign(p, { view: 17.5, sx: 0, sy: 0.2 })
  } else {
    // Home again: the whole Earth, and the swarm in front of it.
    Object.assign(p, { station: 0, swarm: 1, alt: 150, tilt: 47, swing: 0, turn: 0, north: -26, east: -2, day: 0.6, sunAz: 128, sunEl: 34, pitch: 0, view: 17 * back, fov: 30, sy: 0 })
    if (tall) Object.assign(p, { view: 14 / aspect, sy: 0.05 })
  }
  return p
}
