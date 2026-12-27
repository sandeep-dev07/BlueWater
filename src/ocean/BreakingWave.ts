import {
  DataTexture, DataUtils, HalfFloatType, LinearFilter, Mesh, RGBAFormat,
  type BufferGeometry, type MeshBasicNodeMaterial,
} from 'three/webgpu'
import {waveSample, type WaveField} from './WaveField'

// Material coordinate, forward position, lift above the swell, and the two
// tangents. The horizontal tangent changes sign twice around the lip.
const knots = [
  [-28,-28,0,1,0], [-12,-12,2.3,1,.4], [-5,-5,6.7,1,.6],
  [0,1,9.4,1.35,0], [2.5,4.5,9.05,1.1,-.42], [4.4,6,8.1,0,-.55],
  [5.4,5.3,7.88,-1.05,-.11], [7.3,3.1,7.56,-1.2,-.32],
  [10,1,6.2,0,-1.05], [12,1.46,3.9,.53,-1.2], [16,5,.35,1.4,-.35],
  [21,13,-.25,1.8,.04], [32,32,0,1,0],
] as const

function hermite(a: number, b: number, da: number, db: number, length: number, t: number) {
  const c = (3 * (b - a) / length - 2 * da - db)
  const d = (2 * (a - b) / length + da + db)
  return [a + length * t * (da + t * (c + d * t)), da + t * (2 * c + 3 * d * t)] as const
}

// One reusable one-dimensional vertex lookup, including analytic derivatives.
// Quantize once so CPU contact queries read the same profile as the vertex shader.
export const intervals = 1024
const half = new Uint16Array((intervals + 1) * 4)
for (let i = 0, j = 0; i <= intervals; i++) {
  const q = i * 64 / intervals - 32
  if (q < -28) continue
  while (knots[j+1]![0] < q) j++
  const a = knots[j]!, b = knots[j+1]!
  const length = b[0] - a[0], t = (q - a[0]) / length
  const [x, dx] = hermite(a[1], b[1], a[3], b[3], length, t)
  const [y, dy] = hermite(a[2], b[2], a[4], b[4], length, t)
  half.set([x - q, y, dx - 1, dy].map(DataUtils.toHalfFloat), i * 4)
}
const values = Float32Array.from(half, DataUtils.fromHalfFloat)
export function section(q: number, out={push:0,lift:0,pushSlope:0,liftSlope:0}) {
  const i = Math.max(0, Math.min(intervals, (q + 32) * intervals / 64))
  const a = Math.min(intervals - 1, Math.floor(i)), t = i - a
  const k=a*4
  out.push=values[k]!*(1-t)+values[k+4]!*t
  out.lift=values[k+1]!*(1-t)+values[k+5]!*t
  out.pushSlope=values[k+2]!*(1-t)+values[k+6]!*t
  out.liftSlope=values[k+3]!*(1-t)+values[k+7]!*t
  return out
}

export const period = 171
export const core = 13
export const width = 68
export const attenuation = .84
export const hookDepth = 1.18
function smooth(a: number, b: number, x: number) {
  const u = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return u*u*(3 - 2*u)
}

function sheetY(q: number, base: number, weight: number, lift: number) {
  const blend = smooth(-28, -4, q) - smooth(17, 32, q)
  const hook = hookDepth * smooth(.79, .98, weight) * Math.exp(-((q - 4.9) ** 2))
  return base * (1 - attenuation * weight * blend) + lift * weight - hook
}

export function spraySource() {
  return {x:0,y:0,z:0,crest:0,weight:0,shape:section(0),water:waveSample()}
}

export class BreakerFrame {
  readonly fx: number
  readonly fz: number
  readonly speed: number
  readonly initial: number

  constructor(readonly field: WaveField, heading = 27) {
    this.fx = Math.sin(heading * Math.PI / 180)
    this.fz = Math.cos(heading * Math.PI / 180)
    const wave = field.waves[0]!
    this.speed = wave.omega / wave.k
    this.initial = -wave.phase / wave.k
  }

  travel(t: number) { return this.initial + t * this.speed }

  world(s: number, forward: number) {
    return { x: this.fz * s + this.fx * forward, z: -this.fx * s + this.fz * forward }
  }

  axis(s: number, t: number, train = 0, out={crest:0,weight:0}) {
    const a = s * .11 - t * .83 + train * 1.7
    const b = s * .169 + t * 1.25 + train
    const u = Math.max(0, Math.min(1, (Math.abs(s) - core) / (width - core)))
    const taper = 1 - u * u * (3 - 2 * u)
    const crest = this.travel(t) + train * period - .0024 * s * s + 1.44 * Math.sin(a)
    const weight = taper * this.field.breaking * (.875 + .11 * Math.cos(b) + .014 * Math.sin(4*b))
    out.crest=crest
    out.weight=weight
    return out
  }

  // q parameterizes the sheet, not the world-space distance to the wave.
  point(s: number, q: number, t: number, train = 0) {
    const { crest, weight } = this.axis(s, t, train)
    const shape = section(q)
    const { x, z } = this.world(s, crest + q + weight * shape.push)
    const base = this.field.sample(x,z,t).height
    return { x, z, y: sheetY(q, base, weight, shape.lift) }
  }

  // Spray uses material coordinates on the lip itself, including the
  // inverted section. Reuse the caller's storage for every candidate.
  sprayPoint(s:number,q:number,t:number,train:number,out:ReturnType<typeof spraySource>) {
    this.axis(s,t,train,out)
    const p=section(q,out.shape)
    const along=out.crest+q+out.weight*p.push
    out.x=this.fz*s+this.fx*along
    out.z=-this.fx*s+this.fz*along
    this.field.sample(out.x,out.z,t,out.water)
    out.y=sheetY(q,out.water.height,out.weight,p.lift)
  }

