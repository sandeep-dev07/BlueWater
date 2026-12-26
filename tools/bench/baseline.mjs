import { withBrowser, url } from './browser.mjs'

for (const channel of ['chrome', 'msedge']) {
  try {
    await withBrowser(channel, async (page, browser) => {
      await page.goto(url)
      await page.bringToFront()
      await page.waitForSelector('body:is([data-state=complete],[data-state=failed])', { timeout: 45000 })
      await page.screenshot({ path: 'test-results/' + channel + '.png', fullPage: true })
      const sample = await page.locator('body').getAttribute('data-result')
      if (!sample) throw new Error(await page.locator('#status').innerText())
      const result = JSON.parse(sample)
      const cdp = await browser.newBrowserCDPSession()
      const { gpu } = await cdp.send('SystemInfo.getInfo')
      const renderer = gpu.auxAttributes?.glRenderer?.replace(/\s*\(0x[\da-f]+\)/gi, '') ?? 'Unknown'
      console.log(channel, browser.version(), JSON.stringify({
        webgpuStatus: gpu.featureStatus?.webgpu ?? 'Unknown',
        compositing: gpu.featureStatus?.gpu_compositing ?? 'Unknown',
        glRenderer: renderer, ...result,
      }, (_, value) => typeof value === 'number' ? Number(value.toFixed(3)) : value, 2))
      if (result.api !== 'WebGPU' || result.acceleration !== 'Hardware' ||
          !/nvidia|geforce/i.test(result.name) || !/RTX 3050 A/i.test(renderer) ||
          gpu.featureStatus?.webgpu !== 'enabled' || result.elapsedMs < 10000) {
        throw new Error('Target hardware WebGPU baseline unconfirmed. Inspect the adapter evidence.')
      }
    })
  } catch (error) {
    console.error(channel, error.message)
    process.exitCode = 1
  }
}
