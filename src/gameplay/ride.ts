import { ACESFilmicToneMapping, Fog, GPUTimer, PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu'
import { Spray } from '../ocean/Spray'
import { SprayView } from '../ocean/SprayView'
import { WakeTrail } from '../ocean/WakeTrail'
import { FixedStep } from '../core/FixedStep'
import { Helm } from '../input/Helm'
import { WaveField } from '../ocean/WaveField'
import { BreakerFrame } from '../ocean/BreakingWave'
import { makeOcean } from '../ocean/Ocean'
import { RenderBudget } from '../environment/RenderBudget'
import { Rain } from '../environment/Rain'
import { daylight } from '../boat/lighting'
import { loadS76, partName } from '../boat/S76'
import { Simulation, initPhysics } from '../boat/Simulation'
import { skies, skyNames } from '../environment/Atmosphere'
import { inspect } from '../render/diagnostic'
import { CameraRig } from './CameraRig'
import { ModeManager } from './ModeManager'
import { AudioMixer } from '../audio/AudioMixer'
import { Marker } from './Marker'
import { Instruments, el } from './Instruments'
import { Menu, download } from './Menu'
import { IslandView, depthAtlas, loadAtlas } from '../world/IslandView'
import { region } from '../world/WorldSeed'
import markup from './ride.html?raw'
import './ride.css'

document.body.innerHTML=markup
document.title='BLUEWATER · S76'
const canvas=document.querySelector('canvas')!
const query=new URLSearchParams(location.search)
const benchmark=query.has('bench')
const options=['calm','swell','big'] as const
const field=new WaveField(options.find(o=>o===query.get('sea'))??'big')
const frame=new BreakerFrame(field)
const helm=new Helm()
const clock=new FixedStep()
const mix=(a:number,b:number,u:number)=>a+u*(b-a)
let stopped=false
let game:ModeManager|undefined
const cue=new AudioMixer(benchmark)
document.body.dataset.phase='Boot'

function fail(reason:string) {
  if(stopped) return
  stopped=true
  game?.lost()
  cue.quiet()
  helm.clear()
  for(const dialog of document.querySelectorAll('dialog')) dialog.close()
  document.body.dataset.state='failed'
  document.body.dataset.phase='Recovery'
  const message=el('message')
  message.hidden=false
  const title=document.createElement('h2')
  title.textContent='Ride interrupted'
  const detail=document.createElement('p')
  detail.textContent=reason+' The ride has stopped. Reconnect to start a new run.'
  const retry=document.createElement('button')
  retry.textContent='Restart BLUEWATER'
  retry.onclick=()=>location.reload()
  message.replaceChildren(title,detail,retry)
  if(game && game.sim.state.tick) {
    const save=document.createElement('button')
    save.textContent='Save input replay'
    save.onclick=()=>{ if(game) download(game) }
    message.append(save)
  }
  retry.focus()
}
canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault()
  fail('The graphics context was lost.')
})

