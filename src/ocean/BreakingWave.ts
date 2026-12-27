import {
  DataTexture, DataUtils, HalfFloatType, LinearFilter, Mesh, RGBAFormat,
  type BufferGeometry, type MeshBasicNodeMaterial,
} from 'three/webgpu'
import type { WaveField } from './WaveField'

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
export function section(q: number) {
  const i = Math.max(0, Math.min(intervals, (q + 32) * intervals / 64))
  const a = Math.min(intervals - 1, Math.floor(i)), t = i - a
  const read = (k: number) => values[a * 4 + k]! * (1 - t) + values[a * 4 + 4 + k]! * t
  return { push: read(0), lift: read(1), pushSlope: read(2), liftSlope: read(3) }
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

  axis(s: number, t: number, train = 0) {
    const a = s * .11 - t * .83 + train * 1.7
    const b = s * .169 + t * 1.25 + train
    const u = Math.max(0, Math.min(1, (Math.abs(s) - core) / (width - core)))
    const taper = 1 - u * u * (3 - 2 * u)
    const crest = this.travel(t) + train * period - .0024 * s * s + 1.44 * Math.sin(a)
    const weight = taper * this.field.breaking * (.875 + .11 * Math.cos(b) + .014 * Math.sin(4*b))
    return { crest, weight }
  }

  // q parameterizes the sheet, not the world-space distance to the wave.
  point(s: number, q: number, t: number, train = 0) {
    const { crest, weight } = this.axis(s, t, train)
    const shape = section(q)
    const { x, z } = this.world(s, crest + q + weight * shape.push)
    const base = this.field.sample(x,z,t).height
    return { x, z, y: sheetY(q, base, weight, shape.lift) }
  }

  // Query a hull point in 3D, with independent volumes for the falling lip
  // and disturbed water. An empty space under the lip must stay navigable.
  hazards(x: number, y: number, z: number, t: number) {
    const s = x * this.fz - z * this.fx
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
