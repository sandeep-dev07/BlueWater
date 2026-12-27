import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { withBrowser, oceanURL } from './browser.mjs'

const fallback = process.argv.includes('--fallback')
const draft = fallback || process.argv.includes('--draft')
const dir = draft ? 'test-results/boat' : 'docs/phase-03'
await mkdir(dir, { recursive:true })
await withBrowser('chrome', async (page,browser)=>{
  if (fallback) await page.addInitScript(()=>Object.defineProperty(navigator,'gpu',{value:undefined}))
  page.on('console',m=>{ if(['error','warning'].includes(m.type())) console.log(m.text().slice(0,500)) })
  page.on('pageerror',e=>console.log(e.message))
  await page.setViewportSize(draft ? {width:1152,height:648} : {width:1920,height:1080})
  const settle = () => page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  const shot = async name=>{
    await settle()
    await page.screenshot({path:dir+'/'+name+'.png'})
  }
  await page.goto(oceanURL+'?boat&bench')
  await page.waitForSelector('body[data-state]')
  const body=page.locator('body')
  assert.equal(await body.getAttribute('data-state'),'ready',await page.locator('#message').textContent())
  const adapter=JSON.parse(await body.getAttribute('data-adapter'))
  const size=await page.locator('canvas').evaluate(c=>[c.width,c.height])
  console.log(browser.version(),adapter,size)
  if(fallback) assert.equal(adapter.api,'WebGL2')
  console.log(await page.locator('#readout').textContent(),await body.getAttribute('data-draws'))
  if (draft) await shot('ui')
  await page.keyboard.press('h')
  for(const name of ['close','side','chase','orbit','helm']){
    assert.equal(await body.getAttribute('data-view'),name)
    await shot(name)
    await page.keyboard.press('c')
  }
  await page.keyboard.press('h')
  await page.locator('#dry').click()
  await page.locator('[data-view="side"]').click()
  await page.keyboard.press('h')
  await shot('dry')
  const {width:w,height:h}=page.viewportSize()
  await page.mouse.move(w*.21,h*.52)
  await page.mouse.down()
  await page.mouse.move(w*.21+h*.49,h*.41,{steps:14})
  await page.mouse.up()
  assert.equal(await body.getAttribute('data-view'),'orbit')
  await shot('underside')
  await page.keyboard.press('h')
  await page.locator('#rig').click()
  await page.keyboard.press('h')
  await settle()
  const a=await page.screenshot()
  await page.waitForTimeout(480)
  assert.ok(!a.equals(await page.screenshot()),'Test rig did not move')
  await page.keyboard.press('h')
  await page.locator('#rig').click()
  await page.locator('#dry').click()
  await page.locator('[data-view="side"]').click()
  const measurements=[]
  for (const level of [1,2,0]) {
    await page.selectOption('#lod',String(level))
    await page.waitForFunction(l=>document.body.dataset.lod===String(l),level)
    await page.waitForTimeout(650)
    const sample=await page.evaluate(ms=>new Promise(resolve=>{
      const frames=[]
      let start,last
      function tick(now){
        start??=now
        if(last) frames.push(now-last)
        last=now
        if(now-start<ms) return requestAnimationFrame(tick)
        const {draws,triangles,lod}=document.body.dataset
        frames.sort((a,b)=>a-b)
        resolve({level:+lod,triangles:+triangles,draws:+draws,duration:now-start,
          intervals:frames.length,fps:1000*frames.length/(now-start),p95:frames[Math.ceil(frames.length*.95)-1]})
      }
      requestAnimationFrame(tick)
    }),draft?250:5000)
    measurements.push(sample)
    console.log(sample)
    if(draft) await shot('level'+level)
  }
  await page.selectOption('#lod','-1')
  await page.keyboard.press('h')
  await page.mouse.move(w*.5,h*.5)
  for(const level of [1,2]) {
    for(let i=0;i<25 && Number(await body.getAttribute('data-lod'))<level;i++) {
      await page.mouse.wheel(0,360)
      await settle()
    }
    assert.equal(Number(await body.getAttribute('data-lod')),level)
    if (level===2) await shot('distance')
  }
  console.log('Orbit, rig and manual and automatic detail changes passed')
  if(!draft) await writeFile(dir+'/profile.json',JSON.stringify({browser:browser.version(),adapter,size,measurements},null,2)+'\n')
})
