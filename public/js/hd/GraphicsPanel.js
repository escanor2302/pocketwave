import { library } from '../storage.js'
import { editionName } from '../cheats/RomProfileRegistry.js'
import { TexturePackManager } from './TexturePackManager.js'
import { loadSettings, saveSettings } from './GraphicsSettings.js'

const $ = id => document.getElementById(id)
const modes = { normal: 'Normal', hd: 'HD', custom: 'HD personnalisé' }
const enhanced = 'ccb5340f05e905b3d844a503fa42b38f2424edf5c005cc460e2c6ceb0502ff88'
const controls = ['scale', 'sharpness', 'effects', 'shadows', 'color', 'battery']
const units = bytes => (bytes / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Kio'

function node(tag, text = '', className = '') {
  const element = document.createElement(tag)
  element.textContent = text
  element.className = className
  return element
}

function download(filename, data) {
  const link = node('a')
  link.href = URL.createObjectURL(new Blob([data], { type: 'application/octet-stream' }))
  link.download = filename
  $('graphics').append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}

function thumbnails(preview) {
  // One tiny surface per pack, independent of the number of preview tiles.
  const strip = node('canvas', '', 'hd-strip')
  strip.setAttribute('aria-label', 'Aperçu des premières tuiles')
  strip.width = 6 * 32
  strip.height = 32
  const context = strip.getContext('2d')
  if (!context) return strip
  const pixels = context.createImageData(strip.width, strip.height)
  const output = new Uint32Array(pixels.data.buffer)
  preview.forEach((data, index) => {
    if (!(data instanceof Uint8Array) || ![1024, 2304, 4096].includes(data.length)) return
    const source = new Uint32Array(data.buffer, data.byteOffset, data.length / 4)
    const edge = Math.sqrt(source.length)
    for (let y = 0; y < 32; y++) {
      const start = Math.floor(y * edge / 32) * edge
      for (let x = 0; x < 32; x++) {
        output[y * strip.width + index * 32 + x] = source[start + Math.floor(x * edge / 32)]
      }
    }
  })
  context.putImageData(pixels, 0, 0)
  return strip
}

export async function showGraphics({ player, notice, perform, panel, report }) {
  const game = player.game
  $('graphics-empty').hidden = Boolean(game)
  $('graphics-options').hidden = true
  if (!game) return
  const { id } = game
  const [settings, manager] = await Promise.all([loadSettings(id), new TexturePackManager(id).load()])
  if (game !== player.game || $('graphics').hidden || !panel.open) return
  if (player.graphicsStatus?.mode === 'normal') settings.mode = 'normal'
  $('hd-game').textContent = (editionName(id) || game.name) + ' · ' + id.slice(0, 8)
  $('hd-author').open = false
  $('demo-pack').hidden = id !== enhanced
  $('graphics-options').hidden = false

  function display() {
    const status = player.graphicsStatus
    const scale = status?.scale || 1
    $('hd-status').textContent = modes[status?.mode || 'normal'] + ' · ' + 160 * scale + ' × ' + 144 * scale
    const ctx = $('hd-preview').getContext('2d')
    const screen = document.querySelector('.screen canvas')
    if (screen.width !== ctx.canvas.width) {
      ctx.canvas.width = screen.width
      ctx.canvas.height = screen.height
    }
    ctx.drawImage(screen, 0, 0)
    $('hd-tip').textContent = {
      normal: 'Image native du jeu. Essayez HD pour comparer.',
      hd: 'Rendu intégré. La résolution peut baisser pour préserver la fluidité.',
      custom: status?.hits ? 'Packs actifs. Les éléments manquants gardent leur apparence d’origine.'
        : 'Aucune tuile remplacée dans cette scène. Essayez une autre zone.'
    }[settings.mode]
    for (const mode in modes) $('mode-' + mode).setAttribute('aria-pressed', String(mode === settings.mode))
    $('hd-options').disabled = settings.mode === 'normal'
    for (const key of controls) {
      const field = $('hd-' + key)
      if (field.type === 'checkbox') field.checked = settings[key]
      else field.value = settings[key]
    }
    $('hd-sharpness-value').textContent = settings.sharpness + ' %'
  }

  // Reuse verified pixels for successive slider edits in this panel only.
  let cached
  panel.addEventListener('close', () => { cached = null }, { once: true })

  // Apply while paused, before persisting, so edits never reload the cartridge.
  async function apply() {
    let resources = []
    try {
      if (settings.mode === 'custom') {
        if (cached?.revision !== manager.revision) {
          cached = { revision: manager.revision, resources: await manager.resources() }
        }
        resources = cached.resources
        if (!resources.length) settings.mode = 'normal'
      } else cached = null
      if (!player.setGraphics({ settings: { ...settings }, resources })) {
        settings.mode = 'normal'
        notice('Impossible d’activer ce rendu. Retour au mode Normal.')
      }
    } catch (error) {
      settings.mode = 'normal'
      player.setGraphics({ settings: { ...settings }, resources: [] })
      await saveSettings(id, settings)
      throw error
    }
    await saveSettings(id, settings)
  }

  const action = operation => {
    const root = $('graphics-options')
    root.inert = true
    root.setAttribute('aria-busy', 'true')
    const revision = manager.revision
    return perform(operation).catch(error => {
      list()
      report(error)
    }).finally(() => {
      root.inert = false
      root.setAttribute('aria-busy', 'false')
      display()
      if (revision !== manager.revision) list()
    })
  }

  function list() {
    const container = $('pack-list')
    container.replaceChildren()
    manager.packs.forEach((pack, index) => {
      const card = node('article', '', 'hd-pack')
      const label = node('label', '', 'option')
      const title = node('b', pack.name + ' · ' + pack.version)
      title.append(node('small', 'Compatible · ' + pack.count + (pack.count > 1 ? ' tuiles' : ' tuile') +
        ' · ' + units(pack.size)))
      const active = node('input')
      active.type = 'checkbox'
      active.checked = pack.enabled
      active.setAttribute('aria-label', 'Activer ' + pack.name)
      const update = command => action(async () => {
        if (command === 'delete' && !confirm('Supprimer le pack « ' + pack.name + ' » pour ce jeu ?')) return
        await manager.update(pack.hash, command)
        if (command === 'toggle' && !pack.enabled) settings.mode = 'custom'
        if (settings.mode === 'custom') await apply()
      })
      active.onchange = () => update('toggle')
      label.append(title, active)
      const buttons = node('div', '', 'hd-buttons')
      for (const [command, text, tooltip, disabled] of [
        ['up', '↑', 'Monter', index === 0],
        ['down', '↓', 'Descendre', index === manager.packs.length - 1],
        ['export', 'Exporter', 'Exporter', false],
        ['delete', 'Supprimer', 'Supprimer', false]
      ]) {
        const button = node('button', text)
        button.disabled = disabled
        button.setAttribute('aria-label', tooltip + ' ' + pack.name)
        button.onclick = command === 'export'
          ? () => action(async () => download('Pocketwave-' + pack.hash.slice(0, 8) + '.pwhd', await manager.exportFile(pack.hash)))
          : () => update(command)
        buttons.append(button)
      }
      const info = node('details')
      info.append(node('summary', 'Empreintes SHA-256'), node('p', 'Pack · ' + pack.hash),
        ...pack.roms.map(rom => node('p', 'ROM · ' + rom)))
      card.append(label, thumbnails(pack.preview), buttons, info)
      container.append(card)
    })
  }

  for (const mode in modes) {
    $('mode-' + mode).onclick = () => {
      if (mode === 'custom' && !manager.packs.some(pack => pack.enabled)) {
        $('packs-title').focus()
        $('packs-title').scrollIntoView({ block: 'center' })
        notice('Pour activer le mode personnalisé, cochez un pack compatible.')
        return
      }
      action(async () => {
        settings.mode = mode
        await apply()
      })
    }
  }
  for (const key of controls) {
    const field = $('hd-' + key)
    field.onchange = () => action(async () => {
      settings[key] = field.type === 'checkbox' ? field.checked : key === 'effects' ? field.value : Number(field.value)
      await apply()
    })
  }
  $('hd-sharpness').oninput = event => { $('hd-sharpness-value').textContent = event.target.value + ' %' }
  const input = $('pack-file')
  $('import-pack').onclick = () => input.click()
  const install = async file => {
    await manager.importFile(file)
    notice('Pack ajouté. Cochez-le pour activer le rendu personnalisé.')
  }
  input.onchange = () => {
    const file = input.files[0]
    input.value = ''
    if (file && panel.open && game === player.game) action(() => install(file))
  }
  $('demo-pack').onclick = () => action(async () => {
    const { demo } = await import('./Artwork.js')
    const bytes = await demo(await library.rom(id))
    await install(new File([bytes], 'Sept-horizons.pwhd'))
  })
  $('export-tiles').onclick = () => action(async () => {
    const scene = await player.exportTiles()
    if (!scene?.tiles?.length) throw new Error('Aucune tuile disponible. Réessayez depuis une scène du jeu.')
    download('Pocketwave-' + id.slice(0, 8) + '.json', JSON.stringify(scene, null, 2))
  })
  display()
  list()
}
