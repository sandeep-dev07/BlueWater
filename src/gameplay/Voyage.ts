import { BoatConfig } from '../boat/BoatConfig'
import type { BoatState } from '../boat/BoatState'
import type { BreakerFrame } from '../ocean/BreakingWave'

export const gateRadius=10
export const challengeSeconds=90

// Only the fixed-step loop advances the trip log, clock and score. The
// course is a collection of navigation targets, never a path for the boat.
export class Voyage {
  challenge=false
  distance=0
  best=0
  score=0
  finished=false
  readonly rings=Array.from({length:32},()=>({x:0,z:0}))
  readonly trail=Array.from({length:160},()=>({x:0,z:0}))
  trailCount=0
  head=0
  private lastX=0
  private lastZ=0
  private mark=0

  reset(s:BoatState,frame:BreakerFrame,challenge=this.challenge) {
    this.challenge=challenge
    this.finished=false
    this.distance=this.best=this.score=this.head=this.trailCount=this.mark=0
    this.lastX=s.position.x
    this.lastZ=s.position.z
    for(let i=0;i<this.rings.length;i++) {
      const range=44+i*82
      const side=17*Math.sin(i*1.54)
      this.rings[i]!.x=this.lastX-frame.fx*range+frame.fz*side
      this.rings[i]!.z=this.lastZ-frame.fz*range-frame.fx*side
    }
  }

  step(s:BoatState) {
    if(this.finished) return false
    const {x,z}=s.position
    this.best=Math.max(this.best,Math.hypot(s.velocity.x,s.velocity.z))
    this.distance+=Math.hypot(x-this.lastX,z-this.lastZ)
    this.lastX=x
    this.lastZ=z
    if(this.distance>=this.mark) {
      const entry=this.trail[this.head]!
      entry.x=x
      entry.z=z
      this.head=(this.head+1)%this.trail.length
      this.trailCount=Math.min(this.trail.length,this.trailCount+1)
      this.mark=this.distance+1.5
    }
    if(!this.challenge) return false
    const target=this.rings[this.score]!
    const hit=Math.hypot(x-target.x,z-target.z)<=gateRadius
    if(hit) this.score++
    this.finished=s.tick>=challengeSeconds*BoatConfig.hz || s.health<=0 || this.score===this.rings.length
    return hit
  }
}

// Short local checkpoint chirp. Start the audio context only from a
// challenge menu gesture. Cancelling a cue prevents replay after resume.
export class GateCue {
  private context?:AudioContext
  private source:OscillatorNode|null=null
  get active() { return this.source!==null }
  get state() { return this.context?.state??'off' }

  unlock(enabled:boolean) {
    if(!enabled || !window.AudioContext) return
    const context=this.context??=new AudioContext()
    if(context.state!=='running') void context.resume()
  }
  quiet() {
    this.source?.stop()
    this.source=null
    if(this.context?.state==='running') void this.context.suspend()
  }
  play() {
    const ctx=this.context
    if(!ctx || ctx.state!=='running') return
    this.source?.stop()
    const osc=this.source=ctx.createOscillator()
    const amp=ctx.createGain()
    const t=ctx.currentTime
    osc.frequency.setValueAtTime(790,t)
    osc.frequency.exponentialRampToValueAtTime(1160,t+.09)
    amp.gain.setValueAtTime(0,t)
    amp.gain.linearRampToValueAtTime(.056,t+.008)
    amp.gain.exponentialRampToValueAtTime(.0001,t+.22)
    osc.connect(amp).connect(ctx.destination)
    osc.onended=()=>{
      osc.disconnect()
      amp.disconnect()
      if(this.source===osc) this.source=null
    }
    osc.start(t)
    osc.stop(t+.23)
  }
}
