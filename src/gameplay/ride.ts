import { ACESFilmicToneMapping, Fog, GPUTimer, PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu'
import { FixedStep } from '../core/FixedStep'
import { Helm } from '../input/Helm'
import { WaveField } from '../ocean/WaveField'
import { BreakerFrame } from '../ocean/BreakingWave'
import { daylight } from '../boat/lighting'
import { loadS76, partName } from '../boat/S76'
import { batchHull } from '../boat/Batch'
import { Simulation, initPhysics } from '../boat/Simulation'
import { idle } from '../boat/BoatConfig'
import { skies, skyNames } from '../environment/Atmosphere'
import { inspect } from '../render/diagnostic'
import { CameraRig } from './CameraRig'
import { ModeManager } from './ModeManager'
import { AudioMixer } from '../audio/AudioMixer'
import { Marker } from './Marker'
import type { Meter } from './Meter'
import { Instruments, el } from './Instruments'
import { bindHelp, Menu, download } from './Menu'
import { depthAtlas, loadAtlas } from '../world/IslandView'
import { region } from '../world/WorldSeed'
import { capabilities, preference, type Preference } from './Profile'
import { disposeMeshes, surface } from './Graphics'
import { readRecords, persist } from './Records'
import markup from './ride.html?raw'
import './ride.css'

document.body.innerHTML=markup
document.documentElement.classList.remove('starting')
document.title='BLUEWATER · S76'
const canvas=document.querySelector('canvas')!
const query=new URLSearchParams(location.search)
const benchmark=query.has('bench')
const meter:Meter|undefined=query.has('meter')?window.bluewaterMeter:undefined
const options=['calm','swell','big'] as const
const records=readRecords(matchMedia('(prefers-reduced-motion: reduce)').matches)
const field=new WaveField(options.find(o=>o===query.get('sea'))??records.sea)
const frame=new BreakerFrame(field)
const helm=new Helm()
const clock=new FixedStep()
const mix=(a:number,b:number,u:number)=>a+u*(b-a)
let stopped=false
let game:ModeManager|undefined
const cue=new AudioMixer(benchmark)
document.body.dataset.phase='Boot'

const lifetime=new AbortController()
const {signal}=lifetime
const releases:(()=>void)[]=[]
let nextFrame=0
function own(release:()=>void) {
  if(stopped) release()
  else releases.push(release)
}
function destroy() {
  if(stopped) return
  stopped=true
  lifetime.abort()
  cancelAnimationFrame(nextFrame)
  helm.clear()
  cue.dispose()
  for(const release of releases.reverse()) {
    try {release()} catch(e) {console.warn('Graphics cleanup',e)}
  }
  releases.length=0
  document.body.dataset.disposed='true'
}
function fail(reason:string) {
  if(stopped) return
  game?.lost()
  const replay=game?.sim.state.tick?game:undefined
  destroy()
  document.body.innerHTML=markup
  document.body.dataset.state='failed'
  document.body.dataset.phase='Recovery'
  const message=el('message')
  el('brand').after(message)
  const title=document.createElement('h2')
  title.textContent=replay?'Ride interrupted':'Unable to start'
  const detail=document.createElement('p')
  detail.textContent=reason
  const retry=document.createElement('button')
  retry.textContent='Retry in Safe graphics'
  retry.onclick=()=>location.replace(location.pathname+'?ride&menu&quality=safe')
  message.replaceChildren(title,detail,retry)
  if(replay) {
    const save=document.createElement('button')
    save.textContent='Save input replay'
    save.onclick=()=>download(replay)
    message.append(save)
  }
  bindHelp()
  const launch=el('launch') as HTMLDialogElement
  launch.oncancel=e=>e.preventDefault()
  launch.showModal()
  retry.focus()
}
window.addEventListener('pagehide',e=>{if(!e.persisted) destroy()},{signal})
canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault()
  fail('The graphics context was lost. Retry to reconnect the browser to the GPU.')
},{signal})

const bar=el('loadBar') as HTMLProgressElement
function completed(label:string) {
  if(stopped) return
  bar.value++
  el('loadText').textContent=label
}
const unavailable='This browser could not start WebGPU or WebGL2. Enable graphics acceleration in Chrome or Edge, restart the browser and try again.'

