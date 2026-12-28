import assert from 'node:assert/strict'
import { withBrowser, oceanURL } from './browser.mjs'

async function load(page, query) {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto(oceanURL + query)
  await page.bringToFront()
  await page.waitForSelector('body[data-state]')
  assert.equal(await page.locator('body').getAttribute('data-state'), 'ready', await page.locator('#message').textContent())
  const adapter = JSON.parse(await page.locator('body').getAttribute('data-adapter'))
  const size = await page.locator('canvas').evaluate(c => [c.width, c.height])
  console.log(adapter, size)
  return { adapter, size }
}

const settle = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
async function seek(page, seconds) {
  await page.locator('#seek').evaluate((slider, t) => {
    slider.value = t
    slider.dispatchEvent(new Event('input'))
  }, seconds)
  await settle(page)
}

async function check(page, browser) {
  const { adapter, size } = await load(page, '?paused&clean&verify&sea=swell')
  assert.equal(adapter.api, 'WebGPU')
  assert.equal(adapter.acceleration, 'Hardware')
  assert.deepEqual(size, [1440,810])
  const session = await browser.newBrowserCDPSession()
  const { gpu } = await session.send('SystemInfo.getInfo')
  console.log(browser.version(), gpu.featureStatus.webgpu, gpu.auxAttributes.glRenderer.replace(/\s*\(0x[0-9a-f]+\)/ig, ''))
  const parity = JSON.parse(await page.locator('body').getAttribute('data-parity'))
  console.log('Matched samples', parity)
  assert.equal(parity.samples, 125)
  assert.equal(parity.foldedSamples, 84)
  assert.ok(parity.foldedError < .002)
  for (const key of ['heightError','normalError','velocityError']) assert.ok(parity[key] < .0005, key)
  const shot = path => page.screenshot({ path, type: 'png' })
  await seek(page, 0)
  const surface = await shot('test-results/surface.png')
  await seek(page, 3)
  const high = await shot('test-results/face.png')
  assert.ok(!surface.equals(high))
  assert.ok(high.equals(await shot()), 'Pause must freeze the water')
  await page.keyboard.press('c')
  await seek(page, 3)
  const drone = await shot('test-results/drone.png')
  assert.ok(!drone.equals(high))
  for (let i=0; i<6 && await page.locator('#camera span').textContent() !== 'Surface'; i++) {
    await page.keyboard.press('c')
  }
  assert.equal(await page.locator('#camera span').textContent(), 'Surface')
  await seek(page, 0)
  assert.ok(surface.equals(await shot()), 'Returning to t=0 must reproduce the same pixels')
  await page.keyboard.press('h')
  await page.locator('#calm').click()
  await page.keyboard.press('h')
  await page.waitForTimeout(4050)
  await settle(page)
  assert.ok(!surface.equals(await shot('test-results/calm.png')))
  console.log('Pause, camera, seek, calm and swell passed')
}

async function fallback(page) {
  await page.addInitScript(() => Object.defineProperty(navigator, 'gpu', { value: undefined }))
  const { adapter, size } = await load(page, '?clean')
  assert.equal(adapter.api, 'WebGL2')
  assert.deepEqual(size, [1280,720])
  const before = await page.screenshot()
  await page.waitForFunction(() => parseFloat(document.querySelector('#time').textContent) >= 2)
  const after = await page.screenshot({ path: 'test-results/webgl-ocean.png' })
  assert.ok(!before.equals(after))
  console.log('WebGL2 fallback advances')
}

if (process.argv.includes('--fallback')) await withBrowser('chrome', fallback)
else {
  await withBrowser('chrome', check)
  await withBrowser('chrome', fallback)
}
