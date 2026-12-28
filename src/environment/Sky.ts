import type { Node, Texture } from 'three/webgpu'
import {
  abs, atan, cameraPosition, dot, exp, float, fract, mix, normalize, positionWorld,
  screenCoordinate, smoothstep, texture, uniform, vec2, vec3,
} from 'three/tsl'
import type { Atmosphere } from './Atmosphere'

// A continuous sky hemisphere. Reflections reuse its air column, sun and
// broad cloud mass, sampling a coarser mip in place of a second scene pass.
export function skyNodes(state:Atmosphere,noise:Texture,time:Node<'float'>,reduced:boolean) {
  const light=uniform(state.sun)
  const direct=uniform(state.direct).rgb,haze=uniform(state.horizon).rgb
  const waterLight=uniform(state.waterLight).rgb,foamLight=uniform(state.foamLight).rgb
  const dusk=uniform(0),storm=uniform(0),glow=uniform(0),gust=uniform(0)
  const day=dusk.add(storm).oneMinus()
  const clear=storm.oneMinus()
  const zenith=vec3(.011,.122,.37).mul(day).add(vec3(.046,.054,.155).mul(dusk))
    .add(vec3(.043,.07,.102).mul(storm))
  const drift=time.add(gust.mul(2.4))
  const sunColor=direct.mul(clear.mul(clear).mul(.98).add(.02))
  const grain=fract(dot(screenCoordinate.xy,vec2(.06711056,.00583715))).mul(52.982).fract().sub(.5)

  function horizon(mu:Node<'float'>) {
    return haze.add(sunColor.mul(mu.pow(9).mul(dusk.mul(.74).add(.24))))
  }
  function hemisphere(r:Node<'vec3'>,reflection:boolean) {
    const y=r.y.max(0),mu=dot(r,light).clamp()
    // Optical path increases at grazing angles. Aerosols and the solar
    // aureole get a much longer orange shoulder as the sun descends.
    const air=exp(y.mul(day.mul(-2.1).sub(6.9)))
    const sky=mix(zenith,horizon(mu),air)
      .add(vec3(.021,.123,.22).mul(day).mul(y.mul(-2.1).exp()).mul(air.oneMinus()))
      .add(vec3(.47,.114,.124).mul(dusk).mul(exp(y.sub(.17).pow2().mul(-36))).mul(air.oneMinus()))
    const halo=mu.pow(14).mul(.16).add(mu.pow(85).mul(.29)).add(mu.pow(760).mul(.62))
    const base=sky.add(sunColor.mul(halo).mul(smoothstep(0,.034,y)))
    // The cylindrical bank gives clouds vertical extent. Two projected
    // layers cross it at different speeds. All longitude wraps are integral.
    const uv=vec2(atan(r.x,r.z.negate()).mul(3/(2*Math.PI)),y.mul(.83))
      .sub(vec2(.0014,.00012).mul(drift))
    const plane=r.xz.div(y.add(.085)).mul(.098).sub(vec2(.00067,.00158).mul(drift))
    const mass=texture(noise,uv).level(float(reflection?2:0)).b
    const sheet=texture(noise,plane).level(float(reflection?2:0)).b
    const field=mass.add(sheet.sub(.5).mul(.31)).sub(y.mul(.54))
    const cloudShadow=vec3(.215,.307,.418).mul(day).add(vec3(.103,.075,.134).mul(dusk))
      .add(vec3(.033,.05,.074).mul(storm))
    const cloudTop=vec3(1.53,1.47,1.37).mul(day).add(vec3(1.64,.53,.206).mul(dusk))
      .add(vec3(.27,.324,.385).mul(storm))
    if(reflection) {
      const cover=smoothstep(.395,.57,field.add(storm.mul(.16)))
      return mix(base,mix(cloudShadow,cloudTop,sheet),cover.mul(.58).mul(smoothstep(.015,.12,y)))
    }
    const detail=texture(noise,uv.mul(4).add(sheet.mul(.12))).level(float(0)).b
    const curls=reduced?detail:texture(noise,uv.mul(12).add(detail.mul(.062))).level(float(0)).b
    const density=field.add(detail.sub(.5).mul(.32)).add(curls.sub(.5).mul(.14))
      .add(storm.mul(y.mul(.5).add(.106)))
    const edge=smoothstep(.435,.521,density)
    // Offset toward the light to estimate self-occlusion on the cloud,
    // with a bright transmitted rim where the density falls away.
    const bearing=r.x.mul(light.z).sub(r.z.mul(light.x))
    const over=texture(noise,uv.add(vec2(bearing.mul(.027),.031))).level(float(1)).b
    const silver=smoothstep(.455,.59,density).oneMinus()
    const lit=mass.sub(over).mul(1.78).add(detail.mul(.46)).add(y.mul(1.42))
      .add(silver.mul(.38)).add(mu.pow(5).mul(.23)).sub(.15).clamp()
    const vapor=mix(cloudShadow,cloudTop,lit)
      .add(sunColor.mul(silver).mul(mu.pow(12)).mul(.89))
    const veil=smoothstep(.47,.79,sheet.add(curls.sub(.5).mul(.22)))
    const upper=mix(base,cloudTop,veil.mul(.27).mul(smoothstep(.03,.27,y)))
    const clouds=mix(upper,vapor,edge.mul(smoothstep(.012,.095,y)).mul(.965))
    // Sheets of low scud beneath a storm hide the disc, even in a gap.
    const scud=texture(noise,plane.mul(1.72).add(sheet.mul(.11)).sub(drift.mul(.0011))).level(float(0)).b
    const ceiling=mix(cloudTop,cloudShadow,smoothstep(.27,.71,scud.mul(.57).add(sheet.mul(.43))))
    const overcast=mix(clouds,ceiling,storm.mul(.79).mul(smoothstep(.018,.2,y)))
    const pulse=dot(r,vec3(-.696,.166,-.698)).clamp().pow(29).mul(glow).mul(veil.add(.28))
    const disc=smoothstep(.99987,.999947,mu).mul(9).mul(edge.mul(dusk.mul(.61).sub(.993)).add(1))
    return overcast.add(sunColor.mul(disc).mul(clear)).add(vec3(.64,.77,1).mul(pulse))
      .add(grain.mul(.0043))
  }
  const ray=normalize(positionWorld.sub(cameraPosition))
  return {
    sky:hemisphere(ray,false),light,sunColor,waterLight,foamLight,dusk,storm,gust,grain,
    reflection:(r:Node<'vec3'>)=>hemisphere(vec3(r.x,abs(r.y),r.z),true),
    horizon:horizon(dot(ray,light).clamp()),
    update(t:number) {
      dusk.value=state.dusk
      storm.value=state.storm
      glow.value=state.glow(t)
      gust.value=state.drift
    },
  }
}
