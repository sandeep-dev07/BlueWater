import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import assert from 'node:assert/strict'

const root='test-results/perf/'
const review=process.argv.includes('--review')
const dir=review?'docs/phase-13/':'docs/phase-12/'
const profiles=['safe','balanced','high']
const results=[]
const soaks=[]
const endpoints=new Map()
const round=n=>typeof n==='number'?Math.round(n*1000)/1000:n
const max=(rows,k)=>Math.max(...rows.map(r=>r[k]))
const min=(rows,k)=>Math.min(...rows.map(r=>r[k]))
const mean=(rows,k)=>rows.reduce((s,r)=>s+r[k],0)/rows.length
const sum=(rows,k)=>rows.reduce((s,r)=>s+r[k],0)
const mib=bytes=>bytes/1048576
async function load(run,name) {
  const {system:s,errors,rows}=JSON.parse(await readFile(root+run+'/'+name+'.json','utf8'))
  assert.deepEqual(errors,[])
  assert.equal(s.adapter.acceleration,'Hardware')
  assert.equal(s.adapter.api,run.startsWith('fallback')?'WebGL2':'WebGPU')
  assert.match(s.model,/RTX 3050 A Laptop GPU/)
  if(review) {
    // Retain interrupted and battery observations with both readings. Never
    // combine them with AC windows or silently discard their slow frames.
    for(const supply of [s.ac,s.acEnd]) assert.ok(['Online','Offline'].includes(supply))
    if(s.ac!=='Online' || s.acEnd!=='Online') console.log(run,name,'power',s.ac,'to',s.acEnd)
  } else {
    assert.equal(s.ac,'Online')
    assert.equal(s.acEnd,'Online')
  }
  assert.equal(rows.length,s.soak?10:7)
  assert.deepEqual(s.viewport,{width:1920,height:1080})
  for(const [i,r] of rows.entries()) {
    assert.equal(r.tick,s.soak?7200*(i+1):1200)
    assert.equal(r.quality,s.profile)
    assert.ok(r.nvidia.samples>0)
    assert.ok(!r.gpu || r.timestamps)
    assert.ok(r.audio==='running' && r.graphs===1)
    if(r.scene==='spume') assert.ok(r.peakSpray>0 && r.landings>0)
    const end=[r.tick,...r.xyz,r.sea,r.view]
    if(endpoints.has(r.scene)) assert.deepEqual(end,endpoints.get(r.scene),name+' / '+r.scene)
    else endpoints.set(r.scene,end)
    results.push({
      pass:run,api:s.adapter.api,browser:s.channel,version:s.version,powerStart:s.ac,powerEnd:s.acEnd,profile:r.quality,scene:r.scene,
      frames:r.frames,seconds:r.seconds,tick:r.tick,x:r.xyz[0],y:r.xyz[1],z:r.xyz[2],
      view:r.view,sea:r.sea,landings:r.landings,peakVisibleSpray:r.peakSpray,
      width:r.resolution[0],height:r.resolution[1],scale:r.scale,minScale:r.scaleMin,maxScale:r.scaleMax,
      scaleChanges:r.changes,medianFPS:r.fps,meanFPS:r.avgFPS,low1pctFPS:r.low,p95ms:r.p95,p99ms:r.p99,
      worstMs:r.max,over33ms:r.over33,over50ms:r.over50,over100ms:r.over100,
      droppedTicks:r.dropped,warmupDrops:r.warmupDrops,
      cpuMs:r.cpu.mean,cpuP95ms:r.cpu.p95,physicsMs:r.physics.mean,
      gpuMs:r.gpu?.mean,gpuP95ms:r.gpu?.p95,gpuSamples:r.gpuSamples,
      draws:r.draws,triangles:r.triangles,peakTextureMiB:mib(r.texture),peakGeometryMiB:mib(r.geometry),
      peakTrackedMiB:mib(r.peak),endTrackedBytes:r.memory,geometries:r.geometries,textures:r.textures,
      programs:r.programs,uniformBuffers:r.buffers,colliders:r.colliders,audioGraphs:r.graphs,
      smiSamples:r.nvidia.samples,adapterMiB:r.nvidia.avgMiB,peakAdapterMiB:r.nvidia.maxMiB,
      gpuUtilPercent:r.nvidia.util,maxUtilPercent:r.nvidia.maxUtil,
      maxTempC:r.nvidia.maxC,meanWatts:r.nvidia.watts,meanClockMHz:r.nvidia.clockMHz,
      ...(review?{recenters:r.snaps,recenterCpuP95ms:r.recenterCPU?.p95,afterRecenterP95ms:r.afterRecenter?.p95,
        afterRecenterMaxMs:r.afterRecenter?.max}:{}),
    })
  }
  const group=results.slice(-rows.length)
  if(s.soak) {
    assert.equal(s.soakStats.frames,sum(group,'frames'))
    assert.ok(s.soakStats.wallSeconds>=599.9 && s.soakStats.wallSeconds<660)
    const steady=group.slice(-5)
    const change=Object.fromEntries(['endTrackedBytes','geometries','textures','programs','uniformBuffers','colliders','audioGraphs']
      .map(k=>[k,steady.at(-1)[k]-steady[0][k]]))
    const last=group.slice(-3)
    for(const key of Object.keys(change)) {
      assert.ok(change[key]<=0,name+' grew in '+key)
      assert.equal(max(last,key),min(last,key),name+' unstable '+key)
    }
    soaks.push({profile:s.profile,...s.soakStats,droppedTicks:sum(group,'droppedTicks'),
      over50ms:sum(group,'over50ms'),over100ms:sum(group,'over100ms'),changeFromMinute6:change})
  }
  console.log([run,name,'median FPS range',min(group,'medianFPS'),max(group,'medianFPS'),
    'mean of scene FPS',mean(group,'meanFPS'),'worst low',min(group,'low1pctFPS'),
    'worst p95/p99',max(group,'p95ms'),max(group,'p99ms'),
    'avg CPU/GPU',mean(group,'cpuMs'),group[0].gpuMs?mean(group,'gpuMs'):'—',
    'draws/triangles',mean(group,'draws'),mean(group,'triangles'),
    'peak tracked/adapter',max(group,'peakTrackedMiB'),max(group,'peakAdapterMiB'),
    'util',mean(group,'gpuUtilPercent'),'over50/dropped',sum(group,'over50ms'),sum(group,'droppedTicks'),
    'seconds',sum(group,'seconds')].map(round).join(' '))
}
await mkdir(dir,{recursive:true})
if(review) {
  if(existsSync(root+'first-review/balanced.json')) await load('first-review','balanced')
  for(const profile of profiles) await load('review',profile)
  for(const pass of ['repeat','powered']) {
    for(const profile of ['balanced','high']) {
      if(existsSync(root+pass+'/'+profile+'.json')) await load(pass,profile)
    }
  }
  await load('fallback-review','webgl-safe')
  if(existsSync(root+'fallback-repeat/webgl-safe.json')) await load('fallback-repeat','webgl-safe')
  await load('review','soak-balanced')
} else {
  for(const pass of ['before','after']) for(const profile of profiles) await load(pass,profile)
}
if(!review && !process.argv.includes('--short')) {
  // Include the initial WebGL2 measurement if the pre-warmup capture exists.
  if(existsSync(root+'fallback/webgl-safe.json')) await load('fallback','webgl-safe')
  await load('fallback-warmup','webgl-safe')
  for(const profile of profiles) await load('after','soak-'+profile)
}
const csv=[Object.keys(results[0]).join(','),...results.map(r=>Object.values(r).map(round).join(','))]
await writeFile(dir+'metrics.csv',csv.join('\n')+'\n')
if(soaks.length) await writeFile(dir+'soak.json',JSON.stringify(soaks,null,2)+'\n')
console.log(results.length,'samples with matching simulation endpoints')
