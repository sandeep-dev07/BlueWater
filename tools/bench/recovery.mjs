import assert from 'node:assert/strict'
import { withBrowser, url } from './browser.mjs'

// Fault injection is confined to these pages. Baselines always use unmodified APIs.
for (const api of ['WebGPU', 'WebGL2']) {
  await withBrowser('chrome', async page => {
    await page.addInitScript(target => {
      if (target === 'WebGL2') {
        Object.defineProperty(navigator, 'gpu', { value: undefined })
      } else {
        const request = GPUAdapter.prototype.requestDevice
        GPUAdapter.prototype.requestDevice = async function (...args) {
          const device = await request.apply(this, args)
          window.loseDevice = () => device.destroy()
          return device
        }
      }
    }, api)
    await page.goto(url)
    const active = () => page.waitForSelector('body[data-state=sampling]', { timeout: 15000 })
    await active()
    assert.equal(await page.locator('#api').innerText(), api)
    await page.evaluate(target => {
      if (target === 'WebGPU') window.loseDevice()
      else document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()
    }, api)
    await page.waitForSelector('body[data-state=failed]', { timeout: 5000 })
    assert.equal(await page.locator('#fps').innerText(), '—')
    await page.getByRole('button', { name: 'Retry graphics check' }).click()
    await active()
    assert.equal(await page.locator('#api').innerText(), api)
    console.log(api, 'loss cleared sample and retry resumed rendering')
  })
}
