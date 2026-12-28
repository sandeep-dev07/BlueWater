import {
  DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry,
  SpriteNodeMaterial, type PerspectiveCamera, type Scene, type Texture,
} from 'three/webgpu'
import { attribute, color, dot, mix, smoothstep, texture, uniform, uv, vec2 } from 'three/tsl'
import type { Atmosphere } from '../environment/Atmosphere'
import { softParticles } from 'three/addons/tsl/utils/SoftParticles.js'
import type { Spray } from './Spray'

// Compact only visible drops into one instanced draw. Geometry and attribute
// storage are shared across frames and never resized on impact or reset.
export class SprayView {
  private readonly geometry=new InstancedBufferGeometry()
  private readonly center:InstancedBufferAttribute
  private readonly sprite:InstancedBufferAttribute
  private readonly mesh:Mesh<InstancedBufferGeometry,SpriteNodeMaterial>
  private warm=true
  visible=0

  constructor(scene:Scene,private readonly spray:Spray,details:Texture,private readonly sky:Atmosphere) {
    const plane=new PlaneGeometry()
    const g=this.geometry
    g.setIndex(plane.index)
    g.setAttribute('position',plane.getAttribute('position'))
    g.setAttribute('uv',plane.getAttribute('uv'))
    g.instanceCount=0
    this.center=new InstancedBufferAttribute(new Float32Array(spray.cap*4),4)
    this.sprite=new InstancedBufferAttribute(new Float32Array(spray.cap*4),4)
    g.setAttribute('dropCenter',this.center.setUsage(DynamicDrawUsage))
    g.setAttribute('dropLook',this.sprite.setUsage(DynamicDrawUsage))
    const m=new SpriteNodeMaterial({depthWrite:false,transparent:true})
    const center=attribute('dropCenter','vec4')
    const look=attribute('dropLook','vec4')
    m.positionNode=center.xyz
    m.scaleNode=vec2(center.w,look.x)
    m.rotationNode=look.y
    const p=uv().sub(.5).mul(2)
    const r2=dot(p,p)
    const mist=look.w.greaterThan(.5), lens=look.w.greaterThan(1.5)
    const wisp=texture(details,uv().mul(vec2(.42,.18)).add(look.y))
    const speck=texture(details,uv().mul(.83).add(wisp.rg.mul(.12)))
    const broken=wisp.b.add(speck.b.mul(.73)).add(speck.a.mul(.56))
    const vapor=smoothstep(.89,1.47,broken).mul(r2.oneMinus().clamp().pow(1.42))
    const bead=smoothstep(.12,1,r2).oneMinus()
    const rim=smoothstep(.32,.73,r2).mul(smoothstep(.73,1,r2).oneMinus())
    const gleam=smoothstep(.5,.95,p.y.abs().add(p.x.mul(.28)))
    const glass=rim.mul(gleam.mul(.6).add(.24)).add(bead.mul(.08))
    const weight=lens.select(glass,mist.select(vapor,bead))
    const light=mix(color(0x486f83),color(0xf8ffff),smoothstep(-.18,.28,p.y))
    m.colorNode=lens.select(light,mist.select(color(0xc9ebee).rgb,color(0xf6fffe).rgb)).mul(uniform(sky.foamLight))
    m.opacityNode=softParticles({opacity:weight.mul(look.z),distance:mist.select(.45,.12),contrast:1})
    this.mesh=new Mesh(g,m)
    this.mesh.name='Airborne water'
    this.mesh.frustumCulled=false
    this.mesh.renderOrder=5
    scene.add(this.mesh)
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.material.dispose()
    this.geometry.dispose()
  }
  draw(camera:PerspectiveCamera,t:number,reduceMotion=false,compiling=false,renderHeight=1080) {
    camera.updateMatrixWorld()
    const v=camera.matrixWorldInverse.elements
    const projection=camera.projectionMatrix.elements
    const pool=this.spray
    let count=0
    const lens=reduceMotion?0:pool.lens(t)
    // Reserve a few of the same slots for short highlights at the edge of
    // the lens. Stay clear of the centre line, the instruments and the helm.
    if(lens>0) {
      const w=camera.matrixWorld.elements
      for(let i=0;i<16;i++) {
        const dx=(.67+.24*Math.cos(i*35.7+pool.lensTime))*(i%2?1:-1)/projection[0]
        const dy=(.72*Math.sin(i*7.91+pool.lensTime)-(t-pool.lensTime)*.11)/projection[5]
        const size=.005+.024*((i*5)%13)/13
        this.center.setXYZW(count,w[12]+w[0]*dx+w[4]*dy-w[8],
          w[13]+w[1]*dx+w[5]*dy-w[9],w[14]+w[2]*dx+w[6]*dy-w[10],size)
        this.sprite.setXYZW(count++,size*1.22,.1*Math.sin(i),lens*.86,2)
      }
    }
    for(let i=0;i<pool.count && count<pool.cap;i++) {
      const p=pool.pool[i]!
      const age=t-p.born
      if(age<0 || age>=p.life) continue
      const u=age/p.life, drag=p.mist?2.6:.72
      const flight=(1-Math.exp(-drag*age))/drag
      const drift=age-flight
      const x=p.x+p.vx*flight+drift*1.95*this.sky.wind
      const y=p.y+p.vy*flight-9.81*drift/drag
      const z=p.z+p.vz*flight+drift*4.6*this.sky.wind
      const d=-(v[2]*x+v[6]*y+v[10]*z+v[14])
      if(d<2.7 || d>64) continue
      const r=p.mist?p.radius*(1.28+u*2.3):Math.min(p.radius*1.28,d*.007)
      // Skip subpixel specks before computing their rotation and opacity.
      if(!p.mist && r*projection[5]*renderHeight<d*.48) continue
      if(Math.abs(v[0]*x+v[4]*y+v[8]*z+v[12])>d/projection[0]+r ||
         Math.abs(v[1]*x+v[5]*y+v[9]*z+v[13])>d/projection[5]+r) continue
      const fade=Math.min(1,(64-d)/16,(d-2.7)/4,u*12,(1-u)*2.1)
      const vy=p.vy-9.81*flight
      const vx=v[0]*p.vx+v[4]*vy+v[8]*p.vz
      const up=v[1]*p.vx+v[5]*vy+v[9]*p.vz
      const angle=p.mist?p.rotation+u*.61:Math.atan2(-vx,up)
      const height=p.mist?r:r*Math.min(3.2,1+.16*Math.hypot(vx,up))
      this.center.setXYZW(count,x,y,z,r)
      this.sprite.setXYZW(count++,height,angle,p.alpha*fade,p.mist?1:0)
    }
    // Compile the soft-depth and spray pipelines on the loading frame.
    // The initial zero-filled slot has zero area and zero opacity.
    this.visible=count
    this.geometry.instanceCount=this.warm?Math.max(1,count):count
    this.mesh.visible=this.warm || count>0
    if(!compiling) this.warm=false
    if(count) this.center.needsUpdate=this.sprite.needsUpdate=true
  }
}
