// French Yellow SRAM layout. The caller checks the ROM profile and handles
// the save checksum and backup as part of the shared commit transaction.
const pockets = {
  bag: { start: 0x25c9, capacity: 20 },
  pc: { start: 0x27e6, capacity: 50 }
}
const moneyStart = 0x25f3
const storyItems = new Set([
  0x05, 0x06, 0x1f, 0x29, 0x2a, 0x2b, 0x2d, 0x30, 0x3f, 0x40,
  0x45, 0x46, 0x47, 0x48, 0x49, 0x4a, 0x4b, 0x4c, 0x4d, 0x4e
])

export function itemKind(id) {
  if (!Number.isInteger(id)) return null
  if (id >= 0xc4 && id <= 0xc8) return 'hm'
  if (id >= 0xc9 && id <= 0xfa) return 'tm'
  if (storyItems.has(id)) return 'story'
  // Exclude badge aliases, Safari-only and unused IDs, coins and floor names.
  if ((id >= 1 && id <= 4) || (id >= 0x0a && id <= 0x14) ||
      (id >= 0x1d && id <= 0x28) || (id >= 0x2e && id <= 0x31) ||
      (id >= 0x33 && id <= 0x3a) || (id >= 0x3c && id <= 0x44) ||
      (id >= 0x4f && id <= 0x53)) return 'item'
  return null
}

function checkQuantity(id, quantity) {
  const kind = itemKind(id)
  if (!kind) throw new Error('Cet objet est incompatible avec Pokémon Jaune.')
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
    throw new RangeError('La quantité doit être comprise entre 1 et 99.')
  }
  if ((kind === 'hm' || kind === 'story') && quantity !== 1) {
    throw new RangeError('Cet objet est limité à un exemplaire.')
  }
}

function readPocket(bytes, { start, capacity }) {
  const count = bytes[start]
  if (count > capacity || bytes[start + 1 + count * 2] !== 0xff) {
    throw new Error('Inventaire invalide. Vérifiez la sauvegarde du jeu.')
  }
  return Array.from({ length: count }, (_, index) => {
    const id = bytes[start + 1 + index * 2]
    const quantity = bytes[start + 2 + index * 2]
    checkQuantity(id, quantity)
    return { id, quantity, locked: storyItems.has(id) || itemKind(id) === 'hm' }
  })
}

function readMoney(bytes) {
  let value = 0
  for (const byte of bytes.subarray(moneyStart, moneyStart + 3)) {
    const high = byte >> 4
    const low = byte & 15
    if (high > 9 || low > 9) throw new Error('Le montant enregistré est invalide.')
    value = value * 100 + high * 10 + low
  }
  return value
}

export class InventoryEditor {
  #original
  #pockets
  #money

  constructor(bytes) {
    if (!(bytes instanceof Uint8Array) || bytes.length !== 32768) {
      throw new Error('Une sauvegarde native de 32 Kio est nécessaire.')
    }
    this.#original = new Uint8Array(bytes)
    this.#money = readMoney(bytes)
    this.#pockets = { bag: readPocket(bytes, pockets.bag), pc: readPocket(bytes, pockets.pc) }
  }

  get money() {
    return this.#money
  }

  setMoney(value) {
    if (!Number.isInteger(value) || value < 0 || value > 999999) {
      throw new RangeError('Le montant doit être compris entre 0 et 999 999.')
    }
    this.#money = value
  }

  #slots(pocket) {
    if (pocket !== 'bag' && pocket !== 'pc') throw new Error('Inventaire inconnu.')
    return this.#pockets[pocket]
  }

  list(pocket) {
    return this.#slots(pocket).map(slot => ({ ...slot }))
  }

  add(pocket, id, quantity) {
    const slots = this.#slots(pocket)
    checkQuantity(id, quantity)
    if (storyItems.has(id)) throw new Error('Cet objet est lié à la progression du jeu.')
    if (itemKind(id) === 'hm' && Object.values(this.#pockets).some(list => list.some(s => s.id === id))) {
      throw new Error('Cette CS est déjà dans le sac ou le PC.')
    }
    // The game can hold several stacks of the same item. Check for room
    // before changing any quantities so a full pocket cannot lose items.
    const stacks = slots.filter(slot => slot.id === id && slot.quantity < 99)
    const room = stacks.reduce((sum, slot) => sum + 99 - slot.quantity, 0)
    if (slots.length === pockets[pocket].capacity && room < quantity) {
      throw new Error(pocket === 'bag' ? 'Le sac est plein.' : 'Le PC est plein.')
    }
    for (const slot of stacks) {
      const count = Math.min(quantity, 99 - slot.quantity)
      slot.quantity += count
      quantity -= count
      if (!quantity) return
    }
    slots.push({ id, quantity, locked: false })
  }

  #editable(pocket, index) {
    const slots = this.#slots(pocket)
    if (!Number.isInteger(index) || !slots[index]) throw new RangeError('Emplacement invalide.')
    if (slots[index].locked) throw new Error('Cet objet de progression est protégé.')
    return slots[index]
  }

  setQuantity(pocket, index, quantity) {
    const slot = this.#editable(pocket, index)
    checkQuantity(slot.id, quantity)
    slot.quantity = quantity
  }

  remove(pocket, index) {
    this.#editable(pocket, index)
    this.#slots(pocket).splice(index, 1)
  }

  serialize() {
    const result = this.#original.slice()
    let remaining = this.#money
    for (let i = moneyStart + 2; i >= moneyStart; i--) {
      result[i] = (Math.floor(remaining / 10) % 10 << 4) | (remaining % 10)
      remaining = Math.floor(remaining / 100)
    }
    for (const [name, { start }] of Object.entries(pockets)) {
      const slots = this.#pockets[name]
      result[start] = slots.length
      let cursor = start + 1
      for (const { id, quantity } of slots) {
        result[cursor++] = id
        result[cursor++] = quantity
      }
      result[cursor] = 0xff
    }
    return result
  }
}
