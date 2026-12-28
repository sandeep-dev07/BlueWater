// Installed into the isolated local page by perf.mjs. Distances in metres,
// input edges on the simulation clock, frame and GPU timings in milliseconds.
(() => {
  const soak=new URLSearchParams(location.search).has('soak')
  const names=soak?Array.from({length:10},(_,i)=>'minute'+(i+1)):
    ['harbor','face','spume','island','storm','cockpit','drone']
  const length=120*(soak?60:10)
  let game,rig,menu,budget,clock,cue,renderer,timestamps
  let index=0,placed=false,frames=0,gpus=0,first=0,scaleMin,scaleMax,changes,previousScale,peak,texture,geometry
  let initialDrops,loadedDrops=0,peakSpray,peakImpact,landings,launches,measured=false
  const data=()=>new Float64Array(20000)
  const interval=data(),cpu=data(),physics=data(),gpu=data(),draws=data(),triangles=data(),scales=data()
  const recenterCPU=data(),afterRecenter=data()
  let lastCount,wasSnap,snaps,following
  const continuous=soak?new Float64Array(200000):null
  let total=0
  const summary=(a,n)=>{
    if(!n) return null
    const sorted=a.slice(0,n).sort()
    const q=p=>sorted[Math.ceil(n*p)-1]
    const avg=sorted.reduce((x,y)=>x+y,0)/n
    return {mean:avg,median:q(.5),p95:q(.95),p99:q(.99),max:q(1)}
  }
  const rows=[]
  function clear() {
    lastCount=undefined
    wasSnap=false
    snaps=following=0
    frames=gpus=changes=peak=texture=geometry=peakSpray=peakImpact=0
    first=0
    scaleMin=scaleMax=previousScale=budget.scale
    initialDrops=clock.dropped
    const s=game.sim.state
    landings=s.landings
    launches=s.launches
    measured=false
  }
  function place(x,z,yaw) {
    const {sim}=game, {state:s}=sim
    s.position.set(x,sim.frame.field.sample(x,z,0).height+.29,z)
    s.rotation.set(0,Math.sin(yaw/2),0,Math.cos(yaw/2))
    sim.body.setTranslation(s.position,true)
    sim.body.setRotation(s.rotation,true)
    sim.previous.copy(s)
    game.trip.reset(s,sim.frame,'free')
  }
  function finish() {
    const s=game.sim.state, m=renderer.info.memory, r=summary(interval,frames)
    const slow=Math.ceil(frames*.01)
    const low=1000*slow/interval.slice(0,frames).sort().slice(-slow).reduce((a,b)=>a+b,0)
    const delays=interval.subarray(0,frames)
    const canvas=renderer.domElement
    const end=Date.now()
    rows.push({
      scene:names[index],frames,start:first,end,seconds:(end-first)/1000,
      tick:s.tick,xyz:s.position.toArray(),launches:s.launches-launches,landings:s.landings-landings,
      peakImpact,peakSpray,view:rig.view,sea:game.sim.frame.field.sea,quality:budget.quality,
      resolution:[canvas.width,canvas.height],scale:summary(scales,frames).median,scaleMin,scaleMax,changes,
      fps:1000/r.median,avgFPS:1000/r.mean,low,p95:r.p95,p99:r.p99,max:r.max,
      over33:delays.filter(x=>x>33.34).length,over50:delays.filter(x=>x>50).length,
      over100:delays.filter(x=>x>100).length,dropped:clock.dropped-initialDrops,warmupDrops:initialDrops-loadedDrops,
      cpu:summary(cpu,frames),physics:summary(physics,frames),gpu:summary(gpu,gpus),gpuSamples:gpus,timestamps,
      snaps,recenterCPU:summary(recenterCPU,snaps),afterRecenter:summary(afterRecenter,following),
      draws:summary(draws,frames).mean,triangles:summary(triangles,frames).mean,
      peak,texture,geometry,memory:m.total,geometries:m.geometries,textures:m.textures,
      programs:m.programs,buffers:m.uniformBuffers,colliders:game.sim.world.colliders.len(),
      audio:cue.state,graphs:cue.profile().graphs,heap:performance.memory?.usedJSHeapSize
    })
    index++
    if(index===names.length) {
      if(continuous) {
        const stats=summary(continuous,total)
        const n=Math.ceil(total*.01)
        const slowest=continuous.slice(0,total).sort().slice(-n)
        window.perfSoak={frames:total,medianFPS:1000/stats.median,meanFPS:1000/stats.mean,
          low1pctFPS:1000*n/slowest.reduce((a,b)=>a+b,0),p95ms:stats.p95,p99ms:stats.p99,
          worstMs:stats.max,wallSeconds:stats.mean*total/1000}
      }
      menu.pause(true)
      return
    }
    if(soak) {
      loadedDrops=clock.dropped
      clear()
      return
    }
    const scene=names[index]
    if(scene==='storm') game.setWeather('storm')
    else game.setSea(scene==='island'?'calm':'big')
    placed=false
    menu.start('free')
  }
  window.perfRows=rows
  window.bluewaterMeter={
    begin(g,v,u,b,c,a,r,t) {
      game=g;rig=v;menu=u;budget=b;clock=c;cue=a;renderer=r;timestamps=t
    },
    load() {
      if(placed) return
      placed=true
      const scene=names[index]
      if(scene==='harbor') place(140,-508,-.31)
      if(scene==='island') place(-166,-87,Math.PI/2)
      rig.select(scene==='spume'?'close':scene==='cockpit'?'helm':scene==='drone'?'drone':'chase')
      loadedDrops=clock.dropped
      clear()
    },
    step(input) {
      const tick=game.sim.state.tick
      if(tick>=length*(soak?index+1:1)) return false
      const scene=names[index]
      input.gas=scene!=='harbor'||tick<380
      input.boost=scene==='spume'||scene==='storm'||scene==='island'
      input.brace=false
      input.brake=scene==='harbor' && tick>=380 && tick<493
      input.steer=scene==='drone' && tick>=600 && tick<720?1:0
      if(scene==='drone') rig.orbit(.55,0,0)
      if(soak) {
        // Ten continuous minutes, with no respawns or clock resets.
        const phase=tick%(120*60)
        if(phase===0) {game.setWeather('daylight');rig.select('chase')}
        if(phase===120*15) rig.select('helm')
        if(phase===120*25) game.setWeather('storm')
        if(phase===120*35) rig.select('drone')
        if(phase===120*50) rig.select('close')
        input.boost=phase<120*32
        if(rig.view==='drone') rig.orbit(.35,0,0)
      }
      return true
    },
    gpu(ms) { if(measured && gpus<gpu.length) gpu[gpus++]=ms },
    frame(dt,elapsed,sim,visible,recenters) {
      const s=game.sim.state
      if(!soak && s.tick<240) return
      if(!measured) {
        measured=true
        first=Date.now()-dt*1000
        if(!soak) {
          initialDrops=clock.dropped
          landings=s.landings
          launches=s.launches
        }
        previousScale=scaleMin=scaleMax=budget.scale
      }
      if(frames>=interval.length) throw Error('Benchmark frame capacity exceeded')
      const {memory:m,render:r}=renderer.info
      peak=Math.max(peak,m.total)
      texture=Math.max(texture,m.texturesSize)
      geometry=Math.max(geometry,m.attributesSize+m.indexAttributesSize)
      peakSpray=Math.max(peakSpray,visible)
      peakImpact=Math.max(peakImpact,s.impact)
      scaleMin=Math.min(scaleMin,budget.scale)
      scaleMax=Math.max(scaleMax,budget.scale)
      if(previousScale!==budget.scale) changes++
      previousScale=budget.scale
      interval[frames]=dt*1000
      if(continuous) {
        if(total>=continuous.length) throw Error('Continuous sample capacity exceeded')
        continuous[total++]=dt*1000
      }
      // The interval ending now predates this frame's camera and clipmap.
      // Measure current CPU and the next presentation interval separately.
      if(wasSnap) afterRecenter[following++]=dt*1000
      wasSnap=lastCount!==undefined && recenters>lastCount
      if(wasSnap) recenterCPU[snaps++]=elapsed
      lastCount=recenters
      cpu[frames]=elapsed
      physics[frames]=sim
      draws[frames]=r.drawCalls
      triangles[frames]=r.triangles
      scales[frames]=budget.scale
      frames++
      if(s.tick>=length*(soak?index+1:1)) finish()
    },
  }
})()
