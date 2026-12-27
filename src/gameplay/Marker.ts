import { Mesh, MeshBasicMaterial, TorusGeometry, type Scene } from 'three/webgpu'
import type { BreakerFrame } from '../ocean/BreakingWave'
import {gateRadius, type Voyage} from './Voyage'

export class Marker {
  private readonly arch=new Mesh(new TorusGeometry(gateRadius,.16,8,72,Math.PI),
    new MeshBasicMaterial({color:0xffb444}))
  constructor(scene:Scene,private readonly frame:BreakerFrame) {
    this.arch.visible=false
    this.arch.rotation.y=Math.atan2(frame.fx,frame.fz)
    scene.add(this.arch)
  }
  update(trip:Voyage,time:number) {
    this.arch.visible=trip.challenge && !trip.finished
    if(this.arch.visible) {
      const {x,z}=trip.rings[trip.score]!
      this.arch.position.set(x,this.frame.support(x,100,z,time).height-.3,z)
    }
  }
}
