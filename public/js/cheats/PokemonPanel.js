// Only the shared commit handler writes to storage. All form fields describe
// a draft derived from the last native save, never from a running battle.
const statLabels = ['PV', 'Attaque', 'Défense', 'Vitesse', 'Spécial']

function node(tag, text = '', className = '') {
  const result = document.createElement(tag)
  result.className = className
  result.textContent = text
  return result
}

function group(className, ...children) {
  const result = node('div', '', className)
  result.append(...children)
  return result
}

function button(text, onClick, className = '') {
  const result = node('button', text, className)
  result.type = 'button'
  result.addEventListener('click', onClick)
  return result
}

function field(label, control) {
  const result = node('label', label, 'pokemon-field')
  control.setAttribute('aria-label', label)
  result.append(control)
  return result
}

function numberField(value, min, max) {
  const result = node('input')
  result.type = 'number'
  result.inputMode = 'numeric'
  result.min = String(min)
  result.max = String(max)
  result.required = true
  result.value = String(value)
  return result
}

function section(title, open = false) {
  const result = node('details', '', 'pokemon-section')
  result.append(node('summary', title))
  result.open = open
  return result
}

function moveFields(editor, source) {
  const panel = section('Attaques et PP', true)
  const choices = [...editor.moves].sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  const slots = source.map(({ id, pp, ups }, i) => {
    const number = i + 1
    const move = node('select')
    const points = numberField(pp, 0, editor.maxPP(id, ups))
    const boosts = numberField(ups, 0, 3)
    const label = field('PP · ' + number, points)
    panel.append(
      field('Attaque ' + number, move),
      group('pokemon-grid', label, field('PP Plus · ' + number, boosts))
    )
    function updateMax(fill) {
      const current = Number(move.value)
      const max = editor.maxPP(current, boosts.valueAsNumber)
      if (fill || points.valueAsNumber > max || points.valueAsNumber === Number(points.max)) {
        points.value = String(max)
      }
      points.disabled = boosts.disabled = !current
      points.max = String(max)
      label.firstChild.textContent = 'PP · max ' + max
    }
    move.addEventListener('change', () => {
      boosts.value = '0'
      updateMax(true)
    })
    boosts.addEventListener('input', () => {
      if (boosts.validity.valid) updateMax(false)
    })
    function refresh(allowed, replacement) {
      const current = replacement?.id ?? (move.options.length ? Number(move.value) : id)
      move.replaceChildren(new Option('Aucune', '0'))
      for (const option of choices) {
        const valid = !allowed || allowed.has(option.id)
        if (valid || current === option.id) {
          move.append(new Option(option.name + (valid ? '' : ' · hors liste'), String(option.id)))
        }
      }
      move.value = String(current)
      if (replacement) boosts.value = String(replacement.ups)
      if (boosts.validity.valid) updateMax(Boolean(replacement))
    }
    function read() {
      return { id: Number(move.value), pp: points.valueAsNumber, ups: boosts.valueAsNumber }
    }
    return { refresh, read }
  })
  return {
    panel,
    refresh(allowed, replacements) {
      slots.forEach((slot, index) => slot.refresh(allowed, replacements?.[index]))
    },
    read: () => slots.map(slot => slot.read())
  }
}

function statFields(editor, source) {
  const panel = section('Statistiques et DV')
  const values = statLabels.map(() => node('output'))
  const derived = node('output')
  const genes = source.dv.map(value => numberField(value, 0, 15))
  const effort = source.statExp.map(value => numberField(value, 0, 65535))
  panel.append(group('pokemon-stats', ...['Stat.', 'DV', 'Exp.', 'Total'].map(label => node('b', label))))
  statLabels.forEach((name, i) => {
    const dv = i === 0 ? derived : genes[i - 1]
    dv.setAttribute('aria-label', 'DV · ' + name)
    effort[i].setAttribute('aria-label', 'Expérience de statistique · ' + name)
    values[i].setAttribute('aria-label', 'Total · ' + name)
    panel.append(group('pokemon-stats', node('span', name), dv, effort[i], values[i]))
  })
  panel.append(node('p', 'Les DV des PV dépendent des quatre autres DV. L’expérience de chaque statistique va de 0 à 65 535.', 'notice'))
  function read() {
    return { dv: genes.map(input => input.valueAsNumber), statExp: effort.map(input => input.valueAsNumber) }
  }
  function refresh(dex, level) {
    if (![...genes, ...effort].every(input => input.validity.valid)) return
    const data = read()
    derived.value = String(data.dv.reduce((bits, value) => (bits << 1) | (value & 1), 0))
    editor.stats({ dex, level, ...data }).forEach((value, i) => { values[i].value = String(value) })
  }
  return { panel, refresh, read }
}

