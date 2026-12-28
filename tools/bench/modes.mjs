import { mkdir, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { withBrowser, oceanURL as devURL } from './browser.mjs'
const oceanURL=process.argv.includes('--preview')?'http://localhost:4173/':devURL

const draft=process.argv.includes('--draft'),fallback=process.argv.includes('--fallback')
const dir=draft||fallback?'test-results/modes':'docs/phase-07'
await mkdir(dir,{recursive:true})
await withBrowser('chrome',async page=>{
  await page.setViewportSize({width:1280,height:720})
  page.on('pageerror',e=>console.log(e.message.slice(0,200)))
  page.on('console',e=>{if(e.type()==='error') console.log(e.text().slice(0,200))})
  if(process.argv.includes('--live')) return live(page)
  await page.addInitScript(gl=>{
    if(gl) Object.defineProperty(navigator,'gpu',{value:undefined})
    if(!sessionStorage.getItem('visited')) {
      localStorage.setItem('bluewater.rides','{bad json')
      sessionStorage.setItem('visited','1')
    }
    // Drive the same inputs as the player. Pulse the frame clock in 8-tick
    // intervals. No direct access to game objects, forces, scores or transforms.
    let stamp=1000,last=-1,turn=0
    const native=window.requestAnimationFrame.bind(window)
    window.left=0
    window.requestAnimationFrame=fn=>native(now=>{
      if(now!==last) {
        last=now
        if(window.left>0) {
          window.left--
          stamp+=1000/15
          const p=JSON.parse(document.body.dataset.profile)
          let steer=0
          if(window.drive && p.phase==='Playing' && !p.countdown) {
            const [x,y,z,w]=p.rotation
            const a=27*Math.PI/180,fx=Math.sin(a),fz=Math.cos(a)
            const yaw=Math.atan2(2*(x*z+w*y),1-2*(x*x+y*y))-a
            const side=p.pos[0]*fz-p.pos[2]*fx
            let error=yaw-.028*(side+19)
            if(p.mode==='trial' && p.gate) {
              const dx=p.gate.x-p.pos[0],dz=p.gate.z-p.pos[2]
              error=yaw+Math.atan2(dx*fz-dz*fx,Math.max(23,-dx*fx-dz*fz))+.2*p.omega
            }
            if(Math.abs(error)>(p.mode==='trial'?.038:.11)) steer=Math.sign(error)
          }
          if(steer!==turn) {
            const key=(v,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code:v>0?'KeyD':'KeyA'}))
            if(turn) key(turn,false)
            if(steer) key(steer,true)
            turn=steer
          }
        }
      }
      fn(stamp)
    })
  },fallback)
  const k=page.keyboard
  const shot=name=>page.screenshot({path:dir+'/'+name+'.jpg',quality:92})
  const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
  const state=()=>page.evaluate(()=>JSON.parse(document.body.dataset.profile))
  const phase=async name=>{
    await page.waitForSelector('body[data-phase='+name+']',{timeout:15000})
    await settle()
  }
  const advance=async(frames,drive=false)=>{
    await page.evaluate(([n,d])=>{window.left=n;window.drive=d},[frames,drive])
    await page.waitForFunction(()=>window.left===0 || document.body.dataset.phase==='Results',null,{timeout:180000})
    await page.evaluate(()=>{window.left=0})
    await settle()
    return state()
  }
  const click=id=>page.locator('#'+id).click({timeout:4500})
  const trace=async name=>{
    const file=page.waitForEvent('download',{timeout:7000})
    await click('trace')
    const path=dir+'/'+name+'.json'
    await (await file).saveAs(path)
    return JSON.parse(await readFile(path,'utf8'))
  }
  await page.goto(oceanURL+'?ride&menu&bench')
  await page.bringToFront()
  await phase('Menu')
  const adapter=JSON.parse(await page.locator('body').getAttribute('data-adapter'))
  console.log(adapter)
  assert.equal(adapter.api,fallback?'WebGL2':'WebGPU')
  assert.equal(adapter.acceleration,'Hardware')
  const records=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('bluewater.rides')))
  assert.equal((await records()).version,1)
  await shot('menu')
  try {
    await k.press('ArrowDown')
    await k.press('Enter')
    await phase('Playing')
    assert.equal((await state()).mode,'free')
    await k.down('s')
    const free=await advance(55)
    assert.equal(free.tick,440)
    assert.equal(free.gear,'R')
    assert.ok(free.knots<0)
    await k.up('s')
    await k.press('Escape')
    await phase('Paused')
    await click('modeSwitch')
    await click('trial')
    await phase('Playing')
    const count=await advance(15)
    assert.equal(count.tick,0)
    assert.equal(count.countdown,240)
    await k.press('Escape')
    await phase('Paused')
    assert.equal((await advance(9)).countdown,240)
    await k.press('Escape')
    await phase('Playing')
    await k.down('w')
    assert.equal((await advance(30)).tick,0)
    await advance(40,true)
    await shot('buoys')
    const first=await advance(66,true)
    assert.equal(first.passed,1)
    await k.up('w')
    await k.press('Escape')
    await phase('Paused')
    const stopped=await advance(8)
    for(const field of ['tick','pos','score','energy','countdown']) assert.deepEqual(stopped[field],first[field])
    await k.press('Escape')
    await phase('Playing')
    await k.down('w')
    await advance(24,true)
    await shot('bend')
    const trial=await advance(905,true)
    await k.up('w')
    console.log('Trial',trial.outcome,trial.tick,trial.passed)
    await phase('Results')
    await shot('finish')
    const race=await trace('trial')
    assert.equal(trial.outcome,'finished')
    assert.equal(trial.passed,8)
    assert.equal(race.events.filter(e=>e.kind==='gate').length,8)
    assert.equal((await records()).trial,trial.tick)
    assert.equal((await records()).nextCourse,1)
    if(!fallback) {
      const seeds=new Set([race.courseSeed])
      let best=trial.tick
      for(const index of [2,3]) {
        await click('reset')
        await phase('Playing')
        await k.down('w')
        const other=await advance(950,true)
        await k.up('w')
        await phase('Results')
        const log=await trace('trial-'+index)
        console.log('Trial',index,other.outcome,other.tick,other.passed)
        assert.equal(other.outcome,'finished')
        assert.equal(other.passed,8)
        best=Math.min(best,other.tick)
        seeds.add(log.courseSeed)
      }
      assert.equal(seeds.size,3)
      assert.equal((await records()).nextCourse,0)
      assert.equal((await records()).trial,best)
    }
    const fastest=(await records()).trial
    await click('modeSwitch')
    await click('pickWave')
    await phase('Playing')
    const lost=await advance(465)
    console.log('Idle',lost.outcome,lost.tick,lost.score)
    await phase('Results')
    await shot('loss')
    assert.equal(lost.outcome,'swamped')
    assert.equal(lost.score,0)
    assert.equal((await records()).wave,0)
    await k.press('r')
    await phase('Playing')
    const clean=await state()
    assert.equal(clean.tick,0)
    assert.equal(clean.countdown,360)
    assert.equal(clean.energy,100)
    assert.equal(clean.score,0)
    assert.equal(clean.wake,0)
    if(!fallback) {
      await k.down('w')
      await k.down('Shift')
      await advance(114,true)
      await shot('challenge')
      const wave=await advance(1800,true)
      await k.up('w')
      await k.up('Shift')
      await phase('Results')
      await shot('survival')
      const surf=await trace('wave')
      console.log('Challenge',wave.outcome,wave.tick,wave.score,wave.energy,surf.inputs.length,'input changes')
      assert.equal(wave.tick,14400)
      assert.equal(wave.outcome,'survived')
      assert.ok(wave.score>1000 && surf.events.some(e=>e.kind==='land'))
      await page.reload()
      await phase('Menu')
      assert.equal((await records()).wave,wave.score)
      assert.equal((await records()).trial,fastest)
      assert.match(await page.locator('#waveBest').textContent(),/Best/)
    }
    if(fallback) {
      await page.evaluate(()=>document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
    } else {
      await page.evaluate(()=>document.querySelector('canvas').dispatchEvent(new Event('webglcontextlost',{cancelable:true})))
    }
    await phase('Recovery')
    await page.locator('#message button').first().click()
    await phase('Menu')
    console.log('Restart, recovery and saved best passed')
  } catch(error) {
    await shot('failure')
    if((await state()).phase==='Playing') {await k.press('Escape');await settle()}
    if(await page.locator('#trace').isVisible()) await trace('failure')
    throw error
  }
},process.argv.includes('--preview'))

