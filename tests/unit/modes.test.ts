import { beforeAll, afterEach, expect, it } from 'vitest'
import { idle, type Controls } from '../../src/boat/BoatConfig'
import { initPhysics, Simulation } from '../../src/boat/Simulation'
import { FixedStep } from '../../src/core/FixedStep'
import { BreakerFrame } from '../../src/ocean/BreakingWave'
import { WaveField } from '../../src/ocean/WaveField'
import { ModeManager, replay, startTicks, type Mode } from '../../src/gameplay/ModeManager'
import { defaults, load, updateBest } from '../../src/gameplay/Records'
import { courseCount, gateRadius, trialSeconds } from '../../src/gameplay/Voyage'

beforeAll(initPhysics)
const boats:Simulation[]=[]
afterEach(()=>{ for(const b of boats) b.dispose();boats.length=0 })
const gas={...idle,gas:true}
function game(mode:Mode,launch=true) {
  const boat=new Simulation(new BreakerFrame(new WaveField('calm')))
  boats.push(boat)
  const m=new ModeManager(boat)
  m.menu()
  m.start(mode)
  m.ready()
  if(launch) advance(m,m.countdown)
  return m
}
function advance(m:ModeManager,n:number,input:Controls=idle) {
  for(let i=0;i<n;i++) m.step(input)
}

it('only advances while playing and locks the recovery state on device loss',()=>{
  const m=game('wave',false)
  expect(()=>m.menu()).toThrow()
  advance(m,80)
  m.pause(true)
  advance(m,1800,gas)
  expect(m.countdown).toBe(280)
  expect(m.sim.state.tick).toBe(0)
  m.pause(false)
  advance(m,280)
  advance(m,40,gas)
  m.pause(true)
  const frozen=m.trace()
  advance(m,2000,gas)
  expect(m.trace()).toEqual(frozen)
  m.lost()
  m.pause(false)
  advance(m,240)
  expect(m.phase).toBe('Recovery')
  expect(()=>m.start('free')).toThrow()
  expect(m.trace()).toEqual(frozen)
})

it('keeps the countdown, split tick and race deadline identical at 30, 60 and 144 Hz',()=>{
  const runs=[30,60,144].map(fps=>{
    const m=game('trial',false),clock=new FixedStep()
    const step=()=>m.step(gas)
    for(let f=0;f<fps*3;f++) clock.advance(1/fps,step)
    expect(m.countdown).toBe(0)
    expect(m.sim.state.tick).toBe(0)
    for(let f=0;f<fps*trialSeconds;f++) {
      if(f===fps*7) {
        m.pause(true)
        for(let i=0;i<fps*2;i++) clock.advance(1/fps,step)
        m.pause(false)
      }
      clock.advance(1/fps,step)
    }
    expect(m.trip.outcome).toBe('timeout')
    expect(m.trip.passed).toBe(1)
    expect(m.sim.state.tick).toBe(trialSeconds*120)
    expect(clock.dropped).toBe(0)
    return m.trace()
  })
  expect(runs[0]).toEqual(runs[1])
  expect(runs[2]).toEqual(runs[1])
},30000)

