import { DataTexture, LinearFilter, RGFormat, Vector2, Vector3 } from 'three/webgpu'
import { saturate } from '../boat/BoatConfig'
import type { BoatState } from '../boat/BoatState'
import type { Quality } from './OceanClipmap'

export const lifetime=5.5
export const wakeSpan=80
const capacity=192 // 30 Hz, more than one lifetime
const resolution={safe:320,balanced:480,high:640}

// Each stamp is born on the stern track. Its two fronts expand perpendicular
// to the historical course, even when the boat changes heading or goes dry.
export class WakeTrail {
  readonly path=Array.from({length:capacity},()=>({
    x:0,z:0,dx:0,dz:0,speed:0,time:0,power:0,energy:0,
  }))
  readonly origin=new Vector2()
  readonly map:DataTexture
  readonly pixels:Uint8Array
  readonly size:number
  private readonly stern=new Vector3()
  private readonly heading=new Vector3()
  private head=0
  private readonly splashes=Array.from({length:8},()=>({time:-10,x:0,z:0,dx:0,dz:0,power:0}))
  private splashHead=0
  private splashUntil=-1
  private painted=-1
  count=0

  constructor(quality:Quality) {
    this.size=resolution[quality]
    this.pixels=new Uint8Array(this.size*this.size*2)
    this.map=new DataTexture(this.pixels,this.size,this.size,RGFormat)
    this.map.minFilter=this.map.magFilter=LinearFilter
    this.reset()
  }

  reset() {
    this.head=this.count=0
    this.splashHead=0
    this.splashUntil=-1
    for(const p of this.splashes) p.time=-10
    this.painted=-1
    this.pixels.fill(0)
    this.map.needsUpdate=true
  }

  recent(i:number) { return this.path[(this.head+capacity-i-1)%capacity]! }

  step(s:BoatState,sternWet:number) {
    while(this.count && s.seconds-this.recent(this.count-1).time>=lifetime) this.count--
    if(s.impact>4) {
      const spot=this.splashes[this.splashHead]!
      this.splashHead=(this.splashHead+1)%this.splashes.length
      const dir=this.heading.set(0,0,-1).applyQuaternion(s.rotation)
      dir.y=0
      dir.normalize()
      spot.x=s.position.x
      spot.z=s.position.z
      spot.dx=dir.x
      spot.dz=dir.z
      spot.time=s.seconds
      spot.power=saturate((s.impact-3)/13)
      this.splashUntil=s.seconds+2.5
    }
    if(s.tick%4 || s.braking || s.airborne || s.capsized || sternWet<.04) return
    const speed=Math.abs(s.speed)
    const drive=saturate(Math.abs(s.throttle))
    const energy=saturate((speed-.7)/10)*saturate(2*sternWet)*(.32+.68*drive)
    if(energy<.025) return
    const dir=this.heading.set(0,0,-1).applyQuaternion(s.rotation)
    dir.y=0
    dir.normalize()
    const p=this.stern.set(0,-.29,2.64).applyQuaternion(s.rotation).add(s.position)
    const sample=this.path[this.head]!
    sample.x=p.x
    sample.z=p.z
    sample.dx=dir.x
    sample.dz=dir.z
    sample.speed=speed
    sample.time=s.seconds
    sample.power=drive
    sample.energy=energy
    this.head=(this.head+1)%capacity
    this.count=Math.min(this.count+1,capacity)
  }

  // Two channels of density in world XZ, never a second water surface.
  // Integral-texel shifts leave every overlapping texel at the same location.
  paint(time:number,x:number,z:number) {
    const tick=Math.floor(time*60)
    const active=this.count>0 || time<this.splashUntil
    if(tick===this.painted || (!active && this.painted<0)) return
    this.painted=active?tick:-1
    this.origin.set(Math.round(x)-wakeSpan/2,Math.round(z)-wakeSpan/2)
    this.pixels.fill(0)
    for(let i=0;i<this.splashes.length;i++) {
      const hit=this.splashes[i]!,a=time-hit.time
      if(a<0 || a>=2.5) continue
      const r=1.05+hit.power*Math.sqrt(a)*2.7
      const energy=hit.power*(1-a/2.5)**2
      for(let j=-3;j<=4;j++) {
        const x=hit.x+hit.dx*j*.79,z=hit.z+hit.dz*j*.79
        const skirt=r*(1-.021*j*j)
        this.stamp(x-hit.dz*skirt,z+hit.dx*skirt,1.24+a,energy,0)
        this.stamp(x+hit.dz*skirt,z-hit.dx*skirt,1.24+a,energy,0)
        this.stamp(x,z,r+.6,energy*.86,1)
      }
    }
    for(let i=0;i<this.count;i++) {
      const p=this.recent(i)
      const a=time-p.time
      if(a<0) continue
      const fade=p.energy*saturate(1-a/lifetime)**1.4
      const d=a*p.speed
      const spread=1.48+.34*d/(1+.12*a)
      const width=.72+a*.37+d*.037
      const bend=.09*Math.sin(p.time*12.6+a*2)
      for(let side=-1;side<=1;side+=2) {
        const r=spread*side+bend
        this.stamp(p.x-p.dz*r,p.z+p.dx*r,width,fade,0)
        const inner=r*.74
        this.stamp(p.x-p.dz*inner,p.z+p.dx*inner,width*.95,fade*.46,0)
        if(a<.35) {
          // Foam along the chines joins the diverging stern waves.
          for(let j=1;j<=9;j++) {
            const bow=j*.48
            const sideOffset=side*(1.64-.12*bow)
            const life=1-a/.35
            this.stamp(p.x+p.dx*bow-p.dz*sideOffset,p.z+p.dz*bow+p.dx*sideOffset,
              .85-j*.04,fade*life*(1-.05*j),0)
          }
        }
      }
      this.stamp(p.x,p.z,.84+.51*a+d*.103,fade*(.46+.54*p.power),1)
    }
    this.map.needsUpdate=true
  }

  // Max of overlapping kernels keeps the wake independent of sample spacing.
  private stamp(x:number,z:number,radius:number,energy:number,channel:number) {
    const n=this.size, scale=n/wakeSpan
    const cx=(x-this.origin.x)*scale-.5, cz=(z-this.origin.y)*scale-.5
    const r=radius*scale, inv=1/(r*r)
    const x0=Math.max(0,Math.ceil(cx-r)), x1=Math.min(n-1,Math.floor(cx+r))
    const z0=Math.max(0,Math.ceil(cz-r)), z1=Math.min(n-1,Math.floor(cz+r))
    if(x1<x0 || z1<z0) return
    const peak=255*energy
    if(peak<1) return
    const pixels=this.pixels
    for(let j=z0;j<=z1;j++) {
      const row=1-(j-cz)*(j-cz)*inv
      // Clip each row to the disc. Overlapping older stamps cannot
      // increase an already brighter byte, so avoid redundant writes.
      const dx=r*Math.sqrt(Math.max(row,0))
      const begin=Math.max(x0,Math.ceil(cx-dx)),end=Math.min(x1,Math.floor(cx+dx))
      let index=2*(j*n+begin)+channel
      for(let k=begin;k<=end;k++,index+=2) {
        if(pixels[index]!>=peak) continue
        const h=row-(k-cx)*(k-cx)*inv
        const density=peak*h*(2-h)
        if(density>pixels[index]!) pixels[index]=density
      }
    }
  }
}
