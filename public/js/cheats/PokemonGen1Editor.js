import { decodeText, encodeNickname, readMoves, readSpecies, readTrainerTypes } from './Gen1Data.js'
import { currentBox, newRecord, readRecords, updateChecksums, verifySave, writeRecords } from './Gen1Save.js'

export { updateChecksums, verifySave }

// Format references: Bulbapedia, Pokémon data structure in Generation I;
// pret/pokeyellow, engine/{pokemon/experience,items/item_effects}.asm.
function integer(value, low, high, label) {
  if (!Number.isInteger(value) || value < low || value > high) {
    throw new RangeError(`${label} doit être compris entre ${low} et ${high}.`)
  }
  return value
}

function vector(values, size, maximum, label) {
  if (!Array.isArray(values) || values.length !== size) throw new Error(`${label} incomplets.`)
  for (const value of values) integer(value, 0, maximum, label)
}

function experienceAt(growth, level) {
  const cube = level ** 3
  if (growth === 3) return Math.floor(6 * cube / 5) - 15 * level ** 2 + 100 * level - 140
  if (growth === 4) return Math.floor(4 * cube / 5)
  if (growth === 5) return Math.floor(5 * cube / 4)
  return cube
}

function getWord(data, offset) {
  return data[offset] * 256 + data[offset + 1]
}

function setWord(data, offset, value) {
  data[offset] = value >> 8
  data[offset + 1] = value & 255
}

function setPartyStats(data, level, stats) {
  data[33] = level
  stats.forEach((value, i) => setWord(data, 34 + i * 2, value))
}

// Evolution requirements plus starter, gift and fixed encounter levels.
// This deliberately does not attempt to certify event provenance or trades.
function minimumLevels(records, byId) {
  const result = new Map([
    [1, 5], [4, 5], [7, 5], [25, 5], [106, 30], [107, 30], [129, 5],
    [131, 15], [133, 25], [138, 30], [140, 30], [142, 30], [143, 30],
    [144, 50], [145, 50], [146, 50], [150, 70], [151, 5]
  ])
  for (const source of records) {
    for (const evolution of source.evolutions) {
      const target = byId.get(evolution.id)
      const minimum = Math.max(result.get(source.dex) ?? 2, evolution.level)
      result.set(target.dex, minimum)
    }
  }
  return result
}

export class PokemonGen1Editor {
  #records
  #byId
  #minimum

  constructor(rom) {
    this.#records = readSpecies(rom)
    this.#byId = new Map(this.#records.map(record => [record.id, record]))
    this.#minimum = minimumLevels(this.#records, this.#byId)
    this.species = this.#records.map(({ dex, id, name }) => ({ dex, id, name }))
    this.moves = readMoves(rom)
    this.trainers = readTrainerTypes(rom)
  }

