import './ui/ocean.css'
import { ACESFilmicToneMapping, PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu'
import { inspect } from './render/diagnostic'
import { WaveField, type Sea } from './ocean/WaveField'
import { makeOcean } from './ocean/Ocean'
import { OceanClock } from './core/OceanClock'
import { OceanProfiler } from './core/OceanProfiler'
import { BreakerFrame } from './ocean/BreakingWave'
import { budgets, type Quality } from './ocean/OceanClipmap'
import { placeCamera, views } from './ocean/views'

const el = (id: string) => document.getElementById(id)!
const params = new URLSearchParams(location.search)
const seaOptions: Sea[] = ['calm','swell','big']
const field = new WaveField(seaOptions.find(s => s === params.get('sea')) ?? 'big')
const heading = Number(params.get('heading') ?? 27)
const frame = new BreakerFrame(field, Number.isFinite(heading) ? heading : 27)
const clock = new OceanClock()
clock.seek(Number(params.get('t')) || 0)
clock.paused = params.has('paused')
let view = views.find(v => v === params.get('view')) ?? (field.sea === 'big' ? 'wall' : 'surface')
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
  for (const sea of seaOptions) el(sea).setAttribute('aria-pressed', String(sea === field.sea))
  el('play').setAttribute('aria-label', clock.paused ? 'Play' : 'Pause')
  el('symbol').setAttribute('d', clock.paused ? 'M8 5l10 7-10 7Z' : 'M8 5v14m8-14v14')
  el('camera').querySelector('span')!.textContent = view[0]!.toUpperCase() + view.slice(1)
}

function controls() {
  for (const sea of seaOptions) {
    el(sea).onclick = () => { field.transition(sea); updateButtons() }
  }
  el('play').onclick = () => { clock.paused = !clock.paused; updateButtons() }
  el('camera').onclick = () => { view = views[(views.indexOf(view) + 1) % views.length]!; updateButtons() }
  el('stats').onclick = () => { el('profile').hidden = !el('profile').hidden }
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
    if (event.code === 'KeyP') el('stats').click()
    if (event.code === 'Space' && !(event.target instanceof HTMLButtonElement)) {
      event.preventDefault()
      el('play').click()
    }
  })
  document.addEventListener('visibilitychange', () => clock.seek(clock.seconds))
  updateButtons()
}

async function boot() {
  const renderer = new WebGPURenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
  renderer.onDeviceLost = ({ api }) => fail(api + ' device lost.')
  renderer.onError = error => { console.error(error); fail('Graphics error.') }
  await renderer.init()
  const adapter = inspect(renderer, fail)
  if (params.has('verify')) {
    const { verifySampling } = await import('./ocean/verifySampling')
    document.body.dataset.parity = JSON.stringify(await verifySampling(renderer, heading))
  }
  const quality: Quality = adapter.api === 'WebGL2' || params.get('quality') === 'safe' ? 'safe'
    : params.get('quality') === 'high' ? 'high' : 'balanced'
  const budget = budgets[quality]
  renderer.toneMapping=ACESFilmicToneMapping
  const ocean = makeOcean(scene, frame, quality)
  const profiler = new OceanProfiler()
  function resize() {
    const scale = budget.scale * Math.min(devicePixelRatio, 1920 / innerWidth, 1080 / innerHeight)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(Math.round(innerWidth * scale), Math.round(innerHeight * scale), false)
  }
  resize()
  window.addEventListener('resize', resize)
  controls()
  document.body.dataset.adapter = JSON.stringify(adapter)
  let mark = 0, last = 0
  function render(now: number) {
    if (stopped) return
    const before = performance.now()
    const t = clock.advance(now)
    field.advanceSea(last ? (now - last) / 1000 : 0)
    last = now
    placeCamera(camera, frame, view, t)
    ocean.update(camera, t)
    if (params.has('probe')) canvas.dataset.origin = ocean.clipmap.origin.toArray().join(',')
    renderer.render(scene, camera)
    profiler.record(now, performance.now() - before)
    if (now - mark > 650) {
      const stats = profiler.snapshot()
      const { memory, render } = renderer.info
      el('stats').textContent = adapter.api + '  /  ' + Math.round(stats.fps) + ' fps'
      const triangles = ocean.clipmap.triangles, snaps = ocean.clipmap.recenters
      el('profile').textContent = [
        adapter.name + '  ·  ' + quality, canvas.width + ' × ' + canvas.height + '  ·  ' + budget.levels + ' levels',
        'p95 ' + stats.p95.toFixed(2) + ' ms   CPU ' + stats.cpu.toFixed(2) + ' ms',
        triangles + ' ocean triangles  ·  ' + render.drawCalls + ' draws',
        snaps + ' recenters  ·  ' + (memory.total / 1048576).toFixed(1) + ' MiB tracked',
      ].join('\n')
      if (params.has('bench')) document.body.dataset.profile = JSON.stringify({
        ...stats, quality, triangles, snaps, time: t, draws: render.drawCalls, memory: memory.total,
        geometries: memory.geometries, textures: memory.textures, programs: memory.programs,
        gain: field.gain, strength: field.breaking, position: camera.position.toArray(),
      })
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
