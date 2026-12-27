import { inspectRom, readLocalFile } from './core.js'
import { Player } from './player.js'
import { setupTutorial } from './tutorial.js'
import { importPatch } from './PatchManager.js'
import { editionName } from './cheats/RomProfileRegistry.js'
import { library, connect, storageStatus } from './storage.js'

const $ = selector => document.querySelector(selector)
const panel = $('#panel')
const splash = $('.splash')
const toast = $('#message')
let timer, resumeAfterPanel = false, loading = false, recent = null
let preferences = { color: 'coral', volume: 65, fps: false }

function notice(text, duration = 3000) {
  clearTimeout(timer)
  const container = panel.open ? panel : document.body
  container.append(toast)
  toast.textContent = text
  toast.hidden = false
  timer = setTimeout(() => { toast.hidden = true }, duration)
}

function report(error) {
  const message = error.name === 'QuotaExceededError' ? 'Stockage saturé. Exportez votre sauvegarde et libérez de l’espace.'
    : error instanceof WebAssembly.RuntimeError ? 'Erreur du moteur. Vérifiez votre ROM et redémarrez le jeu.'
    : error instanceof DOMException ? 'Accès local impossible. Vérifiez le fichier et l’espace disponible.'
    : error.message
  notice(message || 'Opération impossible.', 6000)
}

function icon(selector, name) {
  $(selector + ' use').setAttribute('href', '#' + name)
}

function refresh() {
  const active = Boolean(player.game)
  splash.hidden = active
  $('#resume').hidden = !active || player.running
  $('#resume strong').textContent = player.game?.name || ''
  const idle = active && !player.running
  icon('#toggle', idle ? 'play' : 'pause')
  $('#toggle span').textContent = idle ? 'Reprendre' : 'Pause'
  $('#toggle').setAttribute('aria-label', $('#toggle span').textContent)
  $('#rate b').textContent = '×' + player.speed
  const battling = Boolean(player.cheats?.trainer?.active)
  $('#reset-game').disabled = !active || battling
  $('#open-library').disabled = $('#open-saves').disabled = battling
  $('#open-cheats').classList.toggle('enabled', Boolean(player.cheats?.active || battling))
  $('#fps').hidden = !player.running || !preferences.fps
  icon('#open-volume', preferences.volume && player.speed === 1 ? 'sound' : 'mute')
}

function toggle() {
  if (loading || panel.open || $('#tutorial[open]')) return
  if (!player.core) return openPanel('games')
  if (player.running) player.pause()
  else player.play()
}

export const player = new Player($('canvas'), {
  finishBattle: result => perform(async () => {
    await player.finishBattle(result)
    if (!panel.open) player.play()
  }).catch(report),
  toggle, notice, error: report, change: refresh,
  recover: () => confirm('L’état automatique est endommagé ou incompatible. Le remplacer et redémarrer avec la sauvegarde du jeu si disponible ?'),
  rate: fps => { $('#fps').textContent = fps.toFixed(1) + ' FPS' }
})

async function perform(action) {
  if (loading) throw new Error('Une opération est déjà en cours.')
  loading = true
  try {
    await player.pending
    await action()
  } finally {
    loading = false
    refresh()
  }
}

async function updateStorage(request = false) {
  const text = await storageStatus(request)
  for (const element of document.querySelectorAll('.storage-note')) element.textContent = text
  if (request && text.startsWith('Espace')) notice(text)
}

async function launch(game, options) {
  if (loading) return
  loading = true
  player.unlock()
  try {
    try {
      await player.load(game, options)
    } catch (error) {
      if (options?.safe || options?.state || options?.ram ||
          !(await library.setting('codes:' + game.id))?.some(entry => entry.enabled) ||
          !confirm('Échec du lancement. Réessayer avec les codes désactivés ?')) throw error
      await player.load(game, { ...options, safe: true })
    }
    recent = game
    resumeAfterPanel = false
    if (panel.open) panel.close()
    document.activeElement?.blur()
    player.play()
  } catch (error) {
    player.sound.pause()
    report(error)
  } finally { loading = false }
}

function chooseFile(selector) {
  const input = $(selector)
  if (selector === '#rom') player.unlock()
  // iOS Files can grey out unknown UTIs when accept is set. Validate the bytes ourselves.
  const container = panel.open ? panel : document.body
  container.append(input)
  input.value = ''
  input.click()
}

