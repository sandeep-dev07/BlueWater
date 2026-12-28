import { beforeAll, expect, it } from 'vitest'
import { initPhysics,Simulation } from '../../src/boat/Simulation'
import { BreakerFrame } from '../../src/ocean/BreakingWave'
import { WaveField } from '../../src/ocean/WaveField'
import { ModeManager } from '../../src/gameplay/ModeManager'
import { defaults,load } from '../../src/gameplay/Records'
import { capabilities,preference } from '../../src/gameplay/Profile'
import { hazardous,lesson } from '../../src/gameplay/Tutorial'

beforeAll(initPhysics)

it('selects Balanced conservatively and prevents heavy profiles on fallback adapters',()=>{
  const gpu={api:'WebGPU',acceleration:'Hardware',name:'nvidia lovelace'}
  expect(capabilities(gpu).resolve('auto')).toBe('balanced')
  expect(capabilities(gpu).resolve('high')).toBe('high')
  expect(capabilities({...gpu,name:'intel integrated'}).resolve('auto')).toBe('safe')
  for(const data of [{...gpu,api:'WebGL2'},{...gpu,acceleration:'Software'},{...gpu,acceleration:'Unknown'}]) {
    const caps=capabilities(data)
    expect(caps.resolve('high')).toBe('safe')
    expect(caps.reason.length).toBeGreaterThan(10)
  }
  expect(preference('__proto__')).toBe('auto')
})

it('keeps existing records when new preferences are missing or corrupt',()=>{
  const saved={...defaults(),wave:4271,trial:3240}
  expect(load(JSON.stringify({...saved,quality:42,tutorial:[],sea:'unknown',debug:'off'}),false)).toEqual(saved)
  const configured={...saved,quality:'high',sea:'swell',debug:true,tutorial:false}
  expect(load(JSON.stringify(configured),false)).toEqual(configured)
  expect(load(JSON.stringify({...configured,sea:'storm'}),false).sea).toBe('storm')
  expect(load('bad data',false)).toEqual(defaults())
})

it('limits the guide to 30 simulation seconds and identifies hazardous contacts',()=>{
  const sim=new Simulation(new BreakerFrame(new WaveField('calm'))),game=new ModeManager(sim)
  game.menu()
  game.chooseSea('swell')
  game.start('trial')
  game.ready()
  expect(lesson(game)).toBe('')
  expect(sim.frame.field.sea).toBe('calm')
  game.pause(true)
  game.menu()
  game.start('free')
  game.ready()
  expect(sim.frame.field.sea).toBe('swell')
  expect(lesson(game)).toContain('accelerate')
  sim.state.tick=8*120
  expect(lesson(game)).toContain('destination')
  game.pause(true)
  expect(lesson(game)).toBe('')
  game.pause(false)
  expect(hazardous(sim.state,game.trip)).toBe(false)
  sim.state.airborne=true
  expect(hazardous(sim.state,game.trip)).toBe(true)
  sim.state.airborne=false
  sim.state.wash=.5
  expect(hazardous(sim.state,game.trip)).toBe(true)
  sim.state.tick=30*120
  expect(lesson(game)).toBe('')
  game.pause(true)
  game.menu()
  game.chooseSea('storm')
  game.start('free')
  game.ready()
  expect(game.sky.preset).toBe('storm')
  expect(sim.frame.field.sea).toBe('storm')
  game.setWeather('daylight')
  expect(game.cruisingSea).toBe('swell')
  sim.dispose()
})
