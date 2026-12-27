// glTF 2.0 writer for the indexed, texture-free BLUEWATER model.
import { sub, tau, unit, seq } from './mesh.mjs'

export function pack(roots, finishes) {
  const json = {
    asset: {version:'2.0', generator:'BLUEWATER S76 indexed loft generator'},
    scene:0, scenes:[], nodes:[], meshes:[], materials:[], animations:[], accessors:[], bufferViews:[], buffers:[],
  }
  const chunks = []
  let offset=0
  function accessor(array, type, target, min, max) {
    const data = Buffer.from(array.buffer,array.byteOffset,array.byteLength)
    const bufferView = json.bufferViews.push({buffer:0,byteOffset:offset,byteLength:data.length,target})-1
    const padding = (4-data.length%4)%4
    chunks.push(data,Buffer.alloc(padding))
    offset += data.length+padding
    const normalized=array instanceof Uint8Array
    return json.accessors.push({bufferView,type,componentType:normalized?5121:array instanceof Uint16Array?5123:5126,
      normalized:normalized||undefined,count:array.length/({VEC4:4,VEC3:3,SCALAR:1}[type]),min,max})-1
  }
  const materials = Object.keys(finishes)
  for (const name of materials) {
    const [hex,metallicFactor,roughnessFactor,alpha=1,glow=0] = finishes[name]
    const rgb = [16,8,0].map(shift=>{
      const s = ((hex>>shift)&255)/255
      return s<=.04045?s/12.92:((s+.055)/1.055)**2.4
    })
    const mat={name,pbrMetallicRoughness:{baseColorFactor:[...rgb,alpha],metallicFactor,roughnessFactor}}
    if (glow) mat.emissiveFactor = rgb.map(v=>v*glow)
    if (alpha<1) { mat.alphaMode='BLEND'; mat.doubleSided=true }
    json.materials.push(mat)
  }
  let triangles,draws
  const stats=[]
  function visit(src, parent, level) {
    const name=src.name+(level?'_L'+level:'')
    const node={name,translation:sub(src.pivot,parent),extras:src.extras}
    const id=json.nodes.push(node)-1
    if (src.children.length) node.children=src.children.map(c=>visit(c,src.pivot,level))
    if (src.bins.size) {
      const primitives=[]
      for (const [finish,{p,n,indices,color}] of src.bins) {
        const material=materials.indexOf(finish)
        if (material<0 || p.length/3>65535) throw Error('Invalid primitive '+name+' '+finish)
        const positions=Float32Array.from(p), min=[Infinity,Infinity,Infinity], max=min.map(v=>-v)
        positions.forEach((v,i)=>{
          const a=i%3
          if (!Number.isFinite(v+n[i])) throw Error('Nonfinite data '+name)
          min[a]=Math.min(min[a],v)
          max[a]=Math.max(max[a],v)
        })
        primitives.push({material,attributes:{
          POSITION:accessor(positions,'VEC3',34962,min,max),
          NORMAL:accessor(Float32Array.from(n),'VEC3',34962),
          COLOR_0:color?accessor(Uint8Array.from(color),'VEC4',34962):undefined,
        },indices:accessor(Uint16Array.from(indices),'SCALAR',34963)})
        triangles+=indices.length/3
        draws++
      }
      node.mesh=json.meshes.push({name:name+'Mesh',primitives})-1
    }
    return id
  }
  roots.forEach((r,level)=>{
    triangles=0
    draws=0
    json.scenes.push({name:'LOD'+level,nodes:[visit(r,[0,0,0],level)]})
    stats.push({level,triangles,draws})
  })
  // One opt-in, seamless bench cycle per scene. The three rigs share the
  // same keyframe data and retain independent target nodes.
  const times=seq(129,i=>i/32)
  const input=accessor(Float32Array.from(times),'SCALAR',undefined,[0],[4])
  const motions={
    Motor:a=>-.16*(1-Math.cos(a)), Rudder:a=>.44*Math.sin(a),
    SteeringWheel:a=>2.6*Math.sin(a), Propeller:a=>a*4,
  }
  const samplers=Object.entries(motions).map(([key,rotation])=>{
    const axis=unit(json.nodes.find(n=>n.name===key).extras.axis)
    const values=times.flatMap(t=>{
      const h=.5*rotation(t*tau/4)
      return [...axis.map(v=>v*Math.sin(h)),Math.cos(h)]
    })
    return {input,output:accessor(Float32Array.from(values),'VEC4',undefined),interpolation:'LINEAR'}
  })
  roots.forEach((_,level)=>{
    const channels=Object.keys(motions).map((key,sampler)=>{
      const node=json.nodes.findIndex(n=>n.name===key+(level?'_L'+level:''))
      if(node<0) throw Error('Missing animation target '+key)
      return {sampler,target:{node,path:'rotation'}}
    })
    json.animations.push({name:'DriveTest'+level,samplers,channels})
  })
  json.buffers.push({byteLength:offset})
  const content=Buffer.from(JSON.stringify(json))
  const header=Buffer.alloc(20), binary=Buffer.alloc(8)
  const padded=Buffer.concat([content,Buffer.alloc((4-content.length%4)%4,32)])
  header.write('glTF')
  header.writeUInt32LE(2,4)
  header.writeUInt32LE(28+padded.length+offset,8)
  header.writeUInt32LE(padded.length,12)
  header.write('JSON',16)
  binary.writeUInt32LE(offset)
  binary.write('BIN\0',4)
  return {bytes:Buffer.concat([header,padded,binary,...chunks]),stats}
}
