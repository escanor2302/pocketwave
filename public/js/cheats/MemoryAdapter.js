function checkIndex(index, start, end) {
  if (!Number.isInteger(index) || index < start || index >= end) {
    throw new RangeError('Accès mémoire en dehors de la plage autorisée.')
  }
}

// Keep cheats away from cartridge RAM, mapper registers and I/O. ROM offsets
// refer only to the copy owned by the active emulator, never to the user's file.
export class MemoryAdapter {
  constructor(core) {
    this.core = core
    this.romSize = core.romSize
    checkIndex(core.romPointer, 1, core.module.HEAPU8.length - this.romSize + 1)
    this.originalBytes = new Map()
    this.color = [0x80, 0xc0].includes(this.readRom(0x143))
  }

  read(address) {
    checkIndex(address, 0xc000, 0xe000)
    return this.core.module._emulator_read_mem(this.core.handle, address)
  }

  write(address, value, bank = null) {
    checkIndex(value, 0, 256)
    checkIndex(address, 0xc000, 0xe000)
    const { module, handle } = this.core
    if (bank === null) {
      module._emulator_write_mem(handle, address, value)
      return
    }
    // Banked GameShark codes must not change the game's active WRAM bank.
    checkIndex(bank, 1, 8)
    if (!this.color || address < 0xd000) throw new Error('Banque de mémoire GBC incompatible.')
    const base = module._emulator_get_wram_ptr(handle)
    checkIndex(base, 1, module.HEAPU8.length - 0x8000 + 1)
    module.HEAPU8[base + bank * 0x1000 + address - 0xd000] = value
  }

  readRom(offset) {
    checkIndex(offset, 0, this.romSize)
    return this.core.module.HEAPU8[this.core.romPointer + offset]
  }

  // Keep the original value visible to Game Genie comparison checks even
  // when a preset has already patched the same byte.
  readOriginal(offset) {
    return this.originalBytes.get(offset) ?? this.readRom(offset)
  }

  writeRom(offset, value) {
    checkIndex(offset, 0, this.romSize)
    checkIndex(value, 0, 256)
    const original = this.readOriginal(offset)
    if (original === value) this.originalBytes.delete(offset)
    else this.originalBytes.set(offset, original)
    this.core.module.HEAPU8[this.core.romPointer + offset] = value
  }
}