async function boot() {
  const renderer=new WebGPURenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
  renderer.toneMapping=ACESFilmicToneMapping
  let initialized=false
  renderer.onDeviceLost=({api})=>fail(api+' device lost. Retry to reconnect to the GPU.')
  renderer.onError=()=>fail(initialized?'The graphics driver stopped rendering.':unavailable)
  const graphics=renderer.init().then(()=>{
    initialized=true
    own(()=>{void renderer.dispose().catch(()=>{})})
    completed('Graphics ready')
  }).catch(()=>{throw Error(unavailable)})
  const [,boat,atlas]=await Promise.all([
    graphics,
    loadS76().then(model=>{
      own(()=>disposeMeshes(model.root))
      for(const level of model.levels.slice(0,2)) batchHull(level.scene)
      completed('Powerboat loaded')
      return model
    }),
    loadAtlas().then(texture=>{
      own(()=>texture.dispose())
      completed('Island textures loaded')
      return texture
    }),
    initPhysics().then(()=>completed('Boat physics ready')),
    cue.preload().then(()=>completed('Sound effects ready')),
  ])
  if(stopped) return
  const adapter=inspect(renderer,()=>fail('WebGPU device lost. Retry to reconnect to the GPU.'))
  document.body.dataset.adapter=JSON.stringify(adapter)
  const caps=capabilities(adapter)
  const choice=query.has('quality')?preference(query.get('quality')):records.quality
  el('loadText').textContent='Building ocean and coast'
  await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
  if(stopped) return
  // Let Rapier compile its first step without advancing the player's world,
  // consuming a countdown tick or leaving contact history on the real hull.
  const probe=new Simulation(new BreakerFrame(new WaveField('calm')))
  try { probe.step(idle) } finally { probe.dispose() }
  const sim=new Simulation(frame)
  own(()=>sim.dispose())
  const {state:s,previous:a}=sim
  const scene=new Scene()
  const camera=new PerspectiveCamera(55,1,.045,3000)
  const socket=(level:number)=>{
    const object=boat.root.getObjectByName(partName('HelmCamera',level))
    if(!object) throw Error('S76 helm socket unavailable')
    return object
  }
  const rig=new CameraRig(socket(0))
  const manager=game=new ModeManager(sim,skies.find(v=>v===query.get('weather')))
  const {trip,sky}=manager
  const marker=new Marker(scene,frame,trip)
  const hud=new Instruments(trip,frame,rig)
  const lights=daylight(scene)
  const depth=depthAtlas()
  own(()=>{
    manager.coast.chunks.dispose()
    manager.buoys.clear()
    marker.dispose()
    scene.remove(boat.root)
    lights.key.dispose()
    scene.environment?.dispose()
    depth.dispose()
    disposeMeshes(scene)
  })
  const create=(q:Preference)=>surface(scene,frame,boat.root,sky,depth,atlas,caps.resolve(q))
  let layer=create(choice)
  own(()=>layer.dispose())
  let {quality,budget,wake,spray,ocean,land,rain,particles,level}=layer
  function prepareScene() {
    renderer.shadowMap.enabled=quality!=='safe'
    lights.key.shadow.mapSize.setScalar(quality==='high'?1024:768)
    rig.socket=socket(level)
    boat.show(level,0)
    land.update(s.position.x,s.position.z,s.seconds)
    while(land.pending.size) land.update(s.position.x,s.position.z,s.seconds)
  }
  prepareScene()
  completed('Preparing the first frame')
  const timestamps='device' in renderer.backend &&
    (renderer.backend.device as GPUDevice).features.has('timestamp-query')
  const timer=(meter && timestamps)||(benchmark&&query.has('effects'))?new GPUTimer(renderer):null
  let timerPending=false,draw=0,gpuTotal=0,gpuSamples=0,gpuPeak=0
  function recordGpu(sample:{delta:number}|null) {
    timerPending=false
    if(sample && sample.delta>0) {
      gpuTotal+=sample.delta
      gpuSamples++
      gpuPeak=Math.max(gpuPeak,sample.delta)
      meter?.gpu(sample.delta)
    }
  }
  scene.add(boat.root)
  const resize=()=>{
    if(stopped || !innerWidth || !innerHeight) return
    const scale=budget.scale*Math.min(devicePixelRatio,1920/innerWidth,1080/innerHeight)
    renderer.setSize(Math.round(innerWidth*scale),Math.round(innerHeight*scale),false)
    camera.aspect=innerWidth/innerHeight
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize',resize,{signal})
  document.addEventListener('fullscreenchange',resize,{signal})
  let pending:Preference|undefined
  const setQuality=(value:Preference)=>{
    pending=value
    document.body.dataset.rebuilding='true'
  }
  function applyQuality(value:Preference) {
    if(quality!==caps.resolve(value)) {
      layer.dispose()
      layer=create(value)
      ;({quality,budget,wake,spray,ocean,land,rain,particles,level}=layer)
      prepareScene()
      resize()
      hud.frames.reset()
    }
    delete document.body.dataset.rebuilding
  }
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
  const menu=new Menu(helm,manager,rig,hud,cue,reset,{records,caps,choice,setQuality,signal})
  meter?.begin(manager,rig,menu,budget,clock,cue,renderer,timestamps)
  weather.onclick=()=>{
    if(trip.mode!=='free' || menu.paused) return
    manager.setWeather(skies[(skies.indexOf(sky.preset)+1)%skies.length]!)
    records.sea=manager.cruisingSea
    persist(records)
    weatherLabel()
    hud.draw(s,performance.now(),true)
    canvas.focus()
  }
  el('sea').onclick=()=>{
    if(trip.mode!=='free' || menu.paused) return
    records.sea=field.sea==='storm'?'calm':options[(options.indexOf(field.sea)+1)%options.length]!
    manager.setSea(records.sea)
    persist(records)
    weatherLabel()
    hud.draw(s,performance.now(),true)
    canvas.focus()
  }
  document.body.classList.toggle('clean',query.has('clean'))
  menu.select()
  if(query.has('ride') && !query.has('menu')) {
    menu.start('free')
    if(caps.reason && (caps.locked||choice==='auto')) hud.message(caps.reason,0)
    if(query.has('paused') || document.hidden) menu.pause(true)
  }
  const tick=()=>{
    if(meter && !meter.step(helm.input)) return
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
  let cold=true
  let firstFrame=true,rideFrames=0
  const stalls:number[][]=[]
  function drawFrame(now:number) {
    const t0=benchmark||meter?performance.now():0
    const oldCPU=cpu
    if(pending!==undefined) {
      applyQuality(pending)
      pending=undefined
      menu.skipDelta=true
    }
    const loading=manager.phase==='Loading'
    if(loading) meter?.load()
    if(loading) manager.coast.chunks.update(s.position.x,s.position.z)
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
    particles.draw(camera,time,rig.reduced,cold,canvas.height)
    if(manager.phase==='Playing') cue.update(manager,wake,camera,rig.view)
    rain.draw(sky,time,budget.rain)
    marker.update(trip,time,camera.position)
    ocean.update(camera,time,mix(a.gain,s.gain,u),mix(a.breaking,s.breaking,u))
    if(cold) {
      cold=false
      // Compile the actual initial camera and light setup while the loader
      // is visible. Keep this cost out of both the race and the frame meter.
      void renderer.compileAsync(scene,camera,null,event=>{
        if(stopped || !event.total) return
        bar.value=Math.max(bar.value,bar.max-1+.9*event.loaded/event.total)
        el('loadText').textContent='Preparing the ocean · '+event.loaded+' / '+event.total
      }).then(()=>{
        if(stopped) return
        last=0
        nextFrame=requestAnimationFrame(render)
      }).catch(()=>fail('The graphics driver could not prepare the ocean. Try the Safe profile.'))
      return
    }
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
    // Warm the presentation buffers in the chase view with the clock stopped.
    // Fence only the preview and the first ride, never the gameplay loop.
    if(firstFrame || (rideFrames<3 && loading)) {
      if(loading) {
        document.body.dataset.phase='Loading'
        hud.draw(s,now,true)
        bar.max=4
        bar.value=++rideFrames
        el('message').hidden=false
        el('loadText').textContent='Preparing the first ride'
      }
      firstFrame=false
      if('device' in renderer.backend) {
        const device=renderer.backend.device as GPUDevice
        void device.queue.onSubmittedWorkDone().then(()=>{
          if(stopped) return
          last=0
          nextFrame=requestAnimationFrame(render)
        }).catch(()=>fail('The GPU stopped while preparing the first frame.'))
        return
      }
      // On the WebGL2 fallback the first submitted draws can still be
      // compiling on the driver. Poll without blocking the UI or reading pixels.
      const gl=renderer.getContext() as WebGL2RenderingContext
      const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
      if(!fence) return fail('WebGL2 could not prepare the first frame.')
      gl.flush()
      const release=()=>gl.deleteSync(fence)
      signal.addEventListener('abort',release,{once:true})
      const started=performance.now()
      const poll=()=>{
        if(stopped) return
        const status=gl.clientWaitSync(fence,0,0)
        if(status===gl.TIMEOUT_EXPIRED && performance.now()-started<15000) {
          nextFrame=requestAnimationFrame(poll)
          return
        }
        signal.removeEventListener('abort',release)
        release()
        if(status!==gl.CONDITION_SATISFIED && status!==gl.ALREADY_SIGNALED)
          return fail('WebGL2 stopped while preparing the first frame.')
        last=0
        nextFrame=requestAnimationFrame(render)
      }
      nextFrame=requestAnimationFrame(poll)
      return
    }
    document.body.dataset.phase=manager.phase
    document.body.dataset.paused=String(menu.paused)
    menu.lights()
    const refreshed=hud.draw(s,now)
    menu.tutorial.draw(records.tutorial)
    if(refreshed && hud.debug) {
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
    if(loading) {
      manager.ready()
      last=0
    }
    if(!el('message').hidden) {
      bar.value=bar.max
      el('loadText').textContent='Ready'
      el('message').hidden=true
    }
    document.body.dataset.state='ready'
    if(meter && dt>0 && manager.phase==='Playing')
      meter.frame(dt,performance.now()-t0,cpu-oldCPU,particles.visible,ocean.clipmap.recenters)
    nextFrame=requestAnimationFrame(render)
  }
  nextFrame=requestAnimationFrame(render)
}
void boot().catch(error=>fail(error instanceof Error && error.message===unavailable?unavailable:
  'A local game asset or the renderer failed to load. Check that the BLUEWATER server is running.'))
