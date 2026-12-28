import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three/webgpu'
import { BreakerFrame } from '../ocean/BreakingWave'
import { weatherSeconds } from '../ocean/WaveField'
import { BoatConfig as c, contacts, drag, limit, pressure, saturate, stepSeconds as dt, type Controls } from './BoatConfig'
import { BoatState } from './BoatState'

let init:Promise<void>|undefined
export function initPhysics() { return init ??= RAPIER.init() }
const Y = new Vector3(0,1,0)
const zero = {x:0,y:0,z:0}

function hullCollider() {
  // Watertight convex proxy through four transverse V sections.
  const points=[]
  for (const [z,width,keel,chine,deck] of [
    [-4.32,.08,.24,.37,.72],[-2.64,.99,-.69,-.17,.56],
    [-.34,1.22,-.83,-.33,.49],[2.63,1.11,-.79,-.34,.48],
  ] as const) {
    points.push(0,keel,z)
    for(const side of [-1,1]) points.push(side*width*.94,chine,z,side*width,deck,z)
  }
  const desc=RAPIER.ColliderDesc.convexHull(new Float32Array(points))
  if(!desc) throw Error('Could not build S76 collision hull')
  return desc.setDensity(0).setFriction(.39).setRestitution(.08)
}

export class Simulation {
  // Expose the existing force probes to effects without resampling water or
  // feeding visual parameters back into the integrator.
  readonly touches=contacts.map(()=>({x:0,y:0,z:0,depth:0,closing:0,speed:0,slip:0,rise:0}))
  readonly world=new RAPIER.World({x:0,y:-c.gravity,z:0})
  readonly body:RAPIER.RigidBody
  readonly previous=new BoatState()
  readonly state=new BoatState()
  // Absolute coordinates stay in doubles for waves, logs and navigation.
  // Rapier travels in a local frame once beyond the charted islands.
  readonly origin={x:0,z:0}
  private readonly right=new Vector3()
  private readonly up=new Vector3()
  private readonly forward=new Vector3()
  private readonly lever=new Vector3()
  private readonly point=new Vector3()
  private readonly velocity=new Vector3()
  private readonly force=new Vector3()
  private readonly torque=new Vector3()
  private readonly angular=new Vector3()
  private readonly push=new Vector3()
  private neutral=0

