import type { Object3D } from 'three/webgpu'
import type { BreakerFrame } from '../ocean/BreakingWave'
import type { Point } from './WorldSeed'

// Shared by the visible rings and the moored buoy's collision hull.
// Base height, base and top radius, section height (metres), paint.
export const buoySections=[
  [-.65,.86,.77,1.12,0x184043],
  [.47,.74,.42,1.35,0xffad21],
  [1.82,.42,.35,.35,0xfff7df],
  [2.17,.35,.02,.86,0xff9724],
] as const

export function buoyPose(pose:Object3D,p:Point,origin:Point,frame:BreakerFrame,t:number) {
  const water=frame.support(p.x,100,p.z,t)
  pose.position.set(p.x-origin.x,water.height,p.z-origin.z)
  pose.rotation.set(water.normal.z*.57,0,-water.normal.x*.57)
}
