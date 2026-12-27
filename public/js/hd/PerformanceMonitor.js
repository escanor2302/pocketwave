// Downshift only after sustained pressure. Never change CPU timing or the
// user's persisted target. A new explicit selection starts a fresh sample.
export class PerformanceMonitor {
  frames = 0
  costly = 0
  late = 0
  total = 0
  sample(ms, now) {
    this.total += ms
    if (ms > 9) ++this.costly
    if (now - this.last > 23 && now - this.last < 100) ++this.late
    this.last = now
    if (++this.frames < 120) return false
    const reduce = this.costly >= 24 || this.total > 840 || (this.late > 40 && this.total > 240)
    this.total = this.frames = this.costly = this.late = 0
    return reduce
  }
}
