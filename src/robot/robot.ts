// The robot, joint by joint. The left half is the right half in a mirror, and shade.ts says how it looks.
import { BackSide, FrontSide, Group, Mesh } from 'three'
import { EYE, FAN, HINGE, NECK, type Group as Name, type Part } from './model.ts'
import type { Shade } from './shade.ts'

const PARTS: Name[] = ['body', 'neck', 'head', 'face', 'inside', 'eye', 'fan']

export function createRobot(parts: Record<Name, Part>, { shared, still }: Shade) {
  const half = (name: Name, side: 1 | -1) => {
    const { geometry, unit } = parts[name]
    const mesh = new Mesh(geometry, still(unit, PARTS.indexOf(name), side > 0 ? FrontSide : BackSide, side))
    mesh.frustumCulled = false
    return mesh
  }
  const root = new Group(), body = new Group(), head = new Group(), skull = new Group(), hinge = new Group(), plate = new Group(), inside = new Group(), fan = new Group()
  head.rotation.order = 'YXZ'
  head.position.copy(NECK)
  skull.position.copy(NECK).negate()
  hinge.position.copy(HINGE)
  plate.position.copy(HINGE).negate()
  fan.position.copy(FAN)
  fan.add(half('fan', 1))
  const eyes = ([1, -1] as const).map((side) => {
    body.add(half('body', side))
    root.add(half('neck', side))
    skull.add(half('head', side))
    plate.add(half('face', side))
    inside.add(half('inside', side))
    const eye = new Group()
    eye.rotation.order = 'YXZ'
    eye.position.copy(EYE).setX(EYE.x * side)
    eye.add(half('eye', side))
    return eye
  })
  hinge.add(plate)
  inside.add(...eyes, fan)
  skull.add(hinge, inside)
  head.add(skull)
  root.add(body, head)

  return {
    root,
    /** Turns the head and, by a share of that, the body. */
    look(turn: number, tilt: number, along = 0.16) {
      head.rotation.set(tilt, turn, 0)
      body.rotation.y = turn * along
      shared.pose.value.set(turn, tilt, turn * along)
    },
    /** Moves both the eyes on the screen and the cameras behind it. */
    gaze(x: number, y: number) {
      shared.gaze.value.set(x * 1.9, y * 1.35)
      for (const e of eyes) e.rotation.set(-y * 0.4, x * 0.45, 0)
    },
    /** Lifts the faceplate: forward, up in a wide circle, and down onto the head. */
    lift(share: number) {
      const s = Math.max(0, share), out = s < 0.22 ? (s / 0.22) * 1.5 : s < 0.7 ? 1.5 : 1.5 - ((s - 0.7) / 0.3) * 3.4
      hinge.rotation.x = -s * 1.466
      plate.position.set(-HINGE.x, -HINGE.y, -HINGE.z + out)
      inside.visible = s > 0.002
      // The screen goes dark as it leaves the face.
      shared.screen.value = shared.power.value * Math.max(0, 1 - s * 3)
    },
    spin(angle: number) {
      fan.rotation.z = angle
    },
  }
}
