export interface Summary {
  frames: number
  elapsedMs: number
  fps: number
  medianMs: number
  p95Ms: number
  cpuMeanMs: number
}

// One foreground measurement, bounded by the caller's sample duration.
export class FrameProfiler {
  private previous: number | undefined
  private intervals: number[] = []
  private cpuTotal = 0
  elapsedMs = 0

  record(timestamp: number, cpuMs: number) {
    if (this.previous !== undefined) {
      const dt = timestamp - this.previous
      if (dt <= 0) return
      this.intervals.push(dt)
      this.elapsedMs += dt
      this.cpuTotal += cpuMs
    }
    this.previous = timestamp
  }

  summary(): Summary | undefined {
    const frames = this.intervals.length
    if (!frames) return
    const sorted = this.intervals.slice().sort((a, b) => a - b)
    const percentile = (fraction: number) => sorted[Math.ceil(frames * fraction) - 1]!
    return {
      frames,
      elapsedMs: this.elapsedMs,
      fps: frames * 1000 / this.elapsedMs,
      medianMs: percentile(0.5),
      p95Ms: percentile(0.95),
      cpuMeanMs: this.cpuTotal / frames,
    }
  }
}
