import {preview} from 'vite'
import {chromium} from 'playwright'
import {spawn,execFileSync} from 'node:child_process'
import {createInterface} from 'node:readline'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const args=process.argv.slice(2)
const option=(name,def)=>args.find(a=>a.startsWith('--'+name+'='))?.split('=')[1]??def
const soak=args.includes('--soak'), gl=args.includes('--webgl')
const channel=option('browser','chrome'),tag=option('tag','run')
const profiles=option('profiles',gl?'safe':'safe,balanced,high').split(',')
assert.match(tag,/^[a-z0-9-]+$/i)
assert.ok(profiles.every(q=>['safe','balanced','high'].includes(q)))
const dir='test-results/perf/'+tag
await mkdir(dir,{recursive:true})
const smi=fields=>execFileSync('nvidia-smi',['--query-gpu='+fields,'--format=csv,noheader,nounits'],{encoding:'utf8',windowsHide:true}).trim()
const hardware=smi('name,driver_version,memory.total')
assert.match(hardware,/NVIDIA GeForce RTX 3050 A Laptop GPU/i)
const power=()=>execFileSync('powershell.exe',['-NoProfile','-Command',
  'Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SystemInformation]::PowerStatus.PowerLineStatus.ToString()'],{encoding:'utf8',windowsHide:true}).trim()
const ac=power()
console.log('Adapter, driver and MiB',hardware,'AC',ac)
const server=await preview({preview:{host:'localhost',port:4173,strictPort:true}})
const mean=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null
const peak=values=>values.length?Math.max(...values):null
async function run(q) {
  const browser=await chromium.launch({channel,headless:true,ignoreDefaultArgs:['--enable-unsafe-swiftshader']})
  let sampler
  try {
    const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
    const errors=[]
    page.on('console',e=>{if(e.type()==='error') errors.push(e.text().slice(0,250))})
    page.on('pageerror',e=>errors.push(e.message))
    page.on('crash',()=>errors.push('Page crashed'))
    if(gl) await page.addInitScript(()=>Object.defineProperty(navigator,'gpu',{value:undefined}))
    await page.addInitScript({path:'tools/bench/perfTrace.js'})
    const url='http://localhost:4173/?ride&menu&meter&quality='+q+(soak?'&soak&sea=big':'&sea=calm')
    await page.goto(url)
    await page.waitForFunction(()=>['ready','failed'].includes(document.body.dataset.state))
    const adapter=await page.evaluate(()=>JSON.parse(document.body.dataset.adapter))
    const cdp=await browser.newBrowserCDPSession()
    const {gpu}=await cdp.send('SystemInfo.getInfo')
    const renderer=gpu.auxAttributes.glRenderer
    const model=renderer?.match(/NVIDIA GeForce RTX 3050 A Laptop GPU/i)?.[0]
    const system={hardware,ac,adapter,model,channel,version:browser.version(),webgpu:gpu.featureStatus.webgpu,
      webgl:gpu.featureStatus.webgl,viewport:page.viewportSize(),soak,gl,profile:q}
    console.log(channel,system.version,model,adapter.api,adapter.name,q)
    assert.ok(model && adapter.acceleration==='Hardware' && /nvidia/i.test(adapter.name),'Unverified or non-NVIDIA renderer')
    assert.equal(adapter.api,gl?'WebGL2':'WebGPU')
    const counters=[]
    sampler=spawn('nvidia-smi',['--query-gpu=timestamp,memory.used,utilization.gpu,temperature.gpu,power.draw,clocks.gr',
      '--format=csv,noheader,nounits','-lms','500'],{windowsHide:true})
    createInterface({input:sampler.stdout}).on('line',line=>{
      const [stamp,...metrics]=line.split(',').map(v=>v.trim())
      const time=Date.parse(stamp)
      if(Number.isFinite(time)) counters.push([time,...metrics.map(Number)])
    })
    const file=dir+'/'+(gl?'webgl-':'')+(soak?'soak-':'')+q+'.json'
    const save=()=>writeFile(file,JSON.stringify({system,errors,rows,counters},(_,v)=>typeof v==='number'?
      Math.round(v*10000)/10000:v,2)+'\n')
    let rows=[]
    await page.click('#free')
    for(let i=0;i<(soak?10:7);i++) {
      await page.waitForFunction(index=>window.perfRows.length>index||document.body.dataset.state==='failed',i,
        {timeout:soak?120000:50000,polling:500})
      rows=await page.evaluate(()=>window.perfRows)
      const r=rows[i]
      assert.ok(r && r.quality===q && r.audio==='running' && r.graphs===1 && r.xyz.every(Number.isFinite),JSON.stringify({errors,r}))
      console.log(q,r.scene,'fps',r.fps.toFixed(1),'low',r.low.toFixed(1),'p95',r.p95.toFixed(1),
        'cpu',r.cpu.mean.toFixed(2),'gpu',r.gpu?.mean.toFixed(2),'draws',Math.round(r.draws),
        'tracked MiB',(r.memory/1048576).toFixed(1),'drops',r.dropped,'smi',counters.length)
      await save()
    }
    if(soak) system.soakStats=await page.evaluate(()=>window.perfSoak)
    await page.waitForTimeout(700)
    system.acEnd=power()
    for(const r of rows) {
      const samples=counters.filter(c=>c[0]>=r.start&&c[0]<=r.end)
      const col=i=>samples.map(c=>c[i]).filter(Number.isFinite)
      r.nvidia={samples:samples.length,avgMiB:mean(col(1)),maxMiB:peak(col(1)),util:mean(col(2)),
        maxUtil:peak(col(2)),maxC:peak(col(3)),watts:mean(col(4)),clockMHz:mean(col(5))}
    }
    await save()
    assert.deepEqual(errors,[])
    assert.ok(rows.every(r=>r.nvidia.samples>0),'Missing NVIDIA samples')
  } finally {
    sampler?.kill()
    await browser.close()
  }
}
try {
  for(const q of profiles) await run(q)
} finally {await server.close()}
