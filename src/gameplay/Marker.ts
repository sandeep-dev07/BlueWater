import {
  CanvasTexture, CylinderGeometry, Group, Mesh, MeshStandardMaterial,
  Sprite, SpriteMaterial, SRGBColorSpace, type Scene,
} from 'three/webgpu'
import type { BreakerFrame } from '../ocean/BreakingWave'
import { gateRadius, type Voyage } from './Voyage'

const column=new CylinderGeometry(.55,.88,3.65,16)
const float=new CylinderGeometry(1.12,1.27,1.3,16)
const collar=new CylinderGeometry(.75,.82,.54,16)
const white=new MeshStandardMaterial({color:0xf6fcff,roughness:.42})

function buoy(paint:MeshStandardMaterial) {
  const group=new Group()
  const body=new Mesh(column,paint)
  const band=new Mesh(collar,white)
  const foot=new Mesh(float,paint)
  group.add(body,band,foot)
  body.position.y=1.75
  band.position.y=2.45
  return group
}

// A separate billboard makes the number legible from either side. Cache
// all eight textures and reuse two pairs of floats for the entire run.
function numberPlate(index:number) {
  const c=document.createElement('canvas')
  c.width=c.height=192
  const ctx=c.getContext('2d')!
  ctx.fillStyle='#ffbf4c'
  ctx.beginPath()
  ctx.moveTo(70,146);ctx.lineTo(96,186);ctx.lineTo(122,146)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(96,81,75,0,2*Math.PI)
  ctx.fill()
  ctx.strokeStyle='#0d2734'
  ctx.lineWidth=5
  ctx.stroke()
  ctx.fillStyle='#061e30'
  ctx.font='italic 900 96px "Segoe UI", sans-serif'
  ctx.textAlign='center'
  ctx.fillText(String(index+1),92,114)
  const map=new CanvasTexture(c)
  map.colorSpace=SRGBColorSpace
  return map
}

function pair(active:boolean) {
  const paint=new MeshStandardMaterial({color:active?0xff7119:0x13bcae,roughness:.42})
  const left=buoy(paint),right=buoy(paint)
  const group=new Group()
  group.add(left,right)
  group.visible=false
  return {group,left,right}
}

export class Marker {
  private readonly pairs=[pair(true),pair(false)]
  private readonly badges:CanvasTexture[]
  private readonly number:Sprite
  constructor(scene:Scene,private readonly frame:BreakerFrame,trip:Voyage) {
    this.badges=trip.gates.map((_,i)=>numberPlate(i))
    this.number=new Sprite(new SpriteMaterial({map:this.badges[0]!,depthWrite:false}))
    this.number.scale.setScalar(5.4)
    this.pairs[0]!.group.add(this.number)
    for(const p of this.pairs) scene.add(p.group)
  }
  dispose() {
    for(const badge of this.badges) badge.dispose()
    this.number.material.dispose()
  }
  update(trip:Voyage,time:number,eye:{x:number,z:number}) {
    const {frame}=this
    for(let i=0;i<this.pairs.length;i++) {
      const {group,left,right}=this.pairs[i]!
      const gate=trip.gates[trip.passed+i]
      group.visible=trip.mode==='trial' && !!gate && !trip.finished
      if(!group.visible || !gate) continue
      const {x,z}=gate
      for(const sign of [-1,1]) {
        const b=sign<0?left:right
        const u=x+gate.fz*sign*gateRadius,v=z-gate.fx*sign*gateRadius
        const water=frame.support(u,100,v,time)
        b.position.set(u,water.height,v)
        b.rotation.set(water.normal.z*.6,0,-water.normal.x*.6)
      }
      if(!i) {
        // Minimum angular size keeps the new, more distant gate readable.
        const size=Math.min(11,Math.max(4.8,Math.hypot(x-eye.x,z-eye.z)*.085))
        this.number.material.map=this.badges[trip.passed]!
        this.number.scale.setScalar(size)
        this.number.position.set(x,frame.support(x,100,z,time).height+3.8+size*.5,z)
      }
    }
  }
}
