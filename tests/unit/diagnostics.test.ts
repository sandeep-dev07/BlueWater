import { describe, expect, it } from 'vitest'
import { FrameProfiler } from '../../src/core/profiler'
import { classifyAdapter, cleanLabel } from '../../src/core/adapter'

describe('frame measurements', () => {
  it('counts complete intervals, retaining stalls and ignoring duplicate timestamps', () => {
    const profiler = new FrameProfiler()
    profiler.record(700, 90)
    expect(profiler.summary()).toBeUndefined()
    for (let i = 1; i <= 18; i++) profiler.record(700 + i * 10, 1)
    profiler.record(880, 12)
    profiler.record(900, 1)
    profiler.record(1100, 3)
    expect(profiler.summary()).toEqual({
      frames: 20, elapsedMs: 400, fps: 50, medianMs: 10, p95Ms: 20, cpuMeanMs: 1.1,
    })
  })
})

describe('adapter evidence', () => {
  it('prioritizes software signatures and treats ambiguous or redacted names conservatively', () => {
    expect(classifyAdapter('ANGLE (NVIDIA, SwiftShader)')).toBe('Software')
    expect(classifyAdapter('Microsoft Basic Render Driver')).toBe('Software')
    expect(classifyAdapter('nvidia', true)).toBe('Fallback · unverified')
    expect(classifyAdapter('', false)).toBe('Unknown')
    expect(classifyAdapter('nvidia ada', false)).toBe('Hardware')
    expect(classifyAdapter('ANGLE (Intel, Intel Graphics)')).toBe('Hardware')
  })

  it('removes adapter IDs from ANGLE labels', () => {
    expect(cleanLabel('GPU (0x00000abc) D3D11')).toBe('GPU D3D11')
  })
})
