import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {withBrowser,oceanURL} from './browser.mjs'

const flag=name=>process.argv.includes('--'+name)
const fallback=flag('fallback')
const dir=fallback || flag('draft')?'test-results/cameras':'docs/phase-06'
await mkdir(dir,{recursive:true})
await withBrowser('chrome',async(page,browser)=>{
  if(fallback) await page.addInitScript(()=>Object.defineProperty(navigator,'gpu',{value:undefined}))
  page.on('pageerror',e=>console.log(e.message.slice(0,320)))
  page.on('console',e=>{if(e.type()==='error')console.log(e.text().slice(0,320))})
  const k=page.keyboard
  const profile=()=>page.evaluate(()=>JSON.parse(document.body.dataset.profile))
  const size=async(w,h)=>{
    await page.setViewportSize({width:w,height:h})
    await page.waitForFunction(()=>document.querySelector('canvas').clientWidth===innerWidth)
  }
  const shot=name=>page.screenshot({path:dir+'/'+name+'.jpg',quality:94})
  const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
  const load=async sea=>{
    await page.goto(oceanURL+'?ride&bench&sea='+sea)
    await page.bringToFront()
    await page.waitForSelector('body[data-state=ready]',{timeout:20000})
    await settle()
    const adapter=JSON.parse(await page.locator('body').getAttribute('data-adapter'))
    console.log(adapter)
    assert.equal(adapter.api,fallback?'WebGL2':'WebGPU')
    assert.equal(adapter.acceleration,'Hardware')
    return adapter
  }
  if(flag('touch')) {
    const session=await page.context().newCDPSession(page)
    await session.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5})
    await page.setViewportSize({width:896,height:414})
    await load('calm')
    const contact=async(code,id)=>{
      const rect=await page.locator('[data-key='+code+']').boundingBox()
      assert.ok(rect)
      return {x:rect.x+rect.width/2,y:rect.y+rect.height/2,id}
    }
    const gas=await contact('KeyW',1),right=await contact('KeyD',2)
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[gas]})
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[gas,right]})
    await page.waitForFunction(()=>{
      const s=JSON.parse(document.body.dataset.profile)
      return s.throttle>.85 && s.steer>.85
    },null,{timeout:4000})
    await shot('touch')
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await page.waitForFunction(()=>{
      const s=JSON.parse(document.body.dataset.profile)
      return !s.throttle && !s.steer
    },null,{timeout:4000})
    console.log('Two simultaneous touch inputs and release passed')
    return
  }
  if(flag('live')) return live(page,load,shot,profile,settle,size)

  // Freeze the browser's frame timestamps once the fixed-step simulation
  // reaches the shot. No boat, wave, or camera transforms are injected.
  await page.addInitScript(()=>{
    const raf=window.requestAnimationFrame.bind(window)
    let stamp=1000,last=-1
    window.remainingFrames=0
    window.requestAnimationFrame=fn=>raf(now=>{
      if(now!==last) {
        last=now
        if(window.remainingFrames>0) {
          stamp+=1000/60
          window.remainingFrames--
        }
      }
      fn(stamp)
    })
  })
  await page.setViewportSize({width:1920,height:1080})
  const adapter=await load('big')
  const advance=async frames=>{
    await page.evaluate(n=>{window.remainingFrames=n},frames)
    await page.waitForFunction(()=>window.remainingFrames===0)
    await settle()
  }
  await k.press('r')
  await settle()
  await k.down('w')
  await advance(84)
  await k.down('d')
  await advance(132)
  await k.up('d')
  await advance(182)
  await k.up('w')
  const reference=await profile()
  const cameras=[]
  for(const view of ['chase','close','helm','drone']) {
    await settle()
    const p=await profile()
    console.log(view,p.view,p.tick,p.seconds,p.clearance,p.fov)
    assert.equal(p.view,view)
    assert.equal(p.tick,796)
    assert.deepEqual(p.pos,reference.pos)
    assert.deepEqual(p.rotation,reference.rotation)
    assert.ok(p.clearance>.25)
    if(view==='helm') {
      assert.equal(p.eye[0],p.socket[0])
      assert.equal(p.eye[2],p.socket[2])
    }
    await shot(view)
    cameras.push({view,position:p.eye,angles:p.angles,clearance:p.clearance,fov:p.fov})
    await k.press('c')
  }
  await size(1280,720)
  await settle()
  await shot('chase-720')
  await k.press('Escape')
  await settle()
  await shot('menu')
  await k.press('Tab')
  await k.press('Enter')
  await settle()
  assert.ok(await page.locator('#preferences').isVisible())
  await shot('settings')
  await writeFile(dir+'/views.json',JSON.stringify({
    browser:browser.version(),adapter,seed:'0xb10e',tick:reference.tick,seconds:reference.seconds,
    position:reference.pos,rotation:reference.rotation,cameras,
  },null,2)+'\n')
})

