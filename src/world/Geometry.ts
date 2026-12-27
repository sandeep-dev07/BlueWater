import { BufferGeometry, Color, Float32BufferAttribute } from 'three/webgpu'
import { extent, noise, random, samples, smooth, spacing, type Island } from './WorldSeed'

type V=[number,number,number]
const tau=2*Math.PI
const tint=new Color()
class Builder {
  readonly xyz:number[]=[]
  readonly rgb:number[]=[]
  readonly faces:number[]=[]
  vertex(x:number,y:number,z:number,c:Color) {
    this.rgb.push(c.r,c.g,c.b)
    this.xyz.push(x,y,z)
    return this.xyz.length/3-1
  }
  quad(a:V,b:V,c:V,d:V,colour:number,shade=1) {
    tint.setHex(colour).multiplyScalar(shade)
    const i=this.vertex(...a,tint)
    this.vertex(...b,tint);this.vertex(...c,tint);this.vertex(...d,tint)
    this.faces.push(i,i+1,i+2,i,i+2,i+3)
  }
  // Tapered courses with optional lean. One geometry for the entire prop.
  ring(x:number,y:number,z:number,r:number,top:number,h:number,colour:number,n=18,dx=0,dz=0) {
    for(let i=0;i<n;i++) {
      const a=i*tau/n,b=(i+1)*tau/n
      const v=(t:number,up:boolean):V=>[x+Math.cos(t)*(up?top:r)+(up?dx:0),
        y+(up?h:0),z+Math.sin(t)*(up?top:r)+(up?dz:0)]
      this.quad(v(a,false),v(a,true),v(b,true),v(b,false),colour)
    }
  }
  done() {
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(this.xyz,3))
    g.setAttribute('color',new Float32BufferAttribute(this.rgb,3))
    g.setIndex(this.faces)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
}

const dry=new Color(0xffedbd), wet=new Color(0xcaac81), stone=new Color(0x87715e)
const basalt=new Color(0x655956), heath=new Color(0x829e3b), scrub=new Color(0x506234)

// Project small, static contact and canopy shadows along the sun's ground
// direction. Cache factors on the same grid instead of a large shadow map.
function occlusion(a:Island) {
  const shade=new Float32Array(samples*samples).fill(1)
  function stamp(x:number,z:number,r:number,amount:number) {
    const u=(x+extent)/spacing,v=(z+extent)/spacing,span=r/spacing
    for(let j=Math.max(0,Math.ceil(v-span));j<=Math.min(samples-1,v+span);j++)
      for(let i=Math.max(0,Math.ceil(u-span));i<=Math.min(samples-1,u+span);i++) {
        const f=Math.max(0,1-((u-i)**2+(v-j)**2)/(span*span))
        const index=i+j*samples
        shade[index]=Math.max(.34,shade[index]!*(1-amount*f*f))
      }
  }
  for(const p of a.palms) {
    stamp(p.x,p.z,4.2,.56)
    stamp(p.x-5,p.z+11,7.8,.51)
    for(let i=1;i<5;i++) stamp(p.x-i,p.z+i*2.2,2.1,.25)
  }
  for(const p of a.rocks) stamp(p.x-1.5,p.z+2,7,.5)
  return shade
}
export function* terrain(a:Island):Generator<void,BufferGeometry> {
  const b=new Builder()
  const ids=new Int32Array(samples*samples).fill(-1)
  const h=a.heights
  const shadow=occlusion(a)
  const island=a.kind==='palm',arch=a.kind==='arch'
  function vertex(i:number) {
    if(ids[i]!==-1) return ids[i]!
    const x=i%samples*spacing-extent,z=Math.floor(i/samples)*spacing-extent
    const y=h[i]!
    const slope=Math.hypot((h[i+1]??y)-(h[i-1]??y),(h[i+samples]??y)-(h[i-samples]??y))/(spacing*2)
    const n=noise(x*.073,z*.073,a.seed+6)
    const ledge=Math.sin(y*1.7+x*.04+z*.03+n*.6)
    const beach=smooth(1.1,3.1,y)
    tint.copy(wet).lerp(dry,beach)
    const rock=smooth(.36,.91,slope)+smooth(island?4.3:3.1,island?8:6,y+n*1.3)
    tint.lerp(arch?basalt:stone,Math.min(1,rock))
    if(y>2.4) {
      const crown=smooth(3.2,6.6,y+n*2.8)*(1-smooth(.29,arch?.78:1.22,slope+n*.23))
      const grass=island?heath:scrub
      tint.lerp(grass,arch?crown*.68:crown)
      if(n>.08) tint.lerp(heath,crown*.73)
    }
    const face=.98+.19*n+Math.min(1,rock)*(.09*ledge+.14*noise(x*.42,z*.42,a.seed))
    const occlusion=Math.max(0,((h[i-1]??y)+(h[i+1]??y)+(h[i-samples]??y)+(h[i+samples]??y)-4*y)*.07)
    tint.multiplyScalar(face*(1-Math.min(.42,occlusion))*shadow[i]!*(island?1.12:1))
    ids[i]=b.vertex(x,y,z,tint)
    return ids[i]!
  }
  // Water covers the deep bed. Retain the complete nearshore surface
  // through the largest wave trough. No geometry cuts at chunk boundaries.
  for(let j=0;j<samples-1;j++) for(let i=0;i<samples-1;i++) {
    if(i===0 && j%12===0) yield
    const l=i+j*samples,r=l+samples
    if(Math.max(h[l]!,h[l+1]!,h[r]!,h[r+1]!)< -8) continue
    const a=vertex(l),c=vertex(r),d=vertex(l+1),e=vertex(r+1)
    b.faces.push(a,c,d,d,c,e)
  }
  return b.done()
}

