// A fixed-size timing window. Sorting only touches preallocated scratch space.
export class OceanProfiler {
  private samples = new Float32Array(240)
  private sorted = new Float32Array(240)
  private count = 0
  private last = 0
  private total = 0
  private cpuTotal = 0
  private cpu = new Float32Array(240)

  record(now: number, cpu: number) {
    if (this.last > 0) {
      const i = this.count++ % this.samples.length
      this.total -= this.samples[i]!
      this.cpuTotal -= this.cpu[i]!
      this.samples[i] = now - this.last
      this.cpu[i] = cpu
      this.total += this.samples[i]!
      this.cpuTotal += this.cpu[i]!
    }
    this.last = now
  }

  snapshot() {
    const n = Math.min(this.count, this.samples.length)
    this.sorted.set(this.samples)
    this.sorted.sort()
    return {
      fps: n ? 1000*n / this.total : 0,
      p95: this.sorted[this.sorted.length - n + Math.ceil(n * .95) - 1] ?? 0,
      cpu: n ? this.cpuTotal / n : 0,
    }
  }
}