async function importGame() {
  const file = $('#rom').files[0]
  if (!file || loading) return
  player.unlock()
  updateStorage(true)
  try {
    const { meta, bytes, warning } = await inspectRom(file)
    if (warning && !confirm('La somme de contrôle ne correspond pas. Ce fichier peut être modifié ou endommagé. L’ouvrir quand même ?')) return
    const existing = (await library.list()).find(item => item.id === meta.id)
    await launch(existing || meta, existing ? {} : { bytes })
  } catch (error) {
    report(error)
  } finally {
    $('#rom').value = ''
    if (!player.running) player.sound.pause()
  }
}

function element(tag, text, className) {
  const node = document.createElement(tag)
  if (text) node.textContent = text
  if (className) node.className = className
  return node
}

function button(text, action, className) {
  const node = element('button', text, className)
  node.onclick = () => Promise.resolve(action()).catch(report)
  return node
}

function label(title, detail) {
  const node = element('b', title)
  node.append(element('small', detail))
  return node
}

function graphic(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const use = document.createElementNS(svg.namespaceURI, 'use')
  use.setAttribute('href', '#' + name)
  svg.append(use)
  return svg
}

async function showGames() {
  const list = $('#game-list')
  list.replaceChildren()
  const games = await library.list()
  games.sort((a, b) => Number(b.id === recent?.id) - Number(a.id === recent?.id) || b.added - a.added)
  if (!games.length) list.append(element('p', 'Aucun jeu dans la bibliothèque.'))
  for (const game of games) {
    const row = element('div', '', 'row')
    const open = button('', () => {
      if (game.id === player.game?.id && !player.failed) {
        resumeAfterPanel = true
        panel.close()
      } else return launch(game)
    }, 'game')
    const edition = editionName(game.id)
    const origin = game.patchSource
      ? 'Copie ' + game.patchFormat + ' · source ' + game.patchSource.slice(0, 8)
      : edition ? 'Copie modifiée' : 'Original'
    open.append(graphic('play'), label(edition || game.name, origin + ' · ' + game.model + ' · ' +
      game.size / 1024 + ' Kio · ' + game.id.slice(0, 8)))
    const remove = button('', async () => {
      if (loading || !confirm('Supprimer « ' + game.name + ' », ses packs graphiques et toutes ses sauvegardes locales ? Cette action est définitive.')) return
      await library.remove(game.id)
      if (game.id === player.game?.id) {
        resumeAfterPanel = false
        player.unload()
      }
      if (game.id === recent?.id) await showRecent()
      await showGames()
    }, 'remove square')
    remove.append(graphic('trash'))
    remove.setAttribute('aria-label', 'Supprimer ' + game.name)
    row.append(open, remove)
    list.append(row)
    if (game.id === player.game?.id) {
      list.append(button('Fermer le jeu', () => perform(async () => {
        await player.save()
        resumeAfterPanel = false
        player.unload()
        await showGames()
      }), 'wide'))
    } else if (!game.patchSource && !edition) {
      const input = element('input')
      input.type = 'file'
      input.hidden = true
      input.onchange = () => {
        const file = input.files[0]
        input.value = ''
        if (!file || !panel.open || player.game?.id === game.id) return
        perform(async () => {
          if (await importPatch(game, file)) {
            await showGames()
            notice('Copie ajoutée. Touchez son nom pour l’ouvrir.')
          }
        }).catch(report)
      }
      const patch = button('Appliquer un correctif BPS ou IPS', () => input.click(), 'wide')
      patch.setAttribute('aria-label', 'Appliquer un correctif BPS ou IPS à ' + game.name)
      list.append(input, patch)
    }
  }
}

async function showRecent() {
  const last = await library.setting('recent')
  const games = await library.list()
  recent = games.find(game => game.id === last) || games[0]
  if (!recent) {
    $('#import-main').replaceChildren(graphic('upload'), 'Importer une ROM')
    $('.splash small').textContent = 'Game Boy · Game Boy Color'
    return
  }
  $('#import-main').replaceChildren(graphic('play'), 'Reprendre')
  $('.splash small').textContent = recent.name
}

