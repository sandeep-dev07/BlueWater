import {
  DataTexture, DoubleSide, Fog, Group, InstancedMesh, LinearFilter, Mesh, MeshLambertNodeMaterial,
  Object3D, RedFormat, RepeatWrapping, TextureLoader, BufferGeometry, Float32BufferAttribute,
  type Scene, type Texture, type Object3DEventMap, type Node,
} from 'three/webgpu'
import { cameraPosition, length, mix, output, positionWorld, smoothstep, texture, uniform, vec2, vec4 } from 'three/tsl'
import grainURL from '../../assets/environment/grain.webp'
import type { BreakerFrame } from '../ocean/BreakingWave'
import type { Quality } from '../ocean/OceanClipmap'
import { archBridge, buoy, lighthouse, palm, rock, terrain } from './Geometry'
import { buoyPose } from './Buoy'
import { ChunkManager, distance } from './ChunkManager'
import { random, region, samples, type Island } from './WorldSeed'

export function loadAtlas() { return new TextureLoader().loadAsync(grainURL) }

// One byte per bathymetry sample. The packed tiles cover [-16,16] metres.
export function depthAtlas() {
  const n=region.islands.length
  const data=new Uint8Array(n*samples*samples)
  for(const a of region.islands) for(let i=0;i<a.heights.length;i++) {
    const j=(Math.floor(i/samples)*n+a.id)*samples+i%samples
    data[j]=Math.round(Math.min(1,(a.heights[i]!+16)/32)*255)
  }
  const atlas=new DataTexture(data,n*samples,samples,RedFormat)
  atlas.minFilter=atlas.magFilter=LinearFilter
  atlas.needsUpdate=true
  return atlas
}

function surface(atlas:Texture,visibility:Node<'float'>,sky?:Node<'vec3'>) {
  atlas.wrapS=atlas.wrapT=RepeatWrapping
  const mat=new MeshLambertNodeMaterial()
  mat.side=DoubleSide
  mat.vertexColors=true
  const p=positionWorld
  const coord=p.xz.add(vec2(p.y.mul(.53),p.y.mul(.86)))
  const large=texture(atlas,coord.mul(.035)),grain=texture(atlas,coord.mul(.184))
  const rough=large.r.mul(1.11).add(grain.b.mul(.68)).add(.09)
  const sand=grain.g.mul(.51).add(.73)
  mat.colorNode=mix(sand,rough,smoothstep(2,6,p.y))
  // A constant fog colour leaves pale cliff-shaped patches against dark
  // scud. Blend distant terrain into the same sky ray, retaining depth.
  if(sky) {
    const far=smoothstep(795,1200,length(cameraPosition.sub(p)).mul(visibility))
    mat.outputNode=mix(output,vec4(sky,1),far)
  }
  return mat
}

// Three keeps per-draw uniform buffers until the object or material is
// disposed. Geometry disposal alone releases only its attributes and VAO.
class StreamMesh extends Mesh<BufferGeometry,MeshLambertNodeMaterial,Object3DEventMap & {dispose:object}> {
  dispose() { this.dispatchEvent({type:'dispose'}) }
}

// Both index ranges are uploaded on first use, while the cell is still
// beyond the fog line. An approach changes only the draw arguments.
class DetailGeometry extends BufferGeometry {
  private readonly split:number
  constructor(full:BufferGeometry,far:BufferGeometry) {
    super()
    for(const key of ['position','normal','color']) {
      const a=full.getAttribute(key),b=far.getAttribute(key)
      const data=new Float32Array(a.array.length+b.array.length)
      data.set(a.array)
      data.set(b.array,a.array.length)
      this.setAttribute(key,new Float32BufferAttribute(data,3))
    }
    this.split=full.index!.count
    const n=full.getAttribute('position').count
    this.setIndex([...full.index!.array,...Array.from(far.index!.array,i=>i+n)])
    this.setDrawRange(this.split,far.index!.count)
    this.computeBoundingSphere()
  }
  select(d:number,boundary:number) {
    if(d<boundary) this.setDrawRange(0,this.split)
    else if(d>boundary+60) this.setDrawRange(this.split,this.index!.count-this.split)
  }
}
type Site={
  a:Island,root:Group,land:Mesh,rocks:InstancedMesh<DetailGeometry>,palms:InstancedMesh<DetailGeometry>|null,route:InstancedMesh|null,
}
export class IslandView {
  private readonly extinction=uniform(1)
  readonly chunks:ChunkManager
  readonly sites=new Map<number,Site>()
  readonly pending=new Map<Island,Generator<void,BufferGeometry>>()
  private readonly props={light:lighthouse(),arch:archBridge(),rock:rock(),lowRock:rock(true),palm:palm(true),simple:palm(false),buoy:buoy()}
  private readonly mat
  private readonly pose=new Object3D()
  private readonly atlas:Texture
  constructor(private readonly scene:Scene,private readonly frame:BreakerFrame,private readonly quality:Quality,atlas:Texture,sky?:Node<'vec3'>) {
    this.atlas=atlas
    this.mat=surface(atlas,this.extinction,sky)
    scene.fog=new Fog(0xadc9db,50,1210)
    this.chunks=new ChunkManager(region,1450,155,a=>this.pending.set(a,terrain(a)),a=>this.release(a))
  }

