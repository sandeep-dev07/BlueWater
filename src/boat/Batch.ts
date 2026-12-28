import { Matrix4, Mesh, type Group, type Material, type Object3D } from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Only the playable S76 uses this draw list. Keep the glass sorted, preserve
// shadow membership and never move a primitive out of a joint or local frame.
export function batchHull(scene:Group) {
  const identity=new Matrix4()
  const groups=new Map<Material,Mesh[]>()
  const shadows=new Map<Material,Mesh[]>()
  function visit(node:Object3D) {
    node.updateMatrix()
    if(node.userData.axis || !node.matrix.equals(identity)) return
    if(node instanceof Mesh && !node.children.length && !Array.isArray(node.material) &&
        !node.material.transparent) {
      const bins=node.castShadow?shadows:groups
      const parts=bins.get(node.material)??[]
      parts.push(node)
      bins.set(node.material,parts)
    }
    for(const child of node.children) visit(child)
  }
  visit(scene)
  for(const bins of [groups,shadows]) for(const [material,parts] of bins) {
    if(parts.length<2) continue
    const geometry=mergeGeometries(parts.map(p=>p.geometry))
    if(!geometry) continue
    const combined=new Mesh(geometry,material)
    combined.name='Fixed S76 / '+material.name
    combined.receiveShadow=parts[0]!.receiveShadow
    combined.castShadow=bins===shadows
    for(const p of parts) {
      p.removeFromParent()
      p.geometry.dispose()
    }
    scene.add(combined)
  }
}
