import {
  FloatType, MeshBasicNodeMaterial, NearestFilter, QuadMesh, RenderTarget, Vector2, type WebGPURenderer,
} from 'three/webgpu'
import { mix, uniform, vec4 } from 'three/tsl'
import { WaveField, energy } from './WaveField'
import { swellNode } from './swellNode'

// Explicit opt-in only. Reuse the displacement graph with the same coordinates
// and read back signed floats without the display colour transform or tone map.
export async function verifySampling(renderer: WebGPURenderer) {
  const field = new WaveField()
  const point = uniform(new Vector2()), time = uniform(0), gain = uniform(1), velocity = uniform(0)
  const wave = swellNode(field, point, time, gain)
  const material = new MeshBasicNodeMaterial()
  material.fragmentNode = mix(vec4(wave.height, wave.normal), vec4(wave.flow, 1), velocity)
  const quad = new QuadMesh(material)
  const target = new RenderTarget(1, 1, {
    type: FloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false,
  })
  const result = { samples: 0, heightError: 0, normalError: 0, velocityError: 0 }
  async function read(mode: number) {
    velocity.value = mode
    quad.render(renderer)
    const pixels = await renderer.readRenderTargetPixelsAsync(target, 0, 0, 1, 1)
    const values = new Float32Array(pixels.buffer, pixels.byteOffset, 4)
    if (!values.every(Number.isFinite)) throw new Error('Nonfinite GPU sample')
    return values
  }
  try {
    renderer.setRenderTarget(target)
    for (const sea of ['swell', 'calm'] as const) {
      field.sea = sea
      gain.value = energy[sea]
      for (const t of [0, 3, 8.75, 30, 120]) {
        time.value = t
        for (const [x, z] of [[0, 0], [0, -16], [-16.125, 13.625], [31.5, -30], [101.75, 86.25]] as const) {
          point.value.set(x, z)
          const cpu = field.sample(x, z, t)
          const a = await read(0), b = await read(1)
          const n = cpu.normal, v = cpu.velocity
          result.heightError = Math.max(result.heightError, Math.abs(a[0]! - cpu.height))
          result.normalError = Math.max(result.normalError, Math.hypot(a[1]! - n.x, a[2]! - n.y, a[3]! - n.z))
          result.velocityError = Math.max(result.velocityError, Math.hypot(b[0]! - v.x, b[1]! - v.y, b[2]! - v.z))
          result.samples++
        }
      }
    }
    return result
  } finally {
    renderer.setRenderTarget(null)
    target.dispose()
    material.dispose()
  }
}
