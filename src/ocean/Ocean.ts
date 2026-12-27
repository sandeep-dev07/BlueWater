import {
  BackSide, DoubleSide, Mesh, MeshBasicNodeMaterial, SphereGeometry,
  Vector3, type Node, type Object3D, type PerspectiveCamera, type Scene,
} from 'three/webgpu'
import {
  abs, atan, cameraPosition, color, dot, exp, float, length, mix, normalize, sin,
  positionWorld, reflect, smoothstep, sqrt, texture, uniform, varying, vec2, vec3,
} from 'three/tsl'
import { BreakingWave, type BreakerFrame } from './BreakingWave'
import { breakerNode, clipmapPoint, distanceToCamera } from './breakerNode'
import { OceanClipmap, type Quality } from './OceanClipmap'
import { environment, ripples, sun } from './textures'
import { wakeSpan, type WakeTrail } from './WakeTrail'
import { extent, region, samples, spacing } from '../world/WorldSeed'
import type { Texture } from 'three/webgpu'

export function makeOcean(scene: Scene, frame: BreakerFrame, quality: Quality,
  boat: boolean | Object3D = false, wake?: WakeTrail, shore?:Texture) {
  const reduced = quality === 'safe'
  const clipmap = new OceanClipmap(quality)
  const time = uniform(0), gain = uniform(1), strength = uniform(0)
  const offset = uniform(clipmap.origin)
  const light = vec3(sun.x, sun.y, sun.z)
  const probe = environment()
  const details = ripples()
  function skyAt(ray: Node<'vec3'>) {
    const uv = vec2(atan(ray.x, ray.z.negate()).div(2 * Math.PI).add(.5), sqrt(ray.y.max(0)))
    return texture(probe, uv).level(float(0)).rgb
  }

  const skyMaterial = new MeshBasicNodeMaterial({ side: BackSide, depthWrite: false })
  skyMaterial.fog=false
  const ray = normalize(positionWorld.sub(cameraPosition))
  const sunCos = dot(ray, light).max(0)
  const sunColor = vec3(1, .824, .55)
  const halo = sunCos.pow(36).mul(.2).add(sunCos.pow(260).mul(.16)).add(sunCos.pow(2400).mul(.22))
  // Detail the sky probe at display resolution with a low bank of cumulus.
  const cloudUV = vec2(atan(ray.x, ray.z.negate()).mul(2 / Math.PI), ray.y.mul(1.16))
  const billow = texture(details, cloudUV).level(float(0)).b
  const wisps = texture(details, cloudUV.mul(4).add(billow.mul(.14))).level(float(0)).b
  const wispsFine = texture(details, cloudUV.mul(14)).level(float(0)).b
  const density = billow.add(wisps.sub(.5).mul(.36)).add(wispsFine.sub(.5).mul(.13))
    .sub(ray.y.mul(1.24)).sub(smoothstep(.015, .065, ray.y).oneMinus().mul(.35))
  const cover = smoothstep(.275, .406, density).mul(smoothstep(.025, .115, ray.y).mul(.55).add(.45))
  const rim = smoothstep(.29, .47, density).oneMinus().mul(.45)
  const cloudLight = ray.y.mul(2.9).add(wisps.mul(.36)).add(rim).add(sunCos.pow(6).mul(.25))
  const cloud = mix(color(0x738ca7), color(0xfff8e8), cloudLight.clamp())
  const skyBase = reduced ? skyAt(ray) : mix(skyAt(ray), cloud, cover.mul(.93))
  skyMaterial.colorNode = skyBase.add(sunColor.mul(halo.add(smoothstep(.99989, .99996, sunCos).mul(4))))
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
  const drift = surface.sub(wind.mul(time.mul(1.6)))
  const low = texture(details, drift.mul(vec2(.038, .065)))
  const cross = vec2(surface.x.mul(.86).add(surface.y.mul(.51)), surface.y.mul(.86).sub(surface.x.mul(.51)))
  const mid = texture(details, cross.mul(vec2(.12, .24)).sub(vec2(.05, .16).mul(time)).add(low.rg.mul(.022)))
  const fine = texture(details, surface.mul(vec2(.42, .71)).sub(wind.mul(time.mul(.24))).add(mid.rg.mul(.035)))
  let slopes: Node<'vec2'> = low.rg.sub(.5).mul(.4).add(mid.rg.sub(.5).mul(.32))
  if (!reduced) {
    // Short wind waves ride across the long swells. Warp the phase to break
    // up regular bands and roll off detail before it aliases at distance.
    const capillary = sin(dot(surface, vec2(4.7, 13.8)).sub(time.mul(11.9)).add(low.b.mul(9)).add(mid.b.mul(3)))
    const rolling = sin(dot(surface, vec2(-1.8, 5.2)).sub(time.mul(7.4)).add(low.b.mul(5)))
    const small = capillary.mul(.052).add(rolling.mul(.064)).mul(smoothstep(16, 85, range).oneMinus())
    slopes = slopes.add(fine.rg.sub(.5).mul(.26)).add(wind.mul(small))
  }
  const chop = slopes.mul(gain.mul(.62).add(.45)).mul(smoothstep(75, 300, range).oneMinus())
  const normal = normalize(major.add(vec3(chop.x, 0, chop.y)))
  const R = reflect(view.negate(), normal)
  const specAngle = dot(R, light).max(0)
  const reflected = skyAt(vec3(R.x, abs(R.y), R.z)).mul(vec3(.78, .91, .99))
  const roughness = low.b.mul(.55).add(mid.b.mul(.35)).add(.1)
  const fresnel = dot(view, normal).clamp().oneMinus().pow(5).mul(.92).add(.025)
  const sunGlint = specAngle.pow(roughness.mul(-810).add(1100)).mul(5.5)
    .add(specAngle.pow(55).mul(.36))
  const h = positionWorld.y
  const backlight = dot(view.negate(), light).clamp().pow(3)
  // Grazing rays traverse more water. The lip thins at the fold and
  // transmits a strongly tinted highlight against the sun.
  const thickness = mix(mask.w.mul(-.36).add(4.98).max(.68), .54, lip)
  const path = thickness.div(abs(dot(normal, view)).mul(.67).add(.5))
  const depth = mix(h.negate().mul(.82).add(4.7).max(.18), path, wall)
  const transmission = exp(depth.negate().mul(.79))
  const facing = dot(major, light).mul(.5).add(.5)
  const ridges = low.b.mul(.7).add(mid.b.mul(.6)).add(chop.y.mul(2)).max(.04)
  const scatter = transmission.mul(backlight.mul(.94).add(.58)).mul(ridges.add(.26))
  const body = mix(color(0x011124), color(0x005875), facing.mul(.76))
    .add(vec3(.004, .65, .46).mul(scatter))
    .add(vec3(.003, .027, .04).mul(ridges.mul(ridges)))
  const water = mix(body, reflected, fresnel.mul(.67).mul(wall.mul(-.7).add(1)))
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
  const turbulent = smoothstep(.42, 1.21, wash.mul(.77).add(lip.mul(1.04)).add(froth.mul(4.1)))
    .mul(wash.add(lip).mul(2).clamp())
  const foam = smoothstep(2.99, 5.18, aeration).pow(1.48).mul(smoothstep(1.2, 3.55, h))
    .mul(wall.mul(-.93).add(1)).max(turbulent).mul(bubbles.mul(.65).add(.55))
  const litFoam = mix(color(0x85c6ca), color(0xfffcf1), facing)
  const fog = exp(range.mul(-.00052)).oneMinus().max(smoothstep(510, 1370, range))
  const horizon = skyAt(vec3(view.x.negate(), .0001, view.z.negate()))
  let shaded = mix(water, litFoam, foam)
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
    const lagoon=sunlit.mul(facing.mul(.5).add(.48)).mul(froth.mul(.44).add(1))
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
    const visible=smoothstep(.405,.49,edge.x.max(edge.y)).oneMinus()
      .mul(smoothstep(.25,.77,lip).oneMinus())
    const thrust=trail.g.mul(visible), front=trail.r.mul(visible)
    const gas=thrust.mul(.84).max(front.mul(.77))
    const swirl=eddy.b.sub(.5).mul(1.23).add(strand.b.sub(.5).mul(1.52))
      .add(spray.b.sub(.5).mul(1.67)).add(spray.a.sub(.5).mul(.54))
    const lace=smoothstep(.31,.99,gas.add(swirl)).mul(smoothstep(.015,.43,gas))
    const air=mix(color(0x075367),color(0x68c9c3),gas.add(swirl.mul(.8)).clamp())
    const bright=mix(color(0x5693a6),color(0xfffef8),facing.add(.14).clamp())
    const froth=bright.mul(spray.a.mul(.61).add(strand.b.mul(.37)).add(.53))
    shaded=mix(mix(shaded,air,gas.mul(.78)),froth,lace.mul(.95))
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
  }
  material.colorNode = mix(shaded, horizon, fog)
  const ocean = new Mesh(clipmap.rings, material)
  ocean.frustumCulled = false
  scene.add(new BreakingWave(clipmap.centre, material), ocean, sky)
  function update(camera: PerspectiveCamera, seconds: number, amplitude=frame.field.gain, breaking=frame.field.breaking) {
    sky.position.copy(camera.position)
    time.value = seconds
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
  return { clipmap, update, details }
}
