import { feed, type Command, type Feed } from './Mix'

const tau=2*Math.PI
const clamp=(v:number)=>Math.max(0,Math.min(1,v))

// Independent turbulent pressure bands. Coefficients are matched to the
// device sample rate once, outside the sample loop.
class Turbulence {
  bass=0
  body=0
  air=0
  grain=0
  private readonly a:number
  private readonly b:number
  private readonly c:number
  constructor(private seed:number,rate:number) {
    this.a=1-Math.exp(-tau*97/rate)
    this.b=1-Math.exp(-tau*810/rate)
    this.c=1-Math.exp(-tau*4300/rate)
  }
  next() {
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0
    this.grain=this.seed/2147483648-1
    this.air+=(this.grain-this.air)*this.c
    this.body+=(this.air-this.body)*this.b
    this.bass+=(this.body-this.bass)*this.a
  }
}

// The ignition order spans two revolutions of a four-stroke six.
// Integrate shaft phase, never restart a sample when the revs change.
class Outboard {
  private shaft=0
  private whine=0
  private flutter=0
  private pressure=0
  private exhaust=0
  private induction=0
  private cylinder=0
  private firing=1
  private ignition=0
  private running=false
  private readonly fire=[1,.85,1.06,.91,.96,.82]
  private readonly step:number
  constructor(rate:number) { this.step=1/rate }
  start() { this.running=true }
  stop() { this.running=false }
  sample(f:Feed,n:Turbulence) {
    const dt=this.step
    this.ignition=clamp(this.ignition+dt*(this.running?2.25:-3.9))
    if(!this.ignition) return 0
    const gas=f.drive,rpm=f.rpm*(.24+.76*this.ignition),rev=clamp((rpm-750)/5100)
    this.flutter+=(n.body-this.flutter)*dt*105
    const turns=rpm*dt/60*(1+this.flutter*(.83-.32*rev))
    this.shaft+=turns
    if(this.shaft>=2) this.shaft-=2
    const index=Math.floor(3*this.shaft)
    if(index!==this.cylinder) {
      this.cylinder=index
      this.firing=this.fire[index]!*(1+n.grain*(.24-.14*rev))
    }
    const phase=tau*(3*this.shaft-index)
    const pulse=1/(1+29*(1-Math.cos(phase)))
    const push=(pulse-.13)*this.firing
    const crank=Math.sin(tau*this.shaft)
    this.pressure+=(push-this.pressure)*Math.min(.86,(2370+5000*rev)*dt)
    this.exhaust+=(this.pressure-this.exhaust)*Math.min(.8,1490*dt)
    const idle=(.18*crank+.55*this.exhaust+n.bass*.68)*(1-rev)
    const mid=.52*this.pressure+.17*Math.sin(phase+.43*crank)+.13*crank
    const high=(.15*Math.sin(2*phase+.58*crank)+push*.34+n.air*(.14+.56*pulse))*rev
    const intake=n.body*(.2+.65*pulse)+n.air*(.06+rev*.21)
    this.induction+=(intake-this.induction)*Math.min(.87,(2300+rev*12600+gas*3500)*dt)
    this.whine+=turns*9.46
    this.whine-=Math.floor(this.whine)
    const gear=Math.sin(tau*this.whine)*(.075*f.reverse+.033*f.boost)
    const bark=idle*.32+mid*(.35+.29*f.load)+high*.49+this.induction*(.55+gas*.47)+gear
    const gain=.42+.25*gas+.12*f.load+.06*f.boost
    const burble=n.bass*(.35+.54*f.load)+this.flutter*(1.2+2*pulse)
    return (bark+this.exhaust*.48+burble)*gain*this.ignition*clamp(rpm/320)
  }
}

class Surface {
  private bubble=0
  private bubblePhase=0
  private bubbleHz=0
  private drop=0
  private dropPhase=0
  private dropHz=0
  private readonly bubbleDecay:number
  private readonly dropDecay:number
  private readonly scale:number
  readonly water:Turbulence
  readonly weather:Turbulence
  constructor(private readonly rate:number,seed:number) {
    this.water=new Turbulence(seed,rate)
    this.weather=new Turbulence(seed+47,rate)
    this.bubbleDecay=Math.exp(-92/rate)
    this.dropDecay=Math.exp(-360/rate)
    this.scale=1/rate
  }

