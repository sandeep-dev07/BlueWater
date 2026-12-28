import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { withBrowser, oceanURL } from './browser.mjs'

await withBrowser('chrome', async page => {
  const checks = []
  await mkdir('docs/phase-02', { recursive: true })
  await page.setViewportSize({ width: 1920, height: 1080 })
  for (const [heading, quality] of [[-65,'safe'],[118,'high'],[27,'balanced']]) {
    await page.goto(oceanURL + '?sea=big&paused&t=3&view=wall&clean&bench&probe&verify&heading=' + heading + '&quality=' + quality)
    await page.waitForSelector('body[data-state=ready]')
    const parity = JSON.parse(await page.locator('body').getAttribute('data-parity'))
    const size = await page.locator('canvas').evaluate(c => [c.width,c.height])
    assert.equal(parity.samples, 125)
    assert.equal(parity.foldedSamples, 84)
    assert.ok(parity.foldedError < .002)
    assert.ok(parity.heightError < .0005 && parity.normalError < .0005 && parity.velocityError < .0005)
    console.log({heading,quality,size,parity})
    checks.push({heading,quality,size,parity})
    if (heading !== 27) {
      await page.screenshot({path: 'test-results/heading-' + heading + '.png'})
    }
  }
  for (const view of ['Wall', 'Edge', 'Behind']) {
    assert.equal(await page.locator('#camera span').textContent(), view)
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    await page.screenshot({path: 'docs/phase-02/' + view.toLowerCase() + '.png'})
    await page.keyboard.press('c')
  }
  assert.equal(await page.locator('#camera span').textContent(), 'Fly')
  // Directly check snaps at six crossings in the deterministic flight. Seek
  // on each side of a boundary, with less than 0.1 mm of camera travel.
  const snaps = await page.evaluate(async () => {
    const canvas = document.querySelector('canvas')
    const sample = document.createElement('canvas')
    sample.width = 640
    sample.height = 360
    const ctx = sample.getContext('2d', { willReadFrequently: true })
    const seek = document.getElementById('seek')
    seek.step = 'any'
    const read = async (t, pixels = false) => {
      seek.value = t
      seek.dispatchEvent(new Event('input'))
      return new Promise(done => requestAnimationFrame(() => {
        if (!pixels) return done(canvas.dataset.origin)
        ctx.drawImage(canvas, 0, 0, sample.width, sample.height)
        done(ctx.getImageData(0,0,sample.width,sample.height).data)
      }))
    }
    const result = []
    for (const start of [0.4,2.8,7.2,14.8,32.2,58.9]) {
      let left = start, right = start + .1
      const from = await read(left)
      while (await read(right) === from && right < start + 1) right += .1
      if (await read(right) === from) throw new Error('No recenter found')
      for (let k = 0; k < 20; k++) {
        const mid = (left + right) / 2
        if (await read(mid) === from) left = mid
        else right = mid
      }
      const a = await read(left, true), b = await read(right, true)
      let total = 0, changed = 0, brightness = 0
      for (let i = 0; i < a.length; i+=4) {
        const delta = Math.abs(a[i+1] - b[i+1])
        brightness += a[i+1]
        total += delta
        if (delta > 20) changed++
      }
      result.push({ from, to: canvas.dataset.origin, t: right, meanGreen: brightness*4/a.length, meanDelta: total*4/a.length, changed })
    }
    return result
  })
  console.log('Short interval pixel checks', snaps)
  for (const snap of snaps) assert.ok(snap.from !== snap.to && snap.meanGreen > 20 && snap.meanDelta < 1)
  await page.keyboard.press('h')
  await page.locator('#calm').click()
  await page.waitForFunction(() => JSON.parse(document.body.dataset.profile).strength === 0, null, { timeout: 6500 })
  await page.locator('#big').click()
  await page.waitForFunction(() => JSON.parse(document.body.dataset.profile).strength === 1, null, { timeout: 6500 })
  console.log('Both preset transitions reached endpoints')
  await writeFile('docs/phase-02/checks.json', JSON.stringify({checks,snaps},null,2) + '\n')
})
