import type { Node } from 'three/webgpu'
import {
  abs, attribute, cameraPosition, cos, dot, exp, float, floor, length, normalize, positionGeometry,
  sign, sin, smoothstep, texture, vec2, vec3, vec4,
} from 'three/tsl'
import { attenuation, BreakingWave, core, hookDepth, intervals, period, width, type BreakerFrame } from './BreakingWave'
import { swellNode } from './swellNode'

export function clipmapPoint(origin: Node<'vec2'>) {
  const lod = attribute('lodStep', 'vec3')
  const raw = positionGeometry.xz.add(origin)
  const d = abs(raw.sub(cameraPosition.xz))
  const morph = smoothstep(.68, .91, d.x.max(d.y).div(lod.z))
  return raw.add(lod.xy.mul(morph))
}

export function breakerNode(frame: BreakerFrame, point: Node<'vec2'>, time: Node<'float'>,
  gain: Node<'float'>, strength: Node<'float'>, distance: Node<'float'>) {
  const f = vec2(frame.fx, frame.fz), side = vec2(frame.fz, -frame.fx)
  const s = dot(point, side)
  const d = dot(point, f).sub(time.mul(frame.speed).add(frame.initial))
  const train = floor(d.div(period).add(.5))
  const a = s.mul(.11).sub(time.mul(.83)).add(train.mul(1.7))
  const b = s.mul(.169).add(time.mul(1.25)).add(train)
  const q = d.sub(train.mul(period)).add(s.mul(s).mul(.0024)).sub(sin(a).mul(1.44))
  const qs = s.mul(.0048).sub(cos(a).mul(1.44 * .11))
  const u = abs(s).sub(core).div(width - core).clamp()
  const taper = smoothstep(core, width, abs(s)).oneMinus()
  const taperS = u.mul(u.oneMinus()).mul(-6 / (width - core)).mul(sign(s))
  const pulse = cos(b).mul(.11).add(.875).add(sin(b.mul(4)).mul(.014))
  const pulseS = cos(b.mul(4)).mul(.014 * 4 * .169).sub(sin(b).mul(.11 * .169))
  // The far rings cannot resolve a folded lip. Unfold it smoothly well
  // outside the contact area, leaving the long wave intact to the horizon.
  const envelope = strength.mul(smoothstep(92, 235, distance).oneMinus())
  const weight = envelope.mul(pulse).mul(taper)
  const weightS = envelope.mul(taperS.mul(pulse).add(taper.mul(pulseS)))
  const coord = q.add(32).mul(intervals / 64).add(.5).div(intervals + 1)
  const shape = texture(BreakingWave.profileTexture(), vec2(coord, .5)).level(float(0))
  const fold = smoothstep(38, 85, distance).oneMinus()
  const push = shape.x.mul(fold)
  const horizontal = point.add(f.mul(push.mul(weight)))
  const swell = swellNode(frame.field, horizontal, time, gain, distance)
  const smoothD = (lo: number, hi: number, x: Node<'float'>) => {
    const k = x.sub(lo).div(hi - lo).clamp()
    return k.mul(k.oneMinus()).mul(6 / (hi - lo))
  }
  const blend = smoothstep(-28, -4, q).sub(smoothstep(17, 32, q))
  const blendQ = smoothD(-28,-4,q).sub(smoothD(17,32,q))
  const scale = weight.mul(blend).mul(-attenuation).add(1)
  const tip = q.sub(4.9)
  const throwDepth = exp(tip.mul(tip).negate()).mul(hookDepth)
  const hook = throwDepth.mul(smoothstep(.79, .98, weight))
  const lift = shape.y.mul(weight).sub(hook)
  const position = vec3(horizontal.x, swell.height.mul(scale).add(lift), horizontal.y)

  // Cofactors of the parametric tangents stay finite through vertical and
  // inverted sheets, unlike dividing by the horizontal Jacobian.
  const J = weight.mul(shape.z).mul(fold).add(1)
  const Hq = weight.mul(shape.w.sub(swell.height.mul(attenuation).mul(blendQ))).add(hook.mul(tip).mul(2))
  const Hw = shape.y.sub(swell.height.mul(attenuation).mul(blend)).sub(throwDepth.mul(smoothD(.79,.98,weight)))
  const Hs = weightS.mul(Hw.mul(J).sub(push.mul(Hq))).add(Hq.mul(qs))
  const base = swell.normal.xz.div(swell.normal.y).mul(scale.mul(J))
  const xz = base.sub(f.mul(Hq).add(side.mul(Hs)))
  const normal = normalize(vec3(xz.x, J, xz.y))
  const lip = smoothstep(0, 4.3, q).mul(smoothstep(4.8, 8.6, q).oneMinus())
  const white = smoothstep(12, 16, q).mul(smoothstep(19, 25, q).oneMinus())
  return { position, normal, mask: vec4(weight, lip, white, lift) }
}

export function distanceToCamera(point: Node<'vec2'>) {
  return length(point.sub(cameraPosition.xz))
}
