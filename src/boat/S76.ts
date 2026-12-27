import { AnimationMixer, Group, Vector3, type AnimationClip, type Mesh } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import asset from '../../assets/boat/S76.glb?url'
import { BoatConfig } from './BoatConfig'

export const waterline = -BoatConfig.restHeight
export const inspectionTime = 43
export function detailAt(distance: number, last = -1) {
  // Small hysteresis keeps a hovering camera from alternating models.
  if (distance < (last === 0 ? 18 : 16)) return 0
  return distance < (last === 1 ? 44 : 41) ? 1 : 2
}
export function partName(name: string, level: number) {
  return level === 0 ? name : name + '_L' + level
}

function prepare(scene: Group, clip: AnimationClip, level: number) {
  function joint(name:string) {
    const obj=scene.getObjectByName(partName(name,level))!
    const axis=new Vector3().fromArray(obj.userData.axis).normalize()
    return (radians:number)=>obj.quaternion.setFromAxisAngle(axis,radians)
  }
  const yaw=joint('Rudder'), trim=joint('Motor'), spin=joint('Propeller'), steer=joint('SteeringWheel')
  const mixer = new AnimationMixer(scene)
  mixer.clipAction(clip).play()
  let previous = -1
  let triangles = 0
  scene.traverse(obj => {
    if (!(obj as Mesh).isMesh) return
    const mesh = obj as Mesh
    // Tiny seams, instrument faces and brightwork need no shadow draw.
    mesh.castShadow = mesh.geometry.index!.count >= 510 && !Array.isArray(mesh.material) &&
      !mesh.material.transparent && !['Stitch','Seam','Display','Port','Piping','Ice'].includes(mesh.material.name)
    mesh.receiveShadow = true
    triangles += mesh.geometry.index!.count/3
  })
  return {
    scene, triangles,
    drive(rudder:number, boost:number, angle:number) {
      yaw(rudder*.42)
      trim(-boost*.085)
      spin(angle)
      steer(-rudder*2.6)
    },
    pose(seconds: number) {
      if (seconds!==previous) mixer.setTime(seconds)
      previous = seconds
    },
  }
}
export async function loadS76() {
  const { scenes, animations } = await new GLTFLoader().loadAsync(asset)
  if (scenes.length !== 3 || animations.length !== 3) throw Error('Expected three S76 scenes and rig clips')
  const root = new Group()
  const levels = scenes.map((scene,i)=>prepare(scene,animations[i]!,i))
  root.add(...scenes)
  let active = -1
  return {
    root,
    levels,
    show(level: number, seconds: number) {
      if (active !== level) {
        for (const [i,lod] of levels.entries()) lod.scene.visible = i === level
        active = level
      }
      levels[level]!.pose(seconds)
      return levels[level]!.triangles
    },
  }
}