  // At 20 m/s even the nearest edge has several seconds in full haze.
  // Amortize a tile build across frames, including after backtracking.
  private stage(x:number,z:number) {
    let a:Island|undefined
    for(const next of this.pending.keys()) if(!a || distance(next,x,z)<distance(a,x,z)) a=next
    if(!a) return
    const step=this.pending.get(a)!.next()
    if(!step.done) return
    this.pending.delete(a)
    const root=new Group()
    root.position.set(a.x,0,a.z)
    root.name=a.name
    const land=new StreamMesh(step.value,this.mat)
    root.add(land)
    const rand=random(a.seed+365)
    const pose=this.pose
    const instances=<G extends BufferGeometry>(g:G,count:number)=>{
      const mesh=new InstancedMesh(g,this.mat,count)
      root.add(mesh)
      return mesh
    }
    const rocks=instances(new DetailGeometry(this.props.rock,this.props.lowRock),a.rocks.length)
    for(const [i,p] of a.rocks.entries()) {
      const h=a.height(p.x,p.z)
      const r=(2+rand()*4)*(a.kind==='arch'?1.22:a.kind==='palm'?.54:1)
      pose.position.set(p.x,h-r*.22,p.z)
      pose.rotation.set(rand()*.48,rand()*6.28,rand()*.44)
      pose.scale.set(r,r*(.6+rand()*.86),r*.82)
      pose.updateMatrix()
      rocks.setMatrixAt(i,pose.matrix)
    }
    const palms=a.palms.length?instances(new DetailGeometry(this.props.palm,this.props.simple),a.palms.length):null
    if(palms) for(const [i,p] of a.palms.entries()) {
      pose.position.set(p.x,a.height(p.x,p.z)-.24,p.z)
      pose.rotation.set(rand()*.12,rand()*6.28,rand()*.17)
      pose.scale.setScalar(.74+rand()*.67)
      pose.updateMatrix()
      palms.setMatrixAt(i,pose.matrix)
    }
    const route=a.channel.length?instances(this.props.buoy,a.channel.length):null
    if(route) route.frustumCulled=false
    if(a.kind==='light') {
      const tower=new StreamMesh(this.props.light,this.mat)
      const {x,z}=a.beacon
      tower.position.set(x,a.height(x,z),z)
      root.add(tower)
    }
    if(a.kind==='arch') root.add(new StreamMesh(this.props.arch,this.mat))
    this.scene.add(root)
    this.sites.set(a.id,{a,root,land,rocks,palms,route})
  }

  update(x:number,z:number,time:number) {
    const sight=this.scene.fog instanceof Fog?this.scene.fog.far:1210
    this.extinction.value=1210/sight
    this.chunks.update(x,z)
    this.stage(x,z)
    for(const {a,root,rocks,palms,route} of this.sites.values()) {
      const d=distance(a,x,z)
      root.visible=d<sight+290
      rocks.visible=d<1060
      rocks.geometry.select(d,360)
      if(palms) {
        palms.visible=d<1100
        const boundary=this.quality==='safe'?180:this.quality==='high'?450:310
        palms.geometry.select(d,boundary)
      }
      if(route) {
        route.visible=d<630
        if(!route.visible) continue
        const pose=this.pose
        pose.scale.setScalar(1)
        for(let i=0;i<a.channel.length;i++) {
          const p=a.channel[i]!
          buoyPose(pose,p,a,this.frame,time)
          pose.updateMatrix()
          route.setMatrixAt(i,pose.matrix)
        }
        route.instanceMatrix.needsUpdate=true
      }
    }
  }
  private release(a:Island) {
    this.pending.delete(a)
    const site=this.sites.get(a.id)
    if(!site) return
    this.scene.remove(site.root)
    for(const mesh of site.root.children) if(mesh instanceof StreamMesh) mesh.dispose()
    site.land.geometry.dispose()
    site.rocks.geometry.dispose()
    site.palms?.geometry.dispose()
    site.rocks.dispose()
    site.palms?.dispose()
    site.route?.dispose()
    this.sites.delete(a.id)
  }
  dispose() {
    this.chunks.dispose()
    for(const g of Object.values(this.props)) g.dispose()
    this.mat.dispose()
    this.atlas.dispose()
  }
}