function editForm(editor, source, submit, adding) {
  const form = group('pokemon-form')
  let free = false
  let dex = source.dex
  const normal = button('Normal', () => setMode(false))
  const custom = button('Libre', () => setMode(true))
  const hint = node('p', '', 'notice')
  const species = node('select')
  for (const entry of editor.species) {
    const name = String(entry.dex).padStart(3, '0') + ' · ' + entry.name
    species.append(new Option(name, String(entry.dex)))
  }
  species.value = String(dex)
  const nickname = node('input')
  nickname.type = 'text'
  nickname.required = true
  nickname.maxLength = 10
  nickname.spellcheck = false
  nickname.autocomplete = 'off'
  nickname.value = source.nickname
  const level = numberField(source.level, 2, 100)
  const experience = numberField(source.experience, 0, editor.experience(dex, 100))
  const moves = moveFields(editor, source.moves)
  const stats = statFields(editor, source)
  let useDefaults = adding
  moves.panel.addEventListener('input', () => { useDefaults = false })
  function updateStats() {
    if (Number.isInteger(level.valueAsNumber) && level.valueAsNumber >= 2 && level.valueAsNumber <= 100) {
      stats.refresh(dex, level.valueAsNumber)
    }
  }
  function updateMoves(reset = false) {
    const value = level.valueAsNumber
    // An existing specimen can be below the normal-mode minimum. Always show
    // its actual moves while the user decides whether to choose free mode.
    if (!Number.isInteger(value) || value < 2 || value > 100) return
    const available = free ? null : new Set(editor.allowedMoves(dex, value))
    if (reset) useDefaults = true
    moves.refresh(available, reset ? editor.create(dex, value).moves : null)
  }
  function updateBounds() {
    const minimum = free ? 2 : editor.minimumLevel(dex)
    level.min = String(minimum)
    experience.min = String(editor.experience(dex, minimum))
    experience.max = String(editor.experience(dex, 100))
    hint.textContent = free
      ? 'Toutes les attaques sont disponibles. Certaines combinaisons sont impossibles en jeu normal.'
      : 'Niveau minimum ' + minimum + '. Attaques de l’espèce à ce niveau et CT/CS compatibles. Pour conserver une attaque hors liste, passez en mode Libre.'
  }
  function setMode(enabled) {
    free = enabled
    normal.setAttribute('aria-pressed', String(!free))
    custom.setAttribute('aria-pressed', String(free))
    updateBounds()
    updateMoves()
    updateStats()
  }
  function syncLevel(reset = false) {
    if (!level.validity.valid) return
    experience.value = String(editor.experience(dex, level.valueAsNumber))
    updateMoves(reset)
    updateStats()
  }
  species.addEventListener('change', () => {
    const useDefaultName = nickname.value === editor.species[dex - 1].name
    dex = Number(species.value)
    if (useDefaultName) nickname.value = editor.species[dex - 1].name
    updateBounds()
    if (!level.validity.valid) level.value = level.min
    syncLevel(true)
  })
  level.addEventListener('input', () => syncLevel(useDefaults))
  experience.addEventListener('input', () => {
    if (!experience.validity.valid) return
    level.value = String(editor.level(dex, experience.valueAsNumber))
    updateMoves(useDefaults)
    updateStats()
  })
  stats.panel.addEventListener('input', updateStats)
  const reset = button('Attaques par défaut', () => updateMoves(true), 'wide')
  moves.panel.append(reset)
  const save = button(adding ? 'Ajouter à la sauvegarde' : 'Enregistrer les modifications', () => {
    for (const input of form.querySelectorAll('input')) {
      if (input.validity.valid) continue
      const details = input.closest('details')
      if (details) details.open = true
      input.reportValidity()
      return
    }
    const mon = {
      dex, nickname: nickname.value, level: level.valueAsNumber, experience: experience.valueAsNumber,
      moves: moves.read(), ...stats.read()
    }
    submit({ type: adding ? 'add' : 'edit', mon, free })
  }, 'primary wide')
  form.append(
    group('pair', normal, custom), hint, field('Espèce', species),
    node('small', 'Un changement d’espèce réinitialise les attaques.'),
    field('Surnom', nickname),
    group('pokemon-grid', field('Niveau', level), field('Expérience', experience)),
    moves.panel, stats.panel, save
  )
  setMode(false)
  return form
}

