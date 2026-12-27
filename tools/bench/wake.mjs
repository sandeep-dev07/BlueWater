import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {withBrowser,oceanURL} from './browser.mjs'

const flag=name=>process.argv.includes('--'+name)
const record=flag('record'), shots=flag('shots'), retention=flag('retention')
const fallback=flag('fallback')
const quality=fallback || flag('safe')?'safe':flag('high')?'high':'balanced'
const caps={balanced:2000,high:4000,safe:800}
const dir='docs/phase-05'
await mkdir(dir,{recursive:true})
await mkdir('test-results',{recursive:true})
await withBrowser('chrome',async(page,browser)=>{
  if(fallback) await page.addInitScript(()=>Object.defineProperty(navigator,'gpu',{value:undefined}))
  await page.setViewportSize({width:1920,height:1080})
  const sea=record||shots||quality!=='balanced'?'calm':'big'
  await page.goto(oceanURL+'?ride&bench&effects&sea='+sea+'&quality='+quality)
  await page.bringToFront()
  await page.waitForSelector('body[data-state=ready]')
  const adapter=JSON.parse(await page.locator('body').getAttribute('data-adapter'))
  const size=await page.locator('canvas').evaluate(c=>[c.width,c.height])
  const profile=()=>page.evaluate(()=>JSON.parse(document.body.dataset.profile))
  const key=page.keyboard
  const wait=seconds=>page.waitForFunction(t=>JSON.parse(document.body.dataset.profile).seconds>=t,seconds,{timeout:20000})
  console.log(quality,adapter,size)
  assert.equal(adapter.acceleration,'Hardware')
  assert.equal(adapter.api,fallback?'WebGL2':'WebGPU')
  assert.equal((await profile()).cap,caps[quality])
  assert.deepEqual(size,{safe:[1280,720],balanced:[1440,810],high:[1920,1080]}[quality])
  await page.waitForTimeout(1100)
  // Warm the particle and depth pipelines before measuring.
  await key.press('r')
  await key.down('w')
  await wait(2.2)
  await key.up('w')
  await key.press('r')
  if(shots||record) {
    const grab=async name=>{
      const s=await profile()
      console.log(name,s.seconds,s.knots,s.wake,s.visible,s.impact,s.lens)
      if(shots) await page.screenshot({path:dir+'/'+name+'.jpg',quality:94})
    }
    if(record) await page.evaluate(()=>{
      const stream=document.querySelector('canvas').captureStream(60)
      const mimeType='video/mp4;codecs=avc1.42002a'
      const recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:11000000})
      const chunks=[]
      recorder.ondataavailable=e=>chunks.push(e.data)
      window.finishRide=()=>new Promise(resolve=>{
        recorder.onstop=()=>{
          stream.getTracks().forEach(t=>t.stop())
          const link=document.createElement('a')
          link.href=URL.createObjectURL(new Blob(chunks,{type:'video/mp4'}))
          link.download='bluewater-ride.mp4'
          link.click()
          resolve()
        }
        recorder.stop()
      })
      recorder.start(1000)
    })
    await key.down('w')
    await wait(5.8)
    await grab('acceleration')
    const run=await profile()
    assert.ok(run.wake>70 && run.particles>400 && run.knots>23)
    await key.down('a')
    await wait(8.45)
    await key.up('a')
    await key.up('w')
    await page.locator('#sea').click()
    await page.locator('#sea').click()
    await key.press('r')
    await key.down('w')
    await wait(1.4)
    await key.down('d')
    await wait(3.6)
    await key.up('d')
    await wait(6.96)
    await grab('carve')
    assert.ok((await profile()).crest>0)
    await wait(9.6)
    await key.up('w')
    await key.press('r')
    await key.down('w')
    await wait(12.65)
    assert.equal((await profile()).air,true)
    await page.waitForFunction(()=>JSON.parse(document.body.dataset.profile).impact>18)
    await wait(13.38)
    await grab('landing')
    assert.ok((await profile()).bursts>0)
    await wait(14.7)
    assert.equal((await profile()).lens,0)
    await key.up('w')
    if(record) {
      const file=page.waitForEvent('download')
      await page.evaluate(()=>window.finishRide())
      await (await file).saveAs('test-results/bluewater-ride.mp4')
    }
    return
  }

  await key.down('w')
  await wait(5)
  const base={browser:browser.version(),adapter,size,quality}
  if(retention) {
    const cdp=await page.context().newCDPSession(page)
    const samples=[]
    const read=async()=>{
      await cdp.send('HeapProfiler.collectGarbage')
      const {usedSize,backingStorageSize}=await cdp.send('Runtime.getHeapUsage')
      const {seconds,memory,geometries,textures,programs,snaps,particles,wake}=await profile()
      return {seconds,usedSize,backingStorageSize,memory,geometries,textures,programs,snaps,particles,wake}
    }
    const start=await read()
    for(let i=0;i<8;i++) {
      // Space samples by actual travel time. A throttled browser must
      // never pass this check just by waiting in the background.
      await wait(start.seconds+(i+1)*5)
      const sample=await read()
      console.log(sample.seconds,sample.usedSize,sample.backingStorageSize,sample.memory)
      samples.push(sample)
    }
    await writeFile(dir+'/retention.json',JSON.stringify({...base,samples},null,2)+'\n')
    for(const key of ['textures','geometries','programs','memory']) assert.ok(samples.every(s=>s[key]===samples[0][key]),key)
    assert.ok(samples.at(-1).usedSize-samples[0].usedSize<1024*1024)
    assert.ok(samples.at(-1).backingStorageSize-samples[0].backingStorageSize<128*1024)
    assert.ok(samples.at(-1).snaps>samples[0].snaps+20)
    assert.ok(samples.at(-1).seconds-samples[0].seconds>34)
    return
  }
  const timing=await page.evaluate(ms=>new Promise((resolve,reject)=>{
    const read=()=>JSON.parse(document.body.dataset.profile)
    const dt=[]
    let start,last,first,peak=0,seen=0,maxWake=0
    function frame(now) {
      if(document.hidden || document.body.dataset.paused==='true') return reject(Error('Interrupted'))
      const p=read()
      if(!first){start=now;first=p}
      if(last!==undefined) dt.push(now-last)
      last=now
      peak=Math.max(peak,p.particles)
      seen=Math.max(seen,p.visible)
      maxWake=Math.max(maxWake,p.wake)
      if(now-start<ms) return requestAnimationFrame(frame)
      dt.sort((a,b)=>a-b)
      const ticks=p.steps-first.steps,gpu=p.gpuSamples-first.gpuSamples
      resolve({ms:now-start,frames:dt.length,fps:1000*dt.length/(now-start),
        median:dt[Math.floor(dt.length*.5)],p95:dt[Math.ceil(dt.length*.95)-1],worst:dt.at(-1),
        gpuSamples:gpu,gpuMeanMs:gpu?(p.gpuTotal-first.gpuTotal)/gpu:null,
        ticks,dropped:p.dropped-first.dropped,msPerTick:(p.cpu-first.cpu)/ticks,
        peak,seen,maxWake,cap:p.cap,draws:p.draws,memory:p.memory,snaps:p.snaps-first.snaps,
        launches:p.launches-first.launches,landings:p.landings-first.landings,bursts:p.bursts-first.bursts})
    }
    requestAnimationFrame(frame)
  }),quality==='balanced'?30000:10000)
  await key.up('w')
  console.log(timing)
  await writeFile(dir+'/'+(fallback?'webgl':quality)+'.json',JSON.stringify({...base,timing},null,2)+'\n')
  assert.ok(timing.peak<=timing.cap && timing.peak>timing.cap*.2 && timing.maxWake>30)
  assert.ok(timing.fps>=(quality==='balanced'?45:30))
  assert.ok(timing.p95<=(quality==='balanced'?22.2:33.4))
  if(quality==='balanced') assert.ok(timing.landings>=3 && timing.bursts>=1)
})