async function live(page) {
  // No frame clock override. Hold a powered turn on the real moving sea.
  await page.goto(oceanURL+'?ride&menu&bench')
  await page.bringToFront()
  await page.waitForSelector('#launch[open]')
  await page.locator('#pickWave').click()
  const start=Date.now()
  await page.keyboard.down('w')
  await page.keyboard.down('d')
  const profile=()=>page.evaluate(()=>JSON.parse(document.body.dataset.profile))
  for(let sec=30;sec<=120;sec+=30) {
    await page.waitForFunction(t=>{
      const s=JSON.parse(document.body.dataset.profile)
      return s.tick>=t || s.finished || s.phase==='Paused'
    },sec*120,{timeout:85000})
    const p=await profile()
    console.log('Wall seconds',((Date.now()-start)/1000).toFixed(2),'tick',p.tick,'score',p.score,
      'momentum',p.energy.toFixed(1),'dropped',p.dropped,p.outcome??p.phase)
    assert.ok(p.tick>=sec*120)
  }
  const p=await profile()
  assert.equal(p.outcome,'survived')
  assert.equal(p.tick,14400)
  await page.keyboard.up('w')
  await page.keyboard.up('d')
  await page.keyboard.press('r')
  await page.waitForFunction(()=>JSON.parse(document.body.dataset.profile).countdown>0)
  const clean=await profile()
  assert.equal(clean.tick,0)
  assert.equal(clean.score,0)
  assert.equal(clean.energy,100)
}
