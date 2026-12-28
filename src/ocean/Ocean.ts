import {
  BackSide, DoubleSide, Mesh, MeshBasicNodeMaterial, SphereGeometry,
  Vector3, type Node, type Object3D, type PerspectiveCamera, type Scene,
} from 'three/webgpu'
import {
  abs, cameraPosition, color, dot, exp, float, length, mix, normalize, sin,
  positionWorld, reflect, smoothstep, texture, uniform, varying, vec2, vec3,
} from 'three/tsl'
import { BreakingWave, type BreakerFrame } from './BreakingWave'
import { breakerNode, clipmapPoint, distanceToCamera } from './breakerNode'
import { OceanClipmap, type Quality } from './OceanClipmap'
import { ripples } from './textures'
import { Atmosphere } from '../environment/Atmosphere'
import { skyNodes } from '../environment/Sky'
import { wakeSpan, type WakeTrail } from './WakeTrail'
import { extent, region, samples, spacing } from '../world/WorldSeed'
import type { Texture } from 'three/webgpu'

export function makeOcean(scene: Scene, frame: BreakerFrame, quality: Quality,
  boat: boolean | Object3D = false, wake?: WakeTrail, shore?:Texture, atmosphere=new Atmosphere()) {
  const reduced = quality === 'safe'
  const clipmap = new OceanClipmap(quality)
  const time = uniform(0), gain = uniform(1), strength = uniform(0)
  const offset = uniform(clipmap.origin)
  const details = ripples()
  const air=skyNodes(atmosphere,details,time,reduced)
  const {light,sunColor,dusk,storm}=air
  const skyMaterial = new MeshBasicNodeMaterial({ side: BackSide, depthWrite: false })
  skyMaterial.fog=false
  skyMaterial.colorNode=air.sky
  const sky = new Mesh(new SphereGeometry(2600, 48, 24), skyMaterial)
  sky.renderOrder = 1

  const material = new MeshBasicNodeMaterial({ side: DoubleSide })
  material.fog=false
  const xz = clipmapPoint(offset)
  const swell = breakerNode(frame, xz, time, gain, strength, distanceToCamera(xz))
  material.positionNode = swell.position
  const major = normalize(varying(swell.normal))
  const mask = varying(swell.mask)
  const lip = mask.x.mul(mask.y)
  const wash = mask.x.mul(mask.z)
  const wall = smoothstep(.25, 6, mask.w)
  const range = length(cameraPosition.sub(positionWorld))
  const view = normalize(cameraPosition.sub(positionWorld))
  // Material coordinates stay well-defined even on the vertical part of the curl.
  const surface = varying(xz)
  const wind = vec2(.39, .92)
  const drift = surface.sub(wind.mul(time.add(air.gust.mul(.85)).mul(1.6)))
  const low = texture(details, drift.mul(vec2(.038, .065)))
  const cross = vec2(surface.x.mul(.86).add(surface.y.mul(.51)), surface.y.mul(.86).sub(surface.x.mul(.51)))
  const mid = texture(details, cross.mul(vec2(.12, .24)).sub(vec2(.05, .16).mul(time)).add(low.rg.mul(.022)))
  const fine = texture(details, surface.mul(vec2(.42, .71)).sub(wind.mul(time.mul(.24))).add(mid.rg.mul(.035)))
  let slopes: Node<'vec2'> = low.rg.sub(.5).mul(.4).add(mid.rg.sub(.5).mul(.32))
  const distant = smoothstep(22, 115, range)
  if (!reduced) {
    // Short wind waves ride across the long swells. Warp the phase to break
    // up regular bands and roll off detail before it aliases at distance.
    const capillary = sin(dot(surface, vec2(4.7, 13.8)).sub(time.mul(11.9)).add(low.b.mul(9)).add(mid.b.mul(3)))
    const rolling = sin(dot(surface, vec2(-1.8, 5.2)).sub(time.mul(7.4)).add(low.b.mul(5)))
    const small = capillary.mul(.052).add(rolling.mul(.064)).mul(smoothstep(16, 85, range).oneMinus())
    slopes = slopes.add(fine.rg.sub(.5).mul(.24).mul(distant.oneMinus())).add(wind.mul(small))
  }
  const chop = slopes.mul(gain.mul(.62).add(.45).add(storm.mul(.22))).mul(smoothstep(75, 300, range).oneMinus())
  const normal = normalize(major.add(vec3(chop.x, 0, chop.y)))
  const R = reflect(view.negate(), normal)
  const specAngle = dot(R, light).clamp()
  const reflected = air.reflection(R).mul(vec3(.83, .94, 1))
  const roughness = low.b.mul(.55).add(mid.b.mul(.35)).add(.1)
  const fresnel = dot(view, normal).clamp().oneMinus().pow(5).mul(.92).add(.025)
  // Broaden the glitter path in elevation at dusk while keeping its
  // azimuth locked to the same direction as the boat shadow.
  // Transfer unresolved ripple energy into a wider, dimmer specular lobe.
  const resolution=distant.mul(-.63).add(1)
  const width=roughness.mul(-810).add(1100).mul(dusk.mul(-.48).add(1)).mul(resolution)
  const streak=dot(R.xz,light.xz).add(R.y.mul(light.y))
    .add(R.y.sub(light.y).pow2().mul(.40)).clamp().pow(116)
  const sunGlint = specAngle.pow(width).mul(resolution).mul(dusk.mul(4).add(6.3))
    .add(specAngle.pow(55).mul(.44)).add(streak.mul(dusk).mul(1.68))
  const h = positionWorld.y
  const backlight = dot(view.negate(), light).clamp().pow(3)
  // Grazing rays traverse more water. The lip thins at the fold and
  // transmits a strongly tinted highlight against the sun.
  const facets = low.b.sub(.5).mul(.86).add(mid.b.sub(.5).mul(.55))
  const thickness = mix(mask.w.mul(-.39).add(4.84).max(.91), .69, lip).mul(facets.add(1))
  const path = thickness.div(abs(dot(normal, view)).mul(.67).add(.5))
  const depth = mix(h.negate().mul(.82).add(4.7).max(.18), path, wall)
  const transmission = exp(depth.negate().mul(.79))
  const facing = dot(major, light).mul(.5).add(.5)
  const ridges = low.b.mul(.7).add(mid.b.mul(.6)).add(chop.y.mul(2)).max(.04)
  // Self-shadow the inside of the folded sheet. The sun penetrates the
  // thinning shoulder before the light reaches the curling edge.
  const shade = wall.mul(lip.oneMinus()).mul(facing.oneMinus()).mul(.62).oneMinus()
  const scatter = transmission.mul(backlight.mul(.94).add(.54)).mul(ridges.add(.32))
  const body = mix(color(0x011124), color(0x005875), facing.mul(.76)).mul(shade)
    .add(vec3(.004, .61, .43).mul(scatter))
    .add(vec3(.002,.077,.042).mul(wall).mul(ridges).mul(shade))
    .add(vec3(.003, .027, .04).mul(ridges.mul(ridges)))
  const water = mix(body.mul(air.waterLight), reflected, fresnel.mul(dusk.mul(.25).add(.68)).mul(wall.mul(-.7).add(1)))
    .add(sunColor.mul(sunGlint).mul(fresnel.add(.18)).mul(wall.mul(-.8).add(1)))
    .add(vec3(.06,.26,.19).mul(lip).mul(backlight).mul(transmission))

  // Keep advection independent of the fade. Changing the direction of an
  // accumulated time offset would sweep foam backwards at oblique headings.
  const crestUV = surface.sub(vec2(frame.fx,frame.fz).mul(time.mul(frame.speed)))
  const foamNoise = texture(details, crestUV.mul(vec2(.08, .21)).add(low.rg.mul(.08)))
  const foamHeight = h.sub(mask.w.mul(.82)).add(foamNoise.b.sub(.5).mul(5)).add(mid.b.sub(.5).mul(3.3))
    .add(fine.b.sub(.5).mul(3.4)).add(chop.x.mul(3))
  const bubbles = reduced ? mid.a : fine.a
  const streaks = vec2(crestUV.x.sub(crestUV.y.mul(.49)), crestUV.y.add(crestUV.x.mul(.49)))
  const lace = texture(details, streaks.mul(vec2(.86, .26)).add(foamNoise.rg.mul(.065))).b
  const flecks = texture(details, streaks.mul(vec2(2.3, 1.2)).add(lace.mul(.085)))
  const aeration = reduced ? foamHeight : foamHeight.add(lace.sub(.5).mul(4.2)).add(flecks.b.sub(.5).mul(4))
  const froth = foamNoise.b.mul(.45).add(lace.mul(.35)).add(mid.b.mul(.2)).sub(.5)
  const churn = froth.mul(3.7).add(flecks.b.sub(.5).mul(1.67))
  const turbulent = smoothstep(.34, 1.34, wash.mul(.68).add(lip.mul(.89)).add(churn))
    .mul(wash.add(lip).mul(1.56).clamp())
  // Even a high swell has unbroken patches between aerated filaments.
  const patches = smoothstep(.12,.76,foamNoise.b.add(churn.mul(.41)))
  const foam = smoothstep(2.86, 5.62, aeration.add(storm.mul(.82))).pow(1.35).mul(smoothstep(1.2, 3.55, h.add(storm.mul(.63))))
    .mul(wall.mul(-.93).add(1)).mul(patches.mul(.74).add(.24)).max(turbulent).mul(bubbles.mul(.62).add(.52))
  const litFoam = mix(color(0x85c6ca), color(0xfffcf1), facing).mul(air.foamLight)
  const fogRange=range.mul(storm.mul(1.78).add(dusk.mul(.17)).add(1))
  const fog = exp(fogRange.mul(storm.mul(-.00079).sub(.00052))).oneMinus().max(smoothstep(510, 1370, fogRange))
  let shaded = mix(water, litFoam, foam.clamp())
  if(shore) {
    // Sample depth on the final water triangles, including displacement.
    // Clamp to each tile's deep-water border so atlas neighbours never bleed.
    let bed:Node<'float'>=float(-16)
    for(const a of region.islands) {
      const texel=positionWorld.xz.sub(vec2(a.x,a.z)).add(extent).div(spacing).clamp(0,samples-1)
      const coords=texel.add(vec2(a.id*samples+.5,.5)).div(vec2(samples*region.islands.length,samples))
      bed=bed.max(texture(shore,coords).level(float(0)).r.mul(32).sub(16))
    }
    const shallow=h.sub(bed)
    const shoal=smoothstep(0,10,shallow).oneMinus().mul(smoothstep(-14,-6,bed))
    const sunlit=mix(color(0x007d89),color(0x60d9bf),shoal)
    const lagoon=sunlit.mul(air.waterLight).mul(facing.mul(.5).add(.48)).mul(froth.mul(.44).add(1))
    shaded=mix(shaded,lagoon,shoal.mul(.8).mul(fresnel.mul(.63).oneMinus()))
    const edge=shallow.add(froth.mul(5.4)).add(bubbles.sub(.5).mul(1.54)).add(low.b.sub(.5).mul(2.1))
    const washBand=smoothstep(.13,1.9,edge).oneMinus().mul(shoal)
    const strand=smoothstep(.27,.74,lace.add(bubbles.mul(.25)))
    shaded=mix(shaded,litFoam,washBand.mul(strand.mul(.71).add(.31)).clamp())
  }
  if(wake) {
    // Sample on the final displaced triangles, including every LOD morph.
    // Break the foam into long-lived eddies and short-lived bubble clusters.
    const world=positionWorld.xz
    const eddy=texture(details,world.mul(.084).sub(wind.mul(time.mul(.025))))
    const strand=texture(details,world.mul(.34).add(eddy.rg.mul(.14)).add(wind.mul(time.mul(.047))))
    const spray=texture(details,world.mul(1.31).sub(strand.rg.mul(.22)).sub(wind.mul(time.mul(.12))))
    const warped=world.add(eddy.rg.sub(.5).mul(1.03)).add(strand.rg.sub(.5).mul(.86))
    const coords=warped.sub(uniform(wake.origin)).div(wakeSpan)
    const trail=texture(wake.map,coords).level(float(0))
    const edge=abs(coords.sub(.5))
    // One map texel can intersect three branches of the folded surface.
    // Keep the stern track on the wetted branch. A steep or inverted lip
    // carries its own advected foam, never a stretched copy of the wake.
    const visible=smoothstep(.405,.49,edge.x.max(edge.y)).oneMinus()
      .mul(smoothstep(.08,.52,lip).oneMinus())
      .mul(smoothstep(.07,.5,major.y))
    const thrust=trail.g.mul(visible), front=trail.r.mul(visible)
    const gas=thrust.mul(.84).max(front.mul(.77))
    const swirl=eddy.b.sub(.5).mul(1.23).add(strand.b.sub(.5).mul(1.52))
      .add(spray.b.sub(.5).mul(1.67)).add(spray.a.sub(.5).mul(.54))
    const lace=smoothstep(.31,.99,gas.add(swirl)).mul(smoothstep(.015,.43,gas))
    const washColor=mix(color(0x075367),color(0x68c9c3),gas.add(swirl.mul(.8)).clamp()).mul(air.waterLight)
    const bright=mix(color(0x5693a6),color(0xfffef8),facing.add(.14).clamp())
    const froth=bright.mul(spray.a.mul(.61).add(strand.b.mul(.37)).add(.53))
    shaded=mix(mix(shaded,washColor,gas.mul(.78)),froth.mul(air.foamLight),lace.mul(.95))
  }
  const origin=uniform(new Vector3()), axisX=uniform(new Vector3(1,0,0))
  const axisY=uniform(new Vector3(0,1,0)), axisZ=uniform(new Vector3(0,0,1))
  if (boat) {
    // Project the existing contact shading into the interpolated hull frame.
    const delta=positionWorld.sub(origin)
    const local=vec3(dot(delta,axisX),dot(delta,axisY),dot(delta,axisZ))
    if (typeof boat==='object') {
      // Taper the cutout with the S76 sheer. Extend the cockpit opening up
      // through the consoles. Separate spray passes can still cross the rim.
      // Intersect the viewing ray with the loaded deck. A tall wave can
      // cover the bow from the chase view even outside the vertical well.
      const rayUp=dot(view,axisY).max(.12)
      const deckHeight=smoothstep(-3.8,-1.4,local.z).mul(-.36).add(.65)
      const offset=local.y.sub(deckHeight).max(0).div(rayUp)
      const projected=local.xz.sub(vec2(dot(view,axisX),dot(view,axisZ)).mul(offset))
      const s=projected.y.add(4.46).div(7.1).clamp()
      const beam=s.oneMinus().pow(6.1).oneMinus().mul(1.24).sub(s.pow(5).mul(.125))
      const inside=abs(projected.x).sub(beam.sub(.075)).max(abs(projected.y.add(.91)).sub(3.45))
      // Preserve occlusion by a separate crest passing between boat and eye.
      material.maskNode=inside.max(offset.sub(3.5))
        .max(local.y.negate().sub(.18)).greaterThan(0)
    }
    const station = local.z.add(3.68).div(6.32).clamp()
    const width = station.oneMinus().pow(4.2).oneMinus().mul(1.18).sub(station.pow(5).mul(.14))
    const extent = vec2(abs(local.x).sub(width),abs(local.z.add(.5)).sub(3.14))
    const gap = length(extent.max(0)).add(extent.x.max(extent.y).min(0))
    const leg = length(local.xz.sub(vec2(0,3.06))).sub(.16)
    const edge = gap.min(leg)
    const shade = smoothstep(-.08,.52,edge.add(chop.x.mul(.22))).oneMinus()
    // Short-range reflection of the navy topsides and white cap rail.
    // Vary the apparent height with the reflected ray and wind ripples.
    const ripple = low.b.add(mid.b).sub(1).mul(.19).add(chop.x.mul(.65))
    const band = edge.mul(abs(R.y).add(.22)).add(ripple)
    const falloff = smoothstep(.06,.85,band).oneMinus().mul(smoothstep(.05,1.02,edge).oneMinus())
    const reflection = mix(color(0x021629), color(0x6694a2), smoothstep(.25,.61,band))
    const near = typeof boat==='object' ? smoothstep(.56,1.48,abs(local.y)).oneMinus() : float(1)
    const contact=typeof boat==='object'? .43:.32
    shaded = mix(shaded,reflection,falloff.mul(.52).mul(near)).mul(shade.mul(-contact).mul(near).add(1))
    if(!reduced && typeof boat==='object') {
      // Trace a single ray toward the key through an ellipsoidal proxy
      // of the topsides. Low sun stretches the shadow across the wake.
      const radii=vec3(1.12,.71,3.38)
      const p=local.sub(vec3(0,.35,-.64)).div(radii)
      const d=vec3(dot(light,axisX),dot(light,axisY),dot(light,axisZ)).div(radii)
      const along=dot(p,d).negate().div(dot(d,d)).max(0)
      const gap=length(p.add(d.mul(along)))
      const shadow=smoothstep(.67,along.mul(.033).add(1.19),gap).oneMinus()
        .mul(smoothstep(8,18,along).oneMinus()).mul(storm.oneMinus())
      shaded=shaded.mul(shadow.mul(-.46).add(1))
    }
  }
  material.colorNode = mix(shaded, air.horizon, fog).add(air.grain.mul(.002))
  const ocean = new Mesh(clipmap.rings, material)
  ocean.frustumCulled = false
  const breaker=new BreakingWave(clipmap.centre, material)
  scene.add(breaker, ocean, sky)
  function update(camera: PerspectiveCamera, seconds: number, amplitude=frame.field.gain, breaking=frame.field.breaking) {
    sky.position.copy(camera.position)
    time.value = seconds
    air.update(seconds)
    gain.value = amplitude
    strength.value = breaking
    if(typeof boat==='object') {
      origin.value.copy(boat.position)
      axisX.value.set(1,0,0).applyQuaternion(boat.quaternion)
      axisY.value.set(0,1,0).applyQuaternion(boat.quaternion)
      axisZ.value.set(0,0,1).applyQuaternion(boat.quaternion)
    }
    clipmap.follow(camera.position.x, camera.position.z)
  }
  function dispose() {
    scene.remove(breaker,ocean,sky)
    clipmap.rings.dispose()
    clipmap.centre.dispose()
    sky.geometry.dispose()
    skyMaterial.dispose()
    material.dispose()
    details.dispose()
  }
  return { clipmap, update, details, skyColor:air.sky, dispose }
}
