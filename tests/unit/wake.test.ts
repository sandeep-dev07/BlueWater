import { beforeAll, expect, it } from 'vitest'
import { BoatConfig, idle } from '../../src/boat/BoatConfig'
import { BoatState } from '../../src/boat/BoatState'
import { initPhysics, Simulation } from '../../src/boat/Simulation'
import { WakeTrail, lifetime, wakeSpan } from '../../src/ocean/WakeTrail'
import { Spray, sprayCaps } from '../../src/ocean/Spray'
import { BreakerFrame, spraySource } from '../../src/ocean/BreakingWave'
import { WaveField } from '../../src/ocean/WaveField'
import { OceanClipmap } from '../../src/ocean/OceanClipmap'

beforeAll(initPhysics)
const gas={...idle,gas:true}

it('leaves almost no idle wake and stops creating foam on braking or loss of contact',()=>{
  const boat=new Simulation(new BreakerFrame(new WaveField('calm')))
  const trail=new WakeTrail('balanced')
  function run(seconds:number,input=idle) {
    for(let i=0;i<seconds*BoatConfig.hz;i++) {
      boat.step(input)
      trail.step(boat.state,Math.max(boat.touches[8]!.depth,boat.touches[9]!.depth)/.1)
    }
  }
  run(6)
  expect(trail.count).toBeLessThan(2)
  run(5,gas)
  expect(trail.count).toBeGreaterThan(80)
  expect(trail.recent(0).energy).toBeGreaterThan(.7)
  const last=trail.recent(0).time
  run(.5,{...idle,brace:true})
  expect(trail.recent(0).time).toBe(last)
  run(lifetime,{...idle,brace:true})
  expect(trail.count).toBe(0)
  boat.dispose()
})

it('keeps a curved historical path through turns, wraps without resizing and clears old foam',()=>{
  const boat=new Simulation(new BreakerFrame(new WaveField('calm')))
  const trail=new WakeTrail('safe'), path=trail.path.slice()
  for(let i=0;i<1200;i++) {
    boat.step(i<850?gas:{...gas,steer:1})
    trail.step(boat.state,1)
  }
  expect(trail.count).toBeGreaterThan(140)
  const a=trail.recent(0), b=trail.recent(44), c=trail.recent(96)
  expect(a.dx*c.dx+a.dz*c.dz).toBeLessThan(.8)
  expect(Math.abs((c.x-a.x)*(b.z-a.z)-(b.x-a.x)*(c.z-a.z))).toBeGreaterThan(10)
  expect(c.time).toBeLessThan(b.time)
  expect(b.time).toBeLessThan(a.time)
  for(let i=0;i<path.length;i++) expect(trail.path[i]).toBe(path[i])
  trail.paint(a.time,a.x,a.z)
  expect(trail.pixels.some(x=>x>100)).toBe(true)
  trail.reset()
  expect(trail.pixels.some(Boolean)).toBe(false)
  boat.dispose()
})

it('expands two fronts around the prop wash and keeps world texels fixed through clipmap snaps',()=>{
  const s=new BoatState(), trail=new WakeTrail('balanced'), grid=new OceanClipmap('balanced')
  s.throttle=1
  s.speed=19
  s.tick=120
  trail.step(s,1)
  const p=trail.recent(0)
  const density=(x:number,z:number,c=0)=>{
    const u=Math.floor((x-trail.origin.x)*trail.size/wakeSpan)
    const v=Math.floor((z-trail.origin.y)*trail.size/wakeSpan)
    return trail.pixels[2*(v*trail.size+u)+c]!
  }
  grid.follow(0,0)
  trail.paint(1.8,0,0)
  const row=Array.from({length:100},(_,i)=>density(i*.2-10,p.z))
  expect(density(p.x,p.z,1)).toBeGreaterThan(90)
  expect(density(p.x,p.z)).toBe(0)
  expect(Math.max(...row.slice(0,40))).toBeGreaterThan(100)
  expect(Math.max(...row.slice(60))).toBeGreaterThan(100)
  grid.follow(5,8)
  expect(grid.recenters).toBe(1)
  // Paint the identical sea instant with a second, recentered atlas.
  const shifted=new WakeTrail('balanced')
  shifted.step(s,1)
  shifted.paint(1.8,5,8)
  const k=trail.size/wakeSpan
  for(let i=0;i<100;i++) {
    const x=Math.floor((i*.2-10-shifted.origin.x)*k)
    const z=Math.floor((p.z-shifted.origin.y)*k)
    expect(shifted.pixels[2*(z*shifted.size+x)]).toBe(row[i])
  }
  s.airborne=true
  s.tick+=12
  trail.step(s,1)
  expect(trail.count).toBe(1)
  trail.paint(7,5,8)
  expect(trail.pixels.some(Boolean)).toBe(false)
})

