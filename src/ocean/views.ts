import type { PerspectiveCamera } from 'three/webgpu'
import { period, type BreakerFrame } from './BreakingWave'

export const views = ['surface', 'drone', 'wall', 'edge', 'behind', 'fly'] as const
export type View = typeof views[number]

export function placeCamera(camera: PerspectiveCamera, frame: BreakerFrame, view: View, t: number) {
  if (view === 'drone') {
    camera.position.set(-26 + 44 * Math.sin(t * .11), 24 + 5 * Math.cos(t * .2), 44 * Math.cos(t * .11))
    camera.lookAt(camera.position.x + 12 * Math.cos(t * .09), 0, camera.position.z - 52)
    return
  }
  if (view === 'surface') {
    const lift = frame.field.sample(0, 0, t).height - .9
    const d = frame.travel(t) / period
    const distance = (d - Math.round(d)) * period
    const clearance = frame.field.breaking * 11 * Math.exp(-((distance / 14) ** 2))
    camera.position.set(0, 1.95 + .5 * (lift + Math.hypot(lift, .65)) + clearance, 0)
    camera.lookAt(0, camera.position.y - 1.1, -24)
    return
  }

  // These rigs are defined in metres in the moving crest frame. The flight
  // is independent of the surface, crossing the wave from both directions.
  const position = (s: number, height: number, forward: number, aim: number, y: number, depth: number) => {
    const eye = frame.world(s, frame.travel(t) + forward)
    const target = frame.world(aim, frame.travel(t) + depth)
    if (view === 'wall' || view === 'edge') {
      // A transverse swell can cross either low rig. Ease over it without
      // introducing a discontinuity or a frame-history dependency on seek.
      const clearance = frame.field.sample(eye.x, eye.z, t).height + .95 - height
      height += .5 * (clearance + Math.hypot(clearance, .12))
    }
    camera.position.set(eye.x, height, eye.z)
    camera.lookAt(target.x, y, target.z)
  }
  if (view === 'wall') position(-15, 4.3, 28, 0, 5.45, 2)
  if (view === 'edge') {
    // Follow the local tip as it bends along the crest. Back away from the
    // barrel while it unfolds so the moving sheet cannot close over the lens.
    const offset = frame.axis(-11,t).crest - frame.travel(t)
    position(-11, 4.6, offset + 6.55 + 6 * (1 - frame.field.breaking), 8, 5.7, 3.6)
  }
  if (view === 'behind') position(31, 16.5, -21, 0, 5, 3)
  if (view === 'fly') {
    const angle = t * .23
    const radius = 47 + 26 * Math.cos(.37*t)
    const s = -Math.sin(angle) * radius, z = Math.cos(angle) * radius
    position(s, 23 + 6 * Math.cos(t * .52), z, -.16 * s, 4.5, -.16 * z)
  }
}
