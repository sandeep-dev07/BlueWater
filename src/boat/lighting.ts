import {
  DataTexture, DirectionalLight, EquirectangularReflectionMapping, HemisphereLight,
  SRGBColorSpace, type Scene,
} from 'three/webgpu'
import { midday, type Atmosphere } from '../environment/Atmosphere'

// A low-cost sky and sea reflection environment for chrome, glass and lacquer.
// The horizon band gives the curved cowling and rails a visible sky reflection.
export function daylight(scene: Scene) {
  const width = 256, height = 128
  const data = new Uint8Array(width*height*4)
  for (let i=0; i<width*height; i++) {
    const elevation = Math.sin(Math.PI*((Math.floor(i/width)+.5)/height-.5))
    const angle = (i%width+.5)*Math.PI*2/width
    const haze = Math.exp(-Math.abs(elevation)*5)
    const light = Math.max(0,Math.sin(angle*3 + elevation*4)) ** 8 * 35 * haze
    const rgb = elevation>0
      ? [108+134*haze,175+68*haze,222+30*haze]
      : [11+86*haze,63+96*haze,81+100*haze]
    data.set([...rgb.map(c=>Math.min(255,c+light)),255],i*4)
  }
  const probe = new DataTexture(data,width,height)
  probe.colorSpace = SRGBColorSpace
  probe.mapping = EquirectangularReflectionMapping
  probe.needsUpdate = true
  scene.environment = probe
  scene.environmentIntensity = .88
  const key = new DirectionalLight(0xffeed1,2.32)
  key.position.copy(midday).multiplyScalar(9)
  key.castShadow = true
  key.shadow.mapSize.set(1024,1024)
  Object.assign(key.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:1,far:19})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -.00023
  key.shadow.normalBias = .009
  const fill=new HemisphereLight(0xfff6e4,0x4b9fbf,.85)
  scene.add(key,fill)
  scene.add(key.target)
  return {key,update(sky:Atmosphere) {
    key.position.copy(key.target.position).addScaledVector(sky.sun,9)
    key.color.copy(sky.direct)
    key.intensity=sky.sunlight
    fill.color.copy(sky.ambient)
    fill.groundColor.setRGB(.065,.34,.52).multiply(sky.waterLight)
    fill.intensity=.85+sky.storm*.26
    scene.environmentIntensity=.88-sky.dusk*.39-sky.storm*.47
  }}
}
