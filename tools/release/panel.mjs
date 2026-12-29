import {withBrowser} from '../bench/browser.mjs'
import assert from 'node:assert/strict'

await withBrowser('chrome',async page=>{
  await page.setViewportSize({width:1920,height:1080})
  await page.context().setOffline(true)
  await page.goto(new URL('../../docs/v1/panel.html',import.meta.url).href)
  assert.equal(await page.evaluate(()=>[...document.images].filter(im=>im.naturalWidth>0).length),6)
  await page.screenshot({path:'docs/v1/panel.jpg',fullPage:true,quality:95})
},true)
