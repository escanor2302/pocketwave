// One Emscripten instance per session. The C wrapper stores global joypad state.
export const CORE_VERSION = 'binjgb-666cb0c8-48k'
export const CLOCK = 4194304
export const FRAME_TICKS = 70224
export const SAMPLE_RATE = 48000
export const BLOCK = 1024
export const BUTTONS = ['right', 'left', 'up', 'down', 'A', 'B', 'select', 'start']
const supported = [0, 1, 2, 3, 5, 6, 8, 9, 15, 16, 17, 18, 19, 25, 26, 27, 28, 29, 30, 255]
const hasBattery = [3, 6, 9, 16, 19, 27, 30, 255]

export function checkSize(size) {
  if (size < 32768 || size > 8388608 || size % 32768) {
    throw new Error('Taille de ROM incorrecte. Choisissez un fichier .gb ou .gbc non compressé, de 32 Kio à 8 Mio.')
  }
}

export async function readLocalFile(file) {
  try {
    return new Uint8Array(await file.arrayBuffer())
  } catch {
    // A provider-backed File can fail on the Blob API while FileReader still works.
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(new Uint8Array(reader.result))
      reader.onerror = reader.onabort = () => reject(new Error('Fichier inaccessible. Copiez-le sur l’appareil dans Fichiers et réessayez.'))
      reader.readAsArrayBuffer(file)
    })
  }
}

export async function inspectRom(file) {
  if (!/\.gbc?$/i.test(file.name)) throw new Error('Choisissez une ROM .gb ou .gbc.')
  checkSize(file.size)
  const bytes = await readLocalFile(file)
  let header = 0
  for (let i = 0x134; i <= 0x14c; i++) header = (header - bytes[i] - 1) & 255
  if (bytes[0x14d] !== header) throw new Error('En-tête de ROM invalide. Vérifiez le fichier.')
  const sizeCode = bytes[0x148]
  if (sizeCode > 8 || bytes.length !== (32768 << sizeCode) || bytes[0x149] > 5) {
    throw new Error('ROM tronquée ou taille mémoire incompatible avec son en-tête.')
  }
  if (!supported.includes(bytes[0x147])) throw new Error('Ce type de cartouche n’est pas pris en charge.')
  const checksum = bytes[0x14e] * 256 + bytes[0x14f]
  let sum = -bytes[0x14e] - bytes[0x14f]
  for (const byte of bytes) sum += byte
  const warning = checksum !== 0 && checksum !== (sum & 65535)
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  const id = Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('')
  const name = file.name.replace(/\.gbc?$/i, '').trim().slice(0, 100) || 'Sans titre'
  const model = [0x80, 0xc0].includes(bytes[0x143]) ? 'GBC' : 'GB'
  return { meta: { id, name, model, size: bytes.length, added: Date.now() }, bytes, warning }
}

let compiled
export async function createModule() {
  compiled ??= fetch(new URL('../vendor/binjgb/binjgb.wasm', import.meta.url))
    .then(response => {
      if (!response.ok) throw new Error('Le moteur est indisponible. Reconnectez-vous pour réinstaller le cache.')
      return response.arrayBuffer()
    }).then(data => WebAssembly.compile(data))
    .catch(error => { compiled = null; throw error })
  const binary = await compiled
  return globalThis.Binjgb({
    print() {}, printErr() {},
    instantiateWasm(imports, receive) {
      const instance = new WebAssembly.Instance(binary, imports)
      receive(instance)
      return instance.exports
    }
  })
}

export class Core {
  constructor(module, bytes) {
    this.module = module
    checkSize(bytes.length)
    const pointer = module._malloc(bytes.length)
    if (!pointer) throw new Error('Mémoire insuffisante pour la ROM.')
    this.romPointer = pointer
    this.romSize = bytes.length
    module.HEAPU8.set(bytes, pointer)
    // Ownership of the ROM allocation passes to emulator_new.
    const e = this.handle = module._emulator_new_simple(pointer, bytes.length, SAMPLE_RATE, BLOCK, 0)
    if (!e) throw new Error('Le moteur n’a pas pu lire cette cartouche.')
    this.resetJoypad()
    this.mask = 0
    this.pixels = new Uint8ClampedArray(module.HEAPU8.buffer, module._get_frame_buffer_ptr(e), 160 * 144 * 4)
    this.audio = new Uint8Array(module.HEAPU8.buffer, module._get_audio_buffer_ptr(e), BLOCK * 2)
    this.state = this.file(module._state_file_data_new(e), 'state')
    if (hasBattery.includes(bytes[0x147])) {
      this.ram = this.file(module._ext_ram_file_data_new(e), 'ext_ram')
      if (!this.ram.size) this.ram = null
    }
  }

  // Reuse both file buffers. Never retain a view into the heap in IndexedDB.
  file(pointer, kind) {
    const m = this.module
    const size = m._get_file_data_size(pointer)
    const data = new Uint8Array(m.HEAPU8.buffer, m._get_file_data_ptr(pointer), size)
    return {
      size,
      read: () => {
        if (m['_emulator_write_' + kind](this.handle, pointer)) throw new Error('Lecture de la mémoire impossible.')
        return data.slice()
      },
      load: bytes => {
        if (!(bytes instanceof Uint8Array) || bytes.length !== size) {
          throw new Error('Sauvegarde incompatible. Taille attendue de ' + size + ' octets.')
        }
        data.set(bytes)
        if (m['_emulator_read_' + kind](this.handle, pointer)) throw new Error('Sauvegarde endommagée.')
      }
    }
  }

  get ticks() { return this.module._emulator_get_ticks_f64(this.handle) }
  get ramChanged() { return Boolean(this.module._emulator_was_ext_ram_updated(this.handle)) }

  resetJoypad() {
    // The upstream callback logs input for rewind. Bound that unused history.
    const m = this.module
    if (this.pad) m._joypad_delete(this.pad)
    this.pad = m._joypad_new()
    m._emulator_set_default_joypad_callback(this.handle, this.pad)
    this.changes = 0
  }

  setButtons(mask) {
    if (mask === this.mask) return
    if (++this.changes > 3500) this.resetJoypad()
    BUTTONS.forEach((name, bit) => {
      this.module['_set_joyp_' + name](this.handle, (mask >> bit) & 1)
    })
    this.mask = mask
  }

  advance(target, onAudio) {
    let frames = 0
    for (let i = 0; i < 128; i++) {
      const events = this.module._emulator_run_until_f64(this.handle, target)
      if (events & ~7) throw new Error('Instruction invalide. La ROM est peut-être corrompue.')
      if (events & 1) {
        frames++
        this.onFrame?.()
      }
      if (events & 2) onAudio?.(this.audio)
      if (events & 4) return frames
    }
    throw new Error('Le moteur ne progresse plus. Vérifiez la ROM.')
  }

  dispose() {
    this.onFrame = null
    // The instance has no outside references after this session is dropped.
    this.module._joypad_delete(this.pad)
    this.module._emulator_delete(this.handle)
  }
}