export function renderPokemon(container, { bytes, editor, commit, notice }) {
  const state = editor.read(bytes)
  const lists = [state.party, ...state.boxes]
  let box = -1
  let saving = false

  function locationName(index) {
    const name = index === -1 ? 'Équipe' : 'Boîte ' + (index + 1) + (index === state.currentBox ? ' · active' : '')
    return name + ' · ' + lists[index + 1].length + '/' + (index === -1 ? 6 : 20)
  }

  function locationSelect(destination) {
    const select = node('select')
    lists.forEach((list, i) => {
      if (destination && i - 1 === box) return
      const option = new Option(locationName(i - 1), String(i - 1))
      option.disabled = destination && list.length === (i === 0 ? 6 : 20)
      select.append(option)
    })
    return select
  }

  async function apply(action) {
    if (saving) return
    saving = true
    try {
      await commit(editor.apply(bytes, { box, ...action }))
    } catch (error) {
      notice(error.message)
    } finally {
      saving = false
    }
  }

  function display(...children) {
    container.replaceChildren(...children)
    const dialog = container.closest('dialog')
    if (dialog) dialog.scrollTop = 0
  }

  function list() {
    const select = locationSelect(false)
    select.value = String(box)
    select.addEventListener('change', () => {
      box = Number(select.value)
      list()
    })
    const members = lists[box + 1]
    const add = button('Ajouter un Pokémon', () => edit(null), 'primary wide')
    add.disabled = members.length >= (box === -1 ? 6 : 20)
    const rows = members.map((mon, index) => {
      const title = node('b', mon.nickname)
      const species = editor.species[mon.dex - 1].name
      title.append(node('small', species + ' · Niv. ' + mon.level + ' · PV ' + mon.hp + '/' + mon.stats[0]))
      return group('row', title, button('Ouvrir', () => details(index)))
    })
    if (!members.length) rows.push(node('p', box === -1 ? 'Équipe vide.' : 'Boîte vide.'))
    display(field('Emplacement', select), ...rows, add)
  }

  function edit(index) {
    const adding = index === null
    const mon = adding ? editor.create(1, 5) : lists[box + 1][index]
    const form = editForm(editor, mon, action => apply({ ...action, index }), adding)
    display(group('row', node('b', locationName(box)), button('Annuler', adding ? list : () => details(index))), form)
  }

  function details(index) {
    const mon = lists[box + 1][index]
    const title = node('b', mon.nickname)
    title.append(node('small', editor.species[mon.dex - 1].name + ' · Niv. ' + mon.level))
    const summary = group('pokemon-form')
    summary.append(
      group('row', title, button('Retour', list)),
      node('p', 'PV ' + mon.hp + '/' + mon.stats[0] + ' · Exp. ' + mon.experience.toLocaleString('fr-FR')),
      group('pair', button('Modifier', () => edit(index), 'primary'), button('Soigner', () => apply({ type: 'heal', index })))
    )
    for (const { id, pp, ups } of mon.moves) {
      if (!id) continue
      summary.append(group('row', node('b', editor.moves[id - 1].name), node('span', 'PP ' + pp + '/' + editor.maxPP(id, ups))))
    }
    if (box === -1 && state.party.length === 1) {
      summary.append(node('p', 'Le dernier Pokémon de l’équipe ne peut être ni déplacé ni supprimé.', 'notice'))
    } else {
      const destination = locationSelect(true)
      const move = button('Déplacer', () => {
        if (destination.value) apply({ type: 'move', index, to: Number(destination.value) })
      })
      move.disabled = !destination.value
      const remove = button('Supprimer', () => {
        if (window.confirm('Retirer ' + mon.nickname + ' de la sauvegarde du jeu ?')) apply({ type: 'delete', index })
      }, 'remove')
      summary.append(field('Destination', destination), group('pair row', move, remove))
    }
    display(summary)
  }

  list()
}