it('cycles three distinct curved courses, holds them on pause and reproduces every finish',()=>{
  const m=game('trial'),s=m.sim.state,{fx,fz}=m.sim.frame
  const paths=new Set<string>()
  const first=JSON.stringify(m.trip.gates)
  for(let i=0;i<courseCount;i++) {
    if(i) { m.start('trial'); m.ready(); advance(m,m.countdown) }
    const gates=m.trip.gates
    paths.add(JSON.stringify(gates))
    m.pause(true)
    advance(m,480,gas)
    expect(paths.has(JSON.stringify(gates))).toBe(true)
    m.pause(false)
    const turns=[]
    for(let j=0;j<gates.length;j++) {
      const g=gates[j]!,p=gates[j-1]??s.position
      const x=g.x-p.x,z=g.z-p.z
      expect(Math.hypot(x,z)).toBeCloseTo(j?116:72)
      expect(Math.hypot(g.fx,g.fz)).toBeCloseTo(1)
      turns.push(x*fz-z*fx)
    }
    expect(Math.max(...turns)).toBeGreaterThan(50)
    expect(Math.min(...turns)).toBeLessThan(-50)
    // A test-only driver uses digital steering pulses, updated at 15 Hz.
    while(!m.trip.finished) {
      const g=gates[m.trip.passed]!,q=s.rotation
      const dx=g.x-s.position.x,dz=g.z-s.position.z
      const yaw=Math.atan2(2*(q.x*q.z+q.w*q.y),1-2*(q.x*q.x+q.y*q.y))-Math.atan2(fx,fz)
      const error=yaw+Math.atan2(dx*fz-dz*fx,Math.max(23,-dx*fx-dz*fz))+.2*s.omega.y
      advance(m,8,{...gas,steer:Math.abs(error)>.038?Math.sign(error):0})
    }
    expect(m.trip.outcome).toBe('finished')
    expect(m.trip.splits).toHaveLength(8)
    expect(m.trip.events.some(e=>e.kind==='miss')).toBe(false)
    const data=m.trace()
    expect(replay(m.sim,data)).toEqual(data)
  }
  expect(paths.size).toBe(3)
  m.start('trial')
  expect(JSON.stringify(m.trip.gates)).toBe(first)
},30000)

it('requires the correct side, aperture and order and never scores a repeated crossing',()=>{
  const m=game('trial'),s=m.sim.state,r=m.trip
  const place=(index:number,d:number,side=0)=>{
    const g=r.gates[index]!
    const {fx,fz}=g
    s.tick++
    s.position.set(g.x+fx*d+fz*side,0,g.z+fz*d-fx*side)
    return r.step(s)
  }
  place(0,2,gateRadius+1)
  expect(place(0,-2,gateRadius+1)).toBe(false)
  expect(place(1,-1)).toBe(false)
  expect(place(0,2)).toBe(false)
  expect(place(0,-2)).toBe(true)
  expect(r.step(s)).toBe(false)
  place(0,2)
  expect(place(0,-2)).toBe(false)
  for(let i=1;i<r.gates.length;i++) {
    place(i,1)
    expect(place(i,-1)).toBe(true)
  }
  expect(r.outcome).toBe('finished')
  expect(r.splits).toHaveLength(8)
  const v=defaults()
  expect(updateBest(v,r)).toBe(true)
  expect(updateBest(v,r)).toBe(false)
  expect(v.trial).toBe(s.tick)
})

it('ignores drift, reverse and brake, awards top speed once, and banks controlled air only on landing',()=>{
  const m=game('wave'),s=m.sim.state,r=m.trip
  s.wet=.8
  s.speed=8
  function tick() {s.tick++;s.position.x+=.1;r.step(s)}
  for(let i=0;i<120;i++) tick()
  s.throttle=.8
  s.reverse=true
  tick()
  s.reverse=false
  s.braking=true
  tick()
  expect(r.score).toBe(0)
  s.braking=false
  tick()
  const start=r.score
  expect(start).toBeGreaterThanOrEqual(72)
  tick()
  expect(r.score-start).toBeLessThan(2)
  s.airborne=true
  s.wet=0
  const before=r.score
  for(let i=0;i<90;i++) tick()
  expect(r.score).toBe(before)
  s.airborne=false
  s.impact=11
  tick()
  expect(r.landings).toBe(1)
  expect(r.airTicks).toBe(90)
  expect(r.score).toBeGreaterThan(before)
  s.airborne=true
  for(let i=0;i<90;i++) tick()
  s.airborne=false
  s.impact=21
  tick()
  expect(r.crashes).toBe(0)
  expect(r.landings).toBe(1)
  s.impact=27
  s.rotation.set(.5,0,0,Math.sqrt(.75))
  tick()
  tick()
  expect(r.crashes).toBe(1)
  expect(r.score).toBeLessThan(before)
  expect(r.combo).toBe(1)
})

