import { BoatConfig, stepSeconds as dt } from '../boat/BoatConfig'
import type { BoatState } from '../boat/BoatState'
import { period, type BreakerFrame } from '../ocean/BreakingWave'
import type { Mode } from './ModeManager'

const hz=BoatConfig.hz
export const challengeSeconds=120, trialSeconds=60, trialSeed=0x76b0
export const gateRadius=15
export type Outcome='survived'|'swamped'|'wrecked'|'timeout'|'finished'
type EventName=Outcome|'gate'|'miss'|'crash'|'capsize'|'recovered'|'launch'|'land'|'carve'|'crest'|'face'
export interface RunEvent {tick:number,kind:EventName,value:number}

// Leg bearings relative to the initial bow. Equal leg lengths keep the
// time budget comparable. Each gate bisects the arrival and exit headings.
const bearings=[
  [0,24,42,14,-24,-42,-14,23],
  [0,-32,-10,28,44,10,-28,-46],
  [0,32,6,-33,-5,34,8,-30],
] as const
export const courseCount=bearings.length
export function isCourse(seed:number) {
  return Number.isInteger(seed) && seed>=trialSeed && seed<trialSeed+courseCount
}

export class Voyage {
  mode:Mode='free'
  get challenge() { return this.mode==='wave' }
  get finished() { return this.outcome!==null }
  get score() { return this.mode==='trial'?this.passed:Math.floor(this.points) }
  outcome:Outcome|null=null
  distance=0
  best=0
  courseSeed=trialSeed
  readonly gates=bearings[0].map(()=>({x:0,z:0,fx:0,fz:0}))
  passed=0
  readonly splits:number[]=[]
  readonly events:RunEvent[]=[]
  readonly trail=Array.from({length:160},()=>({x:0,z:0}))
  trailCount=0
  head=0
  private lastX=0
  private lastZ=0
  private mark=0
  private frame!:BreakerFrame
  private tick=0

  energy=100
  combo=1
  maxCombo=1
  scoredDistance=0
  scoredSpeed=0
  faceTicks=0
  crestTicks=0
  airTicks=0
  landings=0
  crashes=0
  action=''
  until=0
  private points=0
  private driven=-Infinity
  private chainUntil=0
  private recoverUntil=0
  private capsized=false
  private air=0
  private stable=false
  onFace=false
  onCrest=false
  ahead=false
  private turn=0
  private turnCooldown=0
  private missed=false

  reset(s:BoatState,frame:BreakerFrame,mode:Mode,seed=trialSeed) {
    if(!isCourse(seed)) throw Error('Unknown course')
    this.courseSeed=seed
    this.frame=frame
    this.mode=mode
    this.outcome=null
    this.distance=this.best=this.head=this.trailCount=this.mark=this.tick=this.passed=0
    this.events.length=this.splits.length=0
    this.energy=100
    this.maxCombo=this.combo=1
    this.faceTicks=this.crestTicks=this.airTicks=this.landings=this.crashes=0
    this.scoredDistance=this.scoredSpeed=this.points=this.until=this.chainUntil=this.recoverUntil=0
    this.driven=-Infinity
    this.action=''
    this.air=this.turn=this.turnCooldown=0
    this.ahead=this.onFace=this.onCrest=this.capsized=this.stable=this.missed=false
    this.lastX=s.position.x
    this.lastZ=s.position.z
    const legs=bearings[seed-trialSeed]!
    let x=this.lastX,z=this.lastZ
    for(const [i,heading] of legs.entries()) {
      const gate=this.gates[i]!
      const a=heading*Math.PI/180
      const b=(heading+(legs[i+1]??heading))*Math.PI/360
      const length=i?116:72
      x+=length*(frame.fz*Math.sin(a)-frame.fx*Math.cos(a))
      z-=length*(frame.fx*Math.sin(a)+frame.fz*Math.cos(a))
      gate.x=x
      gate.z=z
      gate.fx=frame.fx*Math.cos(b)-frame.fz*Math.sin(b)
      gate.fz=frame.fz*Math.cos(b)+frame.fx*Math.sin(b)
    }
  }

  private log(kind:EventName,value=0) { this.events.push({tick:this.tick,kind,value}) }
  private end(reason:Outcome) {
    this.outcome=reason
    this.log(reason,this.score)
  }
  private flash(text:string) {
    this.action=text
    this.until=this.tick+Math.round(1.45*hz)
  }
  private trick(name:string,base:number) {
    this.combo=this.tick<this.chainUntil?Math.min(3,this.combo+.25):1
    this.maxCombo=Math.max(this.maxCombo,this.combo)
    this.chainUntil=this.tick+6*hz
    const bonus=Math.round(base*this.combo)
    this.points+=bonus
    this.flash(name+'  +'+bonus)
    return bonus
  }

  step(s:BoatState) {
    if(this.finished || s.tick<=this.tick) return false
    this.tick=s.tick
    const {x,z}=s.position
    const metres=Math.hypot(x-this.lastX,z-this.lastZ)
    this.best=Math.max(this.best,Math.hypot(s.velocity.x,s.velocity.z))
    this.distance+=metres
    if(this.distance>=this.mark) {
      const entry=this.trail[this.head]!
      entry.x=x
      entry.z=z
      this.head=(this.head+1)%this.trail.length
      this.trailCount=Math.min(this.trail.length,this.trailCount+1)
      this.mark=this.distance+1.5
    }
    let cue=false
    if(this.mode==='trial') cue=this.cross(s)
    if(this.challenge) cue=this.survive(s,metres)
    this.lastX=x
    this.lastZ=z
    return cue
  }

