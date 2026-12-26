import { CORE_VERSION } from '../core.js'
import { checksum, library, transact, validState } from '../storage.js'

export class SaveBackupManager {
  constructor(id, core) {
    this.id = id
    this.core = core
  }

  list() {
    return library.save(this.id, 'safety').then(records => records || [])
  }

  async capture(reason) {
    const { id, core } = this
    const bytes = core.state.read()
    const ram = core.ram?.read()
    const record = {
      version: CORE_VERSION, id, reason, date: Date.now(),
      bytes, checksum: checksum(bytes), ram, ramChecksum: ram && checksum(ram)
    }
    // Rotate inside one IndexedDB transaction. Keep the oldest baseline
    // permanently until the user removes this game.
    await transact('saves', 'readwrite', open => {
      const store = open('saves')
      const key = [id, 'safety']
      const request = store.get(key)
      request.onsuccess = () => {
        const records = request.result || []
        if (records.length >= 8) records.splice(6, records.length - 7)
        records.unshift(record)
        store.put(records, key)
      }
    })
    return record
  }

  verify(record) {
    if (!validState(record, this.id, this.core.state.size) ||
        (this.core.ram && (!(record.ram instanceof Uint8Array) ||
          record.ram.length !== this.core.ram.size || checksum(record.ram) !== record.ramChecksum))) {
      throw new Error('Copie de secours endommagée. Choisissez une autre date.')
    }
    return record
  }
}
