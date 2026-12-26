import {
  MeshBasicNodeMaterial, QuadMesh, Vector2, WebGPURenderer,
} from 'three/webgpu'
import { abs, color, dot, fract, length, mix, smoothstep, uniform, uv } from 'three/tsl'
import { classifyAdapter, cleanLabel } from '../core/adapter'

export function inspect(renderer: WebGPURenderer, fail: (message: string) => void) {
  // Inspect the device that actually owns this canvas, even if Three fell back.
  const backend = renderer.backend
  if ('isWebGPUBackend' in backend && 'device' in backend) {
    const device = backend.device as GPUDevice
    void device.lost.then(() => fail('WebGPU device lost. Restart the check to request a new device.'))
    const info = device.adapterInfo
    const name = cleanLabel(info?.description || [info?.vendor, info?.architecture].join(' '))
    return {
      api: 'WebGPU', name,
      acceleration: classifyAdapter(name, info?.isFallbackAdapter),
      webgpu: 'Active',
    }
  }
  const gl = renderer.getContext()
  if (!(gl instanceof WebGL2RenderingContext)) throw new Error('No compatible graphics context.')
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  const name = cleanLabel(String(gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)))
  return {
    api: 'WebGL2', name, acceleration: classifyAdapter(name),
    webgpu: navigator.gpu ? 'Initialization failed' : 'Unavailable',
  }
}

export async function startDiagnostic(canvas: HTMLCanvasElement, fail: (message: string) => void) {
  const renderer = new WebGPURenderer({ canvas, alpha: false, powerPreference: 'high-performance' })
  renderer.onDeviceLost = ({ api }) => fail(api + ' context lost. Restart to reconnect.')
  renderer.onError = () => fail('Graphics error. Restart the check to reconnect.')
  await renderer.init()
  const adapter = inspect(renderer, fail)
  renderer.setSize(640, 640, false)

  // One fullscreen TSL draw. Fixed pixel dimensions keep the test load repeatable.
  const direction = uniform(new Vector2(1, 0))
  const p = uv().sub(0.5).mul(2)
  const r = length(p)
  const rings = abs(fract(r.mul(5).add(0.5)).sub(0.5))
  const ring = smoothstep(0.002, 0.021, rings).oneMinus()
  const axis = smoothstep(0.001, 0.004, abs(p.x).min(abs(p.y))).oneMinus()
  const grid = ring.mul(0.17).max(axis.mul(0.13))
  const forward = dot(p, direction)
  const side = p.y.mul(direction.x).sub(p.x.mul(direction.y))
  const arc = smoothstep(0, 0.003, side).mul(smoothstep(0, 1, forward.div(r.max(0.001))).pow(2))
  const beam = smoothstep(0, 0.006, abs(side)).oneMinus().mul(smoothstep(0, 0.003, forward))
  const mask = smoothstep(0.915, 0.92, r).oneMinus()
  const intensity = grid.add(arc.mul(0.42)).add(beam).mul(mask)
  const material = new MeshBasicNodeMaterial()
  material.colorNode = mix(color(0x062537), color(0x51ece1), intensity.clamp())
  const quad = new QuadMesh(material)
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  return {
    adapter,
    draw(ms: number) {
      const angle = reducedMotion.matches ? 0.7 : -ms * 0.001
      direction.value.set(Math.cos(angle), Math.sin(angle))
      quad.render(renderer)
    },
  }
}
