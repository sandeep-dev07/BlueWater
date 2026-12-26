import { cos, dot, float, normalize, sin, smoothstep, vec2, vec3 } from 'three/tsl'
import type { Node } from 'three/webgpu'
import type { WaveField } from './WaveField'

// Also used by the float-target validation pass. Derivatives are analytic.
export function swellNode(field: WaveField, point: Node<'vec2'>, t: Node<'float'>, gain: Node<'float'>,
  distance?: Node<'float'>) {
  let height: Node<'float'> = float(0)
  let gradient: Node<'vec2'> = vec2(0)
  let flow: Node<'vec3'> = vec3(0)
  for (const wave of field.waves) {
    const dir = vec2(...wave.direction)
    const p = dot(point, dir).mul(wave.k).add(wave.phase).sub(t.mul(wave.omega))
    const c = cos(p), q = gain.mul(wave.sharpness)
    const end = 51 + 6 * wave.wavelength
    const band = distance ? smoothstep(end * .6, end, distance).oneMinus() : float(1)
    const a = gain.mul(wave.amplitude).mul(band)
    const h2 = q.mul(c.mul(c).mul(2).sub(1))
    const derivative = a.negate().mul(sin(p)).mul(q.mul(c).mul(4).add(1))
    height = height.add(a.mul(c.add(h2)))
    gradient = gradient.add(dir.mul(derivative.mul(wave.k)))
    const along = dir.mul(a.mul(wave.omega).mul(c.add(h2.mul(2))))
    flow = flow.add(vec3(along.x, derivative.mul(-wave.omega), along.y))
  }
  return { height, normal: normalize(vec3(gradient.x.negate(), 1, gradient.y.negate())), flow }
}
