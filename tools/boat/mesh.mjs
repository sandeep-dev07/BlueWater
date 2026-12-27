// Small indexed surface builder. Points are authored in the boat frame.
// Each joint records its absolute pivot. Its geometry is exported pivot-relative.
export const tau = 2 * Math.PI
export const seq = (n, fn) => Array.from({length:n}, (_,i) => fn(i))
export const add = (a,b) => a.map((v,i) => v+b[i])
export const sub = (a,b) => a.map((v,i) => v-b[i])
export const mul = (a,t) => a.map(v => v*t)
export const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
export const cross = ([a,b,c],[x,y,z]) => [b*z-c*y,c*x-a*z,a*y-b*x]
export const unit = v => mul(v,1/(Math.hypot(...v)||1))
const zero = [0,0,0]
export function joint(name, pivot=zero, extras={}) {
  return {name,pivot,extras,children:[],bins:new Map()}
}

export class Builder {
  constructor(root, level) {
    this.root = root
    this.level = level
    this.n = [12,8,5][level]
    this.corner = [4,2,1][level]
  }
  child(name, pivot=this.root.pivot, extras) {
    const node = joint(name, pivot, extras)
    this.root.children.push(node)
    return new Builder(node,this.level)
  }
  // Share samples inside a patch only. Separate patches preserve creases.
  grid(material, rows, expected, closed=false) {
    const width = rows[0].length
    const vertices = rows.flat()
    const normals = vertices.map(() => [0,0,0])
    const faces = []
    let flip = typeof expected === 'boolean' ? expected : undefined
    const tri = (a,b,c) => {
      const n = cross(sub(vertices[b],vertices[a]),sub(vertices[c],vertices[a]))
      if (dot(n,n)<1e-22) return
      if (flip === undefined) flip = expected && dot(n,expected)<0
      const face = flip ? mul(n,-1) : n
      for (const i of [a,b,c]) normals[i] = add(normals[i],face)
      faces.push(a,flip?c:b,flip?b:c)
    }
    for (let i=0; i<rows.length-1; i++) {
      for (let j=0; j<width-(closed?0:1); j++) {
        const a = i*width+j, b = i*width+(j+1)%width
        tri(a,b,a+width)
        tri(b,b+width,a+width)
      }
    }
    if (!faces.length) return
    if (!this.root.bins.has(material)) this.root.bins.set(material,{p:[],n:[],indices:[]})
    const bin = this.root.bins.get(material)
    const index = new Map()
    for (const i of faces) {
      if (!index.has(i)) {
        index.set(i,bin.p.length/3)
        bin.p.push(...sub(vertices[i],this.root.pivot))
        const normal = unit(normals[i])
        if (dot(normal,normal)<.99) throw Error('Invalid normal in '+this.root.name+' '+material)
        bin.n.push(...normal)
      }
      bin.indices.push(index.get(i))
    }
  }
  fan(m, rim, center, normal) {
    this.grid(m,[rim,rim.map(()=>center)],normal,true)
  }
  // Horizontal waterlines with adjustable corner radii and longitudinal rake.
  loft(m, sections, k=this.corner, caps=true) {
    const rows = sections.map(([x,y,z,w,d,r]) => {
      r = Math.min(r,w*.499,d*.499)
      return seq(4*(k+1),i=>{
        const q = Math.floor(i/(k+1)), a = -(q+(i%(k+1))/k)*tau/4
        return [x+(q===0||q===3?1:-1)*(w*.5-r)+Math.cos(a)*r,
          y,z+(q<2?-1:1)*(d*.5-r)+Math.sin(a)*r]
      })
    })
    this.grid(m,rows,null,true)
    if (caps) for (const i of [0,rows.length-1]) this.fan(m,rows[i],sections[i].slice(0,3),[0,i===0?-1:1,0])
  }
  pad(m, [x,y,z], [w,h,d], radius=.04, bevel=.012, k=this.corner) {
    const b = Math.min(bevel,w*.24,h*.44,d*.24)
    const row = (dy,t) => [x,y+dy,z,w-2*t,d-2*t,Math.max(.001,radius-t)]
    const profile = [row(-h/2+b,0),row(h/2-b,0)]
    if (b) { profile.unshift(row(-h/2,b)); profile.push(row(h/2,b)) }
    this.loft(m,profile,k)
  }
  // Parallel transport keeps tube frames stable around bends.
  tube(m, path, radius, sides=this.n, cap=true) {
    let u
    const rings = path.map((p,i) => {
      const axis = unit(sub(path[Math.min(i+1,path.length-1)],path[Math.max(i-1,0)]))
      if (!u) u = Math.abs(axis[1])>.94 ? [1,0,0] : [0,1,0]
      u = unit(sub(u,mul(axis,dot(u,axis))))
      const v = cross(axis,u)
      const r = Array.isArray(radius)?radius[i]:radius
      return seq(sides,j=>{
        const a = tau*j/sides
        return add(p,add(mul(u,r*Math.cos(a)),mul(v,r*Math.sin(a))))
      })
    })
    this.grid(m,rings,null,true)
    if (cap) {
      this.fan(m,rings[0],path[0],sub(path[0],path[1]))
      this.fan(m,rings.at(-1),path.at(-1),sub(path.at(-1),path.at(-2)))
    }
  }
  hoop(m,center,axis,radius,thickness,count=24,sides=6) {
    const t=unit(axis), a=unit(cross(t,Math.abs(t[1])>.95?[1,0,0]:[0,1,0])), b=cross(t,a)
    const rows = seq(count+1,i=>{
      const radial=add(mul(a,Math.cos(tau*i/count)),mul(b,Math.sin(tau*i/count)))
      return seq(sides,j=>add(center,add(mul(radial,radius+thickness*Math.cos(tau*j/sides)),mul(t,thickness*Math.sin(tau*j/sides)))))
    })
    this.grid(m,rows,sub(rows[0][0],center),true)
    // Minor circle closes at the first vertex in each row.
  }
}