async function boot() {
  const renderer=new WebGPURenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
  renderer.toneMapping=ACESFilmicToneMapping
  renderer.onDeviceLost=({api})=>fail(api+' device lost.')
  renderer.onError=()=>fail('Graphics error.')
  const [,boat,atlas]=await Promise.all([renderer.init(),loadS76(),loadAtlas(),initPhysics()])
  if(stopped) return
  const adapter=inspect(renderer,()=>fail('WebGPU device lost.'))
  document.body.dataset.adapter=JSON.stringify(adapter)
  const quality=adapter.api==='WebGL2'||query.get('quality')==='safe'?'safe':query.get('quality')==='high'?'high':'balanced'
  const level=quality==='safe'?1:0
  const budget=new RenderBudget(quality)
  const sim=new Simulation(frame)
  const {state:s,previous:a}=sim
  const scene=new Scene()
  const camera=new PerspectiveCamera(55,1,.045,3000)
  const socket=boat.root.getObjectByName(partName('HelmCamera',level))
  if(!socket) throw Error('S76 helm socket unavailable')
  const rig=new CameraRig(socket)
  const manager=game=new ModeManager(sim,skies.find(v=>v===query.get('weather')))
  const {trip,sky}=manager
  const marker=new Marker(scene,frame,trip)
  const hud=new Instruments(trip,frame,rig)
  renderer.shadowMap.enabled=quality!=='safe'
  const lights=daylight(scene)
  const wake=new WakeTrail(quality)
  const spray=new Spray(quality)
  const depth=depthAtlas()
  const ocean=makeOcean(scene,frame,quality,boat.root,wake,depth,sky)
  const land=new IslandView(scene,frame,quality,atlas,ocean.skyColor)
  const rain=new Rain(scene,quality)
  window.addEventListener('pagehide',e=>{
    if(e.persisted) return
    stopped=true
    cue.dispose()
    manager.coast.chunks.dispose()
    manager.buoys.clear()
    sim.dispose()
    land.dispose()
    rain.dispose()
    depth.dispose()
  },{once:true})
  land.update(s.position.x,s.position.z,0)
  while(land.pending.size) land.update(s.position.x,s.position.z,0)
  const particles=new SprayView(scene,spray,ocean.details,sky)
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
    if(stopped || !innerWidth || !innerHeight) return
    const scale=budget.scale*Math.min(devicePixelRatio,1920/innerWidth,1080/innerHeight)
    renderer.setSize(Math.round(innerWidth*scale),Math.round(innerHeight*scale),false)
    camera.aspect=innerWidth/innerHeight
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize',resize)
  document.addEventListener('fullscreenchange',resize)
  let last=0,cpu=0,count=0
  const weather=el('weather')
  function weatherLabel() {
    weather.hidden=trip.mode!=='free'
    weather.dataset.sky=sky.preset
    el('weatherName').textContent=skyNames[sky.preset]
    weather.setAttribute('aria-label',skyNames[sky.preset]+'. Cycle weather (T)')
  }
  function reset() {
    weatherLabel()
    wake.reset()
    spray.reset()
    clock.reset()
    rig.reset()
    hud.reset()
    cpu=count=0
    gpuPeak=0
    last=0
  }
  const menu=new Menu(helm,manager,rig,hud,cue,reset)
  weather.onclick=()=>{
    if(trip.mode!=='free' || menu.paused) return
    manager.setWeather(skies[(skies.indexOf(sky.preset)+1)%skies.length]!)
    weatherLabel()
    hud.draw(s,performance.now(),true)
    canvas.focus()
  }
  el('sea').onclick=()=>{
    if(trip.mode!=='free' || menu.paused) return
    manager.setSea(field.sea==='storm'?'calm':options[(options.indexOf(field.sea)+1)%options.length]!)
    weatherLabel()
    hud.draw(s,performance.now(),true)
    canvas.focus()
  }
  document.body.classList.toggle('clean',query.has('clean'))
  menu.select()
  if(query.has('ride') && !query.has('menu')) {
    menu.start('free')
    if(query.has('paused') || document.hidden) menu.pause(true)
  }
  const tick=()=>{
    const before=s.tick
    if(manager.step(helm.input)) cue.ui('ping')
    if(before===s.tick) return
    cue.step(manager)
    const stern=Math.max(sim.touches[8]!.depth,sim.touches[9]!.depth)
    wake.step(s,stern/.1)
    spray.step(sim)
  }
  function render(now:number) {
    if(stopped) return
    try { drawFrame(now) }
    catch(error) { console.error(error);fail('The frame could not be rendered.') }
  }
  let titleView=false
  const stalls:number[][]=[]
  function drawFrame(now:number) {
    const t0=benchmark?performance.now():0
    const loading=manager.phase==='Loading'
    const dt=menu.paused||menu.skipDelta||!last||loading?0:Math.max(0,(now-last)/1000)
    last=now
    menu.skipDelta=false
    if(manager.phase==='Playing') {
      if(budget.observe(dt)) resize()
      hud.frames.push(dt*1000)
      const t=performance.now()
      const steps=clock.advance(dt,tick)
      if(steps) { cpu+=performance.now()-t; count+=steps }
      if(trip.finished) menu.results()
    }
    const u=trip.finished?1:clock.alpha
    const t1=benchmark?performance.now():0
    const time=mix(a.seconds,s.seconds,u)
    boat.root.position.lerpVectors(a.position,s.position,u)
    boat.root.quaternion.slerpQuaternions(a.rotation,s.rotation,u)
    boat.levels[level]!.drive(mix(a.rudder,s.rudder,u),mix(a.trim,s.trim,u),mix(a.propeller,s.propeller,u))
    lights.key.target.position.copy(boat.root.position)
    lights.update(sky)
    renderer.toneMappingExposure=sky.exposure
    if(scene.fog instanceof Fog) {
      scene.fog.color.copy(sky.horizon)
      scene.fog.far=sky.visibility
      scene.fog.near=50-42*sky.storm
    }
    if(manager.phase==='Menu') {
      // Frame the actual S76 at rest beside the selector. No gameplay ticks.
      titleView=true
      const p=boat.root.position
      camera.fov=Math.max(48,2*Math.atan(.82/camera.aspect)*180/Math.PI)
      camera.position.set(p.x+8.4,p.y+3.2,p.z-6.1)
      camera.position.y=Math.max(camera.position.y,frame.support(camera.position.x,100,camera.position.z,time).height+1.5)
      camera.lookAt(p.x,p.y+.2,p.z)
      camera.setViewOffset(innerWidth,innerHeight,innerWidth>800?-innerWidth*.187:0,0,innerWidth,innerHeight)
    } else {
      if(titleView) { camera.clearViewOffset(); titleView=false }
      rig.follow(camera,boat.root,frame,time,s.speed,Math.min(.07,dt))
    }
    // Survey mode is a benchmark-only observer. Its camera and chunk
    // interest point move independently of the real simulation and input.
    const survey=benchmark && query.has('survey')
    if(survey && document.body.dataset.survey) {
      const xyz=document.body.dataset.survey.split(',').map(Number)
      if(xyz.length===6 && xyz.every(Number.isFinite)) {
        camera.position.set(xyz[0]!,xyz[1]!,xyz[2]!)
        camera.lookAt(xyz[3]!,xyz[4]!,xyz[5]!)
      }
    }
    const focus=survey?camera.position:boat.root.position
    const t2=benchmark?performance.now():0
    land.update(focus.x,focus.z,time)
    const t3=benchmark?performance.now():0
    wake.paint(time,boat.root.position.x,boat.root.position.z)
    particles.draw(camera,time,rig.reduced)
    if(manager.phase==='Playing') cue.update(manager,wake,camera,rig.view)
    rain.draw(sky,time,budget.rain)
    marker.update(trip,time,camera.position)
    ocean.update(camera,time,mix(a.gain,s.gain,u),mix(a.breaking,s.breaking,u))
    const measure=timer && !timerPending && draw++%15===0
    if(measure) timer.begin()
    const t4=benchmark?performance.now():0
    renderer.render(scene,camera)
    const t5=benchmark?performance.now():0
    if(measure) {
      timerPending=true
      void timer.end().then(recordGpu,()=>fail('GPU timing unavailable.'))
    }
    if(stopped) return
    document.body.dataset.phase=manager.phase
    document.body.dataset.paused=String(menu.paused)
    menu.lights()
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
        land.chunks.active.size+' cells   '+land.sites.size+' islands',
        Math.round(s.engineRPM)+' RPM   audio '+cue.state,
        particles.visible+' spray   '+rain.count+' rain   '+clock.dropped+' dropped steps',
      ].join('\n')
    }
    if(benchmark && performance.now()-t0>60 && stalls.length<20)
      stalls.push([s.tick,t1-t0,t2-t1,t3-t2,t4-t3,t5-t4,performance.now()-t5])
    if(benchmark) document.body.dataset.profile=JSON.stringify({
      stalls,
      weather:sky.preset,storm:sky.storm,dusk:sky.dusk,flash:sky.glow(time),exposure:sky.exposure,
      sun:sky.sun.toArray(),shadow:lights.key.position.clone().sub(lights.key.target.position).normalize().toArray(),
      gain:field.gain,breaking:field.breaking,
      rain:rain.count,scale:budget.scale,quality,level,
      chunks:land.chunks.active.size,loaded:land.chunks.loads,released:land.chunks.releases,
      islands:land.sites.size,pending:land.pending.size,colliders:sim.world.colliders.len(),
      triangles:renderer.info.render.triangles,
      ground:region.ground(s.position.x,s.position.z),buffers:renderer.info.memory.uniformBuffers,
      view:rig.view,eye:camera.position.toArray(),angles:camera.rotation.toArray(),fov:camera.fov,clearance:rig.clearance,
      socket:rig.eye.toArray(),reduced:rig.reduced,sensitivity:rig.sensitivity,trip:trip.distance,best:trip.best,
      mode:trip.mode,phase:manager.phase,outcome:trip.outcome,countdown:manager.countdown,energy:trip.energy,passed:trip.passed,
      gate:trip.gates[trip.passed],omega:s.omega.y,buoyHits:manager.buoys.hits,
      score:trip.score,challenge:trip.challenge,finished:trip.finished,cue:cue.active,audio:cue.state,mixer:cue.profile(),engineRPM:s.engineRPM,
      tick:s.tick,pos:s.position.toArray(),rotation:s.rotation.toArray(),velocity:s.velocity.toArray(),
      seconds:time,knots:s.speed*1.94384,throttle:s.throttle,steer:s.rudder,trim:s.trim,
      gear:s.reverse?'R':s.braking?'B':s.throttle>.03?'D':'N',wet:s.wet,air:s.airborne,launches:s.launches,landings:s.landings,
      health:s.health,sea:field.sea,steps:count,cpu,dropped:clock.dropped,draws:renderer.info.render.drawCalls,
      wake:wake.count,particles:spray.count,visible:particles.visible,cap:spray.cap,bursts:spray.bursts,
      impact:spray.peakImpact,lens:spray.lens(time),crest:spray.crestDrops,snaps:ocean.clipmap.recenters,
      gpuTotal,gpuSamples,gpuPeak,memory:renderer.info.memory.total,geometries:renderer.info.memory.geometries,
      textures:renderer.info.memory.textures,programs:renderer.info.memory.programs,
    })
    if(loading) manager.ready()
    el('message').hidden=true
    document.body.dataset.state='ready'
    requestAnimationFrame(render)
  }
  requestAnimationFrame(render)
}
void boot().catch(()=>fail('Unable to initialize graphics or load the S76.'))
