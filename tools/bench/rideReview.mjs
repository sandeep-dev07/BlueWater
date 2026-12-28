import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {withBrowser} from './browser.mjs'

// Real display and audio clocks, including reset. The deterministic still
// harness is deliberately separate. Never use recording FPS as a benchmark.
const dir='test-results/review'
await mkdir(dir,{recursive:true})
const server=await preview({preview:{host:'localhost',port:4173,strictPort:true}})
try {
  await withBrowser('chrome',async page=>{
    await page.setViewportSize({width:1920,height:1080})
    await page.addInitScript(()=>{
      let game,menu,rig,canvas,rec,epoch,run=0,lastSnap=0,lastTick=-12
      const impacts=[],frames=[],mix=[]
      const seconds=()=>Math.round(performance.now()-epoch)/1000
      window.report={impacts,frames,mix}
      window.bluewaterMeter={
        begin(manager,camera,ui,budget,clock,cue,renderer){
          game=manager;menu=ui;rig=camera;canvas=renderer.domElement
          // Observe the actual synchronous call site, even if four physics
          // ticks share one frame. Do not schedule or substitute any sound.
          const step=cue.step.bind(cue)
          cue.step=g=>{
            const {state:s,previous:p}=g.sim
            if(!run || s.impact<=2 || s.landings===p.landings) return step(g)
            const before=cue.profile().events.landing??0
            step(g)
            const after=cue.profile()
            impacts.push({run,tick:s.tick,seconds:seconds(),impact:s.impact,
              audioClock:after.clock,scheduled:(after.events.landing??0)-before})
          }
        },
        load(){},gpu(){},
        step(input) {
          if(!run) return true
          const t=game.sim.state.tick/120
          input.gas=true
          input.steer=run===2 && t>=.5 && t<5.5?1:0
          return true
        },
        frame(dt) {
          if(!run) return
          const p=JSON.parse(document.body.dataset.profile),m=p.mixer
          frames.push({run,seconds:seconds(),tick:p.tick,ms:dt*1000,view:p.view,pitch:p.angles[0],
            recenter:p.snaps>lastSnap,clearance:p.clearance,dropped:p.dropped})
          lastSnap=p.snaps
          if(p.tick-lastTick>=12) {
            mix.push({run,seconds:seconds(),tick:p.tick,rpm:m.rpm,motor:m.motor,filter:m.filter,
              crest:m.crest,air:p.air,peak:m.maxPeak,rms:m.rms,graphs:m.graphs,voices:m.highWater})
            lastTick=p.tick
          }
          if(run===1 && p.tick>=1800) {
            run++;lastTick=-12;menu.start('free')
          } else if(run===2 && p.tick>=1200 && rig.view!=='drone') {
            rig.select('drone')
          } else if(run===2 && p.tick>=1800) {
            run=0;rec.stop()
          }
        }
      }
      window.record=()=>{
        const stream=canvas.captureStream(30)
        stream.addTrack(window.bluewaterAudio.getAudioTracks()[0].clone())
        rec=new MediaRecorder(stream,{mimeType:'video/mp4;codecs=avc1.4D402A,mp4a.40.2',videoBitsPerSecond:14000000,audioBitsPerSecond:192000})
        const chunks=[]
        rec.ondataavailable=e=>chunks.push(e.data)
        rec.onstop=()=>{
          stream.getTracks().forEach(t=>t.stop())
          const link=document.createElement('a')
          link.href=URL.createObjectURL(new Blob(chunks,{type:'video/mp4'}))
          link.download='ride.mp4'
          link.click()
          URL.revokeObjectURL(link.href)
        }
        // Let Chrome initialize the encoder before the first timed input.
        // Keep both streams on one clock and remove only this idle pre-roll.
        const start=performance.now()
        rec.start(1000)
        setTimeout(()=>{
          epoch=performance.now()
          window.report.preRoll=(epoch-start)/1000
          run=1;menu.start('free')
        },3600)
        return [canvas.width,canvas.height]
      }
    })
    await page.goto('http://localhost:4173/?ride&menu&bench&meter&capture&sea=big&quality=balanced')
    await page.waitForSelector('body[data-state=ready]')
    const gpu=await page.evaluate(()=>JSON.parse(document.body.dataset.adapter))
    assert.equal(gpu.acceleration,'Hardware')
    assert.equal(gpu.api,'WebGPU')
    await page.click('#free')
    await page.waitForFunction(()=>window.bluewaterAudio && JSON.parse(document.body.dataset.profile).mixer.ready)
    await page.waitForTimeout(1500)
    const pending=page.waitForEvent('download',{timeout:65000})
    const resolution=await page.evaluate(()=>window.record())
    await (await pending).saveAs(dir+'/ride.mp4')
    const {impacts,frames,mix,preRoll}=await page.evaluate(()=>window.report)
    await writeFile(dir+'/trace.json',JSON.stringify({gpu,resolution,preRoll,impacts,frames,mix})+'\n')
    const stats=recenter=>{
      const a=frames.filter(f=>f.recenter===recenter).map(f=>f.ms).sort((a,b)=>a-b)
      return {frames:a.length,p95:a[Math.ceil(.95*a.length)-1],p99:a[Math.ceil(.99*a.length)-1],max:a.at(-1)}
    }
    const range=(data,k)=>[Math.min(...data.map(v=>v[k])),Math.max(...data.map(v=>v[k]))]
    const report={gpu,resolution,preRoll,impacts,normal:stats(false),recenter:stats(true),
      clearance:range(frames,'clearance'),dropped:range(frames,'dropped'),rpm:range(mix,'rpm'),
      crest:range(mix,'crest'),motor:range(mix,'motor'),peak:range(mix,'peak'),voices:range(mix,'voices')}
    await writeFile(dir+'/recording.json',JSON.stringify(report,null,2)+'\n')
    console.log(report)
    assert.ok(impacts.length>0 && impacts.every(e=>e.scheduled===1))
    assert.ok(mix.every(m=>m.graphs===1 && m.peak<=.78 && m.voices<=14))
    assert.ok(report.clearance[0]>.3)
  },true)
} finally {await server.close()}
