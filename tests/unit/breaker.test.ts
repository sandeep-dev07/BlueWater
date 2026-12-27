import { expect, it } from 'vitest'
import { PerspectiveCamera } from 'three/webgpu'
import { BreakerFrame, section, width } from '../../src/ocean/BreakingWave'
import { WaveField } from '../../src/ocean/WaveField'
import { budgets, OceanClipmap } from '../../src/ocean/OceanClipmap'
import { placeCamera } from '../../src/ocean/views'

for (const quality of ['safe','balanced','high'] as const) {
  it(quality + ' joins all four sides of every ring and reuses buffers across snaps', () => {
    const map = new OceanClipmap(quality)
    const { step, levels, cells } = budgets[quality]
    const position = map.centre.getAttribute('position')
    const ringIndex = map.rings.index
    const edges = new Map<number, Set<string>>()
    const holes = new Map<number, Set<string>>()
    for (const g of [map.centre, map.rings]) {
      const p = g.getAttribute('position'), m = g.getAttribute('lodStep')
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), radius = m.getZ(i)
        const d = Math.max(Math.abs(x), Math.abs(z))
        if (d === radius) {
          if (!edges.has(d)) edges.set(d,new Set())
          edges.get(d)!.add([x + m.getX(i), z + m.getY(i)].join(','))
        }
        if (d === radius / 2 && g === map.rings) {
          if (!holes.has(d)) holes.set(d,new Set())
          holes.get(d)!.add([x,z].join(','))
        }
      }
    }
    for (let level = 0; level < levels - 1; level++) {
      const d = cells / 2 * step * 2 ** level
      expect(edges.get(d)?.size).toBe(2 * cells)
      expect(edges.get(d)).toEqual(holes.get(d))
      // Even immediately before a recenter the child is fully collapsed
      // and its parent has not yet begun morphing.
      expect(d - map.snap/2).toBeGreaterThan(.91*d)
      expect(d + map.snap/2).toBeLessThan(.68*d*2)
    }
    for (let i = -500; i <= 500; i++) {
      map.follow(i*1.73, i*-.23)
      expect(map.origin.x / map.snap).toBe(Math.round(i*1.73/map.snap))
    }
    expect(map.centre.getAttribute('position')).toBe(position)
    expect(map.rings.index).toBe(ringIndex)
    expect(map.triangles).toBeLessThanOrEqual(budgets[quality].triangles)
  })
}

it('joins the swell with zero displacement and slope at both ends of the section', () => {
  for (const q of [-34,-28,32,37]) {
    expect(Math.hypot(...Object.values(section(q)))).toBe(0)
  }
  const field = new WaveField('big')
  const frame = new BreakerFrame(field)
  for (const s of [-width,width]) {
    const p = frame.point(s,2,4)
    expect(p.y).toBeCloseTo(field.sample(p.x,p.z,4).height,8)
  }
})

for (const heading of [27,-65,118]) {
  it('keeps the low crest cameras clear of crossing swells at ' + heading, () => {
    const field = new WaveField('big')
    const frame = new BreakerFrame(field, heading)
    const camera = new PerspectiveCamera()
    let closest = Infinity
    for (let i = 0; i <= 950; i++) {
      if (i % 240 === 80) field.transition('swell')
      if (i % 240 === 160) field.transition('big')
      field.advanceSea(.1)
      const t = i * .1
      for (const view of ['edge','wall'] as const) {
        placeCamera(camera,frame,view,t)
        const { x, y, z } = camera.position
        const s = x * frame.fz - z * frame.fx
        const { crest, weight } = frame.axis(s,t)
        const d = x * frame.fx + z * frame.fz - crest
        // Both cameras stay in front of the fold. Solve the waterline on
        // the exposed branch in material coordinates at the camera XZ.
        let lo = 0, hi = 36
        for (let j = 0; j < 18; j++) {
          const q = (lo + hi) / 2
          if (q + weight * section(q).push < d) lo = q
          else hi = q
        }
        closest = Math.min(closest, y - frame.point(s,hi,t).y)
      }
    }
    expect(closest).toBeGreaterThan(.5)
  })

  it('separates lip, air and whitewater at heading ' + heading, () => {
    const field = new WaveField('big')
    const frame = new BreakerFrame(field,heading)
    const at = (q: number) => frame.point(0,q,0)
    const along = (q: number) => at(q).x * frame.fx + at(q).z * frame.fz
    expect(along(4.5)).toBeGreaterThan(along(9) + 3)
    expect(along(18)).toBeGreaterThan(along(4.5))
    const lip = at(4.5), wash = at(18)
    expect(frame.hazards(lip.x,lip.y,lip.z,0).lip).toBeGreaterThan(.9)
    expect(frame.hazards(lip.x,lip.y-3,lip.z,0).lip).toBe(0)
    expect(frame.hazards(wash.x,wash.y,wash.z,0).whitewater).toBeGreaterThan(.75)
    expect(frame.hazards(wash.x,wash.y,wash.z,0).lip).toBe(0)
    expect(new BreakerFrame(new WaveField('big'),heading).point(8,4,90)).toEqual(frame.point(8,4,90))
  })
}

it('preserves forward propagation through a four-second fade and interrupted transitions', () => {
  const field = new WaveField('calm')
  const frame = new BreakerFrame(field)
  let previous = frame.point(0,4.5,0)
  field.transition('big')
  for (let i = 1; i <= 1200; i++) {
    if (i === 481 || i === 720) field.transition('calm')
    if (i === 600) field.transition('big')
    field.advanceSea(1/120)
    if (i === 240) expect(field.breaking).toBeCloseTo(.5, 8)
    if (i === 480) expect(field.breaking).toBeCloseTo(1, 8)
    const p = frame.point(0,4.5,i/120)
    const delta = (p.x - previous.x)*frame.fx + (p.z - previous.z)*frame.fz
    expect(delta).toBeGreaterThan(0)
    expect(delta).toBeLessThan(.16)
    previous = p
  }
  expect(field.breaking).toBe(0)
})
