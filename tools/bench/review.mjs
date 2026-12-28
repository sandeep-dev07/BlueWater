import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {withBrowser} from './browser.mjs'

const draft=process.argv.includes('--draft')
const dir=draft?'test-results/draft':'docs/phase-13'
await mkdir(dir,{recursive:true})
const runs=[
  {key:'calm',sea:'calm',view:'close',shots:[['A-calm',5]]},
  {key:'wall',view:'chase',right:[.5,5.5],shots:[['B-wall',8.3]]},
  {key:'carve',view:'drone',yaw:.38,tilt:.41,range:21,right:[1.4,3.6],turn:[5.7,7.3],shots:[['C-carve',7.3]]},
  {key:'leap',view:'drone',yaw:1.56,tilt:.2,range:13,shots:[['D-flight',7.7]]},
  {key:'strike',view:'chase',shots:[['E-impact',6.1]]},
  {key:'wide',view:'drone',yaw:.17,tilt:.36,range:34,shots:[['F-wide',7]]},
  {key:'helm',view:'helm',shots:[['G-helm',6.5]]},
  {key:'dusk',sky:'sunset',sea:'calm',right:[2,3],view:'chase',shots:[['H-sunset',6]]},
  {key:'gale',sky:'storm',view:'chase',shots:[['H-storm',6.4]]},
]
const server=await preview({preview:{host:'localhost',port:4173,strictPort:true}})
try {
  await withBrowser('chrome',async page=>{
    await page.setViewportSize({width:1920,height:1080})
    await page.addInitScript(({runs,draft})=>{
      // At 60 Hz each rendered step spans two ordinary physics ticks.
      // Keep the normal High budget without triggering its slow-frame fallback.
      const raf=requestAnimationFrame.bind(window)
      let clock=0,previous=-1
      window.requestAnimationFrame=callback=>raf(t=>{
        if(previous!==t) {clock+=1000/60;previous=t}
        callback(clock)
      })
      let g,rig,menu,renderer,ready=false,i=0
      const captures=[]
      window.stills=captures
      window.bluewaterMeter={
        begin(game,c,m,budget,f,a,r) {g=game;rig=c;menu=m;renderer=r},
        load() {
          if(ready) return
          const run=runs[i]
          rig.select(run.view)
          if(run.view==='drone') rig.orbit((rig.course-.75-run.yaw)/.005,(run.tilt-.56)/.004,Math.log(run.range/23)*1000)
          ready=true
        },
        step(input) {
          const t=g.sim.state.tick/120,r=runs[i]
          input.gas=true
          input.steer=r.right && t>=r.right[0] && t<r.right[1]?1:0
          if(r.turn && t>=r.turn[0] && t<r.turn[1]) input.steer=1
          return true
        },
        gpu(){},
        frame(){
          const s=g.sim.state,r=runs[i]
          const shot=r.shots.find(([,time])=>s.tick===Math.round(time*120))
          const end=r.shots.at(-1)[1]
          if(shot) {
            const name=shot[0]
            const canvas=renderer.domElement
            let target=canvas
            if(draft){
              target=document.createElement('canvas')
              target.width=608;target.height=342
              target.getContext('2d').drawImage(canvas,0,0,target.width,target.height)
            }
            captures.push({name,tick:s.tick,xyz:s.position.toArray(),view:rig.view,sea:g.sim.frame.field.sea,
              speed:s.speed,air:s.airborne,landings:s.landings,clearance:rig.clearance,heading:rig.course,
              steering:s.rudder,wake:JSON.parse(document.body.dataset.profile).wake,resolution:[canvas.width,canvas.height],
              jpg:target.toDataURL('image/jpeg',.96).split(',')[1]})
          }
          if(s.tick<Math.round(end*120)) return
          if(++i===runs.length){
            menu.pause(true);window.done=true
            return
          }
          ready=false
          g.setSea(runs[i].sea??'big')
          g.setWeather(runs[i].sky??'daylight')
          menu.start('free')
        }
      }
    },{runs,draft})
    await page.goto('http://localhost:4173/?ride&menu&meter&bench&sea=calm&quality=high')
    await page.waitForSelector('body[data-state=ready]')
    const gpu=await page.evaluate(()=>JSON.parse(document.body.dataset.adapter))
    assert.equal(gpu.acceleration,'Hardware')
    assert.equal(gpu.api,'WebGPU')
    await page.click('#free')
    await page.waitForFunction(()=>window.done,null,{timeout:240000,polling:500})
    const frames=await page.evaluate(()=>window.stills)
    assert.equal(frames.length,runs.flatMap(r=>r.shots).length)
    const shot=name=>frames.find(f=>f.name===name)
    assert.ok(shot('D-flight').air)
    assert.ok(shot('E-impact').landings>0 && !shot('E-impact').air)
    assert.ok(shot('C-carve').wake>0 && Math.abs(shot('C-carve').steering)>.01)
    assert.ok(frames.every(f=>f.clearance>.3 && f.xyz.every(Number.isFinite)))
    assert.ok(frames.every(f=>f.resolution[0]===1728 && f.resolution[1]===972))
    for(const data of frames) {
      await writeFile(dir+'/'+data.name+'.jpg',Buffer.from(data.jpg,'base64'))
      delete data.jpg
    }
    await writeFile(dir+'/shots.json',JSON.stringify({gpu,waveSeed:0xb10e,worldSeed:0x5ea76,runs,frames},null,2)+'\n')
    console.log(frames.length,'game frames',gpu.api,gpu.name)
  },true)
} finally {await server.close()}
