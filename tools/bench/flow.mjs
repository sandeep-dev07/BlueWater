import assert from 'node:assert/strict'
import { withBrowser, oceanURL } from './browser.mjs'

await withBrowser('chrome', async (page, browser) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto(oceanURL + '?clean&paused&sea=swell')
  await page.bringToFront()
  await page.waitForSelector('body[data-state=ready]')
  const adapter = JSON.parse(await page.locator('body').getAttribute('data-adapter'))
  assert.equal(adapter.api, 'WebGPU')
  assert.equal(adapter.acceleration, 'Hardware')
  const cdp = await browser.newBrowserCDPSession()
  const { gpu } = await cdp.send('SystemInfo.getInfo')
  console.log(adapter, gpu.auxAttributes.glRenderer.replace(/\s*\(0x[0-9a-f]+\)/ig, ''))
  const size = await page.locator('canvas').evaluate(c => [c.width,c.height])
  assert.deepEqual(size, [1440,810])
  console.log('Balanced', size, '1920x1080 viewport')
  await page.waitForTimeout(2000)

  // Keep encoding overhead out of the frame interval measurement.
  if (!process.argv.includes('--record-only')) {
    const timing = await page.evaluate(() => new Promise((resolve, reject) => {
      const start = document.getElementById('play')
      let first, previous
      const intervals = []
      const stalls = []
      function sample(timestamp) {
        if (document.hidden || document.body.dataset.state !== 'ready') return reject(new Error('Run interrupted'))
        first ??= timestamp
        if (previous !== undefined) {
          const dt = timestamp - previous
          intervals.push(dt)
          if (dt > 1000 / 30 && stalls.length < 10) stalls.push({ atMs: timestamp - first, dt })
        }
        previous = timestamp
        if (timestamp - first < 30_000) return requestAnimationFrame(sample)
        start.click()
        intervals.sort((a, b) => a - b)
        const pct = fraction => intervals[Math.ceil(fraction * intervals.length) - 1]
        resolve({
          elapsedMs: timestamp - first, intervals: intervals.length,
          meanFPS: intervals.length * 1000 / (timestamp - first),
          medianMs: pct(.5), p95Ms: pct(.95), p99Ms: pct(.99), worstMs: pct(1),
          over33ms: intervals.filter(dt => dt > 1000 / 30).length, stalls,
          simulationTime: document.getElementById('time').textContent,
        })
      }
      start.click()
      requestAnimationFrame(sample)
    }))
    console.log('Unrecorded 30 s surface run', timing)
  }

  if (process.argv.includes('--time-only')) return
  const download = page.waitForEvent('download', { timeout: 60000 })
  const report = await page.evaluate(async () => {
    const slider = document.getElementById('seek')
    slider.value = '0'
    slider.dispatchEvent(new Event('input'))
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
    const canvas = document.querySelector('canvas')
    const stream = canvas.captureStream(60)
    const mimeType = 'video/mp4;codecs=avc1.42002a'
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 11_000_000 })
    const chunks = []
    recorder.ondataavailable = event => chunks.push(event.data)
    const finished = new Promise((resolve, reject) => {
      recorder.onstop = resolve
      recorder.onerror = reject
    })
    const start = performance.now()
    recorder.start(1000)
    document.getElementById('play').click()
    await new Promise(resolve => setTimeout(resolve, 30_200))
    recorder.stop()
    await finished
    stream.getTracks().forEach(track => track.stop())
    const blob = new Blob(chunks, { type: 'video/mp4' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'flow.mp4'
    link.click()
    return { bytes: blob.size, elapsedMs: performance.now() - start, seconds: Number(slider.value) }
  })
  console.log('Real-time canvas capture', report)
  assert.ok(report.seconds >= 30)
  await (await download).saveAs('test-results/flow.mp4')
})
