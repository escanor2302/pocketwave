// A draft contains only native species, level and move numbers. The battle
// adapter converts Pokédex numbers to cartridge IDs after validation.
const modes = ['custom', 'random', 'training', 'survival']
const multipliers = [1, 2, 5, 10]

function inRange(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max
}

export function validateTrainer(spec, editor) {
  if (!spec || !modes.includes(spec.mode)) throw new Error('Choisissez un mode de combat.')
  if (!inRange(spec.type, 1, 8) || editor.trainers[spec.type - 1]?.type !== spec.type) {
    throw new Error('Classe de dresseur indisponible.')
  }
  if (!multipliers.includes(spec.xp) || !inRange(spec.money, 0, 999999) || typeof spec.heal !== 'boolean') {
    throw new Error('Réglages de gains ou de soin incorrects.')
  }
  if (!Array.isArray(spec.team) || !inRange(spec.team.length, 1, 6)) {
    throw new Error('Le dresseur doit avoir de 1 à 6 Pokémon.')
  }
  for (const [index, member] of spec.team.entries()) {
    const label = `Pokémon n° ${index + 1}`
    if (!member || !inRange(member.dex, 1, 151) || !editor.species[member.dex - 1]?.id) {
      throw new Error(label + ' inconnu.')
    }
    if (!inRange(member.level, 2, 100)) throw new Error(label + ' exige un niveau de 2 à 100.')
    const moves = member.moves
    if (!Array.isArray(moves) || moves.length !== 4 || !moves[0]) {
      throw new Error(label + ' doit avoir une première attaque.')
    }
    const used = new Set()
    for (const move of moves) {
      if (!inRange(move, 0, 165) || (move && editor.moves[move - 1]?.id !== move)) {
        throw new Error(label + ' possède une attaque inconnue.')
      }
      if (move && used.has(0)) throw new Error(label + ' a un emplacement vide entre deux attaques.')
      if (move && used.has(move)) throw new Error(label + ' a deux attaques identiques.')
      used.add(move)
    }
  }
  return spec
}

export function trainerMember(editor, dex, level) {
  return { dex, level, moves: editor.create(dex, level).moves.map(move => move.id) }
}

function roll(max) {
  return Math.floor(Math.random() * max)
}

function randomMember(editor, level) {
  return trainerMember(editor, 1 + roll(editor.species.length), Math.max(2, Math.min(100, level)))
}

export function makeTrainer(mode, editor, party) {
  const levels = party.filter(level => inRange(level, 2, 100)).slice(0, 6)
  if (!levels.length) throw new Error('Restez immobile sur la carte avec au moins un Pokémon en état de combattre, puis rouvrez ce panneau.')
  const average = Math.round(levels.reduce((sum, level) => sum + level, 0) / levels.length)
  const training = mode === 'training'
  let team
  if (mode === 'custom') team = [trainerMember(editor, 25, levels[0])]
  else if (mode === 'survival') team = [randomMember(editor, average)]
  else if (training) team = levels.map(level => randomMember(editor, level))
  else team = Array.from({ length: 1 + roll(6) }, () => randomMember(editor, average - 2 + roll(5)))
  return validateTrainer({
    mode, type: mode === 'custom' ? 1 : 1 + roll(8), team,
    xp: training ? 2 : 1, money: 0, heal: training
  }, editor)
}

// The previous round is immutable, including when the same species occurs twice.
export function nextRound(spec, editor, round) {
  validateTrainer(spec, editor)
  if (spec.mode !== 'survival' || !Number.isSafeInteger(round) || round < 1) {
    throw new Error('Manche de survie invalide.')
  }
  const count = Math.min(6, spec.team.length + Number(round % 2 === 0))
  const team = Array.from({ length: count }, (_, i) => {
    const previous = spec.team[Math.min(i, spec.team.length - 1)]
    return randomMember(editor, previous.level + 2)
  })
  return validateTrainer({ ...spec, type: 1 + roll(8), team }, editor)
}