export function lighthouse() {
  const b=new Builder()
  const chalk=0xfff1d2,red=0xe3422d,rail=0x18262c
  const shaft=(y:number,r:number,top:number,h:number,c:number)=>b.ring(0,y,0,r,top,h,c,28)
  shaft(-7,6.9,5,8,0x83756b)
  shaft(1,5.2,5.2,.6,rail)
  shaft(1.6,4.8,4.15,8.4,chalk)
  shaft(10,4.15,3.65,6.4,red)
  shaft(16.4,3.65,3.04,8.2,chalk)
  shaft(24.6,3.04,4.25,1.7,red)
  shaft(26.3,4.4,4.4,.42,rail)
  shaft(26.72,4.4,0,.01,rail)
  shaft(26.7,2.7,2.7,.85,chalk)
  shaft(27.55,2.59,2.59,3.65,0xffda7b)
  shaft(31.2,3.1,3.1,.38,rail)
  shaft(31.58,3.18,.26,2.45,red)
  shaft(34,.13,.07,2.4,rail)
  for(let i=0;i<14;i++) {
    const t=i*tau/14,x=Math.cos(t),z=Math.sin(t)
    b.ring(x*2.61,27.48,z*2.61,.109,.109,3.78,rail,5)
    b.ring(x*4.19,26.68,z*4.19,.064,.064,1.26,rail,5)
    if(i%2) for(const h of [4,12,19]) {
      const r=4.88-h*.076
      b.ring(x*r,h,z*r,.46,.36,1.76,0x213644,7)
    }
  }
  shaft(27.84,4.23,4.23,.11,rail)
  return b.done()
}

// Rock bridge aligned with the two basalt buttresses. Uneven columns
// leave a through channel, with a distinct shaded intrados and sunlit rim.
export function archBridge() {
  const b=new Builder(),n=42,m=22
  const surface:V[][]=[]
  for(let i=0;i<=n;i++) {
    const row:V[]=[]
    const u=i/n,t=Math.PI*u
    for(let j=0;j<m;j++) {
      const a=j*tau/m
      const wave=1.2*Math.sin(17*t+j*.7)+.95*Math.sin(11*t+j*4)
      const r=1+.15*Math.cos(5*t)+.08*Math.cos(8*a)
      const rx=10.6*r+wave,ry=6.65*r+wave*.9
      const h=31*Math.sin(t)
      row.push([-10+rx*Math.cos(a)+2*Math.sin(t*3),h+ry*Math.sin(a)*Math.sin(t),
        4+(38+11*r*Math.sin(a))*Math.cos(t)])
    }
    surface.push(row)
  }
  for(let i=0;i<n;i++) for(let j=0;j<m;j++) {
    const k=(j+1)%m,alpha=j*tau/m
    b.quad(surface[i]![j]!,surface[i+1]![j]!,surface[i+1]![k]!,surface[i]![k]!,
      Math.sin(alpha)>.94?0x595a36:0x655949,(.81+.19*Math.sin(alpha))*(.96+.12*Math.sin(i*2+j)))
  }
  return b.done()
}

export function palm(detail:boolean) {
  const b=new Builder()
  const lean=(u:number)=>1.65*u*u
  const steps=detail?8:2
  for(let i=0;i<steps;i++) {
    const u=i/steps,v=(i+1)/steps
    b.ring(lean(u),-1+u*11,0,.33-u*.16,.3-v*.16,11/steps,
      i%2?0x86552e:0x69422b,detail?7:5,lean(v)-lean(u))
  }
  for(let j=0;j<(detail?12:8);j++) {
    const a=j*2.39996,dx=Math.cos(a),dz=Math.sin(a)
    const len=4.6+Math.sin(j*11)*.83
    const arc=j%3===1?4.7:j%3===0?2.2:3.3
    const leaf=(u:number,side:number):V=>[1.65+dx*len*u+dz*side,
      10+u*(arc-u*5.2)-Math.abs(side)*.65,dz*len*u-dx*side]
    const count=detail?6:2
    for(let i=0;i<count;i++) {
      const u=i/count,v=(i+1)/count
      for(const side of [-1,1]) {
        const w=side*(.16+.65*Math.sin((u+v)*Math.PI*.5))
        b.quad(leaf(u,0),leaf(v,0),leaf(v+.035,w*.63),leaf(u+(detail?.061:0),w),
          [0x6d942b,0x9ab83a,0x416623,0x57822b][j%4]!,.68+i*.41/count)
      }
    }
  }
  return b.done()
}

export function rock(simple=false) {
  const b=new Builder(),rand=random(756)
  const sides=simple?5:9
  const rings:V[][]=[]
  for(const [y,r] of [[-1,.8],[-.22,1.03],[.31,.91],[.82,.6],[1,0]] as const) {
    const points:V[]=[]
    for(let i=0;i<sides;i++) {
      const a=i*tau/sides,span=r*(.84+rand()*.3)
      points.push([Math.cos(a)*span+y*.13,y+rand()*.21*r,Math.sin(a)*span])
    }
    rings.push(points)
  }
  for(let j=0;j<4;j++) for(let i=0;i<sides;i++) {
    const k=(i+1)%sides
    b.quad(rings[j]![i]!,rings[j+1]![i]!,rings[j+1]![k]!,rings[j]![k]!,
      0x75685e,.66+.082*j+rand()*.15)
  }
  return b.done()
}

export function buoy() {
  const b=new Builder()
  b.ring(0,-.65,0,.86,.77,1.12,0x184043)
  b.ring(0,.47,0,.74,.42,1.35,0xffad21)
  b.ring(0,1.82,0,.42,.35,.35,0xfff7df)
  b.ring(0,2.17,0,.35,.02,.86,0xff9724)
  return b.done()
}
