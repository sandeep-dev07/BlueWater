// Bake local visibility into glTF vertex colours. Deterministic short rays,
// no UVs, image files or runtime occlusion pass. Transparent panes do not cast.
import {add,sub,dot,mul,cross,unit,seq,tau} from './mesh.mjs'

function tree(faces) {
  const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x)
  for(const {a,b,c} of faces) for(let i=0;i<3;i++) {
    lo[i]=Math.min(lo[i],a[i],b[i],c[i])
    hi[i]=Math.max(hi[i],a[i],b[i],c[i])
  }
  if(faces.length<=8) return {lo,hi,faces}
  const size=sub(hi,lo),axis=size.indexOf(Math.max(...size))
  faces.sort((a,b)=>a.center[axis]-b.center[axis])
  const mid=faces.length>>1
  return {lo,hi,left:tree(faces.slice(0,mid)),right:tree(faces.slice(mid))}
}

function trace(node, p, d, inv, far) {
  let near=0, end=far
  for (let i=0;i<3;i++) {
    const a=(node.lo[i]-p[i])*inv[i],b=(node.hi[i]-p[i])*inv[i]
    near=Math.max(near,Math.min(a,b))
    end=Math.min(end,Math.max(a,b))
    if(near>end) return far
  }
  if(!node.faces) {
    const t=trace(node.left,p,d,inv,far)
    return trace(node.right,p,d,inv,t)
  }
  for (const {a,e,f,n} of node.faces) {
    const denom=dot(n,d)
    if(Math.abs(denom)<1e-10) continue
    const v=sub(p,a)
    const distance=-dot(n,v)/denom
    if(distance<.0001||distance>=far) continue
    const h=cross(d,v)
    const x=dot(f,h)/denom, y=-dot(e,h)/denom
    if(x>=0 && y>=0 && x+y<=1) far=distance
  }
  return far
}
export function bake(root) {
  const faces=[],parts=[]
  function gather(node) {
    for(const [name,bin] of node.bins) {
      if(name==='Smoked') continue
      const point=i=>add(bin.p.slice(i*3,i*3+3),node.pivot)
      for(let i=0;i<bin.indices.length;i+=3) {
        const [a,b,c]=bin.indices.slice(i,i+3).map(point)
        const e=sub(b,a), f=sub(c,a)
        faces.push({a,b,c,e,f,n:cross(e,f),center:mul(add(add(a,b),c),1/3)})
      }
      if(!['Chrome','Gasket','Stitch','Seam','Display','Port','Starboard'].includes(name)) parts.push({bin,point})
    }
    node.children.forEach(gather)
  }
  gather(root)
  const bvh=tree(faces)
  const samples=seq(32,i=>{
    const t=(i+.5)/32,a=tau*.61803398875*i
    return [Math.sqrt(t)*Math.cos(a),Math.sqrt(t)*Math.sin(a),Math.sqrt(1-t)]
  })
  for(const {bin,point} of parts) {
    bin.color=[]
    for(let i=0;i<bin.p.length;i+=3) {
      const n=bin.n.slice(i,i+3),p=add(point(i/3),mul(n,.004))
      const u=unit(cross(n,Math.abs(n[1])>.95?[1,0,0]:[0,1,0])),v=cross(n,u)
      let blocked=0
      for(const [x,y,z] of samples) {
        const d=add(mul(n,z),add(mul(u,x),mul(v,y)))
        const distance=trace(bvh,p,d,d.map(a=>1/(a||1e-12)),.61)
        blocked+=(1-distance/.61)**2
      }
      const c=Math.round(255*(1-.82*blocked/samples.length))
      bin.color.push(c,c,c,255)
    }
  }
}
