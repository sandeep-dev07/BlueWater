// East is +X and north is -Z. The charted area is a guide, never a clamp.
export const chartSpan=5000
export const tileSize=500
export const samples=201, spacing=2, extent=(samples-1)*spacing/2
export const worldSeed=0x5ea76
export type Point={x:number,z:number}
export const clamp=(x:number)=>Math.max(0,Math.min(1,x))
export function smooth(lo:number,hi:number,x:number) {
  const t=clamp((x-lo)/(hi-lo))
  return t*t*(3-2*t)
}
export function random(seed:number) {
  let n=seed
  return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296)
}

function hash(x:number,z:number,seed:number) {
  let h=Math.imul(x,1597334677)^Math.imul(z,3812015801)^seed
  h=Math.imul(h^(h>>>16),0x7feb352d)
  h=Math.imul(h^(h>>>15),0x846ca68b)
  return ((h^(h>>>16))>>>0)/2147483648-1
}
export function noise(x:number,z:number,seed:number) {
  const a=Math.floor(x),b=Math.floor(z)
  const u=smooth(0,1,x-a),v=smooth(0,1,z-b)
  return (hash(a,b,seed)*(1-u)+hash(a+1,b,seed)*u)*(1-v)+
    (hash(a,b+1,seed)*(1-u)+hash(a+1,b+1,seed)*u)*v
}

// Each ellipse is an overlapping headland. The signed distances are
// smoothly joined before carving ledges, beach slopes and the reef shelf.
type Lobe=readonly [number,number,number,number]
const shapes:readonly {name:string,x:number,z:number,kind:'light'|'palm'|'arch',lobes:readonly Lobe[]}[]=[
  {name:'Cape Sol',kind:'light',x:-393,z:-202,lobes:[
    [-38,-24,106,71],[23,2,84,76],[79,45,59,36],[-71,46,53,56],[-126,-57,30,44],
  ]},
  {name:'Emerald Cay',kind:'palm',x:184,z:-733,lobes:[
    [-95,22,41,83],[-65,-40,61,56],[4,-68,84,43],[83,-41,60,57],[118,4,34,56],
  ]},
  {name:'The Narrows',kind:'arch',x:681,z:352,lobes:[
    [-13,-87,81,66],[33,-108,76,43],[-10,61,44,33],[-88,-111,32,26],[84,-59,37,22],
  ]},
]

function field(kind:Island['kind'],lobes:readonly Lobe[],seed:number,x:number,z:number) {
  const n=noise(x*.025,z*.025,seed)
  const detail=noise(x*.093,z*.093,seed+1)
  const grain=noise(x*.29,z*.29,seed+9)
  let d=-999
  for(const [cx,cz,rx,rz] of lobes) {
    const r=(1-Math.sqrt(((x-cx)/rx)**2+((z-cz)/rz)**2))*Math.min(rx,rz)
    const w=Math.max(0,1-Math.abs(r-d)/17)
    d=Math.max(d,r)+4.25*w*w
  }
  d+=n*8+detail*3+grain*.65
  if(d<0) return Math.max(-16,d*(kind==='palm'?.24:.47))
  const weather=noise(x*.048,z*.048,seed+2)
  if(kind==='palm') {
    const dune=smooth(13,42,d)
    return d*.22+dune*(3.1+2.9*weather+detail+.5*grain)+Math.min(d*.04,1)*n
  }
  const beach=kind==='arch'?0:smooth(5,55,z+x*.24+n*16)
  const steep=d-beach*22
  const cliff=smooth(0,17,steep)
  const inland=smooth(16,60,steep)
  const cap=kind==='arch'?1.26:1
  const step=3.8*Math.floor(steep/9+weather*.42)*smooth(0,24,steep)
  return Math.max(.12*d,d*.18+cap*(cliff*(18+6*n+3.2*detail+grain)+
    inland*(10+7*weather+3*n)+step))
}

export class Island {
  readonly x:number
  readonly z:number
  readonly kind:typeof shapes[number]['kind']
  readonly name:string
  readonly heights=new Float32Array(samples*samples)
  readonly seed:number
  readonly beacon:Point
  readonly palms:Point[]=[]
  readonly rocks:Point[]=[]
  readonly channel:Point[]=[]
  readonly outline:string
  constructor(readonly id:number,seed:number) {
    const shape=shapes[id]!
    this.seed=seed+id*191
    const rand=random(this.seed)
    this.x=shape.x+Math.round(rand()*18-9)
    this.z=shape.z+Math.round(rand()*18-9)
    this.kind=shape.kind
    this.name=shape.name
    let high=0,bx=0,bz=0
    for(let j=0;j<samples;j++) for(let i=0;i<samples;i++) {
      const x=i*spacing-extent,z=j*spacing-extent
      const h=field(shape.kind,shape.lobes,this.seed,x,z)
      this.heights[j*samples+i]=h
      if(h>high && x>0) {high=h;bx=x;bz=z}
    }
    this.beacon={x:bx,z:bz}
    // Choose reproducible placements independent of load order. Keep
    // outcrops on land so all navigable water matches the collision mesh.
    for(let i=0;i<4000;i++) {
      const x=rand()*340-170,z=rand()*320-160
      const h=this.height(x,z)
      if(h<1.4 || Math.hypot(x-bx,z-bz)<9) continue
      if(this.kind!=='arch' && this.palms.length<(this.kind==='palm'?108:23) &&
        h>2.7 && h<14 && Math.abs(this.height(x+2,z)-h)<1 &&
        this.palms.every(p=>(x-p.x)**2+(z-p.z)**2>23)) this.palms.push({x,z})
      else if(this.rocks.length<(this.kind==='palm'?40:108) && h>4 &&
        (this.kind!=='palm' || h>7)) this.rocks.push({x,z})
    }
    if(this.kind==='palm') {
      for(const [x,z] of [[-71,179],[-47,140],[-18,103],[8,69],[27,32],[17,-1]] as const)
        this.channel.push({x:x+this.x,z:z+this.z})
    }
    // Contour runs from the actual height grid, reused by the SVG chart.
    let path=''
    for(let j=0;j<samples;j+=3) {
      let start=-1
      for(let i=0;i<samples;i++) {
        if(this.heights[j*samples+i]!>=0) { if(start<0) start=i }
        else if(start>=0) {
          path+='M'+(start*spacing-extent)+' '+(j*spacing-extent)+'h'+((i-start)*spacing)+'v6H'+(start*spacing-extent)+'Z'
          start=-1
        }
      }
    }
    this.outline=path
  }

  // Island-local metres. The ocean also samples this grid bilinearly.
  height(x:number,z:number) {
    const u=(x+extent)/spacing,v=(z+extent)/spacing
    if(u<0 || v<0 || u>=samples-1 || v>=samples-1) return -16
    const a=Math.floor(u),b=Math.floor(v),i=a+b*samples
    const dx=u-a,dz=v-b,h=this.heights
    return (h[i]!*(1-dx)+h[i+1]!*dx)*(1-dz)+(h[i+samples]!*(1-dx)+h[i+samples+1]!*dx)*dz
  }
}

export class WorldSeed {
  readonly islands:Island[]
  constructor(readonly seed=worldSeed) {
    this.islands=shapes.map((_,i)=>new Island(i,seed))
  }
  ground(x:number,z:number) {
    for(const a of this.islands) if(Math.abs(x-a.x)<extent && Math.abs(z-a.z)<extent)
      return a.height(x-a.x,z-a.z)
    return -16
  }
}

export const region=new WorldSeed()
