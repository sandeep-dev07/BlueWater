import { Vector3 } from 'three/webgpu'
import { contacts, saturate, stepSeconds } from '../boat/BoatConfig'
import type { Simulation } from '../boat/Simulation'
import { period, spraySource, width } from './BreakingWave'
import type { Quality } from './OceanClipmap'
import { seed } from './WaveField'

export const sprayCaps={safe:800,balanced:2000,high:4000} as const

// Particle velocities are metres/second. A droplet keeps its launch velocity,
// whereas entrained mist approaches the wind velocity much faster.
class Drop {
  x=0; y=0; z=0
  vx=0; vy=0; vz=0
  born=0; life=0; radius=0; alpha=0; rotation=0
  mist=false
}

export class Spray {
  readonly pool:Drop[]
  readonly cap:number
  readonly scale:number
  private seed=seed
  private readonly acc=new Float64Array(contacts.length)
  private readonly source=spraySource()
  private readonly side=new Vector3()
  private cursor=0
  private slamTime=-1
  private slamPower=0
  count=0
  lensTime=-10
  lensStrength=0
  peakImpact=0
  crestDrops=0
  bursts=0

  constructor(quality:Quality) {
    this.cap=sprayCaps[quality]
    this.scale=this.cap/2000
    this.pool=Array.from({length:this.cap},()=>new Drop())
  }

  reset() {
    this.count=this.cursor=this.crestDrops=this.bursts=this.peakImpact=this.lensStrength=0
    this.lensTime=-10
    this.slamTime=-1
    this.slamPower=0
    this.acc.fill(0)
    this.seed=seed
  }

  private random() {
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0
    return this.seed/4294967296
  }

  private emit(time:number,x:number,y:number,z:number,vx:number,vy:number,vz:number,
    size:number,foam:number,crest=false) {
    if(this.count===this.cap) return
    const p=this.pool[this.count++]!
    const r=this.random()
    p.mist=this.random()<foam
    p.x=x; p.y=y; p.z=z
    p.vx=vx; p.vy=vy; p.vz=vz
    p.born=time
    p.life=(p.mist?.51+r*.54:.23+r*.38)*(crest?1.32:1)
    p.radius=(p.mist?.125+r*(crest?.265:.19):.007+.021*r*r)*size
    p.alpha=(p.mist?(crest?.26:.13):.67)*(.7+.5*this.random())
    p.rotation=this.random()*6.28
    if(crest) this.crestDrops++
  }

  private sea(sim:Simulation) {
    const {frame,state:s}=sim
    const {fx,fz,field}=frame
    const p=s.position, t=s.seconds
    if(field.gain<.5) return
    const source=this.source
    const along=p.x*fx+p.z*fz
    const train=Math.round((along-frame.travel(t))/period)
    const off=p.x*fz-p.z*fx
    const nearby=field.breaking>.1 && Math.abs(off)<width+35 &&
      Math.abs(along-frame.travel(t)-train*period)<68
    // Keep some headroom for re-entry even on top of a large crest.
    this.cursor+=(nearby?11:4)*this.scale
    while(this.cursor>=1) {
      this.cursor--
      if(this.count>this.cap*.79) continue
      if(nearby && this.random()<.77) {
        const a=off+(this.random()-.5)*85
        if(Math.abs(a)>=width) continue
        const wash=this.random()<.25
        const q=wash?14+this.random()*6:this.random()*4.2
        frame.sprayPoint(a,q,t,train,source)
        const gust=.5+.5*Math.sin(.86*a+.85*t+Math.cos(.52*a-t))
        const energy=source.weight*(.4+.63*gust+Math.abs(source.shape.liftSlope)*.7)
        if(energy<.26 || this.random()>energy) continue
        const v=frame.speed*(.64+.56*this.random())
        const cross=(this.random()-.5)*3
        this.emit(t,source.x,source.y+.09,source.z,fx*v+fz*cross,
          (wash?1:2.6)+energy*this.random()*4.6,fz*v-fx*cross,1.4+energy*1.55,.65,true)
      } else {
        const x=p.x+(this.random()-.5)*80,z=p.z+(this.random()-.5)*80
        const wave=field.sample(x,z,t,source.water)
        if(wave.height<1.65 || wave.steepness<.27 || this.random()>wave.foam+.16) continue
        // Avoid the region displaced by the separate folded sheet.
        if(nearby && Math.abs(x*fx+z*fz-frame.travel(t)-train*period)<33) continue
        this.emit(t,x,wave.height+.04,z,wave.velocity.x,1.1+this.random()*2.2+wave.velocity.y*.34,
          wave.velocity.z,1.35,.48,true)
      }
    }
  }