async function showSaves() {
  const game = player.game
  const list = $('#slots')
  list.replaceChildren()
  $('#battery').hidden = !player.core?.ram
  $('#save-game').textContent = game?.name || 'Ouvrez un jeu pour créer ou charger une sauvegarde.'
  if (!game) {
    list.append(button('Bibliothèque', () => openPanel('games'), 'wide'))
    return
  }
  for (const slot of ['auto', '1', '2', '3']) {
    const state = await library.save(game.id, slot)
    const row = element('div', '', 'row')
    const title = slot === 'auto' ? 'Automatique' : 'État ' + slot
    const date = state ? new Date(state.date).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'Vide'
    const load = button('Charger', () => launch(game, { state }))
    load.disabled = !state
    load.setAttribute('aria-label', 'Charger ' + title)
    row.append(label(title, date))
    if (slot !== 'auto') {
      const save = button('Sauver', async () => {
        if (state && !confirm('Remplacer la sauvegarde de l’état ' + slot + ' ?')) return
        await player.save(slot)
        await showSaves()
        notice('État ' + slot + ' enregistré')
      })
      save.disabled = player.failed
      save.setAttribute('aria-label', 'Sauver ' + title)
      row.append(save)
    }
    row.append(load)
    list.append(row)
  }
}

function exportRam() {
  const data = player.core.ram.read()
  const link = document.createElement('a')
  link.download = player.game.name.replace(/[^\p{L}\p{N} _.()-]/gu, '_') + '.sav'
  link.href = URL.createObjectURL(new Blob([data], { type: 'application/octet-stream' }))
  panel.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}

async function importRam() {
  const file = $('#sav').files[0]
  if (!file || !player.core?.ram) return
  if (!/\.sav$/i.test(file.name) || file.size !== player.core.ram.size) {
    notice('Fichier .sav incompatible. Le jeu attend ' + player.core.ram.size + ' octets.')
    return
  }
  if (!confirm('Remplacer la sauvegarde native de « ' + player.game.name + ' » et redémarrer ? Vérifiez que le fichier correspond au jeu.')) return
  player.unlock()
  const ram = await readLocalFile(file)
  $('#sav').value = ''
  await launch(player.game, { ram, restart: true, safe: true, reason: 'Import de sauvegarde' })
}

function configure(save = false) {
  document.documentElement.dataset.color = preferences.color
  for (const choice of document.querySelectorAll('[data-theme]')) {
    choice.setAttribute('aria-pressed', String(preferences.color === choice.dataset.theme))
  }
  player.sound.setVolume(preferences.volume / 100)
  $('#percent').textContent = preferences.volume + ' %'
  $('#level').value = preferences.volume
  $('#mute-control').textContent = preferences.volume ? 'Couper le son' : 'Réactiver le son'
  $('#show-fps').checked = preferences.fps
  if (save) library.set('preferences', preferences).catch(report)
  refresh()
}

function controllerStatus() {
  try {
    const pads = Array.from(navigator.getGamepads?.() || []).filter(Boolean)
    $('#controller').textContent = pads.some(pad => pad.mapping === 'standard')
      ? 'Manette standard connectée. Utilisez la croix ou le stick gauche.'
      : pads.length ? 'Manette détectée sans disposition standard.'
      : 'Associez une manette Bluetooth puis appuyez sur un bouton.'
  } catch { $('#controller').textContent = 'Manettes indisponibles dans ce navigateur.' }
}

async function openPanel(id) {
  if (loading) return
  if (!panel.open) {
    resumeAfterPanel = player.running
    player.pause()
    panel.showModal()
  }
  for (const section of panel.querySelectorAll('section')) section.hidden = section.id !== id
  panel.scrollTop = 0
  $('#heading').textContent = { games: 'Bibliothèque', saves: 'Sauvegardes', volume: 'Volume', settings: 'Réglages', cheats: 'Triches', graphics: 'Graphismes' }[id]
  try {
    if (id === 'games') await showGames()
    if (id === 'saves') await showSaves()
    if (id === 'cheats') {
      const { showCheats } = await import('./cheats/CheatPanel.js')
      await showCheats($('#cheats'), { player, notice, perform, panel, report })
    }
    if (id === 'settings') controllerStatus()
    if (id === 'graphics') {
      const { showGraphics } = await import('./hd/GraphicsPanel.js')
      if (panel.open && !$('#graphics').hidden) await showGraphics({ player, notice, perform, panel, report })
    }
    updateStorage()
  } catch (error) { report(error) }
}

