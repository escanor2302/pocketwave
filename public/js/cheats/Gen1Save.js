// International Generation I SRAM. See pret/pokeyellow, engine/menus/save.asm
// and PKHeX.Core/Saves/SAV1.cs. All multibyte Pokémon fields are big-endian.
const PLAYER = 0x2598
const PLAYER_ID = 0x2605
const CURRENT_BOX = 0x284c
const PARTY = 0x2f2c
const ACTIVE = 0x30c0
const MAIN_SUM = 0x3523
const BOX_SIZE = 0x462
const BOX_BANKS = [0x4000, 0x6000]
const BOXES_PER_BANK = 6
const INITIALIZED = 0x80

function checksum(bytes, start, end) {
  let sum = 0
  for (let i = start; i < end; i++) sum += bytes[i]
  return ~sum & 0xff
}

function checkSums(bytes, write) {
  function check(start, end, address) {
    const value = checksum(bytes, start, end)
    if (write) bytes[address] = value
    return bytes[address] === value
  }
  if (!check(PLAYER, MAIN_SUM, MAIN_SUM)) return false
  if (bytes[CURRENT_BOX] & INITIALIZED) {
    for (const bank of BOX_BANKS) {
      const end = bank + BOX_SIZE * BOXES_PER_BANK
      if (!check(bank, end, end)) return false
      for (let i = 0; i < BOXES_PER_BANK; i++) {
        const start = bank + i * BOX_SIZE
        if (!check(start, start + BOX_SIZE, end + 1 + i)) return false
      }
    }
  }
  return true
}

function validSize(bytes) {
  return bytes instanceof Uint8Array && bytes.length === 0x8000
}

export function updateChecksums(bytes) {
  if (!validSize(bytes)) throw new Error('Une sauvegarde de 32 Kio est nécessaire.')
  checkSums(bytes, true)
  return bytes
}

export function currentBox(bytes) {
  return bytes[CURRENT_BOX] & 0x7f
}

function bankAddress(box) {
  return BOX_BANKS[Math.floor(box / BOXES_PER_BANK)] + BOX_SIZE * (box % BOXES_PER_BANK)
}

function location(bytes, box) {
  if (box === -1) return PARTY
  if (box === currentBox(bytes)) return ACTIVE
  return (bytes[CURRENT_BOX] & INITIALIZED) ? bankAddress(box) : null
}

function capacity(box) {
  return box === -1 ? 6 : 20
}

export function verifySave(bytes) {
  if (!validSize(bytes) || currentBox(bytes) > 11 || !checkSums(bytes, false)) return false
  if (bytes[PLAYER] === 0x50 || !bytes.subarray(PLAYER, PLAYER + 11).includes(0x50)) return false
  for (let box = -1; box < 12; box++) {
    const start = location(bytes, box)
    if (start === null) continue
    const count = bytes[start]
    if (count > capacity(box) || bytes[start + 1 + count] !== 0xff) return false
    const records = start + 2 + capacity(box)
    for (let i = 0; i < count; i++) {
      const species = bytes[start + 1 + i]
      if (!species || species > 190 || species !== bytes[records + i * (box === -1 ? 44 : 33)]) return false
    }
  }
  return true
}

export function newRecord(bytes) {
  const data = new Uint8Array(44)
  data.set(bytes.subarray(PLAYER_ID, PLAYER_ID + 2), 12)
  return { data, trainer: bytes.slice(PLAYER, PLAYER + 11) }
}

// Each list packs up to N records followed by N trainer names and N nicknames.
function layout(bytes, box) {
  const start = location(bytes, box)
  if (start === null) return null
  const size = box === -1 ? 44 : 33
  const records = start + 2 + capacity(box)
  const trainers = records + size * capacity(box)
  const names = trainers + 11 * capacity(box)
  return { start, size, records, trainers, names }
}

export function readRecords(bytes, box) {
  const list = layout(bytes, box)
  if (!list) return []
  const { start, size, records, trainers, names } = list
  return Array.from({ length: bytes[start] }, (_, index) => {
    const offset = records + index * size
    // A 44-byte working copy also accommodates a withdrawal from the PC.
    const data = new Uint8Array(44)
    data.set(bytes.subarray(offset, offset + size))
    const trainer = bytes.slice(trainers + 11 * index, trainers + 11 * (index + 1))
    const name = bytes.slice(names + 11 * index, names + 11 * (index + 1))
    return { data, trainer, name }
  })
}

export function writeRecords(bytes, box, list) {
  if (list.length > capacity(box)) throw new Error(box === -1 ? 'Équipe complète.' : 'Boîte pleine.')
  if (location(bytes, box) === null) {
    // As in the game's first box switch, mark only the external headers empty.
    // The active box lives in the main save and its external slot stays empty.
    for (let i = 0; i < 12; i++) bytes.set([0, 0xff], bankAddress(i))
    bytes[CURRENT_BOX] |= INITIALIZED
  }
  const { start, size, records, trainers, names } = layout(bytes, box)
  bytes[start] = list.length
  bytes[start + 1 + list.length] = 0xff
  for (const [index, { data, trainer, name }] of list.entries()) {
    bytes[start + 1 + index] = data[0]
    bytes.set(data.subarray(0, size), records + index * size)
    bytes.set(trainer, trainers + index * 11)
    bytes.set(name, names + index * 11)
  }
}
