import { Mesh, type Scene, type Texture, type Group, type Material, type BufferGeometry } from 'three/webgpu'
import type { BreakerFrame } from '../ocean/BreakingWave'
import type { Quality } from '../ocean/OceanClipmap'
import { makeOcean } from '../ocean/Ocean'
import { Spray } from '../ocean/Spray'
import { SprayView } from '../ocean/SprayView'
import { WakeTrail } from '../ocean/WakeTrail'
import { IslandView } from '../world/IslandView'
import { RenderBudget } from '../environment/RenderBudget'
import { Rain } from '../environment/Rain'
import type { Atmosphere } from '../environment/Atmosphere'

// Only this layer depends on profile. The boat, lights, simulation, cameras,
// course, audio and decoded atlas stay resident across quality switches.
export function surface(scene:Scene,frame:BreakerFrame,boat:Group,sky:Atmosphere,
                        depth:Texture,atlas:Texture,quality:Quality) {
  const budget=new RenderBudget(quality)
  const wake=new WakeTrail(quality)
  const spray=new Spray(quality)
  const ocean=makeOcean(scene,frame,quality,boat,wake,depth,sky)
  const land=new IslandView(scene,frame,quality,atlas.clone(),ocean.skyColor)
  const rain=new Rain(scene,quality)
  const particles=new SprayView(scene,spray,ocean.details,sky)
  function dispose() {
    land.dispose()
    rain.dispose()
    particles.dispose()
    ocean.dispose()
    wake.map.dispose()
  }
  return {quality,budget,wake,spray,ocean,land,rain,particles,dispose,level:quality==='safe'?1:0}
}

export function disposeMeshes(root:Scene|Group) {
  const geometries=new Set<BufferGeometry>(),materials=new Set<Material>()
  root.traverse(node=>{
    if(!(node instanceof Mesh)) return
    geometries.add(node.geometry)
    if(Array.isArray(node.material)) for(const m of node.material) materials.add(m)
    else materials.add(node.material)
  })
  for(const g of geometries) g.dispose()
  for(const m of materials) m.dispose()
  root.clear()
}
