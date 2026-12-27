import { chromium } from 'playwright'

export const oceanURL = 'http://localhost:5173/'
export const url = oceanURL + 'diagnostics.html'

export async function withBrowser(channel, check, headless=false) {
  const browser = await chromium.launch({
    channel, headless,
    ignoreDefaultArgs: ['--enable-unsafe-swiftshader'],
  })
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', event => {
      if (event.type() === 'error') errors.push(event.text())
    })
    await check(page, browser)
    if (errors.length) throw new Error(errors.join('\n'))
  } finally {
    await browser.close()
  }
}
