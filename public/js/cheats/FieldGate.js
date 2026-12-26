// FR Yellow only. Call onFrame() from Core.onFrame at the VBlank interrupt,
// before advancing the CPU any further. Always create a new gate on state load.
export class FieldGate {
  constructor(memory) {
    this.memory = memory
    this.reset()
  }

  reset() {
    this.previous = 0
    this.samples = 0
  }

  idle() {
    const {core} = this.memory
    const read = address => this.memory.read(address)
    if (core.mask || read(0xd05b) || read(0xd05d) || read(0xd05e)) return false // battle, opponent, special battle
    if (read(0xcd6b) || read(0xcc57) || read(0xcd38)) return false // ignored buttons, game control, simulated input
    if (read(0xcfc9) || read(0xd52c) || read(0xda4a)) return false // step, moving direction, safari timeout
    if ((read(0xcd60) & 0x1d) || (read(0xd731) & 0x48) || (read(0xd732) & 0xf0)) return false
    if ((read(0xd734) & 0xa7) || (read(0xd736) & 0x5c) || (read(0xd737) & 0x0d) || (read(0xd73a) & 0xc7)) return false
    return true
  }

  onFrame() {
    const {module,handle} = this.memory.core
    const read = address => this.memory.read(address)
    // Interrupt vector, stack pointer, interrupted DelayFrame, return to OverworldLoop.
    if (module._emulator_get_PC(handle) !== 0x40 || module._emulator_get_SP(handle) !== 0xdffb ||
        read(0xdffb) !== 0x65 || read(0xdffc) !== 0x1e || read(0xdffe) !== 0x02 || !this.idle()) {
      this.reset()
      return
    }
    const phase = read(0xdffd)
    if (phase !== 0x45 && phase !== 0x48) {
      this.reset()
      return
    }
    this.samples = phase === this.previous ? 1 : Math.min(this.samples + 1, 3)
    this.previous = phase
  }

  get ready() {
    return this.samples === 3 && this.idle()
  }
}
