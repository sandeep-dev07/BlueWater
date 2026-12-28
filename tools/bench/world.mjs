import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {withBrowser,oceanURL} from './browser.mjs'

const flag=id=>process.argv.includes('--'+id)
const fallback=flag('fallback')
const dir=flag('draft')||fallback?'test-results/world':'docs/phase-08'
await mkdir(dir,{recursive:true})
await withBrowser('chrome',async(page,browser)=>{
  page.on('console',e=>{if(e.type()==='error')console.log(e.text().slice(0,360))})
  page.on('pageerror',e=>console.log(e.message.slice(0,360)))
  if(fallback) await page.addInitScript(()=>Object.defineProperty(navigator,'gpu',{value:undefined}))
  const keyboard=page.keyboard
  const shot=name=>page.screenshot({path:dir+'/'+name+'.jpg',quality:94})
  const profile=()=>page.evaluate(()=>JSON.parse(document.body.dataset.profile))
  const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
  await page.setViewportSize({width:1920,height:1080})
  await page.goto(oceanURL+'?ride&bench&survey&sea=calm'+(fallback?'':'&effects'))
  await page.bringToFront()
  await page.waitForFunction(()=>document.body.dataset.state==='ready'||document.body.dataset.state==='failed')
  assert.equal(await page.locator('body').getAttribute('data-state'),'ready',await page.locator('#message').textContent())
  const adapter=JSON.parse(await page.locator('body').getAttribute('data-adapter'))
  const size=await page.locator('canvas').evaluate(c=>[c.width,c.height])
  console.log(adapter,size)
  assert.equal(adapter.api,fallback?'WebGL2':'WebGPU')
  assert.equal(adapter.acceleration,'Hardware')
  await page.waitForTimeout(1100)
  await shot('departure')
  const choices=[]
  for(let i=0;i<3;i++) {
    await keyboard.press('n')
    await page.waitForTimeout(180)
    choices.push(await page.locator('#place').textContent())
  }
  assert.equal(new Set(choices).size,3)
  await keyboard.press('h')
  const views={
    'cape-wide':[-163,43,104,-382,27,-203],
    'cape-close':[-226,27,-139,-386,43,-208],
    'cay-wide':[220,87,-413,187,0,-744],
    'cay-close':[194,9,-631,130,6,-754],
    'arch-wide':[364,56,494,685,19,337],
    'arch-close':[568,7,363,675,14,358],
  }
  const observe=async pos=>{
    await page.evaluate(x=>{document.body.dataset.survey=x.join(',')},pos)
    await settle()
    await page.waitForFunction(()=>!JSON.parse(document.body.dataset.profile).pending)
    await page.waitForTimeout(300)
  }
  if(!flag('drive')) for(const [name,pos] of Object.entries(views)) {
    await observe(pos)
    await shot(name)
  }
  console.log(flag('drive')?'Navigation passed':'Navigation and six views passed')
  if(flag('shots')) return
  // An observer traverses the full starter area, leaves every occupied
  // cell and returns. Warm the material variants before checking retention.
  const tour=async()=>page.evaluate(async()=>{
    const frames=[],enters=[]
    let previous=0,sites=-1,peak=0
    for(let i=0;i<380;i++) {
      const t=i/379*Math.PI*2
      const x=3900*Math.sin(t),z=2800*Math.sin(t*2)+52
      document.body.dataset.survey=[x.toFixed(2),44,z.toFixed(2),x*.94-4,6,z*.94-4].join(',')
      const now=await new Promise(requestAnimationFrame)
      const current=JSON.parse(document.body.dataset.profile)
      if(current.phase!=='Playing') throw Error('Streaming run interrupted by pause')
      const ms=now-previous
      peak=Math.max(peak,current.memory)
      if(previous) frames.push(ms)
      if(previous && current.islands>sites) enters.push(ms)
      previous=now
      sites=current.islands
    }
    frames.sort((a,b)=>a-b)
    return {frames:frames.length,median:frames[189],p95:frames[360],max:frames.at(-1),enters,peak}
  })
  const retention=[]
  const cdp=await page.context().newCDPSession(page)
  for(let i=0;i<(flag('drive')?0:fallback?2:flag('extended')?8:4);i++) {
    const run=await tour()
    await observe(views['cape-wide'])
    await cdp.send('HeapProfiler.collectGarbage')
    const {usedSize,backingStorageSize}=await cdp.send('Runtime.getHeapUsage')
    const {chunks,loaded,released,islands,memory,geometries,textures,programs,buffers}=await profile()
    assert.equal(chunks,loaded-released)
    assert.equal(islands,3)
    const row={...run,chunks,loaded,released,islands,memory,geometries,textures,programs,buffers,usedSize,backingStorageSize}
    console.log('Crossing',i,'p95',run.p95.toFixed(1),'peak',run.max.toFixed(1),'on load',Math.max(...run.enters).toFixed(1),
      'bytes',memory,'buffers',buffers,'heap',usedSize)
    retention.push(row)
  }
  const first=retention[0]
  for(const r of retention.slice(1)) {
    assert.equal(r.geometries,first.geometries)
    assert.equal(r.textures,first.textures)
    assert.equal(r.buffers,first.buffers)
    assert.equal(r.memory,first.memory)
  }
  // Save crossing data even when focus loss correctly pauses a later drive.
  const result={adapter,browser:browser.version(),headless:flag('headless'),size,views,retention}
  await writeFile(dir+'/world.json',JSON.stringify(result,null,2)+'\n')
  await page.evaluate(()=>{delete document.body.dataset.survey})
  await page.bringToFront()
  await page.waitForTimeout(flag('drive')?3800:450)
  await keyboard.press('h')
  await keyboard.press('r')
  await settle()
  await keyboard.down('w')
  const drive=await page.evaluate(async()=>{
    // The test corrects heading through the real helm. It never writes a
    // position, orientation, force, collision result or game timer.
    const frames=[],near=[],slow=[]
    const first=JSON.parse(document.body.dataset.profile)
    let last=0,steer=0,top=0,p,peakDraws=0,peakTriangles=0
    const press=(v,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code:v>0?'KeyD':'KeyA'}))
    do {
      const now=await new Promise(requestAnimationFrame)
      p=JSON.parse(document.body.dataset.profile)
      if(p.phase!=='Playing') throw Error('Drive interrupted: '+p.phase)
      const [x,y,z,w]=p.rotation
      const goal=Math.atan2(p.pos[0]+393,p.pos[2]+198)
      const yaw=Math.atan2(2*(x*z+w*y),1-2*(x*x+y*y))
      const delta=yaw-goal+.25*p.omega
      const next=Math.abs(delta)<.043?0:Math.sign(delta)
      if(next!==steer) {
        if(steer) press(steer,false)
        if(next) press(next,true)
        steer=next
      }
      if(last && p.tick>240) {
        frames.push(now-last)
        if(p.tick>1440) near.push(now-last)
        if(now-last>40) slow.push({ms:now-last,tick:p.tick,x:p.pos[0],z:p.pos[2],loaded:p.loaded,
          released:p.released,pending:p.pending,colliders:p.colliders,programs:p.programs,draws:p.draws,gpuPeak:p.gpuPeak})
      }
      last=now
      top=Math.max(top,p.knots)
      peakDraws=Math.max(peakDraws,p.draws)
      peakTriangles=Math.max(peakTriangles,p.triangles)
    } while(p.tick<4200 && !(p.ground> -4 && top>25 && p.knots<8))
    if(steer) press(steer,false)
    const stats=a=>{
      a.sort((a,b)=>a-b)
      return {frames:a.length,meanFPS:1000*a.length/a.reduce((a,b)=>a+b,0),medianFPS:1000/a[Math.floor(a.length*.5)],p95:a[Math.floor(a.length*.95)],max:a.at(-1)}
    }
    const gpuSamples=p.gpuSamples-first.gpuSamples
    return {overall:stats(frames),approach:stats(near),top,tick:p.tick,pos:p.pos,bed:p.ground,knots:p.knots,
      gpuSamples,gpuMeanMs:gpuSamples?(p.gpuTotal-first.gpuTotal)/gpuSamples:null,gpuPeak:p.gpuPeak,slow,stalls:p.stalls,
      peakDraws,peakTriangles,dropped:p.dropped,hull:p.health}
  })
  console.log('Coastal drive',JSON.stringify(drive))
  await keyboard.up('w')
  await page.waitForTimeout(950)
  await shot('coast')
  assert.ok(drive.top>25 && drive.tick<4200 && drive.bed<2)
  await keyboard.press('r')
  await settle()
  assert.equal((await profile()).ground,-16)
  assert.equal((await profile()).health,100)
  await writeFile(dir+'/world.json',JSON.stringify({...result,drive},null,2)+'\n')
  console.log('Reset and resource checks passed')
},flag('headless'))
