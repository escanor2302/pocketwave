import { CORE_VERSION } from './core.js'

const databaseName = 'pocketwave:' + new URL('../', import.meta.url).pathname
let database

export function connect() {
  if (database) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1)
    request.onupgradeneeded = () => {
      for (const name of ['games', 'roms', 'saves', 'settings']) request.result.createObjectStore(name)
    }
    request.onsuccess = () => {
      const db = database = request.result
      db.onversionchange = () => db.close()
      db.onclose = () => { if (database === db) database = null }
      resolve()
    }
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Fermez les autres fenêtres de Pocketwave.'))
  })
}

// Start writes immediately, including when a page is being backgrounded.
export function transact(stores, mode, action) {
  if (!database) return connect().then(() => transact(stores, mode, action))
  return new Promise((resolve, reject) => {
    const tx = database.transaction(stores, mode)
    tx.onabort = () => reject(tx.error || new Error('Écriture interrompue. Vérifiez le stockage.'))
    try {
      const request = action(name => tx.objectStore(name))
      tx.oncomplete = () => resolve(request?.result)
    } catch (error) {
      tx.abort()
      reject(error)
    }
  })
}

const get = (store, key) => transact(store, 'readonly', open => open(store).get(key))
const keys = id => IDBKeyRange.bound([id, ''], [id, '\uffff'])

// Detect accidental corruption before restoring an internal C structure.
const table = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0)
  return value
})
export function checksum(bytes) {
  let value = 0xffffffff
  for (let i = 0; i < bytes.length; i++) value = table[(value ^ bytes[i]) & 255] ^ (value >>> 8)
  return (value ^ 0xffffffff) >>> 0
}

export function validState(state, id, size) {
  return state?.version === CORE_VERSION && state.id === id && state.bytes instanceof Uint8Array
    && state.bytes.length === size && checksum(state.bytes) === state.checksum
}

export const library = {
  list: () => transact('games', 'readonly', open => open('games').getAll()),
  rom: id => get('roms', id),
  save: (id, slot) => get('saves', [id, slot]),
  setting: key => get('settings', key),
  set: (key, value) => transact('settings', 'readwrite', open => open('settings').put(value, key)),
  add(meta, bytes) {
    return transact(['games', 'roms'], 'readwrite', open => {
      open('games').put(meta, meta.id)
      open('roms').put(bytes, meta.id)
    })
  },
  remove(id) {
    return transact(['games', 'roms', 'saves', 'settings'], 'readwrite', open => {
      for (const prefix of ['codes:', 'trainer:', 'graphics:', 'packs:']) open('settings').delete(prefix + id)
      open('settings').delete(IDBKeyRange.bound(['texture', id, ''], ['texture', id, '\uffff']))
      open('games').delete(id)
      open('roms').delete(id)
      open('saves').delete(keys(id))
    })
  },
  checkpoint(id, core, slot = 'auto', codes) {
    const bytes = core.state.read()
    const state = { id, version: CORE_VERSION, date: Date.now(), bytes, checksum: checksum(bytes) }
    const ram = core.ram?.read()
    return transact(['saves', 'settings'], 'readwrite', open => {
      if (codes) open('settings').put(codes, 'codes:' + id)
      const store = open('saves')
      store.put(state, [id, 'auto'])
      if (slot !== 'auto') store.put(state, [id, slot])
      if (ram) store.put(ram, [id, 'ram'])
    })
  }
}

export async function storageStatus(request = false) {
  const storage = navigator.storage
  let protectedStorage = false
  let low = false
  try {
    protectedStorage = request ? await storage?.persist?.() : await storage?.persisted?.()
    const result = await storage?.estimate?.()
    low = result && result.quota - result.usage < 16 * 1024 * 1024
  } catch { /* Safari may withhold estimates. */ }
  if (low) return 'Espace presque saturé. Exportez vos sauvegardes avant de continuer.'
  return protectedStorage
    ? 'Stockage persistant accordé. Conservez une copie de vos sauvegardes dans Fichiers.'
    : 'iOS peut effacer les données locales en cas de manque d’espace. Exportez régulièrement vos sauvegardes.'
}
