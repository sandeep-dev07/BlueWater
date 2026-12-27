import { beforeAll, expect, it } from 'vitest'
import { Scene, Texture } from 'three/webgpu'
import { idle } from '../../src/boat/BoatConfig'
import { Simulation, initPhysics } from '../../src/boat/Simulation'
import { ModeManager } from '../../src/gameplay/ModeManager'
import { BreakerFrame } from '../../src/ocean/BreakingWave'
import { WaveField } from '../../src/ocean/WaveField'
import { ChunkManager, cell } from '../../src/world/ChunkManager'
import { IslandView, depthAtlas } from '../../src/world/IslandView'
import { extent, region, samples, WorldSeed, worldSeed } from '../../src/world/WorldSeed'

beforeAll(initPhysics)
const frame=()=>new BreakerFrame(new WaveField('calm'))
const boost={...idle,gas:true,boost:true}

it('rebuilds three unique coasts, plants and safe channel markers from a stable seed',()=>{
  const copy=new WorldSeed(worldSeed)
  expect(new Set(region.islands.map(a=>a.kind)).size).toBe(3)
  const other=new WorldSeed(worldSeed+1)
  for(const a of region.islands) {
    const b=copy.islands[a.id]!
    expect(a.outline).toBe(b.outline)
    expect(a.palms).toEqual(b.palms)
    expect(a.rocks).toEqual(b.rocks)
    expect(a.beacon).toEqual(b.beacon)
    expect(a.channel).toEqual(b.channel)
    expect(a.heights.every((h,i)=>Number.isFinite(h) && h===b.heights[i])).toBe(true)
    expect(a.outline).not.toBe(other.islands[a.id]!.outline)
    for(const p of a.channel) expect(region.ground(p.x,p.z)).toBeLessThan(-3)
    for(const p of a.palms) expect(a.height(p.x,p.z)).toBeGreaterThan(2)
  }
  expect(region.islands[1]!.channel.length).toBe(6)
})

it('packs the real terrain into the water atlas within the signed 8-bit depth resolution',()=>{
  const atlas=depthAtlas()
  const data=atlas.image.data as Uint8Array
  let worst=0,shore=0
  for(const a of region.islands) for(let i=0;i<samples*samples;i++) {
    const h=a.heights[i]!
    if(Math.abs(h)>12) continue
    const j=(Math.floor(i/samples)*3+a.id)*samples+i%samples
    const level=data[j]!/255*32-16
    worst=Math.max(worst,Math.abs(h-level))
    if(Math.abs(h)<.55) shore++
  }
  expect(worst).toBeLessThan(.064)
  expect(shore).toBeGreaterThan(100)
  atlas.dispose()
})

it('keeps integer ownership across negative cells, with a retention band and bounded storage',()=>{
  const names=new Set<string>()
  const stream=new ChunkManager(region,210,120,a=>{expect(names.has(a.name)).toBe(false);names.add(a.name)},
    a=>{expect(names.delete(a.name)).toBe(true)})
  expect(cell(-1)).toBe(-1)
  expect(cell(500)).toBe(1)
  const a=region.islands[0]!
  const edge=(cell(a.x)+1)*500+210+extent
  stream.update(edge-1,a.z)
  expect(names.has(a.name)).toBe(true)
  for(let i=0;i<30;i++) {
    stream.update(edge+56,a.z)
    expect(names.has(a.name)).toBe(true)
    stream.update(edge-12,a.z)
  }
  stream.update(edge+125,a.z)
  expect(names.has(a.name)).toBe(false)
  for(let i=-50000;i<=50000;i+=61) {
    stream.update(i,-i*.43)
    expect(stream.active.size).toBeLessThan(16)
  }
  stream.dispose()
  expect(stream.active.size).toBe(0)
  expect(stream.loads).toBe(stream.releases)
  expect(names.size).toBe(0)
})

