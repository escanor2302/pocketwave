import { BLOCK, SAMPLE_RATE } from './core.js'

export class Sound {
  volume = 0.65
  queue = new Set()
  next = 0
  gaps = 0
  blocks = 0

  // Call synchronously from a trusted gesture, before file or database awaits.
  unlock() {
    if (!this.context) {
      const ctx = this.context = new AudioContext({ latencyHint: 'interactive' })
      const filter = this.filter = ctx.createBiquadFilter()
      filter.type = 'highpass'
      filter.frequency.value = 25
      this.gain = ctx.createGain()
      this.gain.gain.value = this.volume
      filter.connect(this.gain).connect(ctx.destination)
    }
    if (this.context.state !== 'running') return this.context.resume()
    return Promise.resolve()
  }

  setVolume(value) {
    this.volume = value
    if (this.gain) this.gain.gain.setTargetAtTime(value, this.context.currentTime, 0.01)
  }

  clear() {
    for (const source of this.queue) source.stop()
    this.queue.clear()
    this.next = 0
  }

  pause() {
    this.clear()
    this.context?.suspend().catch(() => {})
  }

  push = bytes => {
    const ctx = this.context
    if (!ctx || ctx.state !== 'running') return
    const now = ctx.currentTime
    if (this.next < now + 0.002 || this.next > now + 0.14) {
      if (this.next) this.gaps++
      this.clear()
      this.next = now + 0.065
    }
    const buffer = ctx.createBuffer(2, BLOCK, SAMPLE_RATE)
    for (let channel = 0; channel < 2; channel++) {
      const output = buffer.getChannelData(channel)
      for (let i = 0; i < BLOCK; i++) output[i] = bytes[2 * i + channel] / 96
    }
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(this.filter)
    source.onended = () => this.queue.delete(source)
    this.queue.add(source)
    source.start(this.next)
    this.next += buffer.duration
    this.blocks++
  }
}
