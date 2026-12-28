import { mkdir,writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { withBrowser,oceanURL } from './browser.mjs'

const flag=name=>process.argv.includes('--'+name)
const fallback=flag('fallback'),live=flag('live')
const dir=flag('draft')||fallback?'test-results/weather':'docs/phase-09'
await mkdir(dir,{recursive:true})
await withBrowser('chrome',async(page,browser)=>{
  page.on('pageerror',e=>console.log(e.message.slice(0,500)))
  page.on('console',e=>{if(e.type()==='error') console.log(e.text().slice(0,550))})
  await page.setViewportSize({width:1920,height:1080})
  if(fallback) await page.addInitScript(()=>Object.defineProperty(navigator,'gpu',{value:undefined}))
  const info=()=>page.evaluate(()=>JSON.parse(document.body.dataset.profile))
  const load=async params=>{
    await page.goto(oceanURL+'?'+params)
    await page.waitForFunction(()=>['ready','failed'].includes(document.body.dataset.state),null,{timeout:45000})
    assert.equal(await page.locator('body').getAttribute('data-state'),'ready',await page.locator('#message').textContent())
    await page.bringToFront()
  }
  if(live) {
    await load('ride&bench&effects&sea=calm')
    const adapter=JSON.parse(await page.locator('body').getAttribute('data-adapter'))
    console.log(adapter)
    assert.equal(adapter.api,fallback?'WebGL2':'WebGPU')
    await page.waitForFunction(()=>JSON.parse(document.body.dataset.profile).seconds>2)
    await page.keyboard.down('w')
    // Unmodified animation clock and real controls. Exercise both complete
    // transitions and a turnaround while storm clouds are still arriving.
    const report=await page.evaluate(async seconds=>{
      const profile=()=>JSON.parse(document.body.dataset.profile)
      const dispatch=(code,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}))
      const first=profile(),frames=[],periods={},scales=new Set(),changes=[],slow=[]
      const timings=[3,15,29,42,52,56,63,74,84]
      let last,prev=first,peakExposureStep=0,peakGainStep=0,sunError=0,peakRain=0,peakMemory=0
      let peakSpeed=0,steering=false,glow=0,peakStep=0
      const start=performance.now()
      while(prev.seconds-first.seconds<seconds) {
        if(performance.now()-start>180000) throw Error('Timed run stalled')
        const now=await new Promise(requestAnimationFrame)
        const p=profile(),t=p.seconds-first.seconds
        if(p.phase!=='Playing' || p.level!==first.level ||
          ![...p.pos,...p.velocity,...p.rotation,...p.sun,...p.shadow,p.gain,p.exposure,p.knots,p.clearance].every(Number.isFinite))
          throw Error('Nonfinite sample or interrupted run at '+t)
        const ticks=p.tick-prev.tick
        if(ticks>0) {
          peakExposureStep=Math.max(peakExposureStep,Math.abs(p.exposure-prev.exposure)/ticks)
          peakGainStep=Math.max(peakGainStep,Math.abs(p.gain-prev.gain)/ticks)
          peakStep=Math.max(peakStep,Math.hypot(...p.pos.map((v,i)=>v-prev.pos[i]))/ticks)
        }
        peakSpeed=Math.max(peakSpeed,p.knots)
        glow=Math.max(glow,p.flash)
        peakRain=Math.max(peakRain,p.rain)
        peakMemory=Math.max(peakMemory,p.memory)
        sunError=Math.max(sunError,Math.hypot(...p.sun.map((v,i)=>v-p.shadow[i])))
        scales.add(p.scale)
        if(last!==undefined) {
          frames.push(now-last)
          if(now-last>40 && slow.length<20) slow.push({ms:now-last,t,sky:p.weather,draws:p.draws,
            programs:p.programs,previousPrograms:prev.programs,particles:p.visible,colliders:p.colliders})
          const period=(p.storm>0 && p.storm<1)||(p.dusk>0 && p.dusk<1)?'transition':p.weather
          ;(periods[period]??=[]).push(now-last)
        }
        if(t>=timings[0]) {
          timings.shift()
          dispatch('KeyT',true);dispatch('KeyT',false)
          changes.push(t)
        }
        const turn=(t>=17 && t<18.2)||(t>=44 && t<45.4)||(t>=70 && t<71.2)
        if(turn!==steering) {dispatch('KeyD',turn);steering=turn}
        last=now
        prev=p
      }
      if(steering) dispatch('KeyD',false)
      const stats=a=>{
        a.sort((x,y)=>x-y)
        const at=f=>a[Math.floor(f*a.length)]
        return {frames:a.length,avgFPS:1000*a.length/a.reduce((x,y)=>x+y,0),medianMs:at(.5),p95ms:at(.95),p99ms:at(.99),maxMs:a.at(-1)}
      }
      const samples=prev.gpuSamples-first.gpuSamples
      return {duration:prev.seconds-first.seconds,quality:prev.quality,scales:[...scales],changes,slow,overall:stats(frames),
        byCondition:Object.fromEntries(Object.entries(periods).map(([k,a])=>[k,stats(a)])),peakSpeed,peakRain,glow,
        peakMemory,sunError,peakExposureStep,peakGainStep,peakStep,dropped:prev.dropped-first.dropped,
        gpuMs:samples?(prev.gpuTotal-first.gpuTotal)/samples:null,samples}
    },fallback?36:95)
    await page.keyboard.up('w')
    console.log(report)
    assert.ok(report.peakSpeed>12 && report.peakRain>0)
    assert.ok(report.peakExposureStep<.00023 && report.peakGainStep<.002 && report.sunError<1e-10 && report.peakStep<.5)
    await writeFile(dir+'/live.json',JSON.stringify({adapter,browser:browser.version(),headless:true,report},null,2)+'\n')
    return
  }
  await load('paused&verify&clean&sea=big')
  const parity=JSON.parse(await page.locator('body').getAttribute('data-parity'))
  console.log('Shared wave samples',parity)
  assert.equal(parity.samples,125)
  assert.ok(parity.heightError<.0005 && parity.normalError<.0005 && parity.velocityError<.0005 && parity.foldedError<.002)
  await page.addInitScript(()=>{
    const raf=requestAnimationFrame.bind(window)
    let last=-1,t=1000
    window.left=0
    window.requestAnimationFrame=fn=>raf(stamp=>{
      if(stamp!==last) {
        last=stamp
        if(window.left>0) { window.left--; t+=window.interval??1000/60 }
      }
      fn(t)
    })
  })
  const advance=async n=>{
    await page.evaluate(x=>window.left=x,2*n)
    await page.waitForFunction(()=>window.left===0,null,{timeout:60000})
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
    return info()
  }
  const shots={}
  const shot=async name=>{
    const p=await info()
    const data=await page.screenshot({type:'jpeg',quality:95,path:dir+'/'+name+'.jpg'})
    const histogram=await page.evaluate(async jpeg=>{
      const bytes=Uint8Array.from(atob(jpeg),v=>v.charCodeAt(0))
      const image=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}))
      const ctx=document.createElement('canvas').getContext('2d')
      ctx.canvas.width=image.width;ctx.canvas.height=image.height
      ctx.drawImage(image,0,0)
      const rgba=ctx.getImageData(0,0,image.width,image.height).data
      let sum=0,white=0,black=0
      const bins=new Set()
      for(let i=0;i<rgba.length;i+=4) {
        const l=Math.round(.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2])
        sum+=l;bins.add(l)
        if(l>=252) white++
        if(l<4) black++
      }
      const n=rgba.length/4
      return {mean:sum/n,white:white/n,black:black/n,levels:bins.size}
    },data.toString('base64'))
    assert.ok(histogram.levels>150 && histogram.white<.03 && histogram.black<.05)
    console.log(name,p.tick,p.weather,p.knots,histogram)
    shots[name]={tick:p.tick,sky:p.weather,sea:p.sea,speedKnots:p.knots,exposure:p.exposure,sun:p.sun,
      rain:p.rain,spray:p.visible,scale:p.scale,histogram}
  }
  const ride=async params=>{
    await load('ride&bench&survey&'+params)
    await page.waitForFunction(()=>JSON.parse(document.body.dataset.profile).phase==='Playing')
  }
  await ride('sea=calm')
  await advance(18)
  await shot('daylight')
  await page.keyboard.press('t')
  await advance(111)
  const transition=await info()
  assert.ok(transition.dusk>.2 && transition.dusk<.7)
  await page.keyboard.press('Escape')
  await page.click('#settings')
  await page.check('#reduceFlash')
  assert.equal((await info()).dusk,transition.dusk)
  await page.click('#back')
  await page.click('#resume')
  await advance(0)
  await advance(131)
  assert.equal((await info()).dusk,1)
  await page.keyboard.down('w')
  await advance(186)
  await shot('sunset')
  await page.keyboard.up('w')
  await page.click('#weather')
  const storm=await advance(241)
  assert.equal(storm.weather,'storm')
  assert.ok(storm.rain>0 && storm.gain===1.32)
  await page.keyboard.press('t')
  assert.equal((await advance(241)).gain,.145)
  await ride('sea=big')
  await advance(90)
  await page.evaluate(async()=>{
    const {BreakerFrame}=await import('/src/ocean/BreakingWave.ts')
    const {WaveField}=await import('/src/ocean/WaveField.ts')
    const frame=new BreakerFrame(new WaveField('big'))
    const t=JSON.parse(document.body.dataset.profile).seconds
    const eye=frame.world(-15,frame.travel(t)+28),aim=frame.world(0,frame.travel(t)+2)
    document.body.dataset.survey=[eye.x,4.3,eye.z,aim.x,5.45,aim.z].join(',')
  })
  await advance(0)
  await shot('wall')
  await ride('weather=storm')
  await page.keyboard.down('w')
  await advance(133)
  await shot('squall')
  await advance(62)
  await shot('storm')
  const pulse=await advance(225)
  assert.equal(pulse.flash,0)
  assert.equal(await page.locator('#reduceFlash').isChecked(),true)
  assert.equal(pulse.tick,1680)
  await page.keyboard.up('w')
  // Deliberately run at 20 Hz to exercise runtime resolution changes,
  // separately from the live measurements. Twelve ticks per 100 ms.
  await page.evaluate(()=>window.interval=50)
  const low=await advance(45)
  assert.ok(low.scale<pulse.scale && low.rain<pulse.rain && low.level===pulse.level)
  assert.equal(low.tick-pulse.tick,540)
  assert.equal(low.gain,pulse.gain)
  await page.evaluate(()=>window.interval=1000/60)
  const full=await advance(540)
  assert.equal(full.scale,pulse.scale)
  assert.equal(full.level,pulse.level)
  const scales=[pulse.scale,low.scale,full.scale]
  console.log('Adaptive scale',scales)
  await writeFile(dir+'/shots.json',JSON.stringify({parity,shots,scales},null,2)+'\n')
},true)
