import {
  DataTexture, LinearFilter, LinearMipMapLinearFilter, RepeatWrapping,
} from 'three/webgpu'
import { seed } from './WaveField'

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

function map(pixels: Uint8Array) {
  const texture = new DataTexture(pixels, size, size)
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = LinearMipMapLinearFilter
  texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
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
  return map(pixels)
}
