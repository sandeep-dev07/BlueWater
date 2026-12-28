import { beforeAll,expect,it } from 'vitest'
import { PerspectiveCamera } from 'three/webgpu'
import { channels,ceiling,feed,levels,limiterCurve,readLevels } from '../../src/audio/Mix'
import { Synthesis } from '../../src/audio/Synthesis'
import { effects,fillEffect,type Effect } from '../../src/audio/Effects'
import { Emitter,Soundscape } from '../../src/audio/Soundscape'
import { idle } from '../../src/boat/BoatConfig'
import { Simulation,initPhysics } from '../../src/boat/Simulation'
import { ModeManager } from '../../src/gameplay/ModeManager'
import { load } from '../../src/gameplay/Records'
import { BreakerFrame } from '../../src/ocean/BreakingWave'
import { WaveField } from '../../src/ocean/WaveField'
import { WakeTrail } from '../../src/ocean/WakeTrail'
import { region } from '../../src/world/WorldSeed'

beforeAll(async()=>initPhysics())
const buffers=()=>channels.map(n=>Array.from({length:n},()=>new Float32Array(128)))
function rms(data:Float32Array) {
  return Math.sqrt(data.reduce((s,x)=>s+x*x,0)/data.length)
}
function band(data:Float32Array,frequency:number) {
  let x=0,y=0
  for(let i=0;i<data.length;i++) {
    const angle=i*2*Math.PI*frequency/48000
    x+=data[i]!*Math.cos(angle)
    y+=data[i]!*Math.sin(angle)
  }
  return Math.hypot(x,y)/data.length
}

it('synthesizes six firings per two rotations, ramps speed, changes load and stops',()=>{
  const synth=new Synthesis(48000),out=buffers(),motor=out[0]![0]!
  const capture=(rpm:number,drive:number)=>{
    synth.command({type:'drive',values:{...feed(),rpm,drive,load:drive}})
    const samples=new Float32Array(24000)
    for(let i=0;i<375;i++) synth.render(out)
    for(let i=0;i<samples.length;i+=128) {
      synth.render(out)
      samples.set(motor.subarray(0,samples.length-i),i)
    }
    return samples
  }
  synth.command({type:'ignite'})
  const still=capture(760,0),moving=capture(4800,1)
  expect(band(still,38)).toBeGreaterThan(3*band(still,240))
  expect(band(moving,240)).toBeGreaterThan(3*band(moving,38))
  expect(rms(moving)).toBeGreaterThan(2*rms(still))
  synth.command({type:'stop'})
  expect(rms(capture(0,0))).toBe(0)
})

it('pans the bow and the trailing wash independently without moving the ocean bed',()=>{
  const render=(bowPan:number,wakePan:number,hiss:number,bubbles:number)=>{
    const synth=new Synthesis(48000),out=buffers()
    synth.command({type:'drive',values:{...feed(),bowPan,wakePan,hiss,bubbles}})
    for(let i=0;i<160;i++) synth.render(out)
    return out[1]!.map(rms)
  }
  expect(render(-.9,.9,0,0)).toEqual(render(.9,-.9,0,0))
  const bow=render(-.9,.9,1,0),wake=render(-.9,.9,0,1)
  expect(bow[0]!).toBeGreaterThan(2*bow[1]!)
  expect(wake[1]!).toBeGreaterThan(2*wake[0]!)
})

it('renders finite stereo beds and impacts at device rates, with no sample repetition or oversized bank',()=>{
  for(const rate of [44100,48000,96000]) {
    const synth=new Synthesis(rate),out=buffers()
    synth.command({type:'ignite'})
    synth.command({type:'drive',values:{...feed(),rpm:6420,drive:1,load:1,boost:1,sea:1,hiss:1,
      reverse:.6,wind:1,rain:1,bubbles:1,dive:1,shore:1,turn:-1,crest:1}})
    for(let i=0;i<400;i++) synth.render(out)
    for(const stem of out.flat()) {
      expect(stem.every(Number.isFinite)).toBe(true)
      expect(rms(stem)).toBeGreaterThan(.001)
    }
    expect(out[1]![0]).not.toEqual(out[1]![1])
    const prev=out[1]![0]!.slice()
    synth.render(out)
    expect(out[1]![0]).not.toEqual(prev)
  }
  let bytes=0
  for(const name of Object.keys(effects) as Effect[]) {
    const data=new Float32Array(Math.round(effects[name][1]*24000))
    fillEffect(name,data,24000)
    bytes+=data.byteLength
    expect(data.every(x=>Number.isFinite(x)&&Math.abs(x)<1)).toBe(true)
    expect(rms(data)).toBeGreaterThan(.005)
    expect(Math.abs(data[0]!)+Math.abs(data.at(-1)!)).toBeLessThan(.001)
  }
  expect(bytes).toBeLessThan(2*1024*1024)
  console.info('Cached mono effects',bytes,'bytes')
  const curve=limiterCurve()
  expect(curve.every((v,i)=>Math.abs(v)<=ceiling && (!i||v>=curve[i-1]!))).toBe(true)
  expect(curve[2048]).toBe(0)
})

it('reuses each output block through sustained storm playback',()=>{
  const synth=new Synthesis(48000),out=buffers(),times=new Float64Array(3750)
  synth.command({type:'ignite'})
  synth.command({type:'drive',values:{...feed(),rpm:5800,load:.8,drive:1,hiss:1,sea:1,
    rain:1,wind:1,bubbles:1,crest:1,shore:1}})
  for(let i=0;i<350;i++) synth.render(out)
  const signal=out[0]![0]!
  for(let i=0;i<times.length;i++) {
    const start=performance.now()
    synth.render(out)
    times[i]=performance.now()-start
  }
  expect(out[0]![0]).toBe(signal)
  expect(signal.every(Number.isFinite)).toBe(true)
  times.sort()
  console.info('10 s DSP, ms per 128 samples',{median:times[1875],p95:times[3562],p99:times[3712]})
})

