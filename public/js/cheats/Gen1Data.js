// Only for the French Yellow cartridge selected by RomProfileRegistry.
// No game tables are bundled. These offsets were checked against that exact ROM.
// Format references: pret/pokeyellow, data/pokemon/{base_stats,evos_moves}.asm,
// data/moves/{moves,tmhm_moves}.asm and Bulbapedia, Character encoding (Generation I).
const DEX_ORDER = 0x41036
const SPECIES_NAMES = 0xe8000
const BASE_STATS = 0x383de
const MOVE_NAMES = 0xbc000
const MOVE_RECORDS = 0x38000
const TRAINER_NAMES = 0x3997e
const MACHINES = 0x1233c
const LEARNSETS = 0x3b1e8
const BANK = LEARNSETS & ~0x3fff

const alphabet = []
for (const [offset, characters] of [
  [0x7f, ' ABCDEFGHIJKLMNOPQRSTUVWXYZ():;[]'],
  [0xa0, 'abcdefghijklmnopqrstuvwxyzàèéùßçÄÖÜäöüëïâôûêî'],
  [0xe0, "'"], [0xe3, '-+'], [0xe6, '?!.'], [0xef, '♂'], [0xf1, '×./,♀0123456789']
]) {
  for (const [index, char] of Array.from(characters).entries()) alphabet[offset + index] = char
}

export function decodeText(bytes) {
  let value = ''
  for (const byte of bytes) {
    if (byte === 0x50) break
    value += alphabet[byte] ?? '�'
  }
  return value
}

export function encodeNickname(name) {
  if (typeof name !== 'string') throw new Error('Surnom manquant.')
  const chars = Array.from(name.normalize('NFC').replaceAll('’', "'"))
  if (!name.trim() || chars.length > 10) throw new Error('Le surnom doit contenir 1 à 10 caractères.')
  const bytes = new Uint8Array(11).fill(0x50)
  for (const [index, char] of chars.entries()) {
    const byte = alphabet.indexOf(char)
    if (byte < 0) throw new Error('Caractère non disponible dans ce jeu français.')
    bytes[index] = byte
  }
  return bytes
}

function check(condition) {
  if (!condition) throw new Error('Tables de la ROM Jaune française invalides.')
}

export function readMoves(rom) {
  let offset = MOVE_NAMES
  return Array.from({ length: 165 }, (_, index) => {
    const end = rom.indexOf(0x50, offset)
    const pp = rom[MOVE_RECORDS + index * 6 + 5]
    check(end > offset && end - offset <= 16 && pp >= 5 && pp <= 40)
    const name = decodeText(rom.subarray(offset, end))
    offset = end + 1
    return { id: index + 1, name, pp }
  })
}

export function readTrainerTypes(rom) {
  let offset = TRAINER_NAMES
  // Only ordinary trainer classes, never story-dependent encounters.
  return Array.from({ length: 8 }, (_, index) => {
    const end = rom.indexOf(0x50, offset)
    check(end > offset && end - offset <= 16)
    const name = decodeText(rom.subarray(offset, end)).toUpperCase()
    offset = end + 1
    return { type: index + 1, name }
  })
}

function readLearnset(rom, id, base) {
  const address = LEARNSETS + 2 * (id - 1)
  const pointer = rom[address] | (rom[address + 1] << 8)
  check(pointer >= 0x4000 && pointer < 0x8000)
  let cursor = BANK + pointer - 0x4000
  const limit = BANK + 0x4000
  const evolutions = []
  while (rom[cursor]) {
    const method = rom[cursor]
    check(method <= 3 && cursor + 4 < limit)
    const level = method === 1 ? rom[cursor + 1] : 1
    cursor += method === 2 ? 4 : 3
    evolutions.push({ id: rom[cursor - 1], level })
  }
  cursor++
  const learnset = []
  for (const move of base.subarray(15, 19)) {
    check(move <= 165)
    if (move) learnset.push({ level: 1, move })
  }
  while (rom[cursor]) {
    const level = rom[cursor++]
    const move = rom[cursor++]
    check(cursor < limit && level <= 100 && move >= 1 && move <= 165)
    learnset.push({ level, move })
  }
  check(cursor < limit && learnset.length)
  const machines = []
  for (let bit = 0; bit < 55; bit++) {
    if (base[20 + (bit >> 3)] & (1 << (bit & 7))) {
      const move = rom[MACHINES + bit]
      check(move >= 1 && move <= 165)
      machines.push(move)
    }
  }
  return { learnset, machines, evolutions }
}

export function readSpecies(rom) {
  check(rom instanceof Uint8Array && rom.length === 0x100000 &&
    String.fromCharCode(...rom.subarray(0x134, 0x143)) === 'POKEMON YELAPSF')
  const records = new Map()
  for (let id = 1; id <= 190; id++) {
    const dex = rom[DEX_ORDER + id - 1]
    if (!dex) continue
    const start = BASE_STATS + 28 * (dex - 1)
    const base = rom.subarray(start, start + 28)
    check(dex <= 151 && base[0] === dex && !records.has(dex) && [0, 3, 4, 5].includes(base[19]))
    const offset = SPECIES_NAMES + 10 * (id - 1)
    const name = decodeText(rom.subarray(offset, offset + 10))
    check(name && !name.includes('�'))
    records.set(dex, {
      id, dex, name, growth: base[19], base: Array.from(base.subarray(1, 6)),
      types: [base[6], base[7]], catchRate: base[8], ...readLearnset(rom, id, base)
    })
  }
  check(records.size === 151)
  return Array.from(records.values()).sort((a, b) => a.dex - b.dex)
}
