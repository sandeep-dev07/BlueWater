import { beforeAll, expect, it } from 'vitest'
import { Group, Object3D, PerspectiveCamera, Vector3 } from 'three/webgpu'
import { idle } from '../../src/boat/BoatConfig'
import { initPhysics, Simulation } from '../../src/boat/Simulation'
import { BreakerFrame } from '../../src/ocean/BreakingWave'
import { WaveField } from '../../src/ocean/WaveField'
import { CameraRig, Spring, views } from '../../src/gameplay/CameraRig'
import { Voyage, trialSeconds } from '../../src/gameplay/Voyage'
import { duration, FrameWindow, metres, waveHeight } from '../../src/gameplay/Instruments'

beforeAll(initPhysics)

function setup() {
  const hull=new Group(), eye=new Object3D()
  eye.position.set(.531,1.083,.419)
  hull.add(eye)
  const rig=new CameraRig(eye)
  const camera=new PerspectiveCamera(55,16/9,.045,3000)
  return {hull,eye,rig,camera}
}

it('converges without overshoot, follows the short arc and freezes at zero delta',()=>{
  function run(hz:number) {
    const spring=new Spring()
    for(let i=0;i<hz;i++) {
      const prev=spring.value
      const value=spring.to(3,7,1/hz)
      expect(value).toBeGreaterThan(prev)
      expect(value).toBeLessThan(3)
    }
    expect(spring.to(-2,7,0)).toBe(spring.value)
    return spring.value
  }
  expect(run(30)).toBeCloseTo(run(144),10)
  const a=new Spring()
  a.to(3.12,15,0,true)
  expect(a.angle(-3.12,15,.15,false)).toBeGreaterThan(3.12)
})

it('frames the same live hull and clears moving water at all four eyes over the breaking shoulder',()=>{
  const sea=new BreakerFrame(new WaveField('big'))
  const boat=new Simulation(sea)
  const s=boat.state
  const cameras=views.map(view=>{
    const c=setup()
    c.rig.select(view)
    return {...c,view,peakStep:0,minY:100,maxAngle:0,extent:0}
  })
  const prior=new Vector3(),ndc=new Vector3()
  const previous=cameras[0]!.camera.quaternion.clone()
  for(let i=0;i<120*32;i++) {
    boat.step({...idle,gas:true,steer:i>=168 && i<432?1:0})
    if(i%2===0) continue
    for(const c of cameras) {
      const {camera,hull,rig}=c
      hull.position.copy(s.position)
      hull.quaternion.copy(s.rotation)
      prior.copy(camera.position)
      previous.copy(camera.quaternion)
      rig.follow(camera,hull,sea,s.seconds,s.speed,1/60)
      camera.updateMatrixWorld()
      const p=camera.position
      const delta=p.y-sea.support(p.x,100,p.z,s.seconds).height
      if(!(delta>=.3 && camera.fov>=45 && camera.fov<=75 && Math.abs(camera.rotation.z)<=.074))
        throw Error(c.view+' unsafe at '+s.seconds+' delta '+delta)
      c.minY=Math.min(c.minY,delta)
      if(i>1) {
        c.peakStep=Math.max(c.peakStep,prior.distanceTo(p))
        c.maxAngle=Math.max(c.maxAngle,previous.angleTo(camera.quaternion))
      }
      if(c.view!=='helm') {
        ndc.copy(hull.position).project(camera)
        c.extent=Math.max(c.extent,Math.abs(ndc.x),Math.abs(ndc.y))
        if(p.distanceTo(s.position)<5) throw Error('Exterior view crossed hull')
      } else {
        const socket=c.eye.getWorldPosition(ndc)
        if(p.x!==socket.x || p.z!==socket.z) throw Error('Helm left socket')
      }
    }
  }
  for(const c of cameras) {
    console.info(c.view,{maxStep:c.peakStep,maxAngle:c.maxAngle,minY:c.minY,extent:c.extent})
    expect(c.extent).toBeLessThan(.48)
    expect(c.peakStep).toBeLessThan(.8)
    expect(c.maxAngle).toBeLessThan(.065)
  }
  expect(s.landings).toBeGreaterThan(3)
  boat.dispose()
},30000)

