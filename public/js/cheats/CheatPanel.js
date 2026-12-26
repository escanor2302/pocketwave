import { renderCodes } from './CodePanel.js'
import { renderTrainer } from './TrainerPanel.js'
import { renderPokemon } from './PokemonPanel.js'
import { renderInventory } from './InventoryPanel.js'
import { presets } from './EncounterManager.js'
import { library } from '../storage.js'
import { updateChecksums, verifySave } from './Gen1Save.js'

function node(tag, text = '', className = '') {
  const element = document.createElement(tag)
  element.className = className
  element.textContent = text
  return element
}

export async function showCheats(container, { player, notice, perform, panel, report }) {
  const session = player.cheats
  container.replaceChildren()
  if (!session) {
    container.append(node('p', 'Ouvrez un jeu pour accéder aux codes et aux outils de cette cartouche.', 'notice'))
    return
  }
  const { engine, manager, trainer, profile, editor, backups } = session
  const head = node('div', '', 'tool-head')
  const tabs = node('div', '', 'tool-tabs')
  const content = node('div')
  const status = node('p', '', 'tool-status')
  const title = profile?.title || player.game.name
  function refresh() {
    status.textContent = title + (session.active ? ' · Actif' : '')
  }
  function button(label, action, style) {
    const b = node('button', label, style)
    b.onclick = () => Promise.resolve().then(action).catch(report)
    return b
  }
  async function commit(action, resume = false) {
    await perform(async () => {
      if (player.cheats !== session || !panel.open || player.running || !content.isConnected) {
        throw new Error('Partie modifiée. Rouvrez les triches.')
      }
      await action()
    })
    if (resume) {
      panel.close()
      player.play()
    } else refresh()
  }
  if (trainer?.active) {
    container.append(node('h3', 'Combat de dresseur · Manche ' + trainer.round),
      node('p', 'Les sauvegardes attendent la fin du combat. Annuler rétablit votre position et votre équipe avant cette manche.', 'notice'),
      button('Annuler le combat', async () => {
        if (confirm('Rétablir la partie avant cette manche ?')) await commit(() => player.finishBattle('cancel'), true)
      }, 'wide'))
    container.append(content)
    return
  }

  refresh()
  head.append(status, button('Tout désactiver', async () => {
    if (session.active) await commit(() => session.disableAll())
    await showCheats(container, { player, notice, perform, panel, report })
    notice('Triches désactivées. Pour annuler les effets déjà appliqués, ouvrez Secours.')
  }))
  container.append(head, tabs, content)
  const buttons = new Map()
  async function select(label, render) {
    for (const [name, b] of buttons) b.setAttribute('aria-pressed', String(name === label))
    content.replaceChildren()
    const body = node('div')
    content.append(body)
    panel.scrollTop = 0
    try { await render(body) } catch (error) {
      body.replaceChildren(node('p', error.message, 'notice'))
    }
  }
  function tab(label, render, style) {
    const b = button(label, () => select(label, render), style)
    tabs.append(b)
    buttons.set(label, b)
  }
  const codes = body => {
    if (!profile) body.append(node('p', 'Codes universels · Aucun profil Pokémon vérifié pour cette ROM.'))
    const form = node('div')
    body.append(form)
    renderCodes(form, engine, entries => commit(() => session.change('Codes manuels', entries)))
  }
  tab('Codes', codes)
  tab('Secours', async body => {
    const records = await backups.list()
    body.append(node('p', records.length
      ? 'Restaurer recharge l’état et la sauvegarde native, puis désactive les triches. Les sept derniers points et le premier sont conservés.'
      : 'Une copie de secours sera créée avant chaque modification importante.', 'notice'))
    for (const record of records) {
      const row = node('div', '', 'row')
      const detail = node('b', record.reason)
      detail.append(node('small', new Date(record.date).toLocaleString('fr-FR')))
      row.append(detail, button('Restaurer', async () => {
        if (!confirm('Restaurer cette copie et désactiver toutes les triches ?')) return
        await commit(() => player.load(player.game, {
          state: backups.verify(record), safe: true, reason: 'Avant restauration'
        }), true)
      }))
      body.append(row)
    }
  })
  if (profile) {
    const configure = (enabled, encounter) => commit(() => session.change('Options Pokémon', engine.codes, enabled, encounter))
    tab('Préréglages', body => {
      body.append(node('p', 'Ces options restent actives pendant cette session. Les modifications de la partie peuvent persister après désactivation.', 'notice'))
      for (const [key, name] of Object.entries(presets)) {
        const label = node('label', name, 'option')
        const input = node('input')
        input.type = 'checkbox'
        input.checked = manager.enabled.has(key)
        input.onchange = async () => {
          const enabled = new Set(manager.enabled)
          try {
            if (input.checked && key === 'walls' && !confirm('Risque de blocage. Évitez les bords de carte et revenez au sol avant de sauvegarder. Continuer ?')) return
            if (input.checked) enabled.add(key)
            else enabled.delete(key)
            await configure(enabled, manager.encounter)
          } catch (error) { report(error) } finally { input.checked = manager.enabled.has(key) }
        }
        label.append(input)
        body.append(label)
      }
    })
    tab('Rencontres', body => {
      const current = manager.encounter
      const search = node('input')
      search.type = 'search'
      search.placeholder = 'Nom ou numéro du Pokédex'
      search.setAttribute('aria-label', search.placeholder)
      const species = node('select')
      species.setAttribute('aria-label', 'Espèce sauvage')
      const level = node('input')
      level.type = 'number'
      level.min = '2'
      level.max = '100'
      level.value = String(current?.level || 5)
      const mode = node('select')
      mode.add(new Option('Unique', 'once'))
      mode.add(new Option('Permanente', 'repeat'))
      mode.value = current?.repeat ? 'repeat' : 'once'
      const find = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
      function filter() {
        const query = find(search.value.trim()).replace(/^#/, '')
        const previous = species.value
        species.replaceChildren()
        for (const { dex, name } of editor.species) {
          if (!query || find(name).includes(query) || Number(query) === dex) {
            species.add(new Option('#' + String(dex).padStart(3, '0') + ' · ' + name, dex))
          }
        }
        if ([...species.options].some(o => o.value === previous)) species.value = previous
        if (!species.length) species.add(new Option('Aucun résultat', ''))
      }
      search.oninput = filter
      filter()
      species.value = String(current?.dex || 25)
      body.append(node('p', 'Le prochain tirage sauvage dans l’herbe ou sur l’eau utilisera ce choix. Les attaques se modifient après capture.', 'notice'), search, species)
      const fields = node('div', '', 'pokemon-grid')
      for (const [text, control] of [['Niveau', level], ['Fréquence', mode]]) {
        const label = node('label', text)
        label.append(control)
        fields.append(label)
      }
      const info = node('p')
      const update = () => {
        const choice = manager.encounter
        info.textContent = choice ? editor.species[choice.dex - 1].name + ' · Niv. ' + choice.level +
          (choice.repeat ? ' · Permanente' : ' · Unique') : 'Rencontres normales'
      }
      update()
      const actions = node('div', '', 'pair')
      actions.append(button('Désactiver', async () => {
        await configure(manager.enabled, null)
        update()
      }), button('Activer', async () => {
        await configure(manager.enabled, { dex: Number(species.value), level: Number(level.value), repeat: mode.value === 'repeat' })
        update()
      }, 'primary'))
      body.append(fields, actions, info)
    })
    function native(body, render, reason) {
      const bytes = session.core.ram.read()
      if (!verifySave(bytes)) {
        body.append(node('p', 'Sauvegardez dans le jeu avec START puis SAUVER et attendez la fin de l’écriture. Une sauvegarde native valide est requise.', 'notice'))
        return
      }
      const form = node('div')
      body.append(node('p', 'Édition de la dernière sauvegarde du jeu. Après validation, choisissez CONTINUER à l’écran titre. La partie en cours reste dans Secours.', 'notice'), form)
      render(form, { editor, bytes, rom: session.rom, notice, commit: async candidate => {
        session.validateRam(bytes)
        const ram = updateChecksums(candidate.slice())
        session.validateRam(ram)
        if (!confirm('Redémarrer avec ces changements sur la dernière sauvegarde native ? La progression depuis SAUVER sera placée dans Secours. Les triches seront désactivées.')) return
        await commit(() => player.load(player.game, { ram, restart: true, safe: true, reason }), true)
      } })
    }
    tab('Pokémon', body => native(body, renderPokemon, 'Édition Pokémon'))
    tab('Inventaire', body => native(body, renderInventory, 'Inventaire'))
    tab('Combats de dresseurs', async body => {
      const party = trainer.party
      if (!party.length || session.active) {
        body.append(node('p', 'Désactivez les autres triches. Restez immobile sur la carte avec un Pokémon apte au combat. Fermez les dialogues et les menus du jeu.', 'notice'))
        return
      }
      const last = await library.setting('trainer:' + session.id)
      renderTrainer(body, { editor, party, last, notice, launch: spec => commit(() => player.battle(spec), true) })
    }, 'battle-tab')
  }
  await select('Codes', codes)
}
