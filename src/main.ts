import './ui/style.css'
import { FrameProfiler } from './core/profiler'
import { startDiagnostic } from './render/diagnostic'

const field = (id: string) => document.getElementById(id)!
const status = field('status')
const restart = field('restart')
const progress = document.querySelector('progress')!
const canvas = document.querySelector('canvas')!
const warmup = 2000
const duration = 10000
let failed = false
let handle = 0

function show(state: string, message: string) {
  document.body.dataset.state = state
  status.textContent = message
}

function clearSample() {
  for (const id of ['fps', 'median', 'p95', 'cpu']) field(id).textContent = '—'
  progress.value = 0
  delete document.body.dataset.result
}

function fail(message: string) {
  if (failed) return
  failed = true
  cancelAnimationFrame(handle)
  clearSample()
  field('webgpu').textContent = navigator.gpu ? 'Inactive' : 'Unavailable'
  field('acceleration').textContent = 'Inactive'
  show('failed', message)
  restart.textContent = 'Retry graphics check'
}
restart.addEventListener('click', () => location.reload())

async function run() {
  const diagnostic = await startDiagnostic(canvas, fail)
  if (failed) return
  for (const [key, value] of Object.entries(diagnostic.adapter)) field(key).textContent = value
  let profiler = new FrameProfiler()
  let start: number | undefined
  let lastUpdate = -Infinity
  let complete = false

  function frame(timestamp: number) {
    if (failed || document.hidden) return
    const before = performance.now()
    try {
      diagnostic.draw(timestamp)
    } catch {
      fail('Rendering stopped. Restart the check to reconnect.')
      return
    }
    const cpuMs = performance.now() - before
    if (failed) return
    start ??= timestamp
    if (timestamp - start >= warmup) {
      profiler.record(timestamp, cpuMs)
      complete = profiler.elapsedMs >= duration
      if (complete || timestamp - lastUpdate >= 250) {
        lastUpdate = timestamp
        const stats = profiler.summary()
        if (stats) {
          progress.value = stats.elapsedMs
          field('fps').textContent = stats.fps.toFixed(1) + ' fps'
          field('median').textContent = stats.medianMs.toFixed(2) + ' ms'
          field('p95').textContent = stats.p95Ms.toFixed(2) + ' ms'
          field('cpu').textContent = stats.cpuMeanMs.toFixed(2) + ' ms'
          if (complete) {
            document.body.dataset.result = JSON.stringify({ ...diagnostic.adapter, ...stats })
            show('complete', 'Sample complete')
            restart.textContent = 'Run again'
            return
          }
        }
        if (document.body.dataset.state !== 'sampling') show('sampling', 'Measuring frames')
      }
    }
    handle = requestAnimationFrame(frame)
  }

  function startVisibleSample() {
    if (failed || complete) return
    cancelAnimationFrame(handle)
    clearSample()
    profiler = new FrameProfiler()
    start = undefined
    lastUpdate = -Infinity
    if (document.hidden) {
      show('hidden', 'Paused while the tab is hidden')
      return
    }
    show('warmup', 'Warming up')
    handle = requestAnimationFrame(frame)
  }

  document.addEventListener('visibilitychange', startVisibleSample)
  startVisibleSample()
}

void run().catch(() => fail('Could not start WebGPU or WebGL2. Check browser acceleration and retry.'))
