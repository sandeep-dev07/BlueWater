import {
  DataTexture, LinearFilter, LinearMipMapLinearFilter, RepeatWrapping, SRGBColorSpace, Vector3,
} from 'three/webgpu'
import { seed } from './WaveField'

export const sun = new Vector3(.47, .275, -1).normalize()
const size = 512
const saturate = (value: number) => Math.min(1, Math.max(0, value))
const blend = (a: number, b: number, f: number) => a + (b - a) * f
const ease = (x: number) => x * x * (3 - 2 * x)

function lattice(x: number, y: number) {
  let h = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801) ^ seed
  h = Math.imul(h ^ h >>> 16, 0x7feb352d)
  h = Math.imul(h ^ h >>> 15, 0x846ca68b)
  return ((h ^ h >>> 16) >>> 0) / 4294967296
}

function noise(x: number, y: number, period = 65536) {
  const i = Math.floor(x), j = Math.floor(y), mask = period - 1
  const u = ease(x - i), v = ease(y - j)
  const l = i & mask, r = (i + 1) & mask, a = j & mask, b = (j + 1) & mask
  return blend(blend(lattice(l,a), lattice(r,a), u), blend(lattice(l,b), lattice(r,b), u), v)
}

function map(pixels: Uint8Array, sky: boolean) {
  const texture = new DataTexture(pixels, size, size)
  texture.wrapS = RepeatWrapping
  if (sky) texture.colorSpace = SRGBColorSpace
  else texture.wrapT = RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = LinearMipMapLinearFilter
  texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

// An angular sky lookup shared by the background and the reflected ray.
// Quadratic elevation gives the horizon more texels than the zenith.
export function environment() {
  const pixels = new Uint8Array(size * size * 4)
  for (let j = 0; j < size; j++) {
    const y = ((j + .5) / size) ** 2
    const radius = Math.sqrt(1 - y * y)
    const haze = Math.exp(-y * 5.8)
    for (let i = 0; i < size; i++) {
      const angle = ((i + .5) / size - .5) * 2 * Math.PI
      const x = radius * Math.sin(angle), z = -radius * Math.cos(angle)
      const mu = Math.max(0, x * sun.x + y * sun.y + z * sun.z)
      const glare = mu ** 12
      // Thin high cirrus and a distant low cloud deck.
      const u = 2.4 * x / (y + .08), v = 2.4 * z / (y + .08)
      let n = 0, amp = .54, a = u, b = v
      for (let octave = 0; octave < 7; octave++) {
        n += amp * noise(a, b)
        const next = 1.68 * a + 1.19 * b
        b = 1.68 * b - 1.19 * a
        a = next
        amp *= .51
      }
      const veil = noise(u * .45 + v * 1.7, v * 2.5) * .13
      const clouds = ease(saturate((n - .56 - y * .16) * 7)) * .22 + veil
      const cover = saturate(clouds * ease(saturate(y * 22)))
      const shade = 157 + 66 * noise(u * 1.2, v * 1.2) + glare * 26 + 48 * (1 - cover)
      const index = (j * size + i) * 4
      const red = 16 + 144 * haze + glare * 82 + (1 - y) * 30
      const green = 67 + 96 * haze + glare * 39 + (1 - y) * 56
      const blue = 125 + 52 * haze + glare * 13 + (1 - y) * 61
      pixels[index] = Math.min(255, blend(red, shade, cover))
      pixels[index+1] = Math.min(255, blend(green, shade + 7 - glare * 7, cover))
      pixels[index+2] = Math.min(255, blend(blue, shade + 14 - glare * 20, cover))
      pixels[index+3] = 255
    }
  }
  return map(pixels, true)
}

// Pack the periodic slope, fractal height and fine grain into a mipmapped map.
export function ripples() {
  const pixels = new Uint8Array(size * size * 4)
  const height = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let h = 0
      for (let period = 8; period <= 256; period *= 2) {
        h += noise(x * period / size, y * period / size, period) * 4 / period
      }
      height[y * size + x] = h
    }
  }
  const at = (x: number, y: number) => height[(y & 511) * size + (x & 511)]!
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      pixels[i] = 255 * saturate(.5 + 13 * (at(x + 1, y) - at(x - 1, y)))
      pixels[i+1] = 255 * saturate(.5 + 13 * (at(x, y + 1) - at(x, y - 1)))
      pixels[i+2] = 255 * at(x, y)
      pixels[i+3] = 255 * lattice(x, y)
    }
  }
  return map(pixels, false)
}
