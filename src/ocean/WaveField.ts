export type Sea = 'calm' | 'swell' | 'big' | 'storm'
export interface WaveParams {
  readonly amplitude: number
  readonly wavelength: number
  readonly direction: readonly [number, number]
  readonly k: number
  readonly omega: number
  readonly phase: number
  readonly sharpness: number
}

export const seed = 0xb10e
export const energy = { calm: 0.145, swell: 1, big: 1.14, storm: 1.32 }
export const weatherSeconds=8
const folds=(sea:Sea)=>Number(sea==='big' || sea==='storm')
const tau = 2 * Math.PI

// Direction from +Z, wavelength in metres, amplitude in metres, second harmonic.
const spectrum = [
  [27, 57, 2.40, 0.25], [12, 36, 1.05, 0.22], [43, 68, 0.81, 0.17],
  [-32, 23, 0.42, 0.15], [80, 14.3, 0.23, 0.12], [18, 8.9, 0.16, 0.14],
  [-55, 5.6, 0.085, 0.08], [57, 4.2, 0.065, 0.06],
] as const

export function waveSample() {
  return {height:0,normal:{x:0,y:1,z:0},velocity:{x:0,y:0,z:0},steepness:0,foam:0}
}

export class WaveField {
  readonly waves: readonly WaveParams[]
  gain: number
  breaking: number
  private fromGain = 0
  private fromBreak = 0
  private elapsed = 4
  private duration = 4
  constructor(public sea: Sea = 'swell', state = seed) {
    this.gain = energy[sea]
    this.breaking = folds(sea)
    this.waves = spectrum.map(([degrees, wavelength, amplitude, sharpness], i) => {
      const angle = degrees * tau / 360
      const direction = [Math.sin(angle), Math.cos(angle)] as const
      const k = tau / wavelength
      const omega = Math.sqrt(9.81 * k)
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      // The main bands converge near the low camera at t=3, then disperse.
      const spread = i < 3 ? 0.85 : tau
      const phase = 3 * omega + 16 * k * direction[1] + (state / 2 ** 32 - 0.5) * spread
      return { amplitude, wavelength, k, omega, direction, phase, sharpness }
    })
  }

  transition(sea: Sea) {
    if (sea === this.sea) return
    this.fromGain = this.gain
    this.fromBreak = this.breaking
    this.duration=sea==='storm'||this.sea==='storm'?weatherSeconds:4
    this.sea = sea
    this.elapsed = 0
  }

  // Never alter frequency or phase on a sea change, including an interrupted fade.
  advanceSea(dt: number) {
    if (this.elapsed >= this.duration) return
    this.elapsed = Math.min(this.duration, this.elapsed + dt)
    const u = this.elapsed / this.duration
    const w = u * u * (3 - 2 * u)
    this.gain = this.fromGain * (1 - w) + energy[this.sea] * w
    this.breaking = this.fromBreak * (1 - w) + folds(this.sea) * w
  }

  sample(x: number, z: number, t: number, out=waveSample()) {
    let height = 0, dx = 0, dz = 0, vx = 0, vy = 0, vz = 0
    const gain = this.gain
    for (const wave of this.waves) {
      const [u, v] = wave.direction
      const p = (x * u + z * v) * wave.k + wave.phase - t * wave.omega
      const a = wave.amplitude * gain
      const c = Math.cos(p), s = Math.sin(p), q = wave.sharpness * gain
      const h2 = q * (2 * c * c - 1)
      const derivative = -a * s * (1 + 4 * q * c)
      height += a * (c + h2)
      dx += derivative * wave.k * u
      dz += derivative * wave.k * v
      // Surface orbital velocity approximation. Vertical velocity is dh/dt.
      const along = a * wave.omega * (c + 2 * h2)
      vx += along * u
      vz += along * v
      vy -= derivative * wave.omega
    }
    const steepness = Math.hypot(dx, dz)
    const d = Math.hypot(1, steepness)
    out.height=height
    out.normal.x=-dx/d
    out.normal.y=1/d
    out.normal.z=-dz/d
    out.velocity.x=vx
    out.velocity.y=vy
    out.velocity.z=vz
    out.steepness=steepness
    out.foam=Math.max(0, Math.min(1, (height - 2.2) * 0.35))
    return out
  }
}
