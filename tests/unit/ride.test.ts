import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three/webgpu'
import { beforeAll, describe, expect, it } from 'vitest'
import { BoatConfig as c, contacts, drag, idle, pressure, stepSeconds, type Controls } from '../../src/boat/BoatConfig'
import { initPhysics, Simulation } from '../../src/boat/Simulation'
import { FixedStep } from '../../src/core/FixedStep'
import { BreakerFrame } from '../../src/ocean/BreakingWave'
import { WaveField, type Sea } from '../../src/ocean/WaveField'

beforeAll(async()=>initPhysics())
function sim(sea:Sea='calm',heading=27) {
  return new Simulation(new BreakerFrame(new WaveField(sea),heading))
}
function flat() {
  const boat=sim('calm',0)
  boat.frame.field.gain=0
  boat.reset()
  return boat
}
function advance(boat:Simulation,seconds:number,input:Partial<Controls>={}) {
  const controls={...idle,...input}
  for(let i=0;i<seconds*c.hz;i++) boat.step(controls)
}
const gas={...idle,gas:true}

describe('S76 pressure and contact',()=>{
  it('balances weight at the design draft, resists compression and slip, caps extreme loads',()=>{
    let force=0
    for(const {area,y,z,share} of contacts) {
      const load=(d:number,v:number,speed=0)=>pressure(d,area,share,v,speed,0,z,false)
      const still=load(-c.restHeight-y,0)
      force+=still
      expect(load(-.1,-100)).toBe(0)
      expect(load(-c.restHeight-y,1)).toBeLessThan(still)
      expect(load(-c.restHeight-y,-1)).toBeGreaterThan(still)
      expect(load(-c.restHeight-y,0,19)).toBeGreaterThan(still)
      expect(load(40,-500,100)).toBeLessThanOrEqual(c.maxPressure*c.mass*share)
    }
    expect(force).toBeCloseTo(c.mass*c.gravity,6)
    for(const v of [-8,8]){
      expect(drag(v,false,false)*v).toBeLessThan(0)
      expect(drag(v,true,false)*v).toBeLessThan(drag(v,false,false)*v)
    }
  })
  it('settles from a drop, damps roll and holds the S76 waterline',()=>{
    const boat=flat(), s=boat.state
    boat.body.setTranslation({...s.position,y:1.3},true)
    boat.body.setAngvel({x:.25,y:0,z:.86},true)
    advance(boat,9)
    expect(s.position.y).toBeCloseTo(c.restHeight,2)
    expect(Math.abs(s.velocity.y)).toBeLessThan(.01)
    expect(s.omega.length()).toBeLessThan(.01)
    expect(s.rotation.angleTo(new Quaternion())).toBeLessThan(.04)
    expect(boat.body.mass()).toBeCloseTo(c.mass)
    boat.dispose()
  })
  it('holds the mean loaded waterline on the moving Calm sea without throttle',()=>{
    const boat=sim('calm'), s=boat.state
    advance(boat,5)
    let sum=0,peak=0
    const count=15*c.hz
    for(let i=0;i<count;i++) {
      boat.step(idle)
      const surface=boat.frame.field.sample(s.position.x,s.position.z,s.seconds)
      const error=s.position.y-surface.height-c.restHeight
      sum+=error
      peak=Math.max(peak,Math.abs(error))
    }
    expect(Math.abs(sum/count)).toBeLessThan(.05)
    expect(peak).toBeLessThan(.2)
    expect(s.launches).toBe(0)
    boat.dispose()
  })
  it('shares the moving surface with the renderer, including the shoulder and the air gap',()=>{
    const frame=new BreakerFrame(new WaveField('big'))
    for(const t of [0,2,10,31]) for(const side of [0,39,75]) for(const q of [-29,-14,-2,16,24,32]) {
      const p=frame.point(side,q,t)
      const w=frame.support(p.x,p.y,p.z,t)
      expect(w.height).toBeCloseTo(p.y,3)
      const next=frame.support(p.x+.0002,p.y,p.z,t+.0002)
      expect(Math.abs(next.height-w.height)).toBeLessThan(.02)
    }
    const p=frame.point(0,3,0)
    const under=frame.support(p.x,p.y-3,p.z,0)
    expect(under.height).toBeLessThan(p.y-3)
    expect(frame.support(p.x,p.y+.01,p.z,0).height).toBeCloseTo(p.y,3)
    const p2=frame.point(29,-5,3)
    const w=frame.support(p2.x,p2.y,p2.z,3)
    const derivative=(frame.support(p2.x,p2.y,p2.z,3.01).height-frame.support(p2.x,p2.y,p2.z,2.99).height)/.02
    expect(Math.abs(derivative-w.velocity.y)).toBeLessThan(.18)
  })
  it('takes off from moving water under thrust and returns under gravity with bounded velocity changes',()=>{
    const boat=sim('big'), s=boat.state
    let longest=0,peak=0,wash=0,maxDelta=0,freeFall=false
    for(let i=0;i<18*c.hz;i++) {
      boat.step(gas)
      const dv=s.velocity.y-boat.previous.velocity.y
      if(s.airborne && !s.lip && !s.wash && Math.abs(dv+stepSeconds*c.gravity)<.015) freeFall=true
      maxDelta=Math.max(maxDelta,dv)
      longest=Math.max(longest,s.flight)
      peak=Math.max(peak,s.impact)
      wash=Math.max(wash,s.wash)
    }
    console.info('Crest trace',{longest,peak,wash,maxDelta,landings:s.landings})
    expect(longest).toBeGreaterThan(.25)
    expect(peak).toBeGreaterThan(1)
    expect(freeFall).toBe(true)
    expect(s.landings).toBeGreaterThan(0)
    expect(wash).toBeGreaterThan(.1)
    expect(maxDelta).toBeLessThan(c.maxSlam+1.5)
    boat.dispose()
  })
  it('lets the lip push a dry hull in the direction of wave travel',()=>{
    for(const heading of [27,112,-53]) {
      const boat=sim('big',heading)
      const {frame,state:s}=boat
      const peak=frame.point(0,0,0)
      boat.body.setTranslation({...peak,y:peak.y+1.25},true)
      boat.step(idle)
      expect(s.wet).toBe(0)
      expect(s.lip).toBeGreaterThan(.5)
      expect(s.wash).toBe(0)
      const speed=frame.fx*s.velocity.x+frame.fz*s.velocity.z
      expect(speed).toBeCloseTo(s.lip*12*stepSeconds,4)
      boat.dispose()
    }
  })
  it('reduces damage when bracing for the same hard landing',()=>{
    const drop=(brace:boolean)=>{
      const boat=flat(), s=boat.state
      boat.body.setTranslation({...s.position,y:23},true)
      advance(boat,4,{brace})
      expect(s.landings).toBe(1)
      expect(Math.abs(s.velocity.y)).toBeLessThan(.2)
      const damage=100-s.health
      boat.dispose()
      return damage
    }
    const normal=drop(false), braced=drop(true)
    expect(normal).toBeGreaterThan(1)
    expect(braced).toBeGreaterThan(0)
    expect(braced).toBeLessThan(normal/2)
  })
  it('rights an inverted hull using restoring torque with no position reset',()=>{
    const boat=flat()
    boat.body.setRotation({x:0,y:0,z:1,w:0},true)
    boat.step(idle)
    expect(boat.state.capsized).toBe(true)
    expect(boat.state.health).toBeLessThan(100)
    advance(boat,8)
    expect(boat.state.capsized).toBe(false)
    expect(new Vector3(0,1,0).applyQuaternion(boat.state.rotation).y).toBeGreaterThan(.98)
    expect(boat.state.position.y).toBeCloseTo(.29,1)
    boat.dispose()
  })
})

