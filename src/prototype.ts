import './ui/ocean.css'
import { PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu'
import { inspect } from './render/diagnostic'
import { WaveField, type Sea } from './ocean/WaveField'
import { makeOcean } from './ocean/Ocean'
import { OceanClock } from './core/OceanClock'

const el = (id: string) => document.getElementById(id)!
const params = new URLSearchParams(location.search)
const field = new WaveField(params.get('sea') === 'calm' ? 'calm' : 'swell')
const clock = new OceanClock()
clock.seek(Number(params.get('t')) || 0)
clock.paused = params.has('paused')
let drone = params.get('view') === 'drone'
let stopped = false
const message = el('message')
const seek = el('seek') as HTMLInputElement
const canvas = document.querySelector('canvas')!
const scene = new Scene()
const camera = new PerspectiveCamera(56, 1, .075, 3000)

function fail(reason: string) {
  if (stopped) return
  stopped = true
  message.hidden = false
  message.textContent = reason
  const retry = document.createElement('button')
  retry.textContent = 'Retry'
  retry.onclick = () => location.reload()
  message.append(retry)
  document.body.dataset.state = 'failed'
}

function updateButtons() {
  for (const sea of ['calm','swell']) el(sea).setAttribute('aria-pressed', String(sea === field.sea))
  el('play').setAttribute('aria-label', clock.paused ? 'Play' : 'Pause')
  el('symbol').setAttribute('d', clock.paused ? 'M8 5l10 7-10 7Z' : 'M8 5v14m8-14v14')
  el('camera').querySelector('span')!.textContent = drone ? 'Drone' : 'Surface'
}

function controls() {
  for (const sea of ['calm', 'swell'] as Sea[]) {
    el(sea).onclick = () => { field.sea = sea; updateButtons() }
  }
  el('play').onclick = () => { clock.paused = !clock.paused; updateButtons() }
  el('camera').onclick = () => { drone = !drone; updateButtons() }
  el('rate').onclick = () => {
    clock.rate = clock.rate === 2 ? .25 : clock.rate * 2
    el('rate').textContent = clock.rate + '×'
  }
  seek.oninput = () => { clock.paused = true; clock.seek(seek.valueAsNumber); updateButtons() }
  el('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
  el('hide').onclick = () => document.body.classList.add('clean')
  canvas.onclick = () => document.body.classList.remove('clean')
  document.body.classList.toggle('clean', params.has('clean'))
  window.addEventListener('keydown', event => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.code === 'KeyH') document.body.classList.toggle('clean')
    if (event.code === 'KeyC') el('camera').click()
    if (event.code === 'Space' && !(event.target instanceof HTMLButtonElement)) {
      event.preventDefault()
      el('play').click()
    }
  })
  document.addEventListener('visibilitychange', () => clock.seek(clock.seconds))
  updateButtons()
}

function placeCamera(t: number) {
  if (drone) {
    camera.position.set(-26 + 44 * Math.sin(t * .11), 24 + 5 * Math.cos(t * .2), 44 * Math.cos(t * .11))
    camera.lookAt(camera.position.x + 12 * Math.cos(t * .09), 0, camera.position.z - 52)
  } else {
    // Anchor the view in XZ. Ease above the water only when a crest reaches the lens.
    const lift = field.sample(0, 0, t).height - .9
    camera.position.set(0, 1.95 + .5 * (lift + Math.hypot(lift, .65)), 0)
    camera.lookAt(0, camera.position.y - 1.1, -24)
  }
}

async function boot() {
  const renderer = new WebGPURenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
  renderer.onDeviceLost = ({ api }) => fail(api + ' device lost.')
  renderer.onError = error => { console.error(error); fail('Graphics error.') }
  await renderer.init()
  const adapter = inspect(renderer, fail)
  if (params.has('verify')) {
    const { verifySampling } = await import('./ocean/verifySampling')
    document.body.dataset.parity = JSON.stringify(await verifySampling(renderer))
  }
  const reduced = adapter.api === 'WebGL2'
  const ocean = makeOcean(scene, field, reduced)
  function resize() {
    const scale = Math.min(devicePixelRatio * .75, (reduced ? 1280 : 1440) / innerWidth, (reduced ? 720 : 810) / innerHeight)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(Math.round(innerWidth * scale), Math.round(innerHeight * scale), false)
  }
  resize()
  window.addEventListener('resize', resize)
  controls()
  document.body.dataset.adapter = JSON.stringify(adapter)
  let mark = 0, frames = 0
  function render(now: number) {
    if (stopped) return
    const t = clock.advance(now)
    placeCamera(t)
    ocean(camera, t)
    renderer.render(scene, camera)
    frames++
    if (!mark) mark = now
    if (now - mark > 650) {
      el('stats').textContent = adapter.api + '  /  ' + Math.round(1000 * frames / (now - mark)) + ' fps'
      frames = 0
      mark = now
    }
    el('time').textContent = t.toFixed(1) + ' s'
    seek.max = String(Math.max(60, Math.ceil(t / 60) * 60))
    seek.valueAsNumber = t
    if (stopped) return
    message.hidden = true
    document.body.dataset.state = 'ready'
    requestAnimationFrame(render)
  }
  requestAnimationFrame(render)
}
void boot().catch(error => { console.error(error); fail('Could not start the ocean renderer.') })
