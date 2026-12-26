import { FieldGate } from './FieldGate.js'
import { updateChecksums } from './Gen1Save.js'
import { validateTrainer } from './TrainerRoster.js'

const PARTY_SIZE = 404
const PARTY_SAVE = 0x2f2c
const ENEMY_PARTY = 0xd8a0
const OPPONENT = 0xd05d
const CLASS_OFFSET = 200
const TRAINER_NUMBER = 0xd061
const VICTORY_SCRIPT = 0x3c6f0
const EXPERIENCE_CALL = 0x552ef
const EXPERIENCE_ROUTINE = 0x57f00

// Use the very same record encoder as the user-facing editor. This temporary
// container never reaches cartridge RAM, even if a battle is interrupted.
function container(party = [0, 255]) {
  const bytes = new Uint8Array(32768)
  bytes.set([0x80, 0x50], 0x2598)
  bytes.set(party, PARTY_SAVE)
  bytes.set([0, 255], 0x30c0)
  return updateChecksums(bytes)
}

export function buildTeam(editor, team) {
  let bytes = container()
  for (const { dex, level, moves } of team) {
    const mon = editor.create(dex, level)
    mon.moves = moves.map(id => ({ id, pp: editor.maxPP(id), ups: 0 }))
    bytes = editor.apply(bytes, { type: 'add', box: -1, mon, free: true })
  }
  return bytes.slice(PARTY_SAVE, PARTY_SAVE + PARTY_SIZE)
}

function awardMoney(bytes, reward) {
  let total = 0
  for (const byte of bytes) {
    if ((byte & 15) > 9 || byte > 0x99) throw new Error('Argent invalide.')
    total = total * 100 + (byte >> 4) * 10 + (byte & 15)
  }
  const awarded = Math.min(reward, 999999 - total)
  const digits = String(total + awarded).padStart(6, '0')
  return { awarded, bytes: digits.match(/../g).map(pair => parseInt(pair, 16)) }
}

// Multiply the game's final 16-bit reward after its split and trainer bonus,
// then let Yellow handle the level cap, move prompts and evolutions. The call
// replaces three INC HL instructions, replayed on return. Saturate on carry.
function multiplier(factor) {
  return [
    0xc5, 0xd5, 0xe5, 0xf0, 0x97, 0x57, 0xf0, 0x98, 0x5f, // preserve BC/DE/HL, DE = base
    0x21, 0, 0, 0x06, factor, 0x19, 0x38, 0x05, 0x05, 0x20, 0xfa, 0x18, 0x03,
    0x21, 0xff, 0xff, 0x7c, 0xe0, 0x97, 0x7d, 0xe0, 0x98,
    0xe1, 0xd1, 0xc1, 0x23, 0x23, 0x23, 0xc9
  ]
}

export class TrainerBattle {
  constructor(session, notice) {
    this.session = session
    this.memory = session.memory
    this.gate = new FieldGate(this.memory)
    this.notice = notice
    this.active = false
    this.patches = new Map()
  }

  read(start, size) {
    return Uint8Array.from({ length: size }, (_, i) => this.memory.read(start + i))
  }

  write(start, bytes) {
    bytes.forEach((value, i) => this.memory.write(start + i, value))
  }

  patch(offset, bytes) {
    bytes.forEach((value, i) => {
      this.patches.set(offset + i, this.memory.readRom(offset + i))
      this.memory.writeRom(offset + i, value)
    })
  }

  get party() {
    if (!this.gate.ready || this.active) return []
    const { editor, profile } = this.session
    const party = editor.read(container(this.read(profile.party, PARTY_SIZE))).party
    return party.some(mon => mon.hp > 0) ? party.map(mon => mon.level) : []
  }

  start(spec, backup, round = 1) {
    validateTrainer(spec, this.session.editor)
    if (!this.party.length || this.session.active) throw new Error('Restez immobile sur la carte avec une équipe valide et désactivez les autres triches.')
    this.team = buildTeam(this.session.editor, spec.team)
    this.backup = this.session.backups.verify(backup)
    this.spec = structuredClone(spec)
    this.round = round
    this.gate.reset()
    this.frames = 0
    this.active = true
    this.entered = false
    this.finished = false
    // There is no map trainer or post-battle dialogue. Award money only
    // after returning to the original snapshot, in the selected amount.
    this.patch(VICTORY_SCRIPT, [0xc9])
    if (spec.xp !== 1) {
      this.patch(EXPERIENCE_ROUTINE, multiplier(spec.xp))
      this.patch(EXPERIENCE_CALL, [0xcd, 0, 0x7f])
    }
    this.memory.write(TRAINER_NUMBER, 1)
    this.memory.write(TRAINER_NUMBER - 1, 0)
    this.memory.write(OPPONENT, CLASS_OFFSET + spec.type)
  }

  frame() {
    if (!this.active) {
      this.gate.onFrame()
      return
    }
    if (this.finished) return
    const battle = this.memory.read(this.session.profile.battle)
    this.frames++
    if (!this.entered) {
      if (battle === 2) {
        this.entered = true
        // ReadTrainer has completed, EnemySendOut has not started yet.
        this.write(ENEMY_PARTY, this.team)
      } else if (this.frames > 900 || battle !== 0) {
        this.finished = 'abort'
      }
    } else if (battle === 0xff || battle === 0) {
      const party = this.session.profile.party
      const count = this.memory.read(party)
      const alive = Array.from({ length: count }, (_, i) => party + 8 + i * 44)
        .some(a => this.memory.read(a + 1) || this.memory.read(a + 2))
      this.finished = battle === 0xff || !alive ? 'loss' : 'win'
    }
  }

  finish(result = 'cancel') {
    const { profile, core, backups, editor } = this.session
    const party = this.read(profile.party, PARTY_SIZE)
    const backup = backups.verify(this.backup)
    for (const [offset, value] of this.patches) this.memory.writeRom(offset, value)
    this.patches.clear()
    // Restore every byte (including event flags, location, RNG, SRAM and
    // trainer scripts) before transferring the small whitelist of rewards.
    core.state.load(backup.bytes)
    core.setButtons(0)
    this.active = false
    this.finished = false
    this.gate.reset()
    this.backup = null
    let reward = ''
    if (result === 'win') {
      let bytes = container(party)
      const roster = editor.read(bytes).party
      if (!roster.length || roster.length !== this.memory.read(profile.party)) throw new Error('Équipe invalide. Combat annulé.')
      if (this.spec.heal) {
        for (let index = 0; index < roster.length; index++) bytes = editor.apply(bytes, { type: 'heal', box: -1, index })
      }
      const money = awardMoney(this.read(profile.money, 3), this.spec.money)
      this.write(profile.party, bytes.slice(PARTY_SAVE, PARTY_SAVE + PARTY_SIZE))
      this.write(profile.money, money.bytes)
      if (money.awarded) reward = ' · +' + money.awarded.toLocaleString('fr-FR') + ' ₽'
    }
    this.notice({
      win: 'Victoire ! Équipe mise à jour' + reward,
      loss: 'Défaite · Partie rétablie avant le combat',
      abort: 'Zone incompatible · Partie rétablie',
      cancel: 'Combat annulé · Partie rétablie'
    }[result])
  }
}
