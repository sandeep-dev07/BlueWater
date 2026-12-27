import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {withBrowser,oceanURL} from './browser.mjs'

const fallback=process.argv.includes('--fallback')
const folder=fallback?'test-results/ride-gl':'docs/phase-04'
await mkdir(folder,{recursive:true})
await withBrowser('chrome',async(page,browser)=>{
  if(fallback) await page.addInitScript(()=>Object.defineProperty(navigator,'gpu',{value:undefined}))
  await page.setViewportSize({width:1920,height:1080})
  const input=page.keyboard
  const profile=()=>page.evaluate(()=>JSON.parse(document.body.dataset.profile))
  const wait=async(predicate,timeout=8000)=>{
    const result=await page.waitForFunction(predicate,null,{timeout})
    await result.dispose()
    return profile()
  }
  const grab=async(name)=>page.screenshot({path:folder+'/'+name+'.jpg',quality:92})
  await page.goto(oceanURL+'?ride&bench&sea=calm')
  await page.bringToFront()
  await page.waitForSelector('body[data-state]',{state:'attached'})
  assert.equal(await page.locator('body').getAttribute('data-state'),'ready',await page.locator('#message').textContent())
  const adapter=JSON.parse(await page.locator('body').getAttribute('data-adapter'))
  const size=await page.locator('canvas').evaluate(c=>[c.width,c.height])
  console.log(adapter,size)
  assert.equal(adapter.acceleration,'Hardware')
  assert.equal(adapter.api,fallback?'WebGL2':'WebGPU')
  assert.deepEqual(size,fallback?[1280,720]:[1440,810])
  await input.press('r')
  await input.down('ArrowUp')
  await input.down('Shift')
  const underway=await wait(()=>JSON.parse(document.body.dataset.profile).knots>20)
  assert.ok(underway.trim>.9)
  await input.down('ArrowRight')
  const right=await wait(()=>JSON.parse(document.body.dataset.profile).steer>.9)
  await input.up('ArrowRight')
  await input.up('Shift')
  await input.down('a')
  const left=await wait(()=>JSON.parse(document.body.dataset.profile).steer<-.9)
  assert.notDeepEqual(left.rotation,right.rotation)
  await input.up('a')
  await input.up('ArrowUp')
  await input.down('Space')
  await wait(()=>JSON.parse(document.body.dataset.profile).gear==='B')
  await input.up('Space')
  await input.down('s')
  await wait(()=>JSON.parse(document.body.dataset.profile).gear==='B')
  const astern=await wait(()=>JSON.parse(document.body.dataset.profile).knots< -4,10000)
  assert.equal(astern.gear,'R')
  await input.up('s')
  await input.press('Escape')
  const frozen=await profile()
  await page.waitForTimeout(300)
  assert.equal((await profile()).tick,frozen.tick)
  await input.press('Escape')
  await input.down('w')
  await wait(()=>JSON.parse(document.body.dataset.profile).throttle>.4)
  // Playwright forces focused tabs. Exercise the real handlers explicitly.
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
  assert.equal(await page.locator('body').getAttribute('data-paused'),'true')
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await input.press('Escape')
  await wait(()=>JSON.parse(document.body.dataset.profile).throttle===0)
  await input.up('w')
  await input.press('r')
  const reset=await wait(()=>JSON.parse(document.body.dataset.profile).tick<60)
  assert.equal(reset.health,100)
  console.log('Throttle, boost, left/right, brace, reverse, Esc, blur and reset passed')
  await page.locator('#sea').click()
  await page.locator('#sea').click()
  await input.press('r')
  await input.down('w')
  await wait(()=>JSON.parse(document.body.dataset.profile).sea==='big' && JSON.parse(document.body.dataset.profile).tick>18)
  await grab('approach')
  await wait(()=>JSON.parse(document.body.dataset.profile).air,10000)
  await grab('launch')
  await wait(()=>JSON.parse(document.body.dataset.profile).landings>0,7000)
  await wait(()=>JSON.parse(document.body.dataset.profile).seconds>5.55)
  await grab('crossing')
  await wait(()=>{
    const state=JSON.parse(document.body.dataset.profile)
    return state.seconds>8 && state.wet>.65 && state.landings>=2
  },12000)
  await grab('contact')
  await input.up('w')
  if(fallback) return

  // No screenshots or test-driver calls during the timed interval.
  await input.press('r')
  await input.down('w')
  await wait(()=>JSON.parse(document.body.dataset.profile).seconds>.5)
  const timing=await page.evaluate(()=>new Promise((resolve,reject)=>{
    const read=()=>JSON.parse(document.body.dataset.profile)
    const dt=[]
    let start,first,last
    function step(t) {
      if(document.hidden || document.body.dataset.paused==='true') return reject(Error('Ride interrupted'))
      if(!first){first=read();start=t}
      if(last!==undefined) dt.push(t-last)
      last=t
      if(t-start<20000) return requestAnimationFrame(step)
      const end=read(),ticks=end.steps-first.steps
      dt.sort((a,b)=>a-b)
      resolve({milliseconds:t-start,intervals:dt.length,fps:1000*dt.length/(t-start),
        median:dt[Math.floor(dt.length*.5)],p95:dt[Math.ceil(dt.length*.95)-1],worst:dt.at(-1),
        ticks,physicsMsPerTick:(end.cpu-first.cpu)/ticks,dropped:end.dropped-first.dropped,
        launches:end.launches-first.launches,landings:end.landings-first.landings,
        distance:Math.hypot(end.pos[0]-first.pos[0],end.pos[2]-first.pos[2]),health:end.health})
    }
    requestAnimationFrame(step)
  }))
  await input.up('w')
  console.log(timing)
  assert.ok(timing.ticks>2300 && timing.distance>50 && timing.launches>0 && timing.landings>0)
  assert.ok(timing.physicsMsPerTick<1000/120 && timing.p95<=22.2)
  const result={browser:browser.version(),adapter,size,timing}
  await writeFile(folder+'/profile.json',JSON.stringify(result,null,2)+'\n')
})
