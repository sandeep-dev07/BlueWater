import { expect, it } from 'vitest'
import { WaveField } from '../../src/ocean/WaveField'
import { OceanClock } from '../../src/core/OceanClock'

for (const sea of ['swell','calm'] as const) {
  it(sea + ' has finite motion, unit normals and consistent derivatives', () => {
    const field = new WaveField(sea)
    const eps = .0001
    for (let i = 0; i <= 500; i++) {
      const x = i * .77 - 140, z = Math.sin(i) * 163, t = i * .173
      const { height, normal: n, velocity: v } = field.sample(x,z,t)
      expect([height, v.x, v.y, v.z].every(Number.isFinite)).toBe(true)
      expect(Math.hypot(n.x, n.y, n.z)).toBeCloseTo(1, 10)
      const diff = (a: number, b: number, c: number) =>
        (field.sample(x+a,z+b,t+c).height - field.sample(x-a,z-b,t-c).height) / (2 * eps)
      expect(-n.x / n.y).toBeCloseTo(diff(eps,0,0), 6)
      expect(-n.z / n.y).toBeCloseTo(diff(0,eps,0), 6)
      expect(v.y).toBeCloseTo(diff(0,0,eps), 5)
    }
  })
}

it('reproduces a seeded surface across pause, seek and playback rates', () => {
  const a = new WaveField(), clock = new OceanClock()
  clock.advance(0)
  clock.advance(3000)
  const before = a.sample(0,-16,clock.seconds)
  clock.paused = true
  expect(a.sample(0,-16,clock.advance(12000))).toEqual(before)
  clock.paused = false
  clock.rate = .5
  expect(clock.advance(13000)).toBe(3.5)
  clock.seek(3)
  expect(new WaveField().sample(0,-16,clock.advance(14000))).toEqual(before)
  expect(new WaveField('calm').sample(0,-16,3).height).toBeLessThan(before.height * .2)
})
