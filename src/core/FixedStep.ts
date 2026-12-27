import { BoatConfig } from '../boat/BoatConfig'

export class FixedStep {
  private remaining = 0
  dropped = 0
  get alpha() { return this.remaining }
  reset() { this.remaining=0; this.dropped=0 }

  // Accumulate in ticks. Keep the fractional remainder after a stall but
  // never advance water time for ticks that the rigid body did not execute.
  advance(seconds:number, tick:()=>void) {
    this.remaining += Math.max(0,seconds)*BoatConfig.hz
    const due=Math.floor(this.remaining+1e-9)
    this.remaining=Math.max(0,this.remaining-due)
    const steps=Math.min(due,BoatConfig.catchUp)
    this.dropped+=due-steps
    for (let i=0;i<steps;i++) tick()
    return steps
  }
}
