import { budgets, type Quality } from '../ocean/OceanClipmap'

// Track sustained frame pressure in one-second windows. Geometry, shadow
// allocation, wave phase and the 120 Hz simulation are independent of this.
export class RenderBudget {
  private elapsed=0
  private frames=0
  private slow=0
  private fast=0
  private step=0
  private readonly floor:number
  constructor(readonly quality:Quality) {
    this.floor=quality==='balanced'?.67:quality==='high'?.75:.55
  }
  get scale() { return Math.max(this.floor,budgets[this.quality].scale-this.step*.05) }
  get rain() { return Math.max(.45,1-this.step*.18) }

  observe(dt:number) {
    if(dt<=0 || dt>.25) return false
    this.elapsed+=dt
    this.frames++
    if(this.elapsed<1-1e-9) return false
    const ms=this.elapsed*1000/this.frames
    this.frames=this.elapsed=0
    const limit=this.quality==='safe'?1000/30:1000/45
    this.slow=ms>limit?this.slow+1:0
    this.fast=ms<limit*.8?this.fast+1:0
    if(this.slow>=2 && this.scale>this.floor) {
      this.step++
      this.slow=0
      return true
    }
    if(this.fast>=8 && this.step>0) {
      this.step--
      this.fast=0
      return true
    }
    return false
  }
}
