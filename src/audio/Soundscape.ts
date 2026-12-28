import type { PerspectiveCamera } from 'three/webgpu'
import { limit, saturate } from '../boat/BoatConfig'
import type { Simulation } from '../boat/Simulation'
import type { ModeManager } from '../gameplay/ModeManager'
import { gateRadius } from '../gameplay/Voyage'
import type { View } from '../gameplay/CameraRig'
import { period,width } from '../ocean/BreakingWave'
import type { WakeTrail } from '../ocean/WakeTrail'
import { waveSample } from '../ocean/WaveField'
import { extent,region,samples,spacing } from '../world/WorldSeed'
import { feed } from './Mix'
import type { Effect } from './Effects'

export class Emitter {
  gain=0
  pan=0
  distance=Infinity
  constructor(readonly radius:number,readonly near:number) {}
  locate(camera:PerspectiveCamera,x:number,y:number,z:number) {
    const p=camera.position,m=camera.matrixWorld.elements
    const dx=x-p.x,dy=y-p.y,dz=z-p.z
    const d=this.distance=Math.sqrt(dx*dx+dy*dy+dz*dz)
    // Camera right works in chase, banked helm and free orbit. The
    // destination StereoPannerNode applies equal-power stereo panning.
    this.pan=limit((dx*m[0]+dy*m[1]+dz*m[2])/Math.max(2,d),.94)
    const fade=saturate((this.radius-d)/(this.radius-this.near))
    this.gain=fade*fade*(3-2*fade)*Math.min(1,this.near/Math.max(1,d))
  }
}

function beachPoints() {
  // Downsample actual sea-level crossings once. Keep the closest audible
  // shoreline, rather than attaching the surf to an island's centre.
  const points:number[]=[]
  for(const a of region.islands) for(let j=1;j<samples-1;j+=4) for(let i=1;i<samples-1;i+=4) {
    const k=i+j*samples
    if(Math.abs(a.heights[k]!)<1.3) points.push(a.x+i*spacing-extent,a.z+j*spacing-extent)
  }
  return new Float32Array(points)
}

export class ContactSounds {
  private next=0
  private armed=true
  private nextKnock=0
  private inverted=false
  private reverse=false
  strength=0
  reset() {
    this.next=this.nextKnock=0
    this.armed=true
    this.inverted=this.reverse=false
  }
  // Called at 120 Hz. Latch the leading edge even if the impact occupies
  // only one of several physics steps in a rendered frame.
  step(sim:Simulation,buoy:number):Effect|undefined {
    const s=sim.state,p=sim.previous,t=s.seconds
    const dive=s.capsized&&!this.inverted,gear=s.reverse!==this.reverse
    this.inverted=s.capsized
    this.reverse=s.reverse
    if(dive) {this.strength=1;this.next=t+.48;return 'dive'}
    const collision=Math.hypot(s.velocity.x-p.velocity.x,s.velocity.z-p.velocity.z)
    if((buoy>0 || collision>2.1) && t>=this.nextKnock) {
      this.nextKnock=t+.48
      this.next=t+.14
      this.strength=.27+.73*Math.sqrt(saturate((buoy||collision)/14))
      return 'knock'
    }
    if(s.impact>2 && s.landings!==p.landings) {
      this.strength=.28+.72*saturate(s.impact/15)
      this.next=t+.37
      this.armed=false
      return 'landing'
    }
    if(gear) {this.strength=.46;return 'gear'}
    let closing=0
    for(let i=0;i<6;i++) {
      const hit=sim.touches[i]!
      if(hit.depth>0) closing=Math.max(closing,hit.closing)
    }
    if(closing<1.2) this.armed=true
    if(t>=this.next && this.armed && closing>2.65 && !s.capsized) {
      this.next=t+.22
      this.armed=false
      this.strength=.15+.59*saturate((closing-2.65)/9)
      return 'slap'
    }
  }
}

export class Soundscape {
  readonly drive=feed()
  readonly engine=new Emitter(95,12)
  readonly bow=new Emitter(65,13)
  readonly trail=new Emitter(58,10)
  private readonly tailWater=waveSample()
  readonly breaker=new Emitter(148,32)
  readonly shore=new Emitter(205,42)
  readonly waterfall=new Emitter(175,29)
  readonly distant=new Emitter(530,76)
  readonly bell=new Emitter(106,19)
  readonly gull=new Emitter(320,85)
  readonly life=new Emitter(180,42)
  readonly thunder=new Emitter(2400,650)
  readonly contact=new ContactSounds()
  private readonly coast=beachPoints()
  private readonly buoys=region.islands.flatMap(a=>a.channel)
  private readonly axis={crest:0,weight:0}
  engineGain=0
  cutoff=20000
  engineCutoff=20000
  submerged=false