it('releases streamed meshes, instance buffers and partial builds on repeated crossings',()=>{
  const scene=new Scene(),view=new IslandView(scene,frame(),'balanced',new Texture())
  let released=0
  for(let pass=0;pass<5;pass++) {
    for(let f=0;f<68;f++) view.update(0,0,f/60)
    expect(view.sites.size).toBe(3)
    expect(view.pending.size).toBe(0)
    for(const {land,rocks} of view.sites.values()) {
      land.geometry.addEventListener('dispose',()=>released++)
      rocks.addEventListener('dispose',()=>released++)
    }
    view.update(5000,5000,0)
    expect(scene.children.length).toBe(0)
    expect(view.sites.size).toBe(0)
    expect(view.pending.size).toBe(0)
    view.update(100,0,0)
    view.update(-5000,-5000,0)
    expect(view.pending.size).toBe(0)
  }
  expect(released).toBe(30)
  view.dispose()
  expect(view.chunks.loads).toBe(view.chunks.releases)
},15000)

function ride() {
  const sim=new Simulation(frame()),game=new ModeManager(sim)
  game.menu();game.start('free');game.ready()
  return game
}
it('stops or deflects a powered hull at all three shores and resets to safe open water',()=>{
  const m=ride(),b=m.sim,s=b.state,start=s.position.clone()
  expect(region.ground(start.x,start.z)).toBe(-16)
  for(const a of region.islands) {
    b.body.setTranslation({x:a.x+(a.kind==='palm'?-98:0),y:.26,z:a.z+192},true)
    b.body.setRotation({x:0,y:0,z:0,w:1},true)
    let top=0,hit=false,deepest=-100
    for(let i=0;i<2000;i++) {
      m.step(boost)
      top=Math.max(top,s.speed)
      const ground=region.ground(s.position.x,s.position.z)
      deepest=Math.max(ground,deepest)
      if(top>17 && ground> -4 && s.speed<6) hit=true
    }
    expect(hit,a.name).toBe(true)
    expect(deepest).toBeLessThan(1.6)
    m.start('free');m.ready()
    expect(s.position).toEqual(start)
    expect(s.health).toBe(100)
    expect(b.world.colliders.len()).toBe(1)
  }
  b.dispose()
},15000)

it('drives the full starter region and returns to open ocean without a boundary or retained coast',()=>{
  const m=ride(),b=m.sim,s=b.state
  b.body.setTranslation({x:-2600,y:.28,z:80},true)
  b.body.setRotation({x:0,y:-Math.SQRT1_2,z:0,w:Math.SQRT1_2},true)
  const prev=s.position.clone()
  let peak=0,first=true
  while(s.position.x<2600 && s.tick<36000) {
    const q=s.rotation
    const yaw=Math.atan2(2*(q.x*q.z+q.w*q.y),1-2*(q.x*q.x+q.y*q.y))
    const error=yaw+Math.PI/2-.003*(s.position.z-80)+s.omega.y*.26
    m.step({...boost,steer:first?0:Math.abs(error)<.05?0:Math.sign(error)})
    if(!first) peak=Math.max(peak,s.position.distanceTo(prev))
    first=false
    prev.copy(s.position)
  }
  expect(s.position.x).toBeGreaterThanOrEqual(2600)
  expect(peak).toBeLessThan(.32)
  expect(m.coast.chunks.releases).toBeGreaterThan(10)
  expect(b.world.colliders.len()).toBe(1)
  b.dispose()
},20000)

it('passes through the arch under power and preserves wave and pose continuity on offshore rebases',()=>{
  const m=ride(),b=m.sim,s=b.state,a=region.islands[2]!
  b.body.setTranslation({x:a.x-110,y:.3,z:a.z+4},true)
  b.body.setRotation({x:0,y:-Math.SQRT1_2,z:0,w:Math.SQRT1_2},true)
  for(let i=0;i<1600;i++) m.step(boost)
  expect(s.position.x).toBeGreaterThan(a.x+90)
  expect(s.speed).toBeGreaterThan(16)
  b.body.setTranslation({x:4094,y:.3,z:80},true)
  const before=s.position.clone()
  for(let i=0;i<140;i++) {
    m.step(boost)
    if(i) expect(s.position.distanceTo(before)).toBeLessThan(.4)
    before.copy(s.position)
  }
  expect(b.origin.x).toBe(4096)
  expect(Math.abs(b.body.translation().x)).toBeLessThan(40)
  expect(s.position.x).toBeGreaterThan(4100)
  m.start('free')
  expect(b.origin.x).toBe(0)
  expect(region.ground(s.position.x,s.position.z)).toBe(-16)
  b.dispose()
})
