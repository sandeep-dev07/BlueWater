import { beforeAll, expect, it } from 'vitest'
import { idle } from '../../src/boat/BoatConfig'
import { Simulation, initPhysics } from '../../src/boat/Simulation'
import { ModeManager, type Mode } from '../../src/gameplay/ModeManager'
import { BreakerFrame } from '../../src/ocean/BreakingWave'
import { WaveField } from '../../src/ocean/WaveField'
import { knockSample } from '../../src/gameplay/EventSounds'
import { region } from '../../src/world/WorldSeed'

beforeAll(initPhysics)
const channel=region.islands.flatMap(a=>a.channel)
const gas={...idle,gas:true,boost:true}
function approach(offset=0,speed=20,mode:Mode='free',point=channel[0]!,height=.35) {
  const sim=new Simulation(new BreakerFrame(new WaveField('calm')))
  const game=new ModeManager(sim)
  game.menu();game.start(mode);game.ready()
  while(game.countdown) game.step(idle)
  sim.body.setTranslation({x:point.x+offset,y:height,z:point.z+10},true)
  sim.body.setRotation({x:0,y:0,z:0,w:1},true)
  sim.body.setLinvel({x:0,y:0,z:-speed},true)
  return game
}

it('blocks a powered bow at every yellow buoy and releases colliders on restart',()=>{
  expect(channel).toHaveLength(6)
  for(const point of channel) {
    const game=approach(0,22,'free',point),{sim,buoys}=game
    let peak=0
    for(let i=0;i<60;i++) {
      game.step(gas)
      peak=Math.max(peak,buoys.impact)
      expect(sim.state.position.z-point.z).toBeGreaterThan(4)
    }
    expect(peak).toBeGreaterThan(10)
    expect(sim.state.speed).toBeLessThan(5)
    expect(buoys.hits).toBe(1)
    game.start('free')
    expect(buoys.hits).toBe(0)
    expect(sim.world.bodies.len()).toBe(1)
    expect(sim.world.colliders.len()).toBe(1)
    sim.dispose()
  }
})

it('plays one knock under continued throttle, rearms after backing off and allows a second hit',()=>{
  const game=approach(0,22),{sim,buoys}=game
  for(let i=0;i<300;i++) game.step(gas)
  expect(buoys.hits).toBe(1)
  expect(buoys.impact).toBe(0)
  expect(sim.state.position.z-channel[0]!.z).toBeGreaterThan(4)
  for(let i=0;i<155;i++) game.step({...idle,brake:true})
  expect(sim.state.position.z-channel[0]!.z).toBeGreaterThan(6)
  for(let i=0;i<250;i++) game.step(gas)
  expect(buoys.hits).toBe(2)
  sim.dispose()
})

it('deflects a glancing strike and leaves the channel clear outside the hull',()=>{
  for(const offset of [1.4,2.4]) {
    const game=approach(offset),{sim,buoys}=game
    let min=Infinity
    for(let i=0;i<135;i++) {
      game.step(gas)
      const p=sim.state.position
      min=Math.min(min,Math.hypot(p.x-channel[0]!.x,p.z-channel[0]!.z))
    }
    expect(min).toBeGreaterThan(1.9)
    expect(sim.state.position.z).toBeLessThan(channel[0]!.z)
    if(offset===1.4) {
      expect(buoys.hits).toBe(1)
      expect(sim.state.position.x-channel[0]!.x).toBeGreaterThan(4)
    } else {
      expect(buoys.hits).toBe(0)
      expect(sim.state.speed).toBeGreaterThan(18)
    }
    sim.dispose()
  }
})

it('permits a real jump over a marker and keeps both timed modes free of channel collisions',()=>{
  for(const mode of ['free','wave','trial'] as const) {
    const game=approach(0,20,mode,channel[0]!,mode==='free'?8:.35)
    for(let i=0;i<90;i++) game.step(idle)
    expect(game.sim.state.position.z).toBeLessThan(channel[0]!.z)
    expect(game.buoys.hits).toBe(0)
    if(mode!=='free') expect(game.sim.world.bodies.len()).toBe(1)
    game.sim.dispose()
  }
})

it('generates a bounded impact with a fast attack and a quiet tail',()=>{
  for(const rate of [44100,48000]) {
    const samples=new Float32Array(rate*.31)
    knockSample(samples,rate)
    expect(samples[0]).toBe(0)
    expect(Math.abs(samples.at(-1)!)).toBe(0)
    const peak=Math.max(...samples.map(Math.abs))
    expect(peak).toBeGreaterThan(.5)
    expect(peak).toBeLessThan(1)
    expect(Math.max(...samples.slice(-rate*.02).map(Math.abs))).toBeLessThan(.01)
  }
})