  private cross(s:BoatState) {
    const gate=this.gates[this.passed]!
    const {fx,fz}=gate
    const dx=s.position.x-gate.x,dz=s.position.z-gate.z
    const before=(this.lastX-gate.x)*fx+(this.lastZ-gate.z)*fz
    const after=dx*fx+dz*fz
    let hit=false
    if(before>0 && after<=0 && !s.capsized && s.health>0) {
      const t=before/(before-after)
      const edge=(dx+(this.lastX-s.position.x)*(1-t))*fz-(dz+(this.lastZ-s.position.z)*(1-t))*fx
      if(Math.abs(edge)<=gateRadius) {
        this.passed++
        this.splits.push(s.tick)
        this.log('gate',this.passed)
        this.flash('Gate '+this.passed+'  ·  '+s.seconds.toFixed(2)+' s')
        this.missed=false
        hit=true
      } else if(!this.missed) {
        this.log('miss',this.passed+1)
        this.missed=true
      }
    }
    if(after>0) this.missed=false
    if(this.missed) this.flash('Missed gate '+(this.passed+1)+'  ·  Circle back')
    if(this.passed===this.gates.length) this.end('finished')
    else if(s.health<=0) this.end('wrecked')
    else if(s.tick>=trialSeconds*hz) this.end('timeout')
    return hit
  }

  private survive(s:BoatState,metres:number) {
    const {frame,tick}=this
    const {x,y,z}=s.position,q=s.rotation
    const up=1-2*(q.x*q.x+q.z*q.z)
    const side=x*frame.fz-z*frame.fx
    const along=x*frame.fx+z*frame.fz
    const train=Math.round((along-frame.travel(s.seconds))/period)
    const axis=frame.axis(side,s.seconds,train)
    const gap=along-axis.crest
    const tumble=s.capsized && !this.capsized
    const crash=s.impact>24 && up<.68 && tick>=this.recoverUntil && !s.capsized
    if(tumble || crash) {
      this.crashes++
      this.energy-=tumble?28:16
      this.points=Math.max(0,this.points-(tumble?350:180))
      this.combo=1
      this.chainUntil=0
      this.recoverUntil=tick+2*hz
      this.stable=false
      this.log(tumble?'capsize':'crash',this.score)
      this.flash(tumble?'Capsized  ·  Righting hull':'Hard crash  ·  Combo lost')
    }
    if(this.capsized && !s.capsized) this.log('recovered')
    this.capsized=s.capsized
    if(tick>=this.chainUntil) this.combo=1

    // No points for bobbing in neutral, sliding backwards, uncontrolled
    // impacts, or an idle hull carried by the orbital velocity of a swell.
    if(s.throttle>.18 && !s.braking && !s.reverse) this.driven=tick
    const active=tick-this.driven<hz*1.5 && s.speed>3 && !s.reverse && !s.braking &&
      !s.capsized && up>.58 && tick>=this.recoverUntil && s.health>0
    const water=active && s.wet>.04 && !s.airborne && s.wash<.55
    let face=false,crest=false,cue=false
    const shoulder=axis.weight>.23 && Math.abs(gap)<23
    this.ahead=water && shoulder && gap>6 && s.velocity.x*frame.fx+s.velocity.z*frame.fz>frame.speed*.65
    if(water) {
      const n=frame.support(x,y,z,s.seconds).normal
      face=n.y<.945
      crest=axis.weight>.23 && Math.abs(gap)<6
      this.scoredDistance+=metres
      this.points+=metres*.55+Math.max(0,s.speed-this.scoredSpeed)*9
      this.scoredSpeed=Math.max(this.scoredSpeed,s.speed)
      if(face) this.faceTicks++
      if(crest) this.crestTicks++
      this.points+=dt*this.combo*((face?(shoulder?135:43):0)+(crest?160:0)+(this.ahead?95:0))
      if(face && !this.onFace) this.log('face')
      if(crest && !this.onCrest) this.log('crest')
    }
    this.onFace=face
    this.onCrest=crest
    const turning=(face||crest) && Math.abs(s.rudder)>.33 && Math.abs(s.omega.y)>.15
    this.turn=turning?this.turn+1:0
    if(this.turn>=hz*.18 && tick>=this.turnCooldown) {
      this.log('carve',this.trick('Carve',85))
      this.turnCooldown=tick+2*hz
      cue=true
    }

    // Hold airtime in escrow until a controlled re-entry. A separating
    // hull has no sustained force contact and generates just one landing.
    if(s.airborne) {
      if(!this.air) {
        this.stable=active
        if(active) this.log('launch')
      }
      this.air++
      if(up<.56 || s.capsized || s.reverse || tick<this.recoverUntil) this.stable=false
    } else if(this.air) {
      if(this.stable && this.air>=hz*.32 && s.impact<18 && up>.86 && s.wash<.5 &&
          s.speed>2 && !s.capsized && s.health>0) {
        this.airTicks+=this.air
        this.landings++
        const seconds=this.air/hz
        const value=(60+seconds*65)*(Math.abs(side)>80?.38:1)
        this.log('land',this.trick('Clean landing  ·  '+seconds.toFixed(1)+' s',value))
        this.energy+=Math.abs(side)<68?5:1.5
        cue=true
      }
      this.air=0
    }

    // Arcade survival reserve, separate from Rapier hull damage. Passing
    // through spray costs little. Lingering in aerated water is expensive.
    const stalled=tick>2*hz && tick-this.driven>2*hz
    const cost=1+(stalled?5:0)+s.wash*6+s.lip*1.5+(Math.abs(side)>80?1.65:0)
    this.energy=Math.min(100,Math.max(0,this.energy+dt*((face?3.1:0)+(crest?14:0)+(this.ahead?6:0)-cost)))
    if(s.health<=0) this.end('wrecked')
    else if(!this.energy) this.end('swamped')
    else if(tick>=challengeSeconds*hz) this.end('survived')
    return cue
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
