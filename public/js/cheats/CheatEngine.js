import { parseGameShark } from './GameSharkParser.js'
import { parseGameGenie } from './GameGenieParser.js'

export const MAX_IMPORT_BYTES = 256 * 1024
const FORMAT = 'pocketwave-codes'
const MAX_CODES = 128
const MAX_LINES = 256

function isRecord(entry, keys) {
  return entry && typeof entry === 'object' && !Array.isArray(entry) &&
    Object.keys(entry).length === keys.length && keys.every(key => Object.hasOwn(entry, key))
}

function normalize(entry) {
  if (!isRecord(entry, ['name', 'code', 'enabled']) ||
      typeof entry.name !== 'string' || typeof entry.code !== 'string' || typeof entry.enabled !== 'boolean') {
    throw new Error('Entrée de triche incorrecte.')
  }
  const name = entry.name.trim()
  if (!name || name.length > 64 || /[\x00-\x1f\x7f\u2028-\u202e\u2066-\u2069]/.test(name)) {
    throw new Error('Donnez un nom de 1 à 64 caractères sur une ligne.')
  }
  if (!entry.code.trim() || entry.code.length > 1024) throw new Error('Saisissez un code de 1 à 1 024 caractères.')
  const lines = entry.code.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  const code = lines.join('\n').replace(/[a-f]/g, digit => digit.toUpperCase())
  return Object.freeze({ name, code, enabled: entry.enabled })
}

function conflict(previous, address) {
  const hex = address.toString(16).toUpperCase().padStart(4, '0')
  throw new Error('Conflit avec « ' + previous.name + ' » en ' + hex + '.')
}

function planRam(ram, line, memory, entry) {
  const { address, value, bank } = parseGameShark(line)
  if (bank !== null && !memory.color) throw new Error('Cette banque de mémoire nécessite un jeu GBC.')
  if (!entry.enabled) return
  const writes = ram.get(address) ?? []
  for (const previous of writes) {
    if (bank !== null && previous.bank !== null && previous.bank !== bank) continue
    if (previous.value !== value) conflict(previous, address)
    if (previous.bank === bank) return
  }
  writes.push({ name: entry.name, address, value, bank })
  ram.set(address, writes)
}

function planRom(rom, line, memory, entry) {
  const { address, value, compare } = parseGameGenie(line)
  if (!entry.enabled) return
  // 0000–3FFF is the fixed bank. 4000–7FFF can map each switchable bank.
  const end = address < 0x4000 ? 0x4000 : memory.romSize
  let matches = 0
  for (let offset = address; offset < end; offset += 0x4000) {
    const original = memory.readOriginal(offset)
    if (compare !== null && compare !== original) continue
    const previous = rom.get(offset)
    if (previous && previous.value !== value) conflict(previous, address)
    rom.set(offset, { name: entry.name, value })
    matches++
  }
  if (!matches) throw new Error('Game Genie incompatible avec cette ROM. Aucun octet d’origine ne correspond.')
}

export class CheatEngine {
  constructor(memory, romId) {
    this.memory = memory
    this.romId = romId
    this.codes = Object.freeze([])
    this.patches = new Set()
    this.writes = []
  }

  // Build a complete transaction before touching any byte of the running game.
  plan(codes) {
    if (!Array.isArray(codes) || codes.length > MAX_CODES) throw new Error('Liste incorrecte ou supérieure à 128 triches.')
    const rom = new Map()
    const ram = new Map()
    const entries = Object.freeze(Array.from(codes, normalize))
    let total = 0
    for (const entry of entries) {
      const lines = entry.code.split('\n')
      total += lines.length
      if (total > MAX_LINES) throw new Error('Limite de 256 lignes par jeu dépassée.')
      lines.forEach((line, index) => {
        try {
          if (line.length === 8) planRam(ram, line, this.memory, entry)
          else planRom(rom, line, this.memory, entry)
        } catch (error) {
          throw new Error('« ' + entry.name + ' », ligne ' + (index + 1) + '. ' + error.message)
        }
      })
    }
    return { entries, ram, rom }
  }

  targets(codes = this.codes) {
    const { ram, rom } = this.plan(codes)
    return { ram: new Set(ram.keys()), rom: new Set(rom.keys()) }
  }

  setCodes(codes) {
    const { entries, ram, rom } = this.plan(codes)
    const patches = new Set(rom.keys())
    const writes = Array.from(ram.values()).flat()
    for (const offset of this.patches) {
      if (!rom.has(offset)) this.memory.writeRom(offset, this.memory.readOriginal(offset))
    }
    for (const [offset, patch] of rom) this.memory.writeRom(offset, patch.value)
    this.patches = patches
    this.writes = writes
    this.codes = entries
    return entries
  }

  frame() {
    for (const { address, value, bank } of this.writes) this.memory.write(address, value, bank)
  }

  disableAll() {
    return this.setCodes(this.codes.map(entry => ({ ...entry, enabled: false })))
  }

  dispose() {
    this.setCodes([])
  }

  exportCodes() {
    return JSON.stringify({ format: FORMAT, version: 1, romId: this.romId, codes: this.codes }, null, 2)
  }

  // Import is a dry run. The caller must commit through the same backup path as a manual edit.
  importCodes(text) {
    if (typeof text !== 'string' || text.length > MAX_IMPORT_BYTES) throw new Error('Liste de triches trop volumineuse.')
    let data
    try { data = JSON.parse(text) } catch { throw new Error('Fichier JSON illisible.') }
    if (!isRecord(data, ['format', 'version', 'romId', 'codes']) ||
        data.format !== FORMAT || data.version !== 1) throw new Error('Ce fichier ne contient pas une liste Pocketwave compatible.')
    if (data.romId !== this.romId) throw new Error('Cette liste appartient à une autre ROM.')
    if (!Array.isArray(data.codes) || data.codes.length > MAX_CODES) throw new Error('Liste de triches invalide.')
    const disabled = Array.from(data.codes, entry => ({ ...normalize(entry), enabled: false }))
    return this.plan(disabled).entries
  }
}
