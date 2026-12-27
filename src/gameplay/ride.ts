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
import { loadS76, partName } from '../boat/S76'
import { Simulation, initPhysics } from '../boat/Simulation'
import { sun } from '../ocean/textures'
import { inspect } from '../render/diagnostic'
import { CameraRig } from './CameraRig'
import { GateCue, Voyage } from './Voyage'
import { Marker } from './Marker'
import { Instruments, el } from './Instruments'
import { Menu } from './Menu'
import markup from './ride.html?raw'
import './ride.css'

document.body.innerHTML=markup
document.title='BLUEWATER · Free ride'
const canvas=document.querySelector('canvas')!
const query=new URLSearchParams(location.search)
const benchmark=query.has('bench')
const options:Sea[]=['calm','swell','big']
const field=new WaveField(options.find(o=>o===query.get('sea'))??'big')
const frame=new BreakerFrame(field)
const helm=new Helm()
const clock=new FixedStep()
const mix=(a:number,b:number,u:number)=>a+u*(b-a)
let stopped=false

function fail(reason:string) {
  if(stopped) return
  stopped=true
  ;(el('overlay') as HTMLDialogElement).close()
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
  const camera=new PerspectiveCamera(55,1,.045,3000)
  const socket=boat.root.getObjectByName(partName('HelmCamera',level))
  if(!socket) throw Error('S76 helm socket unavailable')
  const rig=new CameraRig(socket)
  const trip=new Voyage()
  trip.reset(s,frame)
  const marker=new Marker(scene,frame)
  const hud=new Instruments(trip,frame,rig)
  const cue=new GateCue()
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
  document.addEventListener('fullscreenchange',resize)
  let last=0,cpu=0,count=0
  function reset(challenge=trip.challenge) {
    sim.reset()
    wake.reset()
    spray.reset()
    clock.reset()
    rig.reset()
    hud.reset()
    trip.reset(s,frame,challenge)
    cpu=count=0
    menu.pause(false)
  }
  const menu=new Menu(helm,trip,rig,hud,s,cue,reset)
  el('sea').onclick=()=>{
    field.transition(options[(options.indexOf(field.sea)+1)%options.length]!)
    hud.draw(s,performance.now(),true)
    canvas.focus()
  }
  document.body.classList.toggle('clean',query.has('clean'))
  menu.pause(query.has('paused') || document.hidden)
  const tick=()=>{
    if(trip.finished) return
    sim.step(helm.input)
    if(trip.step(s)) cue.play()
    const stern=Math.max(sim.touches[8]!.depth,sim.touches[9]!.depth)
    wake.step(s,stern/.1)
    spray.step(sim)
  }
  function render(now:number) {
    if(stopped) return
    const dt=menu.paused||menu.skipDelta||!last?0:Math.max(0,(now-last)/1000)
    last=now
    menu.skipDelta=false
    if(!menu.paused) {
      hud.frames.push(dt*1000)
      const t=performance.now()
      const steps=clock.advance(dt,tick)
      if(steps) { cpu+=performance.now()-t; count+=steps }
      if(trip.finished) menu.pause(true)
    }
    const u=clock.alpha
    const time=mix(a.seconds,s.seconds,u)
    boat.root.position.lerpVectors(a.position,s.position,u)
    boat.root.quaternion.slerpQuaternions(a.rotation,s.rotation,u)
    boat.levels[level]!.drive(mix(a.rudder,s.rudder,u),mix(a.trim,s.trim,u),mix(a.propeller,s.propeller,u))
    key.target.position.copy(boat.root.position)
    key.position.copy(boat.root.position).addScaledVector(sun,9)
    rig.follow(camera,boat.root,frame,time,s.speed,Math.min(.07,dt))
    wake.paint(time,boat.root.position.x,boat.root.position.z)
    particles.draw(camera,time,rig.reduced)
    marker.update(trip,time)
    ocean.update(camera,time,mix(a.gain,s.gain,u),mix(a.breaking,s.breaking,u))
    const measure=timer && !timerPending && draw++%15===0
    if(measure) timer.begin()
    renderer.render(scene,camera)
    if(measure) {
      timerPending=true
      void timer.end().then(recordGpu)
    }
    if(stopped) return
    if(hud.draw(s,now) && hud.debug) {
      const {memory,render}=renderer.info
      const metrics=hud.frames
      el('debug').textContent=[
        adapter.api+'  '+adapter.acceleration+'  /  '+quality,
        adapter.name,
        canvas.width+' × '+canvas.height+' internal',
        metrics.fps.toFixed(1)+' FPS    p95 '+metrics.p95.toFixed(1)+' ms',
        render.drawCalls+' draws   '+render.triangles.toLocaleString()+' triangles',
        (memory.total/1048576).toFixed(1)+' MiB tracked   '+memory.textures+' textures',
        particles.visible+' sprites   '+clock.dropped+' dropped steps',
      ].join('\n')
    }
    if(benchmark) document.body.dataset.profile=JSON.stringify({
      view:rig.view,eye:camera.position.toArray(),angles:camera.rotation.toArray(),fov:camera.fov,clearance:rig.clearance,
      socket:rig.eye.toArray(),reduced:rig.reduced,sensitivity:rig.sensitivity,trip:trip.distance,best:trip.best,
      score:trip.score,challenge:trip.challenge,finished:trip.finished,cue:cue.active,audio:cue.state,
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
