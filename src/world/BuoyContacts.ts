import RAPIER from '@dimforge/rapier3d-compat'
import { Object3D } from 'three/webgpu'
import { BoatConfig, stepSeconds } from '../boat/BoatConfig'
import type { Simulation } from '../boat/Simulation'
import { buoyPose, buoySections } from './Buoy'
import { region } from './WorldSeed'

function buoyHull() {
  const vertices:number[]=[]
  for(const [y,r,top,h] of buoySections) {
    for(let i=0;i<18;i++) {
      const a=i*Math.PI/9,x=Math.cos(a),z=Math.sin(a)
      vertices.push(x*r,y,z*r,x*top,y+h,z*top)
    }
  }
  const shape=RAPIER.ColliderDesc.convexHull(new Float32Array(vertices))
  if(!shape) throw Error('Could not build buoy collider')
  return shape.setFriction(.22).setRestitution(.22)
}

export class BuoyContacts {
  private readonly markers=region.islands.flatMap(a=>a.channel).map(point=>({
    point,body:null as RAPIER.RigidBody|null,latched:false,
  }))
  private readonly shape=buoyHull()
  private readonly pose=new Object3D()
  private impulse=0
  impact=0
  hits=0

  constructor(private readonly sim:Simulation) {}

  clear() {
    for(const m of this.markers) {
      if(m.body) this.sim.world.removeRigidBody(m.body)
      m.body=null
      m.latched=false
    }
    this.impact=this.hits=0
  }

  // The mooring fixes XZ. Rapier derives the heave and tilt velocity from
  // successive wave poses so it can resolve both bow and side contacts.
  prepare() {
    const {state,origin,world,frame}=this.sim
    const {pose}=this
    for(const m of this.markers) {
      const d2=(m.point.x-state.position.x)**2+(m.point.z-state.position.z)**2
      if(d2>48**2 && m.body) {
        world.removeRigidBody(m.body)
        m.body=null
        m.latched=false
      }
      if(!m.body) {
        if(d2>32**2) continue
        buoyPose(pose,m.point,origin,frame,state.seconds)
        const {x,y,z}=pose.position
        m.body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
          .setTranslation(x,y,z).setRotation(pose.quaternion))
        world.createCollider(this.shape,m.body)
      }
      buoyPose(pose,m.point,origin,frame,state.seconds+stepSeconds)
      m.body.setNextKinematicTranslation(pose.position)
      m.body.setNextKinematicRotation(pose.quaternion)
    }
  }

  private readonly sumImpulse=(contact:RAPIER.TempContactManifold)=>{
    for(let i=0;i<contact.numContacts();i++) this.impulse+=contact.contactImpulse(i)
  }

  resolve() {
    const {world,body,state}=this.sim
    this.impact=0
    for(const m of this.markers) {
      if(!m.body) continue
      if((m.point.x-state.position.x)**2+(m.point.z-state.position.z)**2>7**2) {
        m.latched=false
        continue
      }
      const hull=body.collider(0),buoy=m.body.collider(0)
      // A rebound or sliding along the cone is one strike. Rearm only
      // after the two physical shapes are at least 65 cm apart.
      if(m.latched) {
        m.latched=!!hull.contactCollider(buoy,.65)
        continue
      }
      this.impulse=0
      world.contactPair(hull,buoy,this.sumImpulse)
      // Impulse per kg is speed lost along the contact normal (m/s).
      const strength=this.impulse/BoatConfig.mass
      if(strength>.1) {
        m.latched=true
        this.impact=strength
        this.hits++
      }
    }
  }
}
