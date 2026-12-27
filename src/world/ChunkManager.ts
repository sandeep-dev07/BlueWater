import { extent, tileSize, type Island, type WorldSeed } from './WorldSeed'

export interface Chunk {
  readonly i:number
  readonly j:number
  readonly islands:Island[]
}
export function cell(x:number) { return Math.floor(x/tileSize) }
export function distance(a:Island,x:number,z:number) {
  return Math.hypot(x-a.x,z-a.z)
}

// A feature belongs to one integer cell, including features whose coasts
// cross cell edges. Render and collision streaming use separate radii.
export class ChunkManager {
  private readonly catalog=new Map<string,Island[]>()
  readonly active=new Map<string,Chunk>()
  private x=Infinity
  private z=Infinity
  loads=0
  releases=0
  constructor(world:WorldSeed,private readonly radius:number,private readonly margin:number,
      private readonly add:(a:Island)=>void,private readonly drop:(a:Island)=>void) {
    for(const island of world.islands) {
      const key=cell(island.x)+','+cell(island.z)
      const list=this.catalog.get(key)??[]
      list.push(island)
      this.catalog.set(key,list)
    }
  }
  update(x:number,z:number) {
    if(Math.abs(x-this.x)+Math.abs(z-this.z)<8) return
    this.x=x;this.z=z
    const radius=this.radius+extent
    for(const [key,chunk] of this.active) {
      const dx=Math.max(0,Math.abs(x-(chunk.i+.5)*tileSize)-tileSize/2)
      const dz=Math.max(0,Math.abs(z-(chunk.j+.5)*tileSize)-tileSize/2)
      if(Math.hypot(dx,dz)>radius+this.margin) {
        chunk.islands.forEach(this.drop)
        this.active.delete(key)
        this.releases++
      }
    }
    for(let j=cell(z-radius);j<=cell(z+radius);j++) {
      for(let i=cell(x-radius);i<=cell(x+radius);i++) {
        const key=i+','+j
        if(this.active.has(key)) continue
        const dx=Math.max(0,Math.abs(x-(i+.5)*tileSize)-tileSize/2)
        const dz=Math.max(0,Math.abs(z-(j+.5)*tileSize)-tileSize/2)
        if(Math.hypot(dx,dz)>radius) continue
        const chunk={i,j,islands:this.catalog.get(key)??[]}
        this.active.set(key,chunk)
        chunk.islands.forEach(this.add)
        this.loads++
      }
    }
  }
  dispose() {
    for(const chunk of this.active.values()) {
      chunk.islands.forEach(this.drop)
      this.releases++
    }
    this.active.clear()
    this.x=this.z=Infinity
  }
}