  ocean(f:Feed,surge:number,hissGain:number,washGain:number) {
    const n=this.water
    n.next()
    const wash=f.bubbles+.7*f.dive
    // Cavitation and submerged bubbles chirp upward as their radius falls.
    if(n.grain>1-wash*430*this.scale) {
      this.bubbleHz=(340+Math.abs(n.body)*4800)*tau*this.scale
      this.bubblePhase=0
      this.bubble=.045+Math.abs(n.air)*.115
    }
    this.bubble*=this.bubbleDecay
    this.bubblePhase+=this.bubbleHz*(1.14-this.bubble)
    const bed=(n.bass*.83+n.body*.24+n.air*.039)*(.36+.51*f.sea+f.roll*.37)*surge
    const hiss=(n.grain*.067+n.air*.17+n.body*.21)*hissGain
    return bed+hiss+washGain*(n.body*.28+n.bass*.51+this.bubble*Math.sin(this.bubblePhase))
  }

  sky(f:Feed,gust:number) {
    const n=this.weather
    n.next()
    if(n.grain>1-285*f.rain/this.rate) {
      this.drop=.038+.31*Math.abs(n.air)
      this.dropHz=(1500+Math.abs(n.body)*11600)*tau*this.scale
      this.dropPhase=0
    }
    this.dropPhase+=this.dropHz
    this.drop*=this.dropDecay
    const rain=(n.air*.185+n.grain*.029+Math.sin(this.dropPhase)*this.drop)*f.rain
    return rain+(n.bass*1.06+n.body*.24+n.air*.043)*f.wind*gust
  }
}

// Seven fixed stems, no sampled loops and no heap allocation in render().
export class Synthesis {
  private current=feed()
  private target=feed()
  private readonly names=Object.keys(this.current) as (keyof Feed)[]
  private readonly motor:Outboard
  private readonly engineNoise:Turbulence
  private readonly left:Surface
  private readonly right:Surface
  private readonly breakers:Turbulence
  private readonly shore:Turbulence
  private readonly falls:Turbulence
  private clock=0
  private distant=0
  constructor(private readonly rate:number) {
    this.motor=new Outboard(rate)
    this.left=new Surface(rate,321)
    this.right=new Surface(rate,879)
    this.engineNoise=new Turbulence(4933,rate)
    this.breakers=new Turbulence(238,rate)
    this.shore=new Turbulence(73991,rate)
    this.falls=new Turbulence(733,rate)
  }
  command(c:Command) {
    if(c.type==='drive') this.target=c.values
    else if(c.type==='ignite') this.motor.start()
    else this.motor.stop()
  }
  render(out:Float32Array[][]) {
    const engine=out[0]![0]!,sea=out[1]!,crest=out[2]![0]!,wind=out[3]!
    const beach=out[4]![0]!,cascade=out[5]![0]!,boat=out[6]![0]!
    const t=this.clock,dt=engine.length/this.rate,f=this.current
    const lag=1-Math.exp(-32*dt)
    // RPM changes phase increments only. Other parameters modulate noise.
    for(let i=0;i<this.names.length;i++) {
      const k=this.names[i]!
      f[k]+=(this.target[k]-f[k])*lag
    }
    const surge=.81+.19*Math.sin(t*1.22)+.14*Math.sin(t*2.01)
    const gust=.78+.14*Math.sin(t*1.35)+.15*Math.sin(t*4.53)
    const curl=.94+.15*Math.sin(t*3.7)+.13*Math.sin(t*1.9)
    const surf=.47+.53*Math.sin(t*1.13+.61*Math.sin(t*.49))
    const pass=tau*(72+f.pass*23+Math.sin(.95*t)*3)/this.rate
    // Balance only the localized spray and prop wash. Leave the rolling
    // sea and submerged bubbles around the listener during turns.
    const hissL=f.hiss*Math.sqrt(1-f.bowPan),hissR=f.hiss*Math.sqrt(1+f.bowPan)
    const washL=f.bubbles*Math.sqrt(1-f.wakePan)+.7*f.dive
    const washR=f.bubbles*Math.sqrt(1+f.wakePan)+.7*f.dive
    const l=this.left,r=this.right,b=this.breakers,s=this.shore,w=this.falls
    for(let i=0;i<engine.length;i++) {
      this.engineNoise.next()
      engine[i]=this.motor.sample(f,this.engineNoise)
      sea[0]![i]=l.ocean(f,surge,hissL,washL)
      sea[1]![i]=r.ocean(f,1.65-surge*.84,hissR,washR)
      wind[0]![i]=l.sky(f,gust)
      wind[1]![i]=r.sky(f,gust)
      b.next();s.next();w.next()
      crest[i]=(b.bass*2.34+b.body*.57+b.air*.16)*f.crest*curl
      beach[i]=(s.bass*.92+s.body*.42+s.air*.19)*(.21+surf*surf*.95)*f.shore
      cascade[i]=w.body*.5+w.air*.19+w.bass*1.48
      this.distant+=pass
      if(this.distant>=tau) this.distant-=tau
      boat[i]=Math.sin(this.distant)*.122+Math.sin(this.distant*3)*.068+b.bass*.64
    }
    this.clock+=dt
  }
}