  reset() {
    this.contact.reset()
  }
  update(game:ModeManager,wake:WakeTrail,camera:PerspectiveCamera,view:View) {
    const {state:s,frame}=game.sim,{sky}=game,t=s.seconds,p=s.position,q=s.rotation
    const listener=camera.position,f=this.drive
    const speed=Math.hypot(s.velocity.x,s.velocity.z),run=saturate(speed/22)
    const helm=view==='helm',drone=view==='drone'
    const water=frame.support(listener.x,listener.y,listener.z,t)
    this.submerged=s.capsized || listener.y<water.height-.12
    f.dive=Number(this.submerged)
    this.cutoff=this.submerged?490:helm?9200:drone?11700:19800
    const ax=2*(q.x*q.z+q.w*q.y),ay=2*(q.y*q.z-q.w*q.x),az=1-2*(q.x*q.x+q.y*q.y)
    this.engine.locate(camera,p.x+3*ax,p.y+3*ay,p.z+3*az)
    this.bow.locate(camera,p.x-2.6*ax,p.y-2.6*ay,p.z-2.6*az)
    this.engineGain=this.engine.gain*(helm?.7:drone?.72:1)*(s.capsized?.17:1)
    this.engineCutoff=(650+3960*saturate(s.engineRPM/6100)+s.engineLoad*1200)*(helm?.55:drone?.65:1)
    f.rpm=s.engineRPM
    f.load=s.engineLoad
    f.drive=Math.abs(s.throttle)
    f.boost=s.trim*f.drive
    f.reverse=Number(s.reverse)*f.drive
    f.sea=saturate(s.gain/1.32)
    f.roll=saturate(.3+.09*water.height+.16*water.velocity.y)
    const along=listener.x*frame.fx+listener.z*frame.fz
    const side=limit(listener.x*frame.fz-listener.z*frame.fx,width*.8)
    const train=Math.round((along-frame.travel(t))/period)
    const a=frame.axis(side,t,train,this.axis)
    this.breaker.locate(camera,frame.fz*side+frame.fx*a.crest,4,-frame.fx*side+frame.fz*a.crest)
    f.crest=saturate(a.weight*.94+.55*s.lip+.82*s.wash)
    // Only the forward stations produce bow hiss. Stern lift and motor
    // ventilation must not keep the spray audible when the nose clears.
    let spray=0
    for(let i=0;i<6;i++) {
      const hit=game.sim.touches[i]!
      if(hit.depth>0) spray+=saturate(hit.depth/.12)*saturate(Math.abs(hit.speed)/22)
    }
    f.turn=s.rudder*run
    f.hiss=this.bow.gain*Math.min(run,spray*.44)*(1+.48*Math.abs(f.turn))*(helm?1.24:1)
    f.bowPan=this.bow.pan
    const tail=wake.count?wake.recent(Math.min(wake.count-1,5)):null
    f.bubbles=f.wakePan=0
    if(tail) {
      const water=frame.field.sample(tail.x,tail.z,t,this.tailWater)
      this.trail.locate(camera,tail.x,water.height,tail.z)
      f.wakePan=this.trail.pan
      f.bubbles=this.trail.gain*tail.energy*saturate(1-(t-tail.time)/2.7)*(helm?.58:1)
    }
    const wind=4.8*sky.wind
    const apparent=Math.hypot(s.velocity.x-.39*wind,s.velocity.z-.92*wind)
    f.wind=saturate(apparent/33+sky.storm*.29)*(helm?.54:drone?1.12:1)
    f.rain=saturate((sky.storm-.22)/.78)*(helm?.72:1)
    this.locateWorld(game,camera)
  }

  private locateWorld(game:ModeManager,camera:PerspectiveCamera) {
    const {x,z}=camera.position,{trip}=game,t=game.sim.state.seconds
    const coast=this.coast
    let shoreX=0,shoreZ=0,best=Infinity
    for(let i=0;i<coast.length;i+=2) {
      const dx=coast[i]!-x,dz=coast[i+1]!-z,d=dx*dx+dz*dz
      if(d<best) {best=d;shoreX=x+dx;shoreZ=z+dz}
    }
    this.shore.locate(camera,shoreX,0,shoreZ)
    this.drive.shore=.62+.54*this.drive.sea
    const arch=region.islands[2]!
    this.waterfall.locate(camera,arch.x-10,8,arch.z+30)
    let bellX=0,bellZ=0
    best=Infinity
    for(const b of this.buoys) {
      const d=(x-b.x)**2+(z-b.z)**2
      if(d<best) {best=d;bellX=b.x;bellZ=b.z}
    }
    const gate=trip.mode==='trial'?trip.gates[trip.passed]:undefined
    if(gate) {
      const sign=(x-gate.x)*gate.fz-(z-gate.z)*gate.fx>0?1:-1
      const bx=gate.x+sign*gate.fz*gateRadius,bz=gate.z-sign*gate.fx*gateRadius
      if((x-bx)**2+(z-bz)**2<best) {bellX=bx;bellZ=bz}
    }
    this.bell.locate(camera,bellX,1.7,bellZ)
    // A passing outboard, circling gull and surfacing pod occupy finite
    // world-space paths. They fade out naturally on departure offshore.
    this.distant.locate(camera,205*Math.cos(.048*t)+72,1,230*Math.sin(.048*t)-74)
    this.drive.pass=.5+.5*Math.sin(.22*t)
    this.gull.locate(camera,shoreX+58*Math.cos(t*.21),18,shoreZ+54*Math.sin(t*.21))
    this.life.locate(camera,51*Math.cos(t*.13)-18,1,60*Math.sin(t*.13)-24)
    this.thunder.locate(camera,-784,154,-756)
  }
}