async function live(page,load,shot,profile,settle,size) {
  const k=page.keyboard
  const press=key=>k.press(key)
  const wait=async predicate=>{
    const handle=await page.waitForFunction(predicate,null,{timeout:12000})
    await handle.dispose()
    return profile()
  }
  const paused=async()=>{
    await page.waitForSelector('#overlay[open]')
    await settle()
    const freeze=await profile()
    await page.waitForTimeout(440)
    const after=await profile()
    for(const key of ['tick','seconds','trip','score','health','pos','rotation','eye','angles','particles']) {
      assert.deepEqual(after[key],freeze[key],key)
    }
    assert.equal(after.cue,false)
    return after
  }
  const layout=async()=>{
    await settle()
    const issues=await page.evaluate(()=>{
      const bounds=[]
      const errors=[]
      for(const selector of ['.identity','.buttons','.gauge','.data','.plotter','#challenge','#tips','#notice']) {
        const node=document.querySelector(selector)
        if(!node.offsetWidth) continue
        const r=node.getBoundingClientRect()
        if(r.left<0||r.right>innerWidth+1||r.top<0||r.bottom>innerHeight+1) errors.push('clipped '+selector)
        for(const [name,b] of bounds) if(b.left<r.right&&b.right>r.left&&b.top<r.bottom&&b.bottom>r.top)
          errors.push(name+' overlaps '+selector)
        bounds.push([selector,r])
      }
      const c=document.querySelector('canvas')
      if(c.clientWidth!==innerWidth||c.clientHeight!==innerHeight) errors.push('canvas')
      return errors
    })
    assert.deepEqual(issues,[])
  }

  await page.setViewportSize({width:1920,height:1080})
  const adapter=await load('calm')
  assert.equal(await page.locator('#touch').isVisible(),false)
  await layout()
  await press('r')
  await k.down('w')
  await wait(()=>JSON.parse(document.body.dataset.profile).knots>12)
  const views=[]
  for(const name of ['chase','close','helm','drone']) {
    if(name!=='chase') await press('c')
    await settle()
    const p=await profile()
    assert.equal(p.view,name)
    assert.ok(p.clearance>0 && p.throttle>.9)
    views.push(name)
    await page.waitForTimeout(260)
  }
  const a=await profile()
  await page.mouse.move(900,380)
  await page.mouse.down()
  await page.mouse.move(1140,500,{steps:12})
  await page.mouse.up()
  await page.mouse.wheel(0,-330)
  await page.waitForTimeout(550)
  const b=await profile()
  assert.ok(Math.abs(b.angles[1]-a.angles[1])>.65)
  assert.ok(b.tick>a.tick && b.throttle>.9 && b.steer===0)
  await k.up('w')
  await press('p')
  await page.waitForSelector('#debug:visible')
  await page.waitForTimeout(450)
  await shot('debug')
  const debug=await page.locator('#debug').textContent()
  assert.match(debug,/FPS.*p95/)
  assert.ok(debug.includes(adapter.name))
  const size1=await page.locator('canvas').evaluate(c=>[c.width,c.height])
  assert.ok(debug.includes(size1.join(' × ')))
  console.log('Views, orbit, zoom and profiler',views,debug)
  await press('h')
  assert.equal(await page.locator('header').isVisible(),false)
  await press('h')
  await press('p')
  await press('r')
  await settle()
  assert.equal((await profile()).view,'chase')
  await size(1280,720)
  await layout()
  const size2=await page.locator('canvas').evaluate(c=>[c.width,c.height])
  assert.ok(size2[0]<size1[0] && size2[1]<size1[1])
  await press('f')
  await page.waitForFunction(()=>document.fullscreenElement!==null)
  await layout()
  await press('f')
  await page.waitForFunction(()=>!document.fullscreenElement)
  await layout()
  console.log('Hide HUD, reset, resize and fullscreen passed',size1,size2)

  await press('Escape')
  await paused()
  const focused=()=>page.evaluate(()=>document.activeElement.id)
  assert.equal(await focused(),'resume')
  await press('Tab')
  await press('Enter')
  assert.equal(await focused(),'view')
  await press('Tab')
  await press('ArrowRight')
  await press('Tab')
  assert.equal(await focused(),'reduced')
  if(!await page.locator('#reduced').isChecked()) await press('Space')
  await press('Escape')
  assert.equal(await focused(),'resume')
  await press('Escape')
  await settle()
  const pref=await profile()
  assert.equal(pref.sensitivity,1.05)
  assert.ok(pref.reduced)
  await k.down('ArrowUp')
  await wait(()=>JSON.parse(document.body.dataset.profile).throttle>.9)
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
  await paused()
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await press('Escape')
  await wait(()=>JSON.parse(document.body.dataset.profile).throttle===0)
  await k.up('ArrowUp')
  console.log('Menu, keyboard settings, pause and blur passed')

  await press('Escape')
  await press('Tab')
  await press('Tab')
  assert.equal(await focused(),'modeSwitch')
  await press('Enter')
  await page.locator('#trial').click()
  await wait(()=>JSON.parse(document.body.dataset.profile).mode==='trial')
  await k.down('w')
  await wait(()=>JSON.parse(document.body.dataset.profile).knots>10)
  await layout()
  await shot('rings')
  const first=await wait(()=>JSON.parse(document.body.dataset.profile).score===1)
  await press('Escape')
  const frozen=await paused()
  assert.equal(frozen.audio,'suspended')
  assert.equal(frozen.score,1)
  await k.up('w')
  await press('Escape')
  await page.waitForTimeout(170)
  const again=await profile()
  assert.ok(again.tick>frozen.tick && again.tick-frozen.tick<50)
  assert.equal(again.audio,'running')
  assert.equal(again.cue,false)
  assert.equal(first.audio,'running')
  console.log('Gate crossing, clock and audio suspension passed',first.score,first.cue)
  await press('Escape')
  await page.locator('#modeSwitch').click()
  await page.locator('#free').click()
  await wait(()=>JSON.parse(document.body.dataset.profile).mode==='free')
  await k.down('ArrowUp')
  await wait(()=>JSON.parse(document.body.dataset.profile).knots>17)
  await k.down('a')
  await wait(()=>JSON.parse(document.body.dataset.profile).steer<-.9)
  await k.up('a')
  await k.down('ArrowRight')
  await wait(()=>JSON.parse(document.body.dataset.profile).steer>.9)
  await k.up('ArrowRight')
  await k.up('ArrowUp')
  await k.down('s')
  await wait(()=>JSON.parse(document.body.dataset.profile).gear==='B')
  const reverse=await wait(()=>JSON.parse(document.body.dataset.profile).knots< -4)
  assert.equal(reverse.gear,'R')
  await k.up('s')
  console.log('Left/right, brake and reverse passed')
}