  step(sim:Simulation) {
    const s=sim.state, t=s.seconds
    // Dense active prefix. Swap a dead slot with the last live slot.
    for(let i=this.count-1;i>=0;i--) {
      const p=this.pool[i]!
      if(t-p.born>=p.life) {
        this.pool[i]=this.pool[--this.count]!
        this.pool[this.count]=p
      }
    }
    const slam=s.impact
    if(slam>4) {
      this.slamTime=t
      this.slamPower=saturate((slam-3)/12)
      this.bursts++
      this.peakImpact=Math.max(this.peakImpact,slam)
      if(slam>11 && t-this.lensTime>.72) {
        this.lensTime=t
        this.lensStrength=saturate((slam-10)/9)
      }
    }
    // The entry travels along the chines over several ticks. Keep emitting
    // at fresh contacts as the incoming swell rises past the first strike.
    const impact=this.slamPower*saturate(1-(t-this.slamTime)/.32)
    const burst=impact>0?impact*this.scale*(slam>4?168:33)/this.wetCount(sim):0
    const axis=this.side.set(1,0,0).applyQuaternion(sim.previous.rotation)
    for(let i=0;i<sim.touches.length;i++) {
      const h=sim.touches[i]!
      if(h.depth<=0) continue
      const probe=contacts[i]!, sign=Math.sign(probe.x)
      const v=Math.abs(h.speed)
      const run=saturate((v-1.3)/15)
      const strike=saturate((h.closing-1.7)/7)
      const cut=saturate((sign*h.slip+.6)/3)
      const aft=probe.z>2
      const bow=probe.z<-.5
      const load=saturate(h.depth/.1)
      const strength=run*(bow?1.32:aft?1.05:.8)+strike+cut*run*.6
      const rate=load*strength*235
      const amount=this.acc[i]!+rate*this.scale*stepSeconds+burst
      this.acc[i]=amount-Math.floor(amount)
      const outside=(bow?1.04:aft?1.07:1.18)-Math.abs(probe.x)
      for(let j=0;j<Math.floor(amount);j++) {
        const reach=(outside+this.random()*.16)*sign
        const throwSpeed=(1.1+run*5.6+strike*2+impact*7)*(.45+this.random()*.75)
        const lateral=throwSpeed*sign
        const carry=(.22+this.random()*.58)*(aft?.48:1)
        const x=h.x+axis.x*reach, z=h.z+axis.z*reach
        const lift=(.9+run*2.45+strike*2.2+impact*5.1)*(.35+this.random()*.87)
        const y=h.y+.035+this.random()*(.12+impact*.22)
        const rise=Math.max(0,Math.min(7,h.rise))*Math.min(1,impact*2+strike*.52)
        this.emit(t,x,y,z,s.velocity.x*carry+axis.x*lateral,
          lift+rise+Math.max(-1,s.velocity.y*.23),s.velocity.z*carry+axis.z*lateral,
          .72+run*.45+impact*1.64, .3+impact*.22)
        if(aft && !s.braking && s.throttle>.25 && this.random()<.68) {
          const across=sign*(probe.x*sign+this.random()*.32)
          this.emit(t,h.x-axis.x*across-axis.z*.53,y,h.z-axis.z*across+axis.x*.53,
            -s.velocity.x*.24+axis.x*sign,lift*.68,-s.velocity.z*.24+axis.z*sign,1.06,.4)
        }
      }
    }
    this.sea(sim)
  }

  private wetCount(sim:Simulation) {
    let n=0
    for(let i=0;i<sim.touches.length;i++) if(sim.touches[i]!.depth>0) n++
    return Math.max(n,1)
  }

  lens(time:number) {
    const a=(time-this.lensTime)/.68
    return a<0 || a>1?0:this.lensStrength*saturate(a*15)*(1-a)**2
  }
}
