import { GPUTimer, PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu'
import { Spray } from '../ocean/Spray'
import { SprayView } from '../ocean/SprayView'
import { WakeTrail } from '../ocean/WakeTrail'
import { FixedStep } from '../core/FixedStep'
import { Helm } from '../input/Helm'
import { WaveField, type Sea } from '../ocean/WaveField'
import { BreakerFrame } from '../ocean/BreakingWave'
import { makeOcean } from '../ocean/Ocean'
import { budgets } from '../ocean/OceanClipmap'
import { daylight } from '../boat/lighting'
import { loadS76 } from '../boat/S76'
import { Simulation, initPhysics } from '../boat/Simulation'
import { sun } from '../ocean/textures'
import { inspect } from '../render/diagnostic'
import { Chase } from './Chase'
import markup from './ride.html?raw'
import './ride.css'

document.body.innerHTML=markup
document.title='BLUEWATER · Free ride'
const el=(id:string)=>document.getElementById(id)!
const canvas=document.querySelector('canvas')!
const query=new URLSearchParams(location.search)
const benchmark=query.has('bench')
const options:Sea[]=['calm','swell','big']
const field=new WaveField(options.find(o=>o===query.get('sea'))??'big')
const frame=new BreakerFrame(field)
const helm=new Helm()
const clock=new FixedStep()
const chase=new Chase()
const label={calm:'Calm',swell:'Swell',big:'Big Wave'}
const mix=(a:number,b:number,u:number)=>a+u*(b-a)
let stopped=false

function fail(reason:string) {
  if(stopped) return
  stopped=true
  el('overlay').hidden=true
  el('message').hidden=false
  el('message').textContent=reason+' '
  const retry=document.createElement('button')
  retry.textContent='Retry'
  retry.onclick=()=>location.reload()
  el('message').append(retry)
  document.body.dataset.state='failed'
}

async function boot() {
  const renderer=new WebGPURenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
  renderer.onDeviceLost=({api})=>fail(api+' device lost.')
  renderer.onError=error=>{console.error(error);fail('Graphics error.')}
  const [,boat]=await Promise.all([renderer.init(),loadS76(),initPhysics()])
  const adapter=inspect(renderer,fail)
  document.body.dataset.adapter=JSON.stringify(adapter)
  const quality=adapter.api==='WebGL2'||query.get('quality')==='safe'?'safe':query.get('quality')==='high'?'high':'balanced'
  const level=quality==='safe'?1:0
  const sim=new Simulation(frame)
  const {state:s,previous:a}=sim
  const scene=new Scene()
  const camera=new PerspectiveCamera(56,1,.085,3000)
  renderer.shadowMap.enabled=quality!=='safe'
  const key=daylight(scene)
  const wake=new WakeTrail(quality)
  const spray=new Spray(quality)
  const ocean=makeOcean(scene,frame,quality,boat.root,wake)
  const particles=new SprayView(scene,spray,ocean.details)
  const timer=benchmark&&query.has('effects')?new GPUTimer(renderer):null
  let timerPending=false,draw=0,gpuTotal=0,gpuSamples=0,gpuPeak=0
  function recordGpu(sample:{delta:number}|null) {
    timerPending=false
    if(sample && sample.delta>0) {
      gpuTotal+=sample.delta
      gpuSamples++
      gpuPeak=Math.max(gpuPeak,sample.delta)
    }
  }
  boat.show(level,0)
  scene.add(boat.root)
  const resize=()=>{
    const scale=budgets[quality].scale*Math.min(devicePixelRatio,1920/innerWidth,1080/innerHeight)
    renderer.setSize(Math.round(innerWidth*scale),Math.round(innerHeight*scale),false)
    camera.aspect=innerWidth/innerHeight
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize',resize)
  let paused=false, last=0, driven=false, hud=0, cpu=0, count=0
  const pause=(next=!paused)=>{
    helm.clear()
    last=0
    paused=next
    el('overlay').hidden=!paused
    document.body.dataset.paused=String(paused)
  }
  const reset=()=>{
    sim.reset()
    wake.reset()
    spray.reset()
    clock.reset()
    chase.reset()
    pause(false)
    driven=false
    hud=0
    cpu=count=0
  }
  helm.bind(pause,reset,()=>paused)
  el('pause').onclick=()=>pause(true)
  el('reset').onclick=reset
  el('resume').onclick=()=>pause(false)
  el('sea').onclick=()=>{
    field.transition(options[(options.indexOf(field.sea)+1)%options.length]!)
    el('sea').textContent=label[field.sea]
  }
  el('sea').textContent=label[field.sea]
  el('ticks').innerHTML=Array.from({length:31},(_,i)=>
    '<path transform="rotate('+(-130+i*260/30)+' 80 80)" stroke="#fff" opacity=".74" d="M80 14v'+(i%5?3:7)+'"/>').join('')
  document.body.classList.toggle('clean',query.has('clean'))
  window.addEventListener('keydown',e=>{
    if(e.code==='KeyH'&&!e.repeat) document.body.classList.toggle('clean')
  })
  pause(query.has('paused') || document.hidden)
  const tick=()=>{
    sim.step(helm.input)
    const stern=Math.max(sim.touches[8]!.depth,sim.touches[9]!.depth)
    wake.step(s,stern/.1)
    spray.step(sim)
  }
  function gauges() {
    const knots=Math.round(Math.hypot(s.velocity.x,s.velocity.z)*1.94384)
    el('speed').textContent=String(knots)
    el('dial').setAttribute('stroke-dasharray',Math.min(100,knots*100/60)+' 100')
    el('gear').textContent=s.braking?'B':s.reverse?'R':s.throttle>.03?'D':'N'
    const q=boat.root.quaternion
    const direction=Math.atan2(-2*(q.x*q.z+q.w*q.y),1-2*(q.x*q.x+q.y*q.y))
    const degrees=Math.round(direction*180/Math.PI+360)%360
    el('bearing').textContent=String(degrees).padStart(3,'0')+'°'
    el('rose').textContent=['N','NE','E','SE','S','SW','W','NW'][Math.round(degrees/45)%8]!
    el('status').textContent=s.health<=0?'Engine out · R to reset':s.capsized?'Recovering':
      s.airborne?'Airborne':s.lip>.3?'Breaking lip':s.wash>.3?'Whitewater':
      helm.input.brace?'Braced':s.braking?'Braking':s.reverse?'Reverse':
      s.trim>.5?'Boost':s.speed>11?'Planing':s.throttle>.05?'Under power':'Afloat'
    el('power').setAttribute('value',String(Math.abs(s.throttle)))
    el('hull').setAttribute('value',String(s.health))
    driven ||= helm.input.gas||helm.input.brake
    el('tips').classList.toggle('fade',driven&&s.seconds>1.5)
  }
  function render(now:number) {
    if(stopped) return
    const dt=paused||!last?0:Math.max(0,(now-last)/1000)
    last=now
    if(!paused) {
      const t=performance.now()
      const steps=clock.advance(dt,tick)
      if(steps) { cpu+=performance.now()-t; count+=steps }
    }
    const u=clock.alpha
    const time=mix(a.seconds,s.seconds,u)
    boat.root.position.lerpVectors(a.position,s.position,u)
    boat.root.quaternion.slerpQuaternions(a.rotation,s.rotation,u)
    boat.levels[level]!.drive(mix(a.rudder,s.rudder,u),mix(a.trim,s.trim,u),mix(a.propeller,s.propeller,u))
    key.target.position.copy(boat.root.position)
    key.position.copy(boat.root.position).addScaledVector(sun,9)
    chase.follow(camera,boat.root,frame,time,s.speed,Math.min(.07,dt))
    wake.paint(time,boat.root.position.x,boat.root.position.z)
    particles.draw(camera,time)
    ocean.update(camera,time,mix(a.gain,s.gain,u),mix(a.breaking,s.breaking,u))
    const measure=timer && !timerPending && draw++%15===0
    if(measure) timer.begin()
    renderer.render(scene,camera)
    if(measure) {
      timerPending=true
      void timer.end().then(recordGpu)
    }
    if(stopped) return
    if(!hud||now-hud>70) {
      gauges()
      hud=now
    }
    if(benchmark) document.body.dataset.profile=JSON.stringify({
      tick:s.tick,pos:s.position.toArray(),rotation:s.rotation.toArray(),velocity:s.velocity.toArray(),
      seconds:time,knots:s.speed*1.94384,throttle:s.throttle,steer:s.rudder,trim:s.trim,
      gear:s.reverse?'R':s.braking?'B':s.throttle>.03?'D':'N',wet:s.wet,air:s.airborne,launches:s.launches,landings:s.landings,
      health:s.health,sea:field.sea,steps:count,cpu,dropped:clock.dropped,draws:renderer.info.render.drawCalls,
      wake:wake.count,particles:spray.count,visible:particles.visible,cap:spray.cap,bursts:spray.bursts,
      impact:spray.peakImpact,lens:spray.lens(time),crest:spray.crestDrops,snaps:ocean.clipmap.recenters,
      gpuTotal,gpuSamples,gpuPeak,memory:renderer.info.memory.total,geometries:renderer.info.memory.geometries,
      textures:renderer.info.memory.textures,programs:renderer.info.memory.programs,
    })
    el('message').hidden=true
    document.body.dataset.state='ready'
    requestAnimationFrame(render)
  }
  requestAnimationFrame(render)
}
void boot().catch(error=>{console.error(error);fail('Could not start free ride.')})