it('loses on deliberate idle with no points, restarts cleanly and replays two minutes of powered carving',()=>{
  const m=game('wave'),r=m.trip,s=m.sim.state
  advance(m,3600)
  expect(r.outcome).toBe('swamped')
  expect(r.distance).toBeGreaterThan(10)
  expect(r.score).toBe(0)
  expect(updateBest(defaults(),r)).toBe(false)
  m.start('wave')
  expect(m.phase).toBe('Loading')
  expect(r.events).toHaveLength(0)
  expect(r.energy).toBe(100)
  expect(m.countdown).toBe(startTicks)
  m.ready()
  advance(m,14400+startTicks,{...gas,steer:1})
  expect(r.outcome).toBe('survived')
  expect(s.tick).toBe(14400)
  expect(r.faceTicks).toBeGreaterThan(120)
  expect(r.crestTicks).toBeGreaterThan(0)
  expect(r.landings).toBeGreaterThan(2)
  expect(r.events.some(e=>e.kind==='carve')).toBe(true)
  expect(r.maxCombo).toBeGreaterThan(1)
  const v=defaults()
  expect(updateBest(v,r)).toBe(true)
  expect(v.wave).toBe(r.score)
  const trace=m.trace()
  advance(m,240)
  expect(m.trace()).toEqual(trace)
  expect(replay(m.sim,trace)).toEqual(trace)
},30000)

it('lets the physics right a tumbled hull and applies one capsize penalty per inversion',()=>{
  const m=game('wave'),s=m.sim.state
  advance(m,240,gas)
  const {score,energy}=m.trip
  m.sim.body.setRotation({x:0,y:0,z:1,w:0},true)
  advance(m,12)
  expect(m.trip.score).toBeLessThan(score)
  expect(m.trip.energy).toBeLessThan(energy-25)
  expect(m.trip.crashes).toBe(1)
  advance(m,900,gas)
  expect(s.capsized).toBe(false)
  expect(m.trip.events.some(e=>e.kind==='recovered')).toBe(true)
  m.start('wave')
  expect(s.health).toBe(100)
  expect(m.trip.crashes).toBe(0)
  expect(m.trip.score).toBe(0)
  expect(m.trip.energy).toBe(100)
  expect(s.tick).toBe(0)
})

it('runs past two minutes in free ride with no gates or countdown and replays sea changes and reverse',()=>{
  const m=game('free',false),s=m.sim.state
  expect(m.countdown).toBe(0)
  advance(m,420,{...idle,brake:true})
  expect(s.speed).toBeLessThan(-2)
  m.sim.frame.field.transition('swell')
  advance(m,500,{...gas,steer:-1})
  m.sim.frame.field.transition('calm')
  advance(m,14000,gas)
  expect(m.phase).toBe('Playing')
  expect(m.trip.distance).toBeGreaterThan(1000)
  expect(m.trip.score).toBe(0)
  const trace=m.trace()
  expect(trace.inputs.length).toBe(3)
  expect(replay(m.sim,trace)).toEqual(trace)
},30000)

it('repairs malformed records, migrates preferences and rejects incompatible traces',()=>{
  for(const bad of ['null','[]','{',JSON.stringify({...defaults(),speed:250}),JSON.stringify({...defaults(),version:5}),
    JSON.stringify({...defaults(),trial:-30}),JSON.stringify({...defaults(),wave:'8'})])
    expect(load(bad,true)).toEqual(defaults(true))
  expect(load(null,false,'{"reduced":true,"speed":80,"sounds":false}')).toEqual({...defaults(true),speed:80,sounds:false})
  const m=game('free')
  expect(()=>replay(m.sim,{...m.trace(),version:4})).toThrow()
})
