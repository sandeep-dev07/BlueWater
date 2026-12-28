import {
  DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial,
  PlaneGeometry, type Scene,
} from 'three/webgpu'
import {
  attribute, cameraPosition, cross, dot, fract, length, normalize, positionLocal,
  smoothstep, uniform, uv, varying, vec3,
} from 'three/tsl'
import { random, worldSeed } from '../world/WorldSeed'
import type { Quality } from '../ocean/OceanClipmap'
import type { Atmosphere } from './Atmosphere'

const caps={safe:2400,balanced:5200,high:7800}

// Camera-centred volume, world-space trajectories. The wrap happens
// outside the visible radius, including when the player changes course.
export class Rain {
  private readonly time=uniform(0)
  private readonly drift=uniform(0)
  private readonly weight=uniform(0)
  private readonly geo=new InstancedBufferGeometry()
  private readonly mat=new MeshBasicNodeMaterial({
    transparent:true,depthTest:true,depthWrite:false,side:DoubleSide,fog:false,
  })
  private readonly mesh=new Mesh(this.geo,this.mat)
  readonly cap:number
  private warm=true
  get count() { return this.weight.value===0?0:this.geo.instanceCount }
  constructor(scene:Scene,quality:Quality) {
    const g=this.geo,mat=this.mat,plane=new PlaneGeometry()
    g.setIndex(plane.index)
    g.setAttribute('position',plane.getAttribute('position'))
    g.setAttribute('uv',plane.getAttribute('uv'))
    this.cap=caps[quality]
    const seeds=new Float32Array(4*this.cap),rand=random(worldSeed+42)
    for(let i=0;i<seeds.length;i++) seeds[i]=rand()
    g.setAttribute('rainSeed',new InstancedBufferAttribute(seeds,4))
    const seed=attribute('rainSeed','vec4')
    const fall=seed.w.mul(8).add(16)
    const travel=vec3(this.drift.mul(4.3),this.time.mul(fall).negate(),this.drift.mul(10.1))
    const offset=fract(seed.xyz.add(travel.sub(cameraPosition).div(36))).sub(.5).mul(36)
    const distance=length(offset)
    const axis=normalize(vec3(4.3,fall.negate(),10.1))
    const side=normalize(cross(axis,offset).add(vec3(.0001,0,0)))
    const fade=smoothstep(1.2,3.4,distance).mul(smoothstep(11,17.8,distance).oneMinus())
    const thickness=distance.mul(.00145).add(.003)
    const scale=seed.w.mul(.31).add(.19)
    mat.positionNode=cameraPosition.add(offset)
      .add(side.mul(positionLocal.x.mul(thickness)))
      .add(axis.mul(positionLocal.y.mul(scale)))
    const p=uv().sub(.5).mul(2)
    const soft=dot(p,p).oneMinus().clamp()
    mat.colorNode=vec3(.68,.81,1)
    // Hardware depth clips each slanted streak against the hull, waves
    // and shore. No resolved depth texture or full-screen rain pass.
    mat.opacityNode=soft.mul(varying(fade.mul(seed.w.mul(.22).add(.14)))).mul(this.weight)
    mat.forceSinglePass=true
    this.mesh.frustumCulled=false
    this.mesh.renderOrder=6
    this.mesh.name='Wind-driven rain'
    scene.add(this.mesh)
  }
  draw(sky:Atmosphere,t:number,budget:number) {
    this.time.value=t
    this.drift.value=t*.45+sky.drift*.55
    const u=Math.max(0,(sky.storm-.22)/.78)
    this.weight.value=u
    // Warm the pipeline at launch and skip the pass on dry frames.
    this.mesh.visible=this.warm || u>0
    this.warm=false
    this.geo.instanceCount=Math.max(1,Math.round(this.cap*budget*u))
  }
  dispose() {
    this.mesh.removeFromParent()
    this.geo.dispose()
    this.mat.dispose()
  }
}
