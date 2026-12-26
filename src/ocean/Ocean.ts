import {
  BackSide, DoubleSide, Mesh, MeshBasicNodeMaterial, PlaneGeometry, SphereGeometry, Vector2,
  type Node, type PerspectiveCamera, type Scene,
} from 'three/webgpu'
import {
  abs, atan, cameraPosition, color, dot, exp, length, mix, normalize, positionGeometry, sin,
  positionWorld, reflect, smoothstep, sqrt, texture, uniform, varying, vec2, vec3,
} from 'three/tsl'
import { energy, WaveField } from './WaveField'
import { swellNode } from './swellNode'
import { environment, ripples, sun } from './textures'

// One connected grid. The central 128 cells span 64 m. Stretch only the
// outside strips, where haze and distance suppress fine geometry.
function surfaceGrid() {
  const cells = 352
  const grid = new PlaneGeometry(cells, cells, cells, cells)
  grid.rotateX(-Math.PI / 2)
  const vertices = grid.getAttribute('position')
  const metres = (i: number) => {
    const a = Math.max(0, Math.abs(i) - 64)
    return .5 * i + Math.sign(i) * (.012 * a * a + 185 * (a / 100) ** 7 + 1120 * (a / 112) ** 28)
  }
  for (let i = 0; i < vertices.count; i++) {
    vertices.setXYZ(i, metres(vertices.getX(i)), 0, metres(vertices.getZ(i)))
  }
  return grid
}

export function makeOcean(scene: Scene, field: WaveField, reduced: boolean) {
  const time = uniform(0), gain = uniform(1)
  const offset = uniform(new Vector2())
  const light = vec3(sun.x, sun.y, sun.z)
  const probe = environment()
  const details = ripples()
  function skyAt(ray: Node<'vec3'>) {
    const uv = vec2(atan(ray.x, ray.z.negate()).div(2 * Math.PI).add(.5), sqrt(ray.y.max(0)))
    return texture(probe, uv).rgb
  }

  const skyMaterial = new MeshBasicNodeMaterial({ side: BackSide, depthWrite: false })
  const ray = normalize(positionWorld.sub(cameraPosition))
  const sunCos = dot(ray, light).max(0)
  const sunColor = vec3(1, .824, .55)
  const halo = sunCos.pow(36).mul(.2).add(sunCos.pow(260).mul(.16)).add(sunCos.pow(2400).mul(.22))
  // Detail the sky probe at display resolution with a low bank of cumulus.
  const cloudUV = vec2(atan(ray.x, ray.z.negate()).mul(2 / Math.PI), ray.y.mul(1.16))
  const billow = texture(details, cloudUV).b
  const wisps = texture(details, cloudUV.mul(3.73).add(billow.mul(.14))).b
  const wispsFine = texture(details, cloudUV.mul(14.1)).b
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
  const xz = positionGeometry.xz.add(offset)
  const swell = swellNode(field, xz, time, gain, length(positionGeometry.xz))
  material.positionNode = vec3(xz.x, swell.height, xz.y)
  const major = normalize(varying(swell.normal))
  const range = length(cameraPosition.sub(positionWorld))
  const view = normalize(cameraPosition.sub(positionWorld))
  const surface = positionWorld.xz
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
  const depth = h.negate().mul(.82).add(4.7).max(.18)
  const transmission = exp(depth.negate().mul(.79))
  const facing = dot(major, light).mul(.5).add(.5)
  const ridges = low.b.mul(.7).add(mid.b.mul(.6)).add(chop.y.mul(2)).max(.04)
  const scatter = transmission.mul(backlight.mul(.94).add(.58)).mul(ridges.add(.26))
  const body = mix(color(0x011124), color(0x005875), facing.mul(.76))
    .add(vec3(.004, .65, .46).mul(scatter))
    .add(vec3(.003, .027, .04).mul(ridges.mul(ridges)))
  const water = mix(body, reflected, fresnel.mul(.67))
    .add(sunColor.mul(sunGlint).mul(fresnel.add(.18)))

  // Use the phase velocity of the dominant swell to advect crest detail.
  const first = field.waves[0]!
  const crestUV = surface.sub(vec2(...first.direction).mul(time.mul(first.omega / first.k)))
  const foamNoise = texture(details, crestUV.mul(vec2(.08, .21)).add(low.rg.mul(.08)))
  const foamHeight = h.add(foamNoise.b.sub(.5).mul(5)).add(mid.b.sub(.5).mul(3.3))
    .add(fine.b.sub(.5).mul(3.4)).add(chop.x.mul(3))
  const bubbles = reduced ? mid.a : fine.a
  const streaks = vec2(crestUV.x.sub(crestUV.y.mul(.49)), crestUV.y.add(crestUV.x.mul(.49)))
  const lace = texture(details, streaks.mul(vec2(.86, .26)).add(foamNoise.rg.mul(.065))).b
  const flecks = texture(details, streaks.mul(vec2(2.3, 1.2)).add(lace.mul(.085)))
  const aeration = reduced ? foamHeight : foamHeight.add(lace.sub(.5).mul(4.2)).add(flecks.b.sub(.5).mul(4))
  const foam = smoothstep(2.99, 5.18, aeration).pow(1.48).mul(bubbles.mul(.58).add(.58))
    .mul(smoothstep(1.2, 3.55, h))
  const litFoam = mix(color(0x85c6ca), color(0xfffcf1), facing)
  const fog = exp(range.mul(-.00052)).oneMinus().max(smoothstep(510, 1370, range))
  const horizon = skyAt(vec3(view.x.negate(), .0001, view.z.negate()))
  material.colorNode = mix(mix(water, litFoam, foam), horizon, fog)
  const ocean = new Mesh(surfaceGrid(), material)
  ocean.frustumCulled = false
  scene.add(ocean, sky)
  return (camera: PerspectiveCamera, seconds: number) => {
    sky.position.copy(camera.position)
    time.value = seconds
    gain.value = energy[field.sea]
    offset.value.set(camera.position.x, camera.position.z)
  }
}
