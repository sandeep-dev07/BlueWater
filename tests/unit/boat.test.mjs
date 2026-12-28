import {readFileSync} from 'node:fs'
import {expect,it} from 'vitest'
import {AnimationMixer,Box3,Vector3} from 'three/webgpu'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {detailAt,inspectionTime,partName,waterline} from '../../src/boat/S76'
import {WaveField} from '../../src/ocean/WaveField'
import {batchHull} from '../../src/boat/Batch'

const bytes=readFileSync('assets/boat/S76.glb')
const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
const names=['S76','Hull','Deck','BowRail','SunDeck','Windshield','WindscreenFrame','Seats','Console',
  'AftLounge','SteeringWheel','TrimTabs','TabPort','TabStarboard','SwimPlatforms','Motor','Rudder',
  'Cowling','LowerUnit','Propeller','BowSprayPort','BowSprayStarboard','SternWakePort','SternWakeStarboard','HelmCamera']
const pos=o=>o.getWorldPosition(new Vector3())
const bounds=o=>new Box3().setFromObject(o,true)
it('batches fixed S76 parts without changing bounds, material coverage, sockets or joints',()=>{
  for(const level of [0,1]) {
    const scene=gltf.scenes[level].clone()
    const node=name=>scene.getObjectByName(partName(name,level))
    const joints=['Motor','Rudder','Propeller','SteeringWheel','BowSprayPort','SternWakeStarboard','HelmCamera']
      .map(id=>[id,node(id),pos(node(id)),bounds(node(id))])
    const tally=()=>{
      let draws=0
      const counts={}
      scene.traverse(mesh=>{
        if(!mesh.isMesh) return
        const key=mesh.material.uuid+'/'+mesh.castShadow
        counts[key]=(counts[key]??0)+mesh.geometry.index.count
        draws++
      })
      return {draws,counts,box:bounds(scene)}
    }
    const initial=tally()
    batchHull(scene)
    const result=tally()
    expect(result.draws).toBeLessThan(initial.draws)
    expect(result.counts).toEqual(initial.counts)
    expect(result.box).toEqual(initial.box)
    for(const [name,original,location,box] of joints) {
      expect(node(name)).toBe(original)
      expect(pos(original)).toEqual(location)
      expect(bounds(original)).toEqual(box)
    }
  }
})
it('packs three self-contained scenes, standard material factors and deterministic detail switches',()=>{
  expect(gltf.scenes).toHaveLength(3)
  expect(gltf.animations).toHaveLength(3)
  const {images,textures,materials,buffers}=gltf.parser.json
  expect(images).toBeUndefined()
  expect(textures).toBeUndefined()
  expect(buffers[0].uri).toBeUndefined()
  const map=Object.fromEntries(materials.map(m=>[m.name,m.pbrMetallicRoughness]))
  expect(map.Chrome.metallicFactor).toBeGreaterThan(.85)
  expect(map.Rubber.roughnessFactor).toBeGreaterThan(map.Ivory.roughnessFactor)
  expect(map.Smoked.baseColorFactor[3]).toBeLessThan(1)
  expect([5,25,66].map(d=>detailAt(d))).toEqual([0,1,2])
  expect(detailAt(17,0)).toBe(0)
  expect(detailAt(17,1)).toBe(1)
})
for (let level=0;level<3;level++) {
  const scene=gltf.scenes[level]
  const node=name=>scene.getObjectByName(partName(name,level))
  it('LOD '+level+' fits the design envelope with an aft drive, V bottom and correctly sided sockets',()=>{
    for(const name of names) expect(node(name),name).toBeDefined()
    const root=node('S76')
    const size=bounds(root).getSize(new Vector3())
    expect(size.z).toBeGreaterThan(7.7)
    expect(size.z).toBeLessThan(8)
    expect(size.x).toBeCloseTo(2.47,2)
    expect(size.y).toBeGreaterThan(1.96)
    expect(pos(root).toArray()).toEqual([0,0,0])
    expect(root.userData.waterline).toBe(waterline)
    expect(root.userData.forward).toEqual([0,0,-1])
    expect(bounds(node('Hull')).min.z).toBeCloseTo(-4.46,4)
    expect(bounds(node('Hull')).max.z).toBeCloseTo(2.64,4)
    expect(pos(node('HelmCamera')).x).toBeGreaterThan(0)
    expect(pos(node('HelmCamera')).z).toBeGreaterThan(pos(node('SteeringWheel')).z)
    for(const [side,sign] of [['Starboard',1],['Port',-1]]) {
      const spray=pos(node('BowSpray'+side)), wake=pos(node('SternWake'+side))
      expect(spray.x*sign).toBeGreaterThan(.8)
      expect(spray.z).toBeLessThan(-2)
      expect(wake.x*sign).toBeGreaterThan(.8)
      expect(wake.y).toBeCloseTo(waterline,5)
      expect(wake.z).toBeCloseTo(2.64,5)
    }
    const aft=[]
    node('Hull').traverse(o=>{
      if(!o.isMesh) return
      const p=o.geometry.attributes.position
      for(let i=0;i<p.count;i++) if(p.getZ(i)>2.63) aft.push([Math.abs(p.getX(i)),p.getY(i)])
    })
    const keel=Math.min(...aft.filter(([x])=>x<.01).map(([,y])=>y))
    const chine=Math.min(...aft.filter(([x])=>x>1).map(([,y])=>y))
    expect(keel).toBeCloseTo(-.795,3)
    expect(chine-keel).toBeGreaterThan(.38)
    expect(chine).toBeLessThan(waterline)
    expect(bounds(node('Propeller')).max.y).toBeLessThan(waterline)
  })
  it('LOD '+level+' has finite indexed geometry, unit normals and a bounded triangle count',()=>{
    let triangles=0,ok=true
    scene.traverse(o=>{
      if(!o.isMesh) return
      const {index,attributes:{position:p,normal:n}}=o.geometry
      ok &&= index.count%3===0 && p.count===n.count && index.array.every(i=>i<p.count)
      ok &&= p.array.every(Number.isFinite) && n.array.every(Number.isFinite)
      for(let i=0;i<n.count;i++) ok &&= Math.abs(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))-1)<1e-5
      triangles+=index.count/3
    })
    expect(ok).toBe(true)
    expect(triangles).toBeGreaterThan([20000,5000,1000][level])
    expect(triangles).toBeLessThan([45000,20000,5000][level])
  })
  it('LOD '+level+' exercises all drive joints and restores the authored rest pose',()=>{
    const joints=['Motor','Rudder','SteeringWheel','Propeller'].map(node)
    expect(joints[1].parent).toBe(joints[0])
    expect(joints[3].parent).toBe(joints[1])
    const base=pos(joints[0]).clone(), helm=pos(node('HelmCamera')).clone()
    const mixer=new AnimationMixer(scene)
    mixer.clipAction(gltf.animations[level]).play()
    mixer.setTime(.75)
    for(const j of joints) expect(Math.abs(j.quaternion.w)).toBeLessThan(.9999)
    expect(pos(joints[0])).toEqual(base)
    expect(pos(node('HelmCamera'))).toEqual(helm)
    mixer.setTime(4)
    for(const j of joints) expect(j.quaternion.w).toBeCloseTo(1,6)
    mixer.stopAllAction()
  })
}
it('keeps the frozen Calm surface near the designed waterline and below the cockpit floor',()=>{
  const field=new WaveField('calm')
  const origin=field.sample(0,0,inspectionTime).height-waterline
  let deviation=0
  for(let z=-3.65;z<3.3;z+=.2) for(let x=-1.18;x<1.18;x+=.1) {
    const height=field.sample(x,z,inspectionTime).height-origin
    deviation=Math.max(deviation,Math.abs(height-waterline))
    expect(height).toBeLessThan(-.15)
  }
  expect(deviation).toBeLessThan(.04)
})
