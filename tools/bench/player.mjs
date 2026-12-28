import {withBrowser,oceanURL} from './browser.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const flags=new Set(process.argv.slice(2))
const base=flags.has('--preview')?'http://localhost:4173/':oceanURL
const dir=flags.has('--capture')?'docs/phase-11':'test-results/player'
await mkdir(dir,{recursive:true})

await withBrowser('chrome',async page=>{
  const options='?ride&menu&bench'
  const key=page.keyboard,press=k=>key.press(k),click=id=>page.click('#'+id,{timeout:7000})
  const profile=()=>page.evaluate(()=>JSON.parse(document.body.dataset.profile))
  const records=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('bluewater.rides')))
  const shot=name=>page.screenshot({path:dir+'/'+name+'.jpg',quality:90})
  const phase=async p=>page.waitForFunction(value=>document.body.dataset.phase===value,p,{timeout:13000})
  const ready=async()=>{
    await page.waitForFunction(()=>['ready','failed'].includes(document.body.dataset.state))
    assert.equal(await page.locator('body').getAttribute('data-state'),'ready',await page.innerText('#message'))
    await phase('Menu')
    await page.waitForTimeout(300)
  }
  const mode=async id=>{
    await click(id)
    await phase('Playing')
  }
  const errors=[]
  page.on('pageerror',e=>console.log('Page error',e.message))
  page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))})
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(base)) errors.push(r.url())})
  await page.addInitScript(()=>{
    const url=new URLSearchParams(location.search)
    if(!location.search && window.GPUAdapter) {
      const request=GPUAdapter.prototype.requestDevice
      GPUAdapter.prototype.requestDevice=async function(...args) {
        const device=await request.apply(this,args)
        window.loseDevice=()=>device.destroy()
        return device
      }
    }
    if(url.has('noGPU')) Object.defineProperty(navigator,'gpu',{value:undefined})
    if(url.has('noGL')) {
      const get=HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext=function(type,...args) {
        return type.startsWith('webgl')?null:get.call(this,type,...args)
      }
    }
    if(url.has('invalid')) localStorage.setItem('bluewater.rides','{broken')
    const raf=requestAnimationFrame.bind(window)
    let last=-1,offset=0
    window.requestAnimationFrame=fn=>raf(t=>{
      if(last!==t && window.slow) offset+=66
      last=t
      fn(t+offset)
    })
  })
  await page.setViewportSize({width:1280,height:720})
  await page.goto(base)
  await ready()
  if(await page.evaluate(()=>JSON.parse(document.body.dataset.adapter).api==='WebGPU')) {
    await page.evaluate(()=>window.loseDevice())
    await phase('Recovery')
    assert.equal(await page.getAttribute('body','data-disposed'),'true')
    assert.match(await page.innerText('#message'),/device lost/i)
    console.log('WebGPU device destruction and recovery menu passed')
  }
  await page.evaluate(()=>localStorage.removeItem('bluewater.rides'))
  await page.goto(base+options)
  await ready()
  const adapter=await page.evaluate(()=>JSON.parse(document.body.dataset.adapter))
  console.log('Start',adapter.api,adapter.acceleration,(await profile()).quality)
  assert.equal((await profile()).audio,'locked')
  assert.equal(await page.locator('#loadBar').evaluate(b=>b.value===b.max),true)
  assert.equal(await page.evaluate(()=>document.activeElement.id),'pickWave')
  await shot('start')
  await click('help')
  await page.waitForSelector('#manual[open]')
  await press('Escape')
  await click('options')
  await shot('preferences')
  await page.check('#reduced')
  await page.check('#stats')
  await page.focus('#mix-engine')
  await press('Home')
  await press('Escape')
  assert.equal((await profile()).audio,'locked')
  await page.selectOption('#startSea','calm')
  await page.selectOption('#graphics','safe')
  await page.waitForFunction(()=>JSON.parse(document.body.dataset.profile).quality==='safe')
  await page.reload()
  await ready()
  assert.equal((await records()).levels.engine,0)
  assert.ok((await records()).debug && (await records()).reduced)
  assert.equal(await page.inputValue('#startSea'),'calm')
  assert.equal((await profile()).quality,'safe')
  await press('ArrowDown')
  await press('Enter')
  await phase('Playing')
  await page.waitForFunction(()=>JSON.parse(document.body.dataset.profile).mixer.rms>.001)
  if(flags.has('--preview')) await page.context().setOffline(true)
  assert.equal((await profile()).mode,'free')
  assert.equal((await profile()).sea,'calm')
  assert.equal((await profile()).mixer.levels.engine,0)
  await page.waitForSelector('#tips')
  await page.waitForFunction(()=>JSON.parse(document.body.dataset.profile).seconds>1.6)
  console.log('Start timing',await page.locator('#debug').innerText())
  await press('p')
  await page.waitForSelector('#debug',{state:'hidden'})
  await shot('guide')
  await press('g')
  assert.equal((await records()).tutorial,false)
  await press('f')
  await page.waitForFunction(()=>!!document.fullscreenElement)
  await press('f')
  await page.waitForFunction(()=>!document.fullscreenElement)
  await page.setViewportSize({width:1920,height:1080})
  await page.waitForFunction(()=>document.querySelector('canvas').width>=1260)
  await page.setViewportSize({width:1280,height:720})
  await press('Escape')
  await phase('Paused')
  const paused=await profile()
  await press('Tab')
  await press('Enter')
  await page.waitForSelector('#preferences')
  await click('restore')
  assert.equal((await records()).quality,'auto')
  assert.equal((await records()).levels.engine,82)
  if(!await page.isDisabled('#profile')) {
    for(const q of ['high','balanced']) {
      await page.selectOption('#profile',q)
      await page.waitForFunction(q=>JSON.parse(document.body.dataset.profile).quality===q,q)
      assert.equal((await profile()).tick,paused.tick)
      assert.deepEqual((await profile()).pos,paused.pos)
    }
  }
  await shot('settings')
  await press('Escape')
  await press('Escape')
  await phase('Playing')
  await key.down('w')
  await page.waitForFunction(()=>JSON.parse(document.body.dataset.profile).knots>5)
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
  await phase('Paused')
  await key.up('w')
  await click('resume')
  await page.waitForFunction(()=>JSON.parse(document.body.dataset.profile).throttle===0)
  const focus=await page.evaluate(()=>{
    const field=document.createElement('input')
    document.body.append(field)
    field.focus()
    const allowed=field.dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowUp',cancelable:true,bubbles:true}))
    field.remove()
    document.querySelector('canvas').focus()
    return allowed
  })
  assert.ok(focus)
  const scale=(await profile()).scale
  await page.evaluate(()=>{window.slow=true})
  await page.waitForFunction(q=>JSON.parse(document.body.dataset.profile).scale<q,scale,{timeout:7000})
  await page.evaluate(()=>{window.slow=false})
  console.log('Adaptive resolution',scale,(await profile()).scale)
  const cdp=await page.context().newCDPSession(page)
  const listeners=async()=>{
    const result=[]
    for(const expression of ['window','document','document.querySelector("canvas")']) {
      const {result:{objectId}}=await cdp.send('Runtime.evaluate',{expression})
      const {listeners}=await cdp.send('DOMDebugger.getEventListeners',{objectId})
      result.push(listeners.length)
      await cdp.send('Runtime.releaseObject',{objectId})
    }
    return result
  }
  const snapshot=async()=>{
    const {geometries,textures,programs,colliders,mixer,memory}=await profile()
    return {geometries,textures,programs,colliders,graphs:mixer.graphs,memory,listeners:await listeners()}
  }
  const restart=async()=>{
    await press('r')
    await page.waitForFunction(()=>JSON.parse(document.body.dataset.profile).seconds<.3)
    await page.waitForFunction(()=>JSON.parse(document.body.dataset.profile).seconds>.35)
  }
  await restart()
  const before=await snapshot()
  for(let i=0;i<10;i++) await restart()
  const after=await snapshot()
  console.log('Ten restarts',before,after)
  assert.deepEqual(after,before)
  await press('Escape')
  await click('modeSwitch')
  await phase('Menu')
  await page.waitForFunction(()=>JSON.parse(document.body.dataset.profile).audio==='suspended')
  await page.setViewportSize({width:1920,height:1080})
  await shot('menu-wide')
  if(flags.has('--preview')) await page.context().setOffline(false)
  await page.goto(base+options+'&invalid')
  await ready()
  assert.equal((await records()).version,1)
  assert.equal((await records()).quality,'auto')
  await page.setViewportSize({width:1280,height:720})
  await page.goto(base+options+'&noGPU')
  await ready()
  assert.equal(await page.evaluate(()=>JSON.parse(document.body.dataset.adapter).api),'WebGL2')
  assert.equal((await profile()).quality,'safe')
  assert.ok(await page.isVisible('#compatibility') && await page.isDisabled('#graphics'))
  await shot('fallback')
  await mode('free')
  await key.down('w')
  await page.waitForFunction(()=>JSON.parse(document.body.dataset.profile).knots>5)
  await key.up('w')
  await page.evaluate(()=>document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
  await phase('Recovery')
  assert.equal(await page.getAttribute('body','data-disposed'),'true')
  await shot('lost')
  await click('help')
  await press('Escape')
  await page.locator('#message button').first().click()
  await page.waitForSelector('#launch[open]')
  await phase('Menu')
  await page.goto(base+options+'&noGPU&noGL')
  await phase('Recovery')
  assert.match(await page.innerText('#message'),/WebGPU or WebGL2/)
  await click('help')
  await page.waitForSelector('#manual[open]')
  assert.deepEqual(errors,[])
  console.log('Controls, persistence, invalid data, resize, fullscreen, blur, fallback, context recovery, local requests passed')
},true)