it('migrates sound preferences without accepting corrupt gains',()=>{
  expect(readLevels({ocean:0,engine:100,weather:-1,master:'90',ui:101,wildlife:NaN}))
    .toEqual({...levels(),ocean:0,engine:100})
  const legacy=load(null,false,JSON.stringify({sounds:false}))
  expect(legacy.sounds).toBe(false)
  expect(legacy.levels).toEqual(levels())
})

it('follows camera rotation, fades at range and locates coast, buoys and falls',()=>{
  const camera=new PerspectiveCamera(),e=new Emitter(120,12)
  camera.updateMatrixWorld()
  e.locate(camera,8,0,0)
  expect(e.pan).toBeGreaterThan(.9)
  expect(e.gain).toBe(1)
  camera.rotation.y=Math.PI
  camera.updateMatrixWorld()
  e.locate(camera,28,0,0)
  expect(e.pan).toBeLessThan(-.9)
  expect(e.gain).toBeLessThan(.5)
  e.locate(camera,120,0,0)
  expect(e.gain).toBe(0)
  const sim=new Simulation(new BreakerFrame(new WaveField('calm')))
  const game=new ModeManager(sim),s=new Soundscape(),wake=new WakeTrail('safe')
  const arch=region.islands[2]!,b=region.islands.flatMap(a=>a.channel)[0]!
  camera.position.set(arch.x,15,arch.z)
  s.update(game,wake,camera,'drone')
  expect(s.waterfall.gain).toBeGreaterThan(.5)
  expect(s.shore.gain).toBeGreaterThan(0)
  expect(s.engineGain).toBe(0)
  camera.position.set(b.x,4,b.z)
  s.update(game,wake,camera,'helm')
  expect(s.bell.gain).toBe(1)
  expect(s.waterfall.gain).toBe(0)
  sim.dispose()
})

it('keeps bubbles on the stern track when the bow leaves the water and the camera turns',()=>{
  const sim=new Simulation(new BreakerFrame(new WaveField('calm')))
  const scene=new Soundscape(),game=new ModeManager(sim),wake=new WakeTrail('safe')
  const camera=new PerspectiveCamera()
  camera.position.set(0,1,0)
  camera.updateMatrixWorld()
  const s=sim.state
  s.position.set(0,.3,0)
  s.rotation.setFromAxisAngle(camera.up,Math.PI/2)
  s.speed=16
  s.velocity.set(-16,0,0)
  s.throttle=1
  wake.step(s,1)
  for(const hit of sim.touches) {hit.depth=.15;hit.speed=16}
  scene.update(game,wake,camera,'drone')
  expect(scene.drive.bowPan).toBeLessThan(-.65)
  expect(scene.drive.wakePan).toBeGreaterThan(.65)
  expect(scene.drive.hiss).toBeGreaterThan(.5)
  for(const hit of sim.touches.slice(0,6)) hit.depth=0
  camera.rotation.y=Math.PI
  camera.updateMatrixWorld()
  scene.update(game,wake,camera,'drone')
  expect(scene.drive.hiss).toBe(0)
  expect(scene.drive.bubbles).toBeGreaterThan(.5)
  expect(scene.drive.wakePan).toBeLessThan(-.65)
  wake.reset()
  scene.update(game,wake,camera,'drone')
  expect(scene.drive.bubbles).toBe(0)
  sim.dispose()
})

it('debounces contact, submerges on a real capsize, and opens the filter after recovery',()=>{
  const sim=new Simulation(new BreakerFrame(new WaveField('calm')))
  const game=new ModeManager(sim),scene=new Soundscape(),wake=new WakeTrail('safe'),camera=new PerspectiveCamera()
  const {contact}=scene
  sim.frame.field.gain=0
  sim.reset()
  expect(contact.step(sim,8)).toBe('knock')
  for(let i=0;i<50;i++) {
    sim.step(idle)
    expect(contact.step(sim,8)).toBeUndefined()
  }
  sim.body.setRotation({x:0,y:0,z:1,w:0},true)
  sim.step(idle)
  expect(contact.step(sim,0)).toBe('dive')
  camera.position.y=3
  scene.update(game,wake,camera,'chase')
  expect(scene.drive.dive).toBe(1)
  expect(scene.cutoff).toBeLessThan(600)
  for(let i=0;i<960;i++) sim.step(idle)
  scene.update(game,wake,camera,'chase')
  expect(sim.state.capsized).toBe(false)
  expect(scene.cutoff).toBeGreaterThan(12000)
  camera.position.y=-2
  scene.update(game,wake,camera,'chase')
  expect(scene.drive.dive).toBe(1)
  sim.dispose()
})

it('catches launch and re-entry on the fixed tick, including when no frame renders',()=>{
  const sim=new Simulation(new BreakerFrame(new WaveField('big'))),scene=new Soundscape()
  const throttle={...idle,gas:true}
  let slaps=0,splashes=0,load=0
  for(let i=0;i<1800;i++) {
    sim.step(throttle)
    const id=scene.contact.step(sim,0)
    if(id==='slap') slaps++
    if(id==='landing') splashes++
    load=Math.max(load,sim.state.engineLoad)
  }
  expect(slaps).toBeGreaterThan(0)
  expect(splashes).toBeGreaterThan(0)
  expect(splashes).toBeLessThanOrEqual(sim.state.landings)
  expect(sim.state.engineRPM).toBeGreaterThan(4000)
  expect(load).toBeGreaterThan(.45)
  sim.reset()
  expect(sim.state.engineRPM).toBe(760)
  sim.dispose()
})
