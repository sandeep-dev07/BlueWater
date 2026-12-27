import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { withBrowser, oceanURL } from './browser.mjs'

await withBrowser('chrome', async (page, browser) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto(oceanURL + '?view=fly&sea=big&clean&bench')
  await page.bringToFront()
  await page.waitForSelector('body[data-state=ready]')
  const adapter = JSON.parse(await page.locator('body').getAttribute('data-adapter'))
  const size = await page.locator('canvas').evaluate(c => [c.width,c.height])
  const cdp = await page.context().newCDPSession(page)
  const system = await browser.newBrowserCDPSession()
  const { gpu } = await system.send('SystemInfo.getInfo')
  const renderer = gpu.auxAttributes.glRenderer.replace(/\s*\(0x[0-9a-f]+\)/ig, '')
  console.log(adapter, size, renderer)
  assert.equal(adapter.acceleration, 'Hardware')
  assert.equal(adapter.api, 'WebGPU')
  assert.deepEqual(size, [1440,810])

  const heap = async () => {
    await cdp.send('HeapProfiler.collectGarbage')
    const { usedSize, backingStorageSize } = await cdp.send('Runtime.getHeapUsage')
    return { usedSize, backingStorageSize }
  }
  // Sample retained allocations in a separate flight. Forced collection
  // interrupts presentation and must stay out of the timing benchmark.
  if (process.argv.includes('--retention')) {
    const samples = []
    const readProfile = () => page.evaluate(() => {
      if (document.hidden || document.body.dataset.state !== 'ready') throw new Error('Flight interrupted')
      return JSON.parse(document.body.dataset.profile)
    })
    await page.waitForTimeout(6000)
    await readProfile()
    await heap()
    for (let i = 0; i <= 12; i++) {
      if (i) await page.waitForTimeout(15000)
      const { time, snaps, memory, geometries, textures, programs } = await readProfile()
      const sample = { time, snaps, memory, geometries, textures, programs, ...await heap() }
      samples.push(sample)
      console.log(sample)
    }
    await mkdir('docs/phase-02', { recursive: true })
    await writeFile('docs/phase-02/retention.json', JSON.stringify({ adapter, size, samples }, null, 2) + '\n')
    assert.ok(samples.at(-1).time - samples[0].time > 178)
    assert.ok(samples.at(-1).snaps - samples[0].snaps > 100)
    for (const key of ['memory','geometries','textures','programs']) {
      assert.ok(samples.every(sample => sample[key] === samples[0][key]), key)
    }
    return
  }
  // Allocate before the first collection. No screenshot, video encoding,
  // garbage collection or debugger calls during the timing window.
  await page.evaluate(() => {
    window.flightIntervals = new Float32Array(32768)
  })
  await page.waitForTimeout(6000)
  const before = await heap()
  const stats = await page.evaluate(() => new Promise((resolve, reject) => {
    const dt = window.flightIntervals
    let start, prev, count = 0, lastTime = -1, snapshots = 0, distance = 0, maxCPU = 0
    let first, last, minMemory = Infinity, maxMemory = 0, changed = false
    function frame(t) {
      if (document.hidden || document.body.dataset.state !== 'ready') return reject(new Error('Flight interrupted'))
      start ??= t
      if (prev !== undefined) dt[count++] = t - prev
      prev = t
      if (t - lastTime > 500) {
        const info = JSON.parse(document.body.dataset.profile)
        first ??= info
        if (last) distance += Math.hypot(...info.position.map((v,i) => v - last.position[i]))
        changed ||= ['geometries','textures','programs','triangles','draws'].some(key => info[key] !== first[key])
        maxCPU = Math.max(maxCPU, info.cpu)
        minMemory = Math.min(info.memory, minMemory)
        maxMemory = Math.max(info.memory, maxMemory)
        last = info
        lastTime = t
        snapshots++
      }
      if (t - start < 90000) return requestAnimationFrame(frame)
      const times = dt.subarray(0,count)
      const hitches = []
      let elapsed = 0
      for (const interval of times) {
        elapsed += interval
        if (interval > 1000 / 30) hitches.push({ endMs: elapsed, interval })
      }
      times.sort()
      const percentile = p => times[Math.ceil(count*p)-1]
      resolve({
        durationMs: t-start, count, fps: 1000*count/(t-start), median: percentile(.5),
        p95: percentile(.95), p99: percentile(.99), worst: percentile(1),
        over33: hitches.length, hitches,
        snapshots, distance, recenters: last.snaps - first.snaps, minMemory, maxMemory, maxCPU,
        changed, first, last,
      })
    }
    requestAnimationFrame(frame)
  }))
  const after = await heap()
  const report = { browser: browser.version(), renderer, adapter, size, before, after, stats }
  console.log(JSON.stringify(report,null,2))
  await mkdir('docs/phase-02', { recursive: true })
  await writeFile('docs/phase-02/flight.json', JSON.stringify(report, null, 2) + '\n')
  assert.ok(stats.durationMs >= 90000 && stats.last.time - stats.first.time > 88)
  assert.ok(stats.recenters > 100 && stats.distance > 700)
  assert.ok(stats.fps >= 45 && stats.p95 <= 22.2)
  assert.equal(stats.changed, false)
  assert.equal(stats.maxMemory, stats.minMemory)
  assert.ok(after.usedSize - before.usedSize < 1024 * 1024)
  assert.ok(after.backingStorageSize - before.backingStorageSize < 128 * 1024)
})