  constructor(readonly frame:BreakerFrame) {
    this.world.timestep=dt
    this.body=this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setCanSleep(false).setCcdEnabled(true)
      .setAdditionalMassProperties(c.mass,zero,c.inertia,{...zero,w:1}))
    this.world.createCollider(hullCollider(),this.body)
    this.reset()
  }

  reset() {
    this.origin.x=this.origin.z=0
    const {field}=this.frame
    field.advanceSea(weatherSeconds)
    // Start on the shoulder with open water to build speed. Heading and
    // position are wholly player/physics-controlled after placement.
    const offset=this.frame.world(-28,this.frame.travel(0)+119)
    const q=new Quaternion().setFromAxisAngle(Y,Math.atan2(this.frame.fx,this.frame.fz))
    const p=new Vector3(offset.x,0,offset.z)
    for(const probe of contacts) {
      this.lever.set(probe.x,0,probe.z).applyQuaternion(q).add(p)
      p.y+=probe.share*field.sample(this.lever.x,this.lever.z,0).height
    }
    p.y+=c.restHeight
    this.body.setTranslation(p,true)
    this.body.setRotation(q,true)
    this.body.setLinvel(zero,true)
    this.body.setAngvel(zero,true)
    this.body.resetForces(true)
    this.body.resetTorques(true)
    this.neutral=0
    for(const hit of this.touches) hit.depth=0
    this.state.copy(new BoatState())
    this.read()
    this.previous.copy(this.state)
  }
  dispose() { this.world.free() }

  private read() {
    const s=this.state
    s.position.copy(this.body.translation())
    s.position.x+=this.origin.x
    s.position.z+=this.origin.z
    const q=this.body.rotation()
    s.rotation.set(q.x,q.y,q.z,q.w).normalize()
    s.velocity.copy(this.body.linvel())
    s.omega.copy(this.body.angvel())
    this.forward.set(0,0,-1).applyQuaternion(s.rotation)
    this.right.set(1,0,0).applyQuaternion(s.rotation)
    this.up.set(0,1,0).applyQuaternion(s.rotation)
    // Resolve the gear and steering direction over the horizontal track.
    // Descent on a pitched hull must never count as backing up.
    s.speed=(this.forward.x*s.velocity.x+this.forward.z*s.velocity.z)/
      Math.max(.25,Math.hypot(this.forward.x,this.forward.z))
    s.gain=this.frame.field.gain
    s.breaking=this.frame.field.breaking
  }

  private command(input:Controls) {
    const s=this.state
    const enabled=!s.capsized && s.health>0
    const brake=input.brake && !input.gas && !input.brace && enabled
    if(!brake) {
      this.neutral=0
      s.reverse=false
    } else if (!s.reverse) {
      this.neutral=s.speed<.55?this.neutral+dt:0
      s.reverse=this.neutral>=.22
    }
    s.braking=input.brace || (input.brake&&!s.reverse)
    const target=!enabled||s.braking?0:s.reverse?-1:input.gas?1:0
    const boosting=target>0&&input.boost
    s.throttle+=limit(target-s.throttle,dt*(s.braking?8:2.6))
    s.trim+=limit((boosting?1:0)-s.trim,dt*2)
    const turn=enabled?limit(input.steer,1):0
    s.rudder+=limit(turn-s.rudder,dt*3.5)
    s.propeller+=dt*s.throttle*(62+12*s.trim)
  }

  // Accumulate each force in world coordinates about the same COM as Rapier.
  private apply(push:Vector3,offset:Vector3) {
    this.force.add(push)
    this.torque.add(this.angular.crossVectors(offset,push))
  }

  step(input:Controls) {
    const s=this.state
    this.read()
    this.previous.copy(s)
    this.command(input)
    this.force.set(0,0,0)
    this.torque.set(0,0,0)
    let wet=0, closing=0, lip=0, wash=0
    const {forward,right,up,lever,point,velocity,push}=this
    for (let index=0;index<contacts.length;index++) {
      const probe=contacts[index]!
      const {x,y,z,area,share}=probe
      lever.set(x,y,z).applyQuaternion(s.rotation)
      point.copy(s.position).add(lever)
      const water=this.frame.support(point.x,point.y,point.z,s.seconds)
      const hazard=this.frame.hazards(point.x,point.y,point.z,s.seconds)
      lip=Math.max(lip,hazard.lip)
      wash=Math.max(wash,hazard.whitewater)
      const depth=water.height-point.y
      const hit=this.touches[index]!
      hit.depth=depth
      if(depth<=0) continue
      const fraction=share*saturate(depth/.105)
      wet+=fraction
      velocity.crossVectors(s.omega,lever).add(s.velocity)
      // velocity.y of the analytic field is the Eulerian time derivative.
      // Add travel over the slope exactly once when differentiating depth.
      const n=water.normal
      const vn=velocity.x*n.x+(velocity.y-water.velocity.y)*n.y+velocity.z*n.z
      closing=Math.max(closing,-vn)
      velocity.x-=water.velocity.x
      // Separate horizontal orbital drag from normal impact. Projecting
      // an impact onto a heeled hull's side would feed energy into yaw.
      velocity.y=0
      velocity.z-=water.velocity.z
      const axial=velocity.dot(forward), lateral=velocity.dot(right)
      hit.x=point.x
      hit.y=water.height
      hit.z=point.z
      hit.closing=Math.max(0,-vn)
      hit.speed=axial
      hit.slip=lateral
      hit.rise=water.velocity.y
      const lift=pressure(depth,area,share,vn,axial,s.trim,z,input.brace)
      const dragF=drag(axial,false,s.braking || (input.gas && axial<0))*fraction*c.mass
      const dragS=drag(lateral,true,false)*fraction*c.mass
      push.copy(forward).multiplyScalar(dragF)
      push.y=0
      this.apply(push,lever)
      // Horizontal side pressure acts higher on the immersed topsides.
      push.copy(right).multiplyScalar(dragS)
      push.y=0
      const height=lever.y
      lever.y=height*.22
      this.apply(push,lever)
      lever.y=height
      // Let the steepest impacts shed speed along the wave normal instead
      // of converting the whole approach speed into vertical launch speed.
      const slopeLoad=.48+.42*saturate((1-n.y)*5)
      push.set(lift*limit(n.x,.7)*slopeLoad,lift,lift*limit(n.z,.7)*slopeLoad)
      this.apply(push,lever)
    }
    s.wet=wet
    s.lip=lip
    s.wash=wash
    const grip=saturate(2.4*wet)
    const speed=Math.abs(s.speed)
    // Outboard tachometer. Propeller slip under load and ventilation on
    // launch change the crank speed without changing the tuned hull forces.
    const throttle=Math.abs(s.throttle)
    const propWet=saturate(5*(Math.max(this.touches[8]!.depth,this.touches[9]!.depth)))
    s.engineLoad=propWet*throttle*saturate(.96-.014*speed+.24*Math.abs(s.rudder))
    const revs=s.throttle<0?2110:3900+910*saturate(speed/21)+520*s.trim
    const target=s.capsized||s.health<=0?0:760+throttle*(revs+670*(1-propWet)-180*s.engineLoad)
    s.engineRPM+=(Math.min(6420,target)-s.engineRPM)*dt*(target>s.engineRPM?6:4)
    const engine=s.throttle>0 ? c.thrust*(1+s.trim*(c.boost-1)):c.reverse*saturate((8+s.speed)/2)
    const drive=engine*s.throttle*grip*(1-.52*wash)
    const targetYaw=-s.rudder*limit(s.speed*.11,.78)
    const steerForce=grip*c.mass*limit(5.2*targetYaw-3.8*s.omega.dot(up)-.13*s.rudder*drive/c.mass,5.2)
    push.copy(forward).multiplyScalar(drive).addScaledVector(right,steerForce)
    lever.set(0,-.38,2.74).applyQuaternion(s.rotation)
    this.apply(push,lever)
    // The moving lip and aerated wash impart bounded momentum independently
    // of the support surface, including a strike while the hull is airborne.
    const surge=c.mass*(lip*12+wash*4)*(input.brace ? .6 : 1)
    this.force.x+=this.frame.fx*surge
    this.force.z+=this.frame.fz*surge
    this.force.y-=lip*c.mass*4
    this.force.addScaledVector(s.velocity,-c.mass*(.68*wash+.32*lip+.003*speed))

    const roll=Math.atan2(right.y,up.y)
    if (!s.capsized && up.y<-.12) { s.capsized=true; s.health=Math.max(0,s.health-8) }
    if (s.capsized && up.y>.82) s.capsized=false
    // Local angular rates in radians/s. Righting assistance is continuous
    // through inversion. No rotation or height is forced on landing.
    const rollRate=-s.omega.dot(forward)
    const bank=-s.rudder*limit(s.speed/16,1)*.21
    const restore=s.capsized?30:3+grip*(input.brace?33:22)
    const rollAccel=limit((bank-roll)*restore,31)-rollRate*(s.capsized?7:2.8+grip*4.2)
    this.torque.addScaledVector(forward,-c.inertia.z*rollAccel)
    const pitchAssist=limit((.04-forward.y)*(1-grip)*4.5,2.3)
    this.torque.addScaledVector(right,c.inertia.x*(pitchAssist-(2.85+grip)*s.omega.dot(right)))
    this.torque.addScaledVector(up,-c.inertia.y*(.45+grip*.86)*s.omega.dot(up))
    this.body.resetForces(false)
    this.body.resetTorques(false)
    this.body.addForce(this.force,true)
    this.body.addTorque(this.torque,true)
    s.impact=0
    if (wet===0) {
      s.flight+=dt
      if (!s.airborne && s.flight>=.05) { s.airborne=true; s.launches++ }
    } else {
      if (s.airborne) {
        s.landings++
        s.impact=closing
        const impulse=c.mass*Math.min(c.maxSlam,closing*.35)
        this.body.applyImpulse({x:0,y:impulse,z:0},true)
        s.health=Math.max(0,s.health-Math.max(0,closing-17)*(input.brace ? .32 : .8))
      }
      s.flight=0
      s.airborne=false
    }
    this.world.step()
    this.frame.field.advanceSea(dt)
    s.tick++
    this.read()
    const {x,z}=s.position
    const offshore=Math.max(Math.abs(x),Math.abs(z))>3072
    const ox=offshore?2048*Math.round(x/2048):0
    const oz=offshore?2048*Math.round(z/2048):0
    if(Math.abs(x-this.origin.x)>4096 || Math.abs(z-this.origin.z)>4096 ||
        (!offshore && (this.origin.x || this.origin.z))) {
      this.origin.x=ox
      this.origin.z=oz
      this.body.setTranslation({x:x-ox,y:s.position.y,z:z-oz},true)
    }
  }
}