it('uses the exact moving sheet for spray on the wave face, lip and wash',()=>{
  const frame=new BreakerFrame(new WaveField('big'))
  const out=spraySource()
  for(const t of [0,3,9,16]) for(const q of [-17,2,4.5,10,16,20]) {
    frame.sprayPoint(5,q,t,1,out)
    const p=frame.point(5,q,t,1)
    expect(out.x).toBeCloseTo(p.x,6)
    expect(out.y).toBeCloseTo(p.y,6)
    expect(out.z).toBeCloseTo(p.z,6)
  }
})

it('leaves a short impact footprint without drive and clears the last uploaded texels',()=>{
  const s=new BoatState(), wake=new WakeTrail('safe')
  s.impact=19
  s.tick=120
  wake.step(s,0)
  expect(wake.count).toBe(0)
  wake.paint(1.2,0,0)
  expect(wake.pixels.some(v=>v>150)).toBe(true)
  wake.paint(3.55,0,0)
  expect(wake.pixels.some(Boolean)).toBe(false)
})

it('does not change the Phase 04 rigid body, regardless of effects quality or activity',()=>{
  const reference=new Simulation(new BreakerFrame(new WaveField('big')))
  const ride=new Simulation(new BreakerFrame(new WaveField('big')))
  const wake=new WakeTrail('safe'), spray=new Spray('safe')
  let peak=0
  const right={...gas,steer:1}
  for(let i=0;i<1200;i++) {
    const input=i>=168 && i<432?right:gas
    reference.step(input)
    ride.step(input)
    spray.step(ride)
    wake.step(ride.state,Math.max(ride.touches[8]!.depth,ride.touches[9]!.depth)/.1)
    if(i%4===0) wake.paint(ride.state.seconds,ride.state.position.x,ride.state.position.z)
    peak=Math.max(peak,spray.count)
    if(i%120===119) expect(ride.state).toEqual(reference.state)
  }
  expect(spray.crestDrops).toBeGreaterThan(100)
  expect(peak).toBeLessThanOrEqual(spray.cap)
  expect(spray.bursts).toBeGreaterThan(0)
  ride.dispose()
  reference.dispose()
},20000)

for(const quality of ['safe','balanced','high'] as const) {
  it('bounds '+quality+' spray, clears airborne dust and limits lens water to hard re-entry',()=>{
    const boat=new Simulation(new BreakerFrame(new WaveField('calm')))
    const spray=new Spray(quality), slots=new Set(spray.pool)
    expect(slots.size).toBe(sprayCaps[quality])
    const run=(ticks:number)=>{
      for(let i=0;i<ticks;i++) {
        boat.step(idle)
        spray.step(boat)
        if(spray.count>spray.cap) throw Error('Spray pool overflow')
      }
    }
    run(240)
    expect(spray.count).toBe(0)
    expect(spray.lens(boat.state.seconds)).toBe(0)
    boat.body.setTranslation({...boat.state.position,y:18},true)
    while(!boat.state.landings && boat.state.tick<700) run(1)
    expect(spray.count).toBeGreaterThan(45)
    expect(spray.bursts).toBe(1)
    expect(spray.lens(boat.state.seconds+.06)).toBeGreaterThan(.2)
    run(400)
    expect(spray.lens(boat.state.seconds)).toBe(0)
    expect(spray.count).toBeLessThan(5)
    expect(spray.pool.every(p=>slots.has(p))).toBe(true)
    spray.reset()
    expect(spray.count).toBe(0)
    boat.dispose()
  })
}
