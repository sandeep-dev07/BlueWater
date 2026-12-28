import { Quaternion,Vector3 } from 'three/webgpu'
import { stepSeconds } from './BoatConfig'

export class BoatState {
  readonly position = new Vector3()
  readonly rotation = new Quaternion()
  readonly velocity = new Vector3()
  readonly omega = new Vector3()
  tick=0
  speed=0
  wet=0
  throttle=0
  rudder=0
  trim=0
  propeller=0
  engineRPM=760
  engineLoad=0
  braking=false
  reverse=false
  airborne=false
  flight=0
  launches=0
  landings=0
  impact=0
  lip=0
  wash=0
  capsized=false
  health=100
  gain=1
  breaking=0
  get seconds() { return this.tick*stepSeconds }

  copy(other:BoatState) {
    this.position.copy(other.position)
    this.rotation.copy(other.rotation)
    this.velocity.copy(other.velocity)
    this.omega.copy(other.omega)
    this.tick=other.tick
    this.speed=other.speed
    this.wet=other.wet
    this.throttle=other.throttle
    this.rudder=other.rudder
    this.trim=other.trim
    this.propeller=other.propeller
    this.engineRPM=other.engineRPM
    this.engineLoad=other.engineLoad
    this.braking=other.braking
    this.reverse=other.reverse
    this.airborne=other.airborne
    this.flight=other.flight
    this.launches=other.launches
    this.landings=other.landings
    this.impact=other.impact
    this.lip=other.lip
    this.wash=other.wash
    this.capsized=other.capsized
    this.health=other.health
    this.gain=other.gain
    this.breaking=other.breaking
  }
}
