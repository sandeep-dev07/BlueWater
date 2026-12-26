// Analytic motion can seek directly to any time without integrating a trajectory.
export class OceanClock {
  paused = false
  seconds = 0
  rate = 1
  private previous: number | undefined

  seek(seconds: number) {
    this.seconds = Math.max(0, seconds)
    this.previous = undefined
  }

  advance(now: number) {
    if (!this.paused && this.previous !== undefined) {
      this.seconds += (now - this.previous) * this.rate / 1000
    }
    this.previous = now
    return this.seconds
  }
}
