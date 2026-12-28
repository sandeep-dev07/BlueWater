import { beforeAll, expect, it } from 'vitest'
import { Scene, Vector3 } from 'three/webgpu'
import { idle, stepSeconds } from '../../src/boat/BoatConfig'
import { initPhysics, Simulation } from '../../src/boat/Simulation'
import { daylight } from '../../src/boat/lighting'
import { Atmosphere, type Sky } from '../../src/environment/Atmosphere'
import { RenderBudget } from '../../src/environment/RenderBudget'
import { ModeManager, replay } from '../../src/gameplay/ModeManager'
import { defaults, load } from '../../src/gameplay/Records'
import { BreakerFrame } from '../../src/ocean/BreakingWave'
import { WaveField, energy, weatherSeconds } from '../../src/ocean/WaveField'

beforeAll(initPhysics)

it('shares the sun vector with the moving shadow, including interrupted sunsets',()=>{
  const sky=new Atmosphere(),scene=new Scene(),lights=daylight(scene)
  const dir=new Vector3(),before=sky.sun.clone()
  let error=0,jump=0,exposure=sky.exposure,turn=0
  for(let i=0;i<120*55;i++) {
    if(i===0 || i===2200) sky.transition('sunset')
    if(i===660 || i===3600) sky.transition('storm')
    if(i===1420 || i===5100) sky.transition('daylight')
    sky.advance(stepSeconds)
    lights.key.target.position.set(i*.1,3,75)
    lights.update(sky)
    dir.copy(lights.key.position).sub(lights.key.target.position).normalize()
    error=Math.max(error,dir.distanceTo(sky.sun),Math.abs(1-sky.sun.length()))
    jump=Math.max(jump,Math.abs(exposure-sky.exposure))
    turn=Math.max(turn,before.distanceTo(sky.sun))
    exposure=sky.exposure
    before.copy(sky.sun)
  }
  expect(error).toBeLessThan(1e-12)
  expect(jump).toBeLessThan(.00022)
  expect(turn).toBeLessThan(.001)
  expect(sky.dusk+sky.storm).toBe(0)
})

it('lets the storm build in place, with finite normals and unchanged phase',()=>{
  const field=new WaveField('calm'),reference=new WaveField('storm')
  const wave=field.waves
  let maxDelta=0
  for(const sea of ['storm','calm','storm'] as const) {
    const before=field.sample(21,73,5)
    field.transition(sea)
    expect(field.sample(21,73,5)).toEqual(before)
    let last=before.height
    for(let i=0;i<weatherSeconds*120;i++) {
      field.advanceSea(stepSeconds)
      const p=field.sample(21,73,5)
      maxDelta=Math.max(maxDelta,Math.abs(p.height-last),Math.abs(1-Math.hypot(p.normal.x,p.normal.y,p.normal.z)))
      last=p.height
    }
    expect(field.gain).toBeCloseTo(energy[sea],10)
  }
  expect(maxDelta).toBeLessThan(.02)
  expect(field.waves).toBe(wave)
  expect(field.sample(21,73,8)).toEqual(reference.sample(21,73,8))
  expect(field.breaking).toBe(1)
})

it('pauses and replays changes under power, and preserves the original timed seas',()=>{
  const field=new WaveField('calm'),sim=new Simulation(new BreakerFrame(field))
  const game=new ModeManager(sim),gas={...idle,gas:true}
  game.menu();game.start('free');game.ready()
  let step=0
  const leg=(sky:Sky,ticks:number)=>{
    const position=sim.state.position.clone()
    game.setWeather(sky)
    expect(sim.state.position).toEqual(position)
    for(let i=0;i<ticks;i++) {
      game.step(gas)
      step=Math.max(step,sim.state.position.distanceTo(sim.previous.position))
    }
  }
  try {
    leg('sunset',1120)
    expect(field.gain).toBe(energy.calm)
    leg('storm',410)
    const frozen=[sim.state.tick,game.sky.drift,game.sky.exposure,field.gain]
    game.pause(true)
    leg('daylight',240)
    expect([sim.state.tick,game.sky.drift,game.sky.exposure,field.gain]).toEqual(frozen)
    game.pause(false)
    leg('daylight',220)
    leg('storm',1180)
    expect(field.gain).toBeCloseTo(energy.storm,8)
    leg('daylight',1100)
    expect(field.gain).toBe(energy.calm)
    expect(step).toBeLessThan(.45)
    expect(game.trip.distance).toBeGreaterThan(140)
    const trace=game.trace()
    expect(replay(sim,trace)).toEqual(trace)
    for(const mode of ['wave','trial'] as const) {
      game.start(mode);game.ready()
      game.setWeather('storm')
      expect(game.sky.preset).toBe('daylight')
      expect(field.sea).toBe(mode==='wave'?'big':'calm')
    }
  } finally { sim.dispose() }
},25000)

it('limits cloud illumination to isolated soft pulses and stores the opt-out',()=>{
  const sky=new Atmosphere('storm')
  let pulses=0,old=0,maxStep=0
  for(let i=0;i<120*100;i++) {
    const level=sky.glow(i/120)
    if(old===0 && level>0) pulses++
    maxStep=Math.max(maxStep,Math.abs(level-old))
    old=level
  }
  expect(pulses).toBe(4)
  expect(maxStep).toBeLessThan(.009)
  sky.reduceFlash=load(JSON.stringify({...defaults(),reduceFlash:true}),false).reduceFlash
  expect(sky.glow(14)).toBe(0)
})

it('trims rain and raster resolution under pressure and restores only after sustained headroom',()=>{
  const b=new RenderBudget('balanced')
  const observe=(frames:number,hz:number)=>{for(let i=0;i<frames;i++) b.observe(1/hz)}
  observe(39,20)
  expect(b.scale).toBe(.75)
  observe(41,20)
  expect(b.scale).toBe(.67)
  expect(b.rain).toBeLessThan(1)
  observe(420,60)
  expect(b.scale).toBe(.67)
  observe(600,60)
  expect(b.scale).toBe(.75)
  expect(b.rain).toBe(1)
})

it('ignores isolated slow windows and waits eight full fast seconds before each recovery',()=>{
  for(const q of ['safe','balanced','high'] as const) {
    const b=new RenderBudget(q)
    const start=b.scale
    const step=(hz:number,n=hz)=>{for(let i=0;i<n;i++) b.observe(1/hz)}
    for(let i=0;i<12;i++) {step(20);step(60)}
    expect(b.scale).toBe(start)
    step(20,39)
    expect(b.scale).toBe(start)
    step(20,1)
    expect(b.scale).toBeCloseTo(start-.05)
    step(60,479)
    expect(b.scale).toBeCloseTo(start-.05)
    step(60,1)
    expect(b.scale).toBe(start)
  }
})
