import RAPIER from '@dimforge/rapier3d-compat'
import { ChunkManager } from './ChunkManager'
import { region, samples, spacing, extent, type Island, type Point } from './WorldSeed'

// Reduced 4 m terrain lattice. Keep the wet sand at its true elevation.
// A second, vertical swept contour stops high swells carrying the hull
// through the island without turning the entire beach into a launch ramp.
function collisionMesh(a:Island) {
  const vertices:number[]=[],indices:number[]=[]
  const ids=new Int32Array(samples*samples).fill(-1)
  function index(i:number) {
    if(ids[i]!==-1) return ids[i]!
    const h=a.heights[i]!
    ids[i]=vertices.length/3
    vertices.push(i%samples*spacing-extent,h,Math.floor(i/samples)*spacing-extent)
    return ids[i]!
  }
  const bank=.85
  function contour(a:number,b:number,c:number) {
    let first=-1
    function cut(i:number,j:number) {
      const h=vertices[i*3+1]!,k=vertices[j*3+1]!
      if((h>bank)===(k>bank)) return
      const t=(bank-h)/(k-h)
      const x=vertices[i*3]!*(1-t)+vertices[j*3]!*t
      const z=vertices[i*3+2]!*(1-t)+vertices[j*3+2]!*t
      const base=vertices.length/3
      vertices.push(x,bank-.15,z,x,13,z)
      if(first>=0) indices.push(first,base,base+1,first,base+1,first+1)
      first=base
    }
    cut(a,b);cut(b,c);cut(c,a)
  }
  for(let j=0;j<samples-2;j+=2) for(let i=0;i<samples-2;i+=2) {
    const p=i+j*samples,r=p+2*samples
    const lo=Math.min(a.heights[p]!,a.heights[p+2]!,a.heights[r]!,a.heights[r+2]!)
    const hi=Math.max(a.heights[p]!,a.heights[p+2]!,a.heights[r]!,a.heights[r+2]!)
    if(hi< -10 || lo>4) continue
    const b=index(p),c=index(r),d=index(p+2),e=index(r+2)
    indices.push(b,c,d,d,c,e)
    if(lo<=bank && hi>bank) {
      contour(b,c,d)
      contour(d,c,e)
    }
  }
  return RAPIER.ColliderDesc.trimesh(new Float32Array(vertices),new Uint32Array(indices))
}

export class Coast {
  private readonly solids=new Map<number,RAPIER.Collider[]>()
  readonly chunks:ChunkManager
  constructor(private readonly world:RAPIER.World,private readonly origin:Point) {
    this.chunks=new ChunkManager(region,210,120,a=>this.enter(a),a=>this.leave(a))
  }
  private enter(a:Island) {
    const x=a.x-this.origin.x,z=a.z-this.origin.z
    const coast=collisionMesh(a).setTranslation(x,0,z).setFriction(.58).setRestitution(.04)
    const bodies=[this.world.createCollider(coast)]
    if(a.kind==='arch') {
      const bridge=RAPIER.ColliderDesc.cuboid(10,5,34).setTranslation(x-10,31,z+4)
      bodies.push(this.world.createCollider(bridge))
    }
    this.solids.set(a.id,bodies)
  }
  private leave(a:Island) {
    for(const c of this.solids.get(a.id)??[]) this.world.removeCollider(c,true)
    this.solids.delete(a.id)
  }
}
