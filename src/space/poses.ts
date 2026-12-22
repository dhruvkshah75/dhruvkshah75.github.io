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

// One entry per project: how the camera leans, and how much it has to take in.
const SHOTS: { yaw: number; pitch: number; view?: number; y?: number }[] = [
  { yaw: -9, pitch: 9 }, { yaw: 8, pitch: 8 }, { yaw: -7, pitch: 8 }, { yaw: 9, pitch: 23, view: 13.4, y: 2.55 }, { yaw: -8, pitch: 25, view: 13.2, y: 2.3 }, { yaw: 8, pitch: 9, y: 2.15 },
]

/**
 * The scene for a page. `aspect` is width over height of the window. On a phone the words of a project leave a
 * gap for its drawing: `room` is where that gap begins and ends, as shares of the window's height.
 */
export function poseFor(page: number, aspect: number, room = [0.2, 0.55]): Pose {
  const tall = aspect < 0.85
  // Between a phone and a wide desktop, back away so everything still fits.
  const back = tall ? 1 : Math.max(1, 1.55 / aspect)
  const place = placeOf(page)
  const p: Pose = { ...rest, ...SURROUNDINGS[place === 'paper' ? 'earth' : place] }
  if (page === 0) {
    Object.assign(p, { word: 1, satellite: 1, view: 17 * back, sy: 0.1 })
    if (tall) Object.assign(p, { fov: 34, view: 18.3 / aspect, pitch: 25, sy: 0.13, tilt: 3, alt: 44 })
  } else if (page === 1) {
    const [x, y, z] = SATELLITE
    Object.assign(p, { x, y, z, yaw: -22, pitch: 8, fov: 26, view: 12.2 * back, sx: 0.12, sy: -0.02, satellite: 1, open: 1, tilt: 12.5, day: 0.5, east: 9, north: -34, sunAz: 134, key: 4, fill: 1.3 })
    if (tall) Object.assign(p, { fov: 50, view: 31, sx: 0, sy: 0.3, yaw: -20, tilt: 6 })
  } else if (page === 2) {
    // The ring on the drawing board, turned so that the first project starts at the top left.
    Object.assign(p, { plan: 1, fov: 14, spin: 210, pitch: 36, yaw: 0, apart: 0.7, view: 41.500 * Math.max(1, 1.6 / aspect), sy: 0.0, tilt: 5.2, alt: 60, north: -6.4, east: -7, key: 5, fill: 2.4 })
    if (tall) Object.assign(p, { view: 41 / aspect, pitch: 46, sy: aspect > 0.6 ? 0.17 : 0.255 })
  } else if (page <= LAST_PROJECT) {
    const i = page - FIRST_PROJECT, shot = SHOTS[i]
    // The drawing has the left two thirds under the title; its notes stand along the right.
    Object.assign(p, { plan: 1, apart: 1, clear: 1, fov: 16, spin: -60 * i, [`n${i}`]: 1, z: 17, y: shot.y ?? 1.9, yaw: shot.yaw, pitch: shot.pitch, view: (shot.view ?? 11.9) * Math.max(back, (1.6 / aspect) ** 1.4), sx: -0.105, sy: -0.07, tilt: 24.5 - shot.pitch, north: -6, east: -24 + i * 8, key: 5, fill: 2.4 })
    if (tall) Object.assign(p, { y: 1.95, sx: 0, sy: 0.5 - (room[0] + room[1]) / 2, view: Math.max(13.5 / aspect, 7.7 / (room[1] - room[0])), yaw: shot.yaw * 0.6 })
  } else if (page === EXPERIENCE) {
    // One joint of the ring, with a ship docked above it and another below
    Object.assign(p, { ships: 1, spin: -30, x: 0, y: 0, z: 12, yaw: 21, pitch: 5, view: 11.6 * back, fov: 30, sx: 0.2, sy: 0 })
    if (tall) Object.assign(p, { view: 24, sx: 0, sy: 0.25 })
  } else if (page === CONTACT) {
    // The next joint along, where someone is about to arrive
    Object.assign(p, { dock: 0, ships: 1, spin: -30, x: 10.4, y: 1.5, z: 6, yaw: 31, pitch: 7, view: 9.6 * back, fov: 32, sx: 0.23, sy: -0.085, swing: -40, tilt: 94 })
    if (tall) Object.assign(p, { view: 17.5, sx: 0, sy: 0.2 })
  } else {
    // Home again: the whole Earth, and the swarm in front of it.
    Object.assign(p, { station: 0, swarm: 1, alt: 150, tilt: 47, swing: 0, turn: 0, north: -26, east: -2, day: 0.6, sunAz: 128, sunEl: 34, pitch: 0, view: 17 * back, fov: 30, sy: 0 })
    if (tall) Object.assign(p, { view: 14 / aspect, sy: 0.05 })
  }
  return p
}
