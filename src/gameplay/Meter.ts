import type { WebGPURenderer } from 'three/webgpu'
import type { CameraRig } from './CameraRig'
import type { ModeManager } from './ModeManager'
import type { Menu } from './Menu'
import type { Controls } from '../boat/BoatConfig'
import type { RenderBudget } from '../environment/RenderBudget'
import type { AudioMixer } from '../audio/AudioMixer'
import type { FixedStep } from '../core/FixedStep'

// Supplied only by the local Playwright performance runner. Keep scenario
// logic and statistics out of production, including per-frame serialization.
export interface Meter {
  begin(game:ModeManager,rig:CameraRig,menu:Menu,budget:RenderBudget,clock:FixedStep,cue:AudioMixer,
        renderer:WebGPURenderer,timestamps:boolean):void
  load():void
  step(input:Controls):boolean
  frame(dt:number,cpu:number,physics:number,visible:number,recenters:number):void
  gpu(ms:number):void
}
declare global {
  interface Window { bluewaterMeter?:Meter }
}
