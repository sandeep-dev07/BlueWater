import { Color, Vector3 } from 'three/webgpu'
import { weatherSeconds } from '../ocean/WaveField'

export const skies=['daylight','sunset','storm'] as const
export type Sky=typeof skies[number]
export const skyNames={daylight:'Daylight',sunset:'Sunset',storm:'Storm'}
export const midday=new Vector3(.18,.36,-1).normalize()
const sundown=new Vector3(-.22,.064,-1).normalize()

// The day, sunset and overcast weights always sum to one. Take a snapshot
// before retargeting so even an interrupted storm cannot reset the lighting.
export class Atmosphere {
  preset:Sky='daylight'
  dusk=0
  storm=0
  drift=0
  reduceFlash=false
  private fromDusk=0
  private fromStorm=0
  private elapsed=weatherSeconds
  readonly sun=new Vector3()
  readonly direct=new Color()
  readonly horizon=new Color()
  readonly ambient=new Color()
  readonly waterLight=new Color()
  readonly foamLight=new Color()
  constructor(preset:Sky='daylight') { this.reset(preset) }

  reset(preset:Sky) {
    this.preset=preset
    this.dusk=Number(preset==='sunset')
    this.storm=Number(preset==='storm')
    this.drift=0
    this.elapsed=weatherSeconds
    this.illuminate()
  }

  transition(preset:Sky) {
    if(this.preset===preset) return
    this.fromDusk=this.dusk
    this.fromStorm=this.storm
    this.preset=preset
    this.elapsed=0
  }

  advance(dt:number) {
    if(this.elapsed<weatherSeconds) {
      this.elapsed=Math.min(weatherSeconds,this.elapsed+dt)
      const u=this.elapsed/weatherSeconds,w=u*u*(3-2*u)
      this.dusk=this.fromDusk*(1-w)+Number(this.preset==='sunset')*w
      this.storm=this.fromStorm*(1-w)+Number(this.preset==='storm')*w
      this.illuminate()
    }
    // Wind distance, never elapsed time multiplied by a changing velocity.
    this.drift+=dt*this.storm
  }

  // Linear radiance, in the same working space as the HDR ocean shader.
  private illuminate() {
    const d=this.dusk,s=this.storm
    this.sun.lerpVectors(midday,sundown,d).normalize()
    this.direct.setRGB(1-.32*s,.875-.48*d-.15*s,.68-.55*d+.18*s)
    this.horizon.setRGB(.43+.45*d-.19*s,.66-.35*d-.35*s,.88-.74*d-.51*s)
    this.ambient.setRGB(.93-.41*d-.33*s,.95-.50*d-.25*s,1-.31*d-.17*s)
    this.waterLight.setRGB(1-.32*d-.52*s,1-.56*d-.45*s,1-.45*d-.37*s)
    this.foamLight.setRGB(1-.11*d-.43*s,1-.38*d-.37*s,1-.51*d-.30*s)
  }

  get exposure() { return 1.04-.08*this.dusk-.12*this.storm }
  get sunlight() { return 2.32-1.03*this.dusk-2.08*this.storm }
  get wind() { return 1+1.65*this.storm }
  get visibility() { return 1210-170*this.dusk-770*this.storm }

  // One diffuse, directional in-cloud glow per 23 seconds, no strobe.
  glow(time:number) {
    if(this.reduceFlash || this.storm<.65) return 0
    const phase=Math.abs(time%23-14)
    const u=Math.max(0,1-phase/.84)
    return u*u*(3-2*u)*(this.storm-.65)*1.45
  }
}