describe('drive, collisions and timing',()=>{
  it('brakes through neutral before engaging reverse and restores the spawn on reset',()=>{
    const boat=flat(), s=boat.state, start=s.position.clone()
    advance(boat,6,gas)
    expect(s.speed).toBeGreaterThan(13)
    advance(boat,.7,{brake:true})
    expect(s.throttle).toBe(0)
    expect(s.speed).toBeGreaterThan(0)
    expect(s.reverse).toBe(false)
    advance(boat,6,{brake:true})
    expect(s.speed).toBeLessThan(-3)
    expect(s.reverse).toBe(true)
    boat.reset()
    expect(s.tick).toBe(0)
    expect(s.position).toEqual(start)
    expect(boat.previous.position).toEqual(start)
    expect(s.velocity.length()).toBe(0)
    expect(s.health).toBe(100)
    boat.dispose()
  })
  it('turns both ways at speed, does not spin out, and braces to a stop',()=>{
    for(const steer of [-1,1]) {
      const boat=flat(), s=boat.state
      advance(boat,8,{gas:true,boost:true})
      const x=s.position.x
      advance(boat,2,{gas:true,steer})
      expect(steer*(s.position.x-x)).toBeGreaterThan(5)
      expect(steer*s.omega.y).toBeLessThan(-.2)
      expect(s.speed).toBeGreaterThan(10)
      advance(boat,6,{brace:true})
      expect(Math.abs(s.speed)).toBeLessThan(.2)
      expect(s.reverse).toBe(false)
      boat.dispose()
    }
  })
  it('stops the convex hull against a fixed test obstacle with CCD',()=>{
    const boat=flat(), s=boat.state
    const wall=s.position.z-36
    boat.world.createCollider(RAPIER.ColliderDesc.cuboid(16,6,.1).setTranslation(s.position.x,0,wall))
    let closest=100
    for(let i=0;i<6*c.hz;i++) {
      boat.step(gas)
      closest=Math.min(closest,s.position.z-wall)
    }
    expect(closest).toBeGreaterThan(3.7)
    expect(closest).toBeLessThan(4.8)
    expect(s.speed).toBeLessThan(1)
    boat.dispose()
  })
  it('bounds catch-up and interpolates from the previous tick',()=>{
    const clock=new FixedStep()
    let steps=0
    expect(clock.advance(1,()=>steps++)).toBe(c.catchUp)
    expect(clock.dropped).toBe(112)
    clock.advance(stepSeconds*1.5,()=>steps++)
    expect(steps).toBe(c.catchUp+1)
    expect(clock.alpha).toBeCloseTo(.5)
  })
  it('matches paired 60 Hz dispatch, 120 Hz single ticks and uneven frame schedules exactly',()=>{
    function run(fps:number) {
      const boat=sim('big'), clock=new FixedStep(), s=boat.state
      const trace:number[]=[]
      const tick=()=>{
        const t=s.tick
        boat.step({...idle,gas:t<1550,boost:t<400,steer:t<500?0:t<900?-1:1,brake:t>=1550})
        if(s.tick%120===0) trace.push(...s.position.toArray(),...s.rotation.toArray(),s.speed,s.health)
      }
      for(let i=0;i<20*fps;i++) clock.advance(1/fps,tick)
      expect(s.tick).toBe(20*c.hz)
      expect(clock.dropped).toBe(0)
      boat.dispose()
      return trace
    }
    const reference=run(60)
    for(const fps of [60,120,30,144]) expect(run(fps)).toEqual(reference)
  },20000)
  it('stays finite for ten simulated minutes of varied input at 120 Hz',()=>{
    const boat=sim('big'), s=boat.state
    let speed=0,omega=0,height=0
    const start=performance.now()
    for(let tick=0;tick<72000;tick++) {
      const phase=tick%4800
      boat.step({...idle,gas:phase<3900,brake:phase>=3900,boost:phase<1400,
        steer:phase<1500?0:phase<2900?1:-1,brace:phase>4500})
      speed=Math.max(speed,s.velocity.length())
      omega=Math.max(omega,s.omega.length())
      height=Math.max(height,Math.abs(s.position.y))
      if(!Number.isFinite(s.position.lengthSq()+s.rotation.lengthSq()+s.health+speed+omega)) {
        throw Error('Nonfinite state at tick '+tick)
      }
    }
    console.info('72,000 ticks',{msPerTick:(performance.now()-start)/72000,speed,omega,height,
      launches:s.launches,landings:s.landings,health:s.health})
    expect(speed).toBeLessThan(45)
    expect(omega).toBeLessThan(10)
    expect(height).toBeLessThan(45)
    expect(s.tick).toBe(72000)
    expect(s.landings).toBeGreaterThan(15)
    boat.dispose()
  },60000)
})