  #species(dex) {
    return this.#records[integer(dex, 1, 151, 'Le numéro du Pokédex') - 1]
  }

  minimumLevel(dex) {
    return this.#minimum.get(this.#species(dex).dex) ?? 2
  }

  experience(dex, level) {
    // At level one the medium-slow experience formula underflows in Gen I.
    return experienceAt(this.#species(dex).growth, integer(level, 2, 100, 'Le niveau'))
  }

  level(dex, experience) {
    integer(experience, this.experience(dex, 2), this.experience(dex, 100), 'Le total d’expérience')
    let level = 2
    while (level < 100 && this.experience(dex, level + 1) <= experience) level++
    return level
  }

  maxPP(id, ups = 0) {
    integer(id, 0, 165, 'Le numéro de l’attaque')
    integer(ups, 0, id ? 3 : 0, 'Le nombre de PP Plus')
    if (!id) return 0
    const base = this.moves[id - 1].pp
    return base + Math.min(Math.floor(base / 5), 7) * ups
  }

  stats({ dex, level, dv, statExp }) {
    integer(level, 2, 100, 'Le niveau')
    vector(dv, 4, 15, 'DV')
    vector(statExp, 5, 65535, 'Points d’expérience de statistique')
    const hpDV = dv.reduce((bits, value) => (bits << 1) | (value & 1), 0)
    return this.#species(dex).base.map((value, i) => {
      const genes = i === 0 ? hpDV : dv[i - 1]
      const bonus = Math.min(255, Math.ceil(Math.sqrt(statExp[i]))) >> 2
      return Math.floor((2 * (value + genes) + bonus) * level / 100) + (i ? 5 : 10 + level)
    })
  }

  #naturalMoves(dex, level) {
    integer(level, 2, 100, 'Le niveau')
    const known = this.#species(dex).learnset.filter(entry => entry.level <= level)
    return [...new Set(known.map(entry => entry.move))]
  }

  allowedMoves(dex, level) {
    return [...new Set([...this.#naturalMoves(dex, level), ...this.#species(dex).machines])]
  }

  create(dex, level) {
    const moves = this.#naturalMoves(dex, level).slice(-4)
    const mon = {
      dex, nickname: this.#species(dex).name, level, experience: this.experience(dex, level),
      dv: [8, 8, 8, 8], statExp: [0, 0, 0, 0, 0],
      moves: Array.from({ length: 4 }, (_, i) => {
        const id = moves[i] ?? 0
        return { id, pp: this.maxPP(id), ups: 0 }
      })
    }
    mon.stats = this.stats(mon)
    mon.hp = mon.stats[0]
    return mon
  }

  #decode({ data, name }, party) {
    const species = this.#byId.get(data[0])
    if (!species || !name.includes(0x50)) throw new Error('Données de Pokémon incompatibles.')
    const mon = {
      dex: species.dex,
      nickname: decodeText(name),
      level: data[party ? 33 : 3],
      experience: data[14] * 65536 + getWord(data, 15),
      hp: getWord(data, 1),
      dv: [data[27] >> 4, data[27] & 15, data[28] >> 4, data[28] & 15],
      statExp: Array.from({ length: 5 }, (_, i) => getWord(data, 17 + 2 * i)),
      moves: Array.from({ length: 4 }, (_, i) => ({
        id: data[8 + i], pp: data[29 + i] & 63, ups: data[29 + i] >> 6
      }))
    }
    this.#checkMoves(mon, true)
    integer(mon.level, 2, 100, 'Le niveau')
    // The party stores actual current stats, which can lag behind stat EXP.
    mon.stats = party ? Array.from({ length: 5 }, (_, i) => getWord(data, 34 + 2 * i)) : this.stats(mon)
    return mon
  }

  #checkMoves(mon, free) {
    if (!Array.isArray(mon.moves) || mon.moves.length !== 4) throw new Error('Quatre emplacements requis.')
    const allowed = free ? null : this.allowedMoves(mon.dex, mon.level)
    const used = new Set()
    let empty = false
    for (const { id, pp, ups } of mon.moves) {
      integer(ups, 0, 3, 'Le nombre de PP Plus')
      integer(pp, 0, this.maxPP(id, ups), 'Le nombre de PP')
      if (id === 0) {
        empty = true
        continue
      }
      if (empty) throw new Error('Placez les attaques sans emplacement vide entre elles.')
      if (used.has(id)) throw new Error('Une attaque ne peut apparaître qu’une fois.')
      if (allowed && !allowed.includes(id)) throw new Error('Attaque indisponible en mode normal à ce niveau.')
      used.add(id)
    }
    if (!used.size) throw new Error('Choisissez au moins une attaque.')
  }

  read(bytes) {
    if (!verifySave(bytes)) throw new Error('Sauvegarde native invalide ou incomplète.')
    const readBox = box => readRecords(bytes, box).map(record => this.#decode(record, box === -1))
    return {
      party: readBox(-1),
      boxes: Array.from({ length: 12 }, (_, box) => readBox(box)),
      currentBox: currentBox(bytes)
    }
  }

  #encode(record, mon, previous, free, party) {
    const species = this.#species(mon.dex)
    const stats = this.stats(mon)
    if (!free && mon.level < this.minimumLevel(mon.dex)) {
      throw new Error(`Cette espèce exige au moins le niveau ${this.minimumLevel(mon.dex)} en mode normal.`)
    }
    if (this.level(mon.dex, mon.experience) !== mon.level) throw new Error('Expérience et niveau incompatibles.')
    this.#checkMoves(mon, free)
    const { data } = record
    if (mon.nickname !== previous?.nickname || !previous) record.name = encodeNickname(mon.nickname)
    if (previous?.dex !== mon.dex) {
      data[0] = species.id
      data.set(species.types, 5)
      data[7] = species.catchRate
      if (previous && mon.nickname === previous.nickname && previous.nickname === this.#species(previous.dex).name) {
        record.name = encodeNickname(species.name)
      }
    }
    const missingHP = previous ? previous.stats[0] - previous.hp : 0
    const hp = previous?.hp === 0 ? 0 : Math.max(1, Math.min(stats[0], stats[0] - missingHP))
    setWord(data, 1, hp)
    if (!party) data[3] = mon.level
    data[14] = mon.experience >> 16
    setWord(data, 15, mon.experience & 65535)
    mon.statExp.forEach((value, i) => setWord(data, 17 + 2 * i, value))
    const [attack, defense, speed, special] = mon.dv
    data[27] = (attack << 4) | defense
    data[28] = (speed << 4) | special
    mon.moves.forEach(({ id, pp, ups }, i) => {
      data[8 + i] = id
      data[29 + i] = pp | (ups << 6)
    })
    setPartyStats(data, mon.level, stats)
    return record
  }

  #heal({ data }, mon) {
    data[4] = 0
    setWord(data, 1, mon.stats[0])
    mon.moves.forEach(({ id, ups }, i) => {
      data[29 + i] = this.maxPP(id, ups) | (ups << 6)
    })
  }

  apply(source, { type, box, index, to, mon, free = false }) {
    integer(box, -1, 11, 'Le numéro de la boîte')
    const state = this.read(source)
    // Always use a new allocation, even for an input backed by a Node Buffer.
    const bytes = new Uint8Array(source)
    const list = readRecords(bytes, box)
    if (type === 'add') {
      list.push(this.#encode(newRecord(bytes), mon, null, free === true, box === -1))
    } else {
      integer(index, 0, list.length - 1, 'La position')
      const previous = (box === -1 ? state.party : state.boxes[box])[index]
      if (type === 'edit') this.#encode(list[index], mon, previous, free === true, box === -1)
      else if (type === 'heal') this.#heal(list[index], previous)
      else if (type === 'delete' || type === 'move') {
        if (box === -1 && list.length === 1) throw new Error('Gardez au moins un Pokémon dans l’équipe.')
        const [record] = list.splice(index, 1)
        if (type === 'move') {
          integer(to, -1, 11, 'Le numéro de la boîte')
          if (to === box) throw new Error('Choisissez une autre destination.')
          if (to === -1) setPartyStats(record.data, previous.level, this.stats(previous))
          else if (box === -1) record.data[3] = previous.level
          writeRecords(bytes, to, [...readRecords(bytes, to), record])
        }
      } else throw new Error('Opération inconnue.')
    }
    writeRecords(bytes, box, list)
    updateChecksums(bytes)
    this.read(bytes)
    return bytes
  }
}
