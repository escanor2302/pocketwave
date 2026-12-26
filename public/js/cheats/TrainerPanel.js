import { makeTrainer, trainerMember, validateTrainer } from './TrainerRoster.js'

function node(tag, text = '', className = '') {
  const element = document.createElement(tag)
  element.textContent = text
  element.className = className
  return element
}

function row(className, ...children) {
  const element = node('div', '', className)
  element.append(...children)
  return element
}

function field(label, control, className = 'pokemon-field') {
  const element = node('label', label, className)
  control.setAttribute('aria-label', label)
  element.append(control)
  return element
}

function button(text, handle, className = '') {
  const element = node('button', text, className)
  element.type = 'button'
  element.addEventListener('click', handle)
  return element
}

function select(options) {
  const element = node('select')
  for (const [value, text] of options) element.append(new Option(text, String(value)))
  return element
}

function number(min, max) {
  const element = node('input')
  element.type = 'number'
  element.inputMode = 'numeric'
  element.required = true
  element.min = String(min)
  element.max = String(max)
  return element
}

function checkbox() {
  const element = node('input')
  element.type = 'checkbox'
  return element
}

const descriptions = {
  custom: 'Choisissez de 1 à 6 adversaires. La même espèce peut figurer plusieurs fois.',
  random: 'Équipe tirée au sort autour du niveau moyen de votre équipe, à deux niveaux près.',
  training: 'Les adversaires reprennent les niveaux de votre équipe. Soin et expérience ×2 activés par défaut.',
  survival: 'Une nouvelle équipe à chaque manche, avec deux niveaux de plus et un adversaire supplémentaire à chaque manche paire.'
}

export function renderTrainer(container, { editor, party, last, launch, notice }) {
  const panel = row('pokemon-form')
  let draft
  try {
    draft = makeTrainer('custom', editor, party)
  } catch (error) {
    container.replaceChildren(node('p', error.message, 'notice'))
    return
  }
  let index = 0
  const mode = select([
    ['custom', 'Personnalisé'], ['random', 'Aléatoire'],
    ['training', 'Entraînement'], ['survival', 'Survie']
  ])
  const description = node('p', '', 'notice')
  const type = select(editor.trainers.map(entry => [entry.type, entry.name]))
  const roster = node('select')
  const species = select(editor.species.map(entry =>
    [entry.dex, String(entry.dex).padStart(3, '0') + ' · ' + entry.name]))
  const level = number(2, 100)
  const moves = [...editor.moves].sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  const slots = Array.from({ length: 4 }, (_, i) => {
    const choice = select([[0, 'Aucune'], ...moves.map(move => [move.id, move.name])])
    choice.addEventListener('change', () => { draft.team[index].moves[i] = Number(choice.value) })
    return choice
  })
  const xp = select([1, 2, 5, 10].map(value => [value, '×' + value]))
  const reward = checkbox()
  const money = number(1, 999999)
  const heal = checkbox()
  const start = button('Lancer le combat', startBattle, 'primary wide')
  const reroll = button('Nouveau tirage', reset, 'wide')
  const add = button('Ajouter', () => {
    const member = draft.team[index]
    if (!level.reportValidity()) return
    // Copy the slots so editing one duplicate never affects another.
    draft.team.push({ ...member, moves: [...member.moves] })
    index = draft.team.length - 1
    renderMember()
  })
  const remove = button('Retirer', () => {
    draft.team.splice(index, 1)
    index = Math.min(index, draft.team.length - 1)
    renderMember()
  }, 'remove')

  function memberTitle(member, i) {
    const name = editor.species[member.dex - 1].name
    return `${i + 1}. ${name} · Niv. ${member.level}`
  }

  function renderMember() {
    roster.replaceChildren(...draft.team.map((member, i) => new Option(memberTitle(member, i), String(i))))
    roster.value = String(index)
    remove.disabled = draft.team.length === 1
    add.disabled = draft.team.length === 6
    const member = draft.team[index]
    species.value = String(member.dex)
    level.value = String(member.level)
    slots.forEach((choice, i) => { choice.value = String(member.moves[i]) })
  }

  function renderDraft() {
    index = 0
    mode.value = draft.mode
    description.textContent = descriptions[draft.mode]
    reroll.hidden = draft.mode === 'custom'
    type.value = String(draft.type)
    xp.value = String(draft.xp)
    reward.checked = draft.money > 0
    money.disabled = !reward.checked
    money.value = String(draft.money || 1000)
    heal.checked = draft.heal
    renderMember()
  }

  function reset() {
    draft = makeTrainer(mode.value, editor, party)
    renderDraft()
  }

  function defaultMoves() {
    if (!level.reportValidity()) {
      species.value = String(draft.team[index].dex)
      return
    }
    draft.team[index] = trainerMember(editor, Number(species.value), level.valueAsNumber)
    renderMember()
  }

  async function startBattle() {
    if (start.disabled || !level.reportValidity() || !money.reportValidity()) return
    start.disabled = true
    try {
      const spec = {
        mode: draft.mode, type: Number(type.value), xp: Number(xp.value),
        money: reward.checked ? money.valueAsNumber : 0, heal: heal.checked,
        team: draft.team.map(member => ({ ...member, moves: [...member.moves] }))
      }
      await launch(validateTrainer(spec, editor))
    } catch (error) {
      notice(error.message)
    } finally {
      start.disabled = false
    }
  }

  mode.addEventListener('change', reset)
  reward.addEventListener('change', () => { money.disabled = !reward.checked })
  roster.addEventListener('change', () => {
    if (!level.reportValidity()) {
      roster.value = String(index)
      return
    }
    index = Number(roster.value)
    renderMember()
  })
  species.addEventListener('change', defaultMoves)
  level.addEventListener('input', () => {
    if (!level.validity.valid) return
    draft.team[index].level = level.valueAsNumber
    roster.options[index].text = memberTitle(draft.team[index], index)
  })
  panel.append(row('pokemon-grid', field('Mode', mode), field('Dresseur', type)), description, reroll)
  if (last) {
    panel.append(button('Revanche', () => {
      try {
        validateTrainer(last, editor)
        draft = { ...last, team: last.team.map(member => ({ ...member, moves: [...member.moves] })) }
        renderDraft()
        description.textContent = 'Dernier combat chargé. Vérifiez les réglages puis lancez la revanche.'
      } catch (error) {
        notice(error.message)
      }
    }, 'wide'))
  }
  const attacks = node('details', '', 'pokemon-section')
  attacks.append(
    node('summary', 'Personnaliser les attaques'),
    ...slots.map((choice, i) => field('Attaque ' + (i + 1), choice)),
    button('Attaques du niveau', defaultMoves, 'wide')
  )
  panel.append(
    field('Équipe adverse', roster), row('pair', add, remove),
    field('Espèce', species), field('Niveau', level), attacks,
    field('Expérience', xp), field('Argent après la victoire', reward, 'option'),
    field('Montant', money), field('Soigner après la victoire', heal, 'option'),
    node('p', 'En cas de victoire, seuls l’équipe et l’argent sont conservés. Sauvegardez ensuite dans le jeu. Une défaite ou une annulation rétablit le début de la manche.', 'notice'), start
  )
  renderDraft()
  container.replaceChildren(panel)
}