function focusMode(value) {
  document.body.classList.toggle('focus', value)
  icon('#fullscreen', value ? 'shrink' : 'expand')
  $('#fullscreen span').textContent = value ? 'Quitter' : 'Plein écran'
  $('#fullscreen').setAttribute('aria-label', value ? 'Quitter le plein écran' : 'Plein écran')
}

$('#fullscreen').onclick = async () => {
  const next = !document.body.classList.contains('focus')
  focusMode(next)
  try {
    if (next) await document.documentElement.requestFullscreen?.()
    else if (document.fullscreenElement) await document.exitFullscreen()
  } catch { /* iPhone uses the CSS layout when fullscreen is unavailable. */ }
}
document.addEventListener('fullscreenchange', () => focusMode(Boolean(document.fullscreenElement)))
window.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !panel.open && !document.fullscreenElement) focusMode(false)
})
panel.addEventListener('close', () => {
  document.activeElement?.blur()
  if (resumeAfterPanel && !loading) player.play()
  resumeAfterPanel = false
})
panel.onclick = event => {
  if (event.target !== panel || loading) return
  const { top, bottom, left, right } = panel.getBoundingClientRect()
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) panel.close()
}
panel.addEventListener('cancel', event => { if (loading) event.preventDefault() })
$('#close-panel').onclick = () => { if (!loading) panel.close() }
$('#open-cheats').onclick = () => openPanel('cheats')
$('#toggle').onclick = $('#resume').onclick = toggle
$('#rate').onclick = () => player.accelerate()
$('#open-library').onclick = () => openPanel('games')
$('#open-saves').onclick = () => openPanel('saves')
$('#open-volume').onclick = () => openPanel('volume')
$('#open-settings').onclick = $('#offline').onclick = () => openPanel('settings')
$('#open-graphics').onclick = () => openPanel('graphics')
$('#graphics-back').onclick = () => openPanel('settings')
$('#graphics-library').onclick = () => openPanel('games')
$('#import-main').onclick = () => recent ? launch(recent) : chooseFile('#rom')
$('#import-file').onclick = () => chooseFile('#rom')
$('#rom').onchange = importGame
$('#rom').oncancel = () => { if (!player.running) player.sound.pause() }
$('#import-ram').onclick = () => chooseFile('#sav')
$('#sav').onchange = () => importRam().catch(report)
$('#export-ram').onclick = exportRam
$('#reset-game').onclick = () => {
  if (confirm('Redémarrer depuis la sauvegarde du jeu ? La progression depuis cette sauvegarde sera perdue.')) {
    launch(player.game, { restart: true })
  }
}
$('#level').oninput = event => {
  preferences.volume = Number(event.target.value)
  configure()
}
$('#level').onchange = () => configure(true)
$('#mute-control').onclick = () => {
  preferences.volume = preferences.volume ? 0 : 65
  configure(true)
}
$('#show-fps').onchange = event => {
  preferences.fps = event.target.checked
  configure(true)
}
for (const choice of document.querySelectorAll('[data-theme]')) {
  choice.onclick = () => {
    preferences.color = choice.dataset.theme
    configure(true)
  }
}
window.addEventListener('gamepadconnected', controllerStatus)
window.addEventListener('gamepaddisconnected', controllerStatus)

async function install() {
  const status = $('#offline')
  try {
    await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    const registration = await navigator.serviceWorker.ready
    const channel = new MessageChannel()
    channel.port1.onmessage = ({ data }) => {
      status.classList.toggle('ready', data.ready)
      status.querySelector('span').textContent = data.ready ? 'Hors ligne prêt' : 'Cache incomplet'
      status.title = status.querySelector('span').textContent
      status.setAttribute('aria-label', status.title)
      if (!data.ready) notice('Cache incomplet. Rouvrez l’app en ligne.')
      channel.port1.close()
    }
    registration.active.postMessage('check', [channel.port2])
  } catch {
    status.querySelector('span').textContent = 'Hors ligne indisponible'
    notice('Installation hors ligne indisponible. Utilisez HTTPS ou localhost.')
  }
}

async function initialize() {
  configure()
  install()
  await connect()
  Object.assign(preferences, await library.setting('preferences'))
  configure()
  await showRecent()
  $('#import-main').disabled = false
  await setupTutorial({ player, panel, notice })
}
initialize().catch(report)
