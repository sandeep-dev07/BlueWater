import { Vector3, type PerspectiveCamera, type Object3D } from 'three/webgpu'
import type { BreakerFrame } from '../ocean/BreakingWave'
import { saturate } from '../boat/BoatConfig'

export class Chase {
  private heading = new Vector3()
  private forward = new Vector3()
  private target = new Vector3()
  private height = 0
  private arm = 0
  private ready = false

  reset() { this.ready=false }

  follow(camera:PerspectiveCamera, hull:Object3D, frame:BreakerFrame, time:number, speed:number, dt:number) {
    const p=hull.position
    const {heading,forward,target}=this
    forward.set(0,0,-1).applyQuaternion(hull.quaternion)
    const pitch=forward.y
    forward.y=0
    if(forward.lengthSq()>.06) {
      forward.normalize()
      if(!this.ready) heading.copy(forward)
      else heading.lerp(forward,1-Math.exp(-8.5*dt)).normalize()
    }
    const run=saturate(speed/24)
    const distance=10.85+1.15*run
    this.height=this.ready?this.height+(p.y-this.height)*(1-Math.exp(-7.5*dt)):p.y
    // Trace the line of sight back over the moving waves. Raise the arm on
    // the approach to a wall and let it settle more slowly on the back.
    const wanted=3.35+run*.86
    let minimum=wanted
    for(let i=2;i<=6;i++) {
      const u=i/6
      const x=p.x-heading.x*distance*u, z=p.z-heading.z*distance*u
      const height=frame.support(x,p.y+9,z,time).height
      minimum=Math.max(minimum,(height+.78-this.height)/u)
    }
    const goal=Math.min(15,minimum)
    this.arm=this.ready?this.arm+(goal-this.arm)*(1-Math.exp(-(goal>this.arm?16:3.1)*dt)):goal
    camera.position.copy(p).addScaledVector(heading,-distance)
    const floor=frame.support(camera.position.x,p.y+9,camera.position.z,time).height
    camera.position.y=Math.max(floor+.85,this.height+this.arm,p.y+1.65)
    target.copy(p).addScaledVector(heading,.68)
    target.y=.24*this.height+.76*p.y+.92-.85*Math.max(0,pitch)
    camera.lookAt(target)
    this.ready=true
  }
}
