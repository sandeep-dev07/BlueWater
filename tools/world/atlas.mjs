import {chromium} from 'playwright'
import {writeFile} from 'node:fs/promises'

// Pack three periodic original material masks into a single mipmapped atlas.
// Use Chrome's built-in WebP encoder. No network requests or source images.
const browser=await chromium.launch({channel:'chrome',headless:true})
try {
  const page=await browser.newPage()
  const url=await page.evaluate(()=>{
    const c=document.createElement('canvas')
    c.width=c.height=512
    const ctx=c.getContext('2d')
    const data=ctx.createImageData(512,512)
    const hash=(x,z,n)=>{
      let h=Math.imul(x&(n-1),1597334677)^Math.imul(z&(n-1),3812015801)^16142
      h=Math.imul(h^(h>>>16),0x7feb352d)
      h=Math.imul(h^(h>>>15),0x846ca68b)
      return ((h^(h>>>16))>>>0)/4294967296
    }
    const noise=(x,y,n)=>{
      x*=n;y*=n
      const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j
      return (hash(i,j,n)*(1-u)+hash(i+1,j,n)*u)*(1-v)+
        (hash(i,j+1,n)*(1-u)+hash(i+1,j+1,n)*u)*v
    }
    for(let j=0;j<512;j++) for(let i=0;i<512;i++){
      const x=i/512,y=j/512,k=(i+j*512)*4
      let mineral=0,leaf=0
      const vein=noise(x,y,8)*.026+noise(x,y,32)*.011
      for(let n=8;n<=256;n*=2) {
        mineral+=Math.abs(noise(x+vein,y+vein,n)-.5)
        leaf+=noise(x+vein,y,n)
      }
      const crack=noise(x,y+vein,16)
      const speck=hash(i,j,512)
      data.data[k]=65+mineral*64-61*Math.exp(-Math.abs(crack-.5)*54)+speck*33
      data.data[k+1]=55+leaf*18+speck*64
      data.data[k+2]=20+leaf*36+noise(x,y,128)*45
      data.data[k+3]=255
    }
    ctx.putImageData(data,0,0)
    return c.toDataURL('image/webp',.91)
  })
  const bytes=Buffer.from(url.split(',')[1],'base64')
  await writeFile(new URL('../../assets/environment/grain.webp',import.meta.url),bytes)
  console.log('Island material atlas',bytes.length,'bytes')
} finally { await browser.close() }
