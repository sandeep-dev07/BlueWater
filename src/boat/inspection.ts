import { ACESFilmicToneMapping, Color, Group, PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { BreakerFrame } from '../ocean/BreakingWave'
import { makeOcean } from '../ocean/Ocean'
import { WaveField } from '../ocean/WaveField'
import { inspect } from '../render/diagnostic'
import { daylight } from './lighting'
import { detailAt, inspectionTime, loadS76, waterline } from './S76'
import markup from './inspection.html?raw'
import './inspection.css'

document.title = 'BLUEWATER · S76'
document.body.innerHTML = markup
const params = new URLSearchParams(location.search)
const el = (name: string) => document.getElementById(name)!
const canvas = document.querySelector('canvas')!
const message = el('message')
const selector = el('lod') as HTMLSelectElement
const views = ['close','side','chase','orbit','helm'] as const
const cameras = {
  close: [5.65,3.13,-6.7],
  side: [8.94,1.36,-.78],
  chase: [2.12,2.36,8.3],
  orbit: [5.08,6.43,5.35],
} as const
let stopped = false
function fail(reason: string) {
  if(stopped) return
  stopped = true
  message.hidden = false
  message.textContent = reason + ' '
  const retry = document.createElement('button')
  retry.textContent = 'Retry'
  retry.onclick = () => location.reload()
  message.append(retry)
  document.body.dataset.state = 'failed'
}

async function start() {
  const renderer = new WebGPURenderer({canvas, antialias:true, alpha:false, powerPreference:'high-performance'})
  renderer.onDeviceLost = ({api}) => fail(api+' device lost.')
  renderer.onError = (error) => { console.error(error); fail('Boat render failed.') }
  await renderer.init()
  const adapter = inspect(renderer,fail)
  document.body.dataset.adapter = JSON.stringify(adapter)
  renderer.shadowMap.enabled = true
  renderer.toneMapping=ACESFilmicToneMapping
  const scene = new Scene()
  const sea = new Group()
  const camera = new PerspectiveCamera(36,1,.04,3000)
  const field = new WaveField('calm')
  const surface = makeOcean(scene,new BreakerFrame(field),adapter.api==='WebGL2'?'safe':'balanced',true)
  sea.add(...scene.children)
  scene.add(sea)
  daylight(scene)
  const boat = await loadS76()
  const height = field.sample(0,0,inspectionTime).height-waterline
  boat.root.position.y = height
  scene.add(boat.root)
  const controls = new OrbitControls(camera,canvas)
  const helm = boat.root.getObjectByName('HelmCamera')!
  controls.minDistance = 1.35
  controls.maxDistance = 85
  controls.enablePan = true
  let view = views.find(v=>v===params.get('camera')) ?? 'close'
  let dry = params.has('dry')
  let testing = false, startTime = 0
  let level = -1
  const viewButtons = document.querySelectorAll<HTMLButtonElement>('[data-view]')
  function labels() {
    viewButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)))
    el('dry').setAttribute('aria-pressed',String(dry))
    el('rig').setAttribute('aria-pressed',String(testing))
    document.body.dataset.view = view
  }
  function water() {
    sea.visible = !dry
    scene.background = dry ? new Color(0x32465a) : null
    controls.maxPolarAngle = dry ? Math.PI : Math.PI*.49
    controls.update()
    labels()
  }
  function select(v: typeof view) {
    view = v
    if (view === 'helm') {
      helm.getWorldPosition(camera.position)
      controls.target.copy(camera.position)
      controls.target.z -= 2
      controls.target.y -= .91
    } else {
      controls.target.set(0,height+.16,view==='chase' ? .4 : -.39)
      camera.position.fromArray(cameras[view])
      camera.position.y += height
    }
    resize()
    controls.update()
    labels()
  }
  function resize() {
    const cap = adapter.api==='WebGL2'?1280:1920
    const ratio = Math.min(devicePixelRatio,cap/innerWidth,cap*.5625/innerHeight)
    renderer.setSize(Math.round(innerWidth*ratio),Math.round(innerHeight*ratio),false)
    camera.aspect=innerWidth/innerHeight
    camera.fov=view==='helm' ? 77 : 2*Math.atan(Math.tan(Math.PI/10)*Math.max(1,1.64/camera.aspect))*180/Math.PI
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize',resize)
  controls.addEventListener('start',()=>{
    const leavingHelm = view === 'helm'
    view='orbit'
    if (leavingHelm) resize()
    labels()
  })
  viewButtons.forEach(b=>{ b.onclick=()=>select(b.dataset.view as typeof view) })
  el('dry').onclick=()=>{ dry=!dry; water(); if(!dry) select(view) }
  el('rig').onclick=()=>{ testing=!testing; startTime=performance.now(); labels() }
  el('hide').onclick=()=>document.body.classList.add('clean')
  canvas.ondblclick=()=>document.body.classList.remove('clean')
  document.body.classList.toggle('clean',params.has('clean'))
  const fixed = params.get('lod')
  if(fixed && ['0','1','2'].includes(fixed)) selector.value=fixed
  window.addEventListener('keydown', event=>{
    if(event.repeat || event.altKey || event.ctrlKey || event.metaKey) return
    if(event.code==='KeyH') document.body.classList.toggle('clean')
    if(event.code==='KeyC') select(views[(views.indexOf(view)+1)%views.length]!)
    if(event.code==='KeyL') selector.selectedIndex=(selector.selectedIndex+1)%4
  })
  select(view)
  water()
  let last = -1000
  function render(now:number) {
    if(stopped) return
    const requested = Number(selector.value)
    const next = requested<0 ? detailAt(camera.position.distanceTo(boat.root.position),level) : requested
    const triangles = boat.show(next,testing ? Math.max(0,now-startTime)*.001 : 0)
    surface.update(camera,inspectionTime)
    renderer.render(scene,camera)
    if(stopped) return
    if(next!==level || now-last>400) {
      level=next
      last=now
      el('readout').textContent = adapter.api+'   /   LOD '+level+'   /   '+triangles.toLocaleString('en-US')+' tris'
      document.body.dataset.lod = String(level)
      document.body.dataset.triangles = String(triangles)
      if(params.has('bench')) document.body.dataset.draws = String(renderer.info.render.drawCalls)
    }
    message.hidden = true
    document.body.dataset.state = 'ready'
    requestAnimationFrame(render)
  }
  requestAnimationFrame(render)
}
void start().catch(error=>{ console.error(error); fail('Unable to load S76.') })