  // Invert the horizontal displacement on a rising branch of the actual
  // parametric sheet. Under an overhang the underside separates the lower
  // free surface from the top. The falling lip is handled by hazards().
  support(x: number, y: number, z: number, t: number) {
    const water = this.field.sample(x,z,t)
    const s = x * this.fz - z * this.fx
    if (!this.field.breaking || Math.abs(s) >= width) return water
    const forward = x * this.fx + z * this.fz
    const train = Math.round((forward - this.travel(t)) / period)
    const {crest,weight} = this.axis(s,t,train)
    const d = forward - crest
    if (d <= -28 || d >= 32) return water
    const mapped = (q: number) => q + weight * section(q).push
    function solve(lo: number, hi: number, rising = true) {
      for (let i=0; i<19; i++) {
        const m = (lo+hi)*.5
        if ((mapped(m) < d) === rising) lo=m
        else hi=m
      }
      return (lo+hi)*.5
    }
    let lo = -28, hi = 32
    if (weight > .4 && d >= 0 && d < 11) {
      // Locate both turns in material space. The horizontal map is
      // piecewise linear between the same 1/16 m samples as the GPU.
      let first = Infinity, last = -Infinity
      for (let i=4; i<10; i+=.125) {
        if (1 + weight*section(i).pushSlope < 0) {
          first = Math.min(first,i)
          last = i
        }
      }
      if (first <= last) {
        const start=first, end=last
        for (let j=-3; j<=3; j++) {
          const a=start+j/16, b=end+j/16
          if (mapped(a)>mapped(first)) first=a
          if (mapped(b)<mapped(last)) last=b
        }
        if (d < mapped(last)) hi=first
        else if (d > mapped(first)) lo=last
        else {
          const underside=solve(first,last,false)
          if (y < sheetY(underside,water.height,weight,section(underside).lift)) lo=last
          else hi=first
        }
      }
    }
    const q = solve(lo,hi)
    const p = section(q)
    const h = water.height
    // Chain rule at constant world XZ. Clamp only the contact derivative
    // near a vertical tangent, never the sampled position.
    const eps = .01
    const center = sheetY(q,h,weight,p.lift)
    const slope = (sheetY(q+eps,h,weight,section(q+eps).lift) -
      sheetY(q-eps,h,weight,section(q-eps).lift))/(2*eps*Math.max(.12,1+weight*p.pushSlope))
    const dhdw = (sheetY(q,h,weight+eps,p.lift)-sheetY(q,h,weight-eps,p.lift))/(2*eps)
    const scale = 1 - attenuation*weight*(smooth(-28,-4,q)-smooth(17,32,q))
    const change = (u: number, time: number) => {
      const a = this.axis(s+u,t+time,train)
      const b = this.axis(s-u,t-time,train)
      return ((a.weight-b.weight)*(dhdw-slope*p.push)-slope*(a.crest-b.crest))/(2*eps)
    }
    const across = change(eps,0)
    const nx = scale*water.normal.x/water.normal.y - slope*this.fx - across*this.fz
    const nz = scale*water.normal.z/water.normal.y - slope*this.fz + across*this.fx
    const norm = Math.hypot(nx,1,nz)
    water.height = center
    water.normal = {x:nx/norm,y:1/norm,z:nz/norm}
    water.velocity.y = scale*water.velocity.y + change(0,eps)
    return water
  }

  // Query a hull point in 3D, with independent volumes for the falling lip
  // and disturbed water. An empty space under the lip must stay navigable.
  hazards(x: number, y: number, z: number, t: number) {
    const s = x * this.fz - z * this.fx
    if (Math.abs(s) >= width || !this.field.breaking) return {lip:0,whitewater:0}
    const forward = x * this.fx + z * this.fz
    const train = Math.round((forward - this.travel(t)) / period)
    const { crest, weight } = this.axis(s,t,train)
    const d = forward - crest
    if (weight < .16 || d < -8 || d > 24) return { lip: 0, whitewater: 0 }
    const base = this.field.sample(x,z,t).height
    let distance = Infinity
    for (let i = -6; i <= 21; i++) {
      const q = i * .5, p = section(q)
      const dx = d - q - weight * p.push
      const dy = y - sheetY(q, base, weight, p.lift)
      distance = Math.min(distance, dx * dx + dy * dy)
    }
    const lip = weight * Math.max(0, 1 - distance / 3.24)
    const wash = Math.max(0, 1 - Math.abs(d - (18 - weight * 10)) / 6)
    const whitewater = weight * wash * Math.max(0, 1 - Math.abs(y - base * (1 - attenuation * weight)) / 2.4)
    return { lip, whitewater }
  }
}

// The inner mesh folds in the vertex stage. Its low-resolution continuation
// uses exactly the same graph on the adjacent clipmap rings.
export class BreakingWave extends Mesh<BufferGeometry, MeshBasicNodeMaterial> {
  static profileTexture() {
    const map = new DataTexture(half, intervals + 1, 1, RGBAFormat, HalfFloatType)
    map.magFilter = map.minFilter = LinearFilter
    map.needsUpdate = true
    return map
  }

  constructor(geometry: BufferGeometry, material: MeshBasicNodeMaterial) {
    super(geometry, material)
    this.frustumCulled = false
    this.name = 'BreakingWave'
  }
}
