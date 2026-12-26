import { itemKind } from './InventoryEditor.js'

export const presets = {
  cash: 'Argent maximum',
  hp: 'PV au maximum en combat',
  pp: 'PP illimités en combat',
  catch: 'Capture garantie · Balls ordinaires',
  quiet: 'Aucune rencontre aléatoire',
  exp: 'Expérience ×7 · avant arrondi',
  items: 'Consommables du sac ×99',
  weak: 'Adversaire à 1 PV',
  walls: 'Traversée des murs · expérimental'
}

function range(start, count) {
  return Array.from({ length: count }, (_, i) => start + i)
}

export class EncounterManager {
  constructor(memory, profile, editor, notice) {
    this.memory = memory
    this.profile = profile
    this.editor = editor
    this.notice = notice
    this.enabled = new Set()
    this.originals = new Map()
    this.encounter = null
  }

  plan(enabled, encounter) {
    const p = this.profile
    const rom = new Map()
    const ram = new Set()
    const reserve = (start, count) => range(start, count).forEach(address => ram.add(address))
    for (const key of enabled) {
      switch (key) {
        case 'cash': reserve(p.money, 3); break
        case 'items': reserve(p.bag, 42); break
        case 'hp': reserve(p.ally + 1, 2); break
        case 'pp':
          reserve(p.ally + 25, 4)
          for (let i = 0; i < 6; i++) reserve(p.party + 8 + 44 * i + 29, 4)
          break
        case 'weak': reserve(p.enemy + 1, 2); break
        case 'quiet': rom.set(p.chance, 0x18); break // Always take the miss branch.
        case 'catch': rom.set(p.capture, 0xc3); break // Follow the Master Ball path.
        case 'exp': rom.set(p.experience, 1); break // Original divisor is seven.
        case 'walls': rom.set(p.collision, 0x18); break // Skip only the terrain check.
        default: throw new Error('Option inconnue.')
      }
    }
    if (encounter) {
      if (enabled.has('quiet')) throw new Error('Réactivez les rencontres aléatoires avant de choisir un Pokémon.')
      const { dex, level, repeat } = encounter
      const species = this.editor.species[dex - 1]
      if (!species || species.dex !== dex || typeof repeat !== 'boolean' || !Number.isInteger(level) || level < 2 || level > 100) {
        throw new Error('Choisissez une espèce et un niveau de 2 à 100.')
      }
      // Replace only the level/species selection inside the grass/water roll.
      // LD A,level / LD [level],A / LD A,id / LD [species],A / LD [enemy],A / NOP
      const instructions = [0x3e, level, 0xea, 0x2b, 0xd1, 0x3e, species.id, 0xea, 0x95, 0xcf, 0xea, 0xdc, 0xcf, 0]
      instructions.forEach((value, i) => rom.set(p.wild + i, value))
      for (const address of [0xd12b, 0xcf95, 0xcfdc, p.enemy, p.enemy + 14]) ram.add(address)
    }
    return { rom, ram }
  }

  configure(enabled, encounter) {
    const { rom } = this.plan(enabled, encounter)
    for (const [offset, original] of this.originals) {
      if (!rom.has(offset)) {
        this.memory.writeRom(offset, original)
        this.originals.delete(offset)
      }
    }
    for (const [offset, value] of rom) {
      if (!this.originals.has(offset)) this.originals.set(offset, this.memory.readRom(offset))
      this.memory.writeRom(offset, value)
    }
    if (encounter !== this.encounter) this.ready = this.memory.read(this.profile.battle) === 0
    this.enabled = new Set(enabled)
    this.encounter = encounter
  }

  refill(base, offset) {
    for (let i = 0; i < 4; i++) {
      const move = this.memory.read(base + 8 + i)
      if (!move || move > 165) continue
      const address = base + offset + i
      const current = this.memory.read(address)
      const value = (current & 192) | this.editor.maxPP(move, current >> 6)
      if (current !== value) this.memory.write(address, value)
    }
  }

  frame() {
    const { enabled, encounter, memory, profile: p } = this
    if (!enabled.size && !encounter) return
    const battle = memory.read(p.battle)
    if (!battle) this.ready = true
    if (encounter && !encounter.repeat && this.ready && battle === 1 &&
        memory.read(p.enemy) === this.editor.species[encounter.dex - 1].id &&
        memory.read(p.enemy + 14) === encounter.level) {
      this.configure(enabled, null)
      this.notice('Rencontre unique terminée. Tirages normaux rétablis.')
    }
    const count = memory.read(p.party)
    if (!count || count > 6 || memory.read(p.party + count + 1) !== 255 ||
        memory.read(p.party + 1) !== memory.read(p.party + 8)) return
    if (enabled.has('cash')) {
      for (let i = 0; i < 3; i++) memory.write(p.money + i, 0x99)
    }
    if (enabled.has('items')) {
      const size = memory.read(p.bag)
      if (size <= 20 && memory.read(p.bag + 1 + 2 * size) === 255) {
        for (let i = 0; i < size; i++) {
          const slot = p.bag + 1 + 2 * i
          const quantity = memory.read(slot + 1)
          if (itemKind(memory.read(slot)) === 'item' && quantity && quantity < 99) memory.write(slot + 1, 99)
        }
      }
    }
    if (battle !== 1 && battle !== 2) return
    const word = a => memory.read(a) * 256 + memory.read(a + 1)
    if (enabled.has('weak') && word(p.enemy + 1) > 1) {
      memory.write(p.enemy + 1, 0)
      memory.write(p.enemy + 2, 1)
    }
    if (!memory.read(p.ally)) return
    if (enabled.has('hp')) {
      const max = word(p.ally + 15)
      if (max && max <= 999 && word(p.ally + 1) < max) {
        memory.write(p.ally + 1, max >> 8)
        memory.write(p.ally + 2, max & 255)
      }
    }
    if (enabled.has('pp')) {
      this.refill(p.ally, 25)
      for (let i = 0; i < count; i++) this.refill(p.party + 8 + i * 44, 29)
    }
  }
}