it('keeps drone input and view switching out of the fixed-step trace, including turns and reverse',()=>{
  const setupBoat=()=>new Simulation(new BreakerFrame(new WaveField('calm')))
  const a=setupBoat(),b=setupBoat(),{rig,hull,camera}=setup()
  const log=new Voyage()
  log.reset(b.state,b.frame,'free')
  for(let i=0;i<1800;i++) {
    const input={...idle,gas:i<1000,steer:i>500 && i<700?-1:0,brake:i>=1000}
    a.step(input)
    b.step(input)
    log.step(b.state)
    if(i%180===0) rig.cycle()
    rig.orbit(8,2,-12)
    hull.position.copy(b.state.position)
    hull.quaternion.copy(b.state.rotation)
    rig.follow(camera,hull,b.frame,b.state.seconds,b.state.speed,1/120)
    if(i%120===119) expect(a.state).toEqual(b.state)
  }
  expect(log.best).toBeGreaterThan(10)
  expect(log.distance).toBeGreaterThan(80)
  expect(b.state.reverse).toBe(true)
  expect(b.state.speed).toBeLessThan(0)
  a.dispose()
  b.dispose()
},15000)

it('resets from drone to the original chase, pins the horizon and fixes FOV under reduced motion',()=>{
  const {rig,hull,camera}=setup()
  const frame=new BreakerFrame(new WaveField('calm'))
  rig.follow(camera,hull,frame,0,0,0)
  const start=camera.position.clone()
  rig.select('drone')
  rig.orbit(5000,6000,100)
  rig.follow(camera,hull,frame,0,0,0)
  expect(camera.position.distanceTo(start)).toBeGreaterThan(10)
  rig.reset()
  rig.follow(camera,hull,frame,0,0,0)
  expect(camera.position).toEqual(start)
  rig.select('helm')
  rig.reduced=true
  hull.rotation.z=.5
  rig.follow(camera,hull,frame,0,22,.1)
  expect(camera.rotation.z).toBe(0)
  expect(camera.fov).toBe(72)
})

it('scores a buoy gate once and stops the clock at the time limit',()=>{
  const boat=new Simulation(new BreakerFrame(new WaveField('calm')))
  const run=new Voyage(), s=boat.state
  run.reset(s,boat.frame,'trial')
  for(let i=0;i<820;i++) {
    boat.step({...idle,gas:true})
    run.step(s)
  }
  expect(run.score).toBe(1)
  s.tick=trialSeconds*120
  run.step(s)
  expect(run.finished).toBe(true)
  const distance=run.distance
  s.position.x+=100
  expect(run.step(s)).toBe(false)
  expect(run.distance).toBe(distance)
  boat.reset()
  run.reset(s,boat.frame,'free')
  expect(run.finished).toBe(false)
  expect(run.score).toBe(0)
  expect(run.distance).toBe(0)
  const calm=waveHeight(boat.frame,s)
  boat.frame.field.transition('big')
  boat.frame.field.advanceSea(4)
  expect(waveHeight(boat.frame,s)).toBeGreaterThan(3*calm)
  boat.dispose()
})

it('reports a bounded rolling frame window and readable units',()=>{
  const frames=new FrameWindow()
  for(let i=0;i<200;i++) frames.push(i<20?110:i<38?20:10)
  expect(frames.fps).toBeCloseTo(1000/11)
  expect(frames.p95).toBe(20)
  frames.reset()
  expect(frames.p95).toBe(0)
  expect(duration(123)).toBe('02:03')
  expect(metres(1234)).toBe('1.23 km')
})
