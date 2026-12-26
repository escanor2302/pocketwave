import { applyPatch } from './PatchCodec.js'
import { inspectRom, readLocalFile } from './core.js'
import { library, transact } from './storage.js'
import { identifyProfile, yellowFR } from './cheats/RomProfileRegistry.js'

async function inspect(bytes) {
  const result = await inspectRom(new File([bytes], 'image.gb'))
  // The standard importer tolerates an omitted checksum for homebrew.
  // This stricter path only accepts cartridges with a verifiable checksum.
  const expected = (bytes[0x14e] << 8) | bytes[0x14f]
  const sum = bytes.reduce((n, value) => n + value, 0) - bytes[0x14e] - bytes[0x14f]
  if ((sum & 0xffff) !== expected) throw new Error('Somme globale incorrecte. Aucun jeu ajouté.')
  return result.meta
}

export async function importPatch(game, file) {
  const format = file.name.match(/\.(ips|bps)$/i)?.[1].toUpperCase()
  if (!format || !file.size || file.size > 32 * 1024 * 1024) {
    throw new Error('Choisissez un fichier .bps ou .ips de 32 Mio maximum.')
  }
  const patch = await readLocalFile(file)
  const magic = String.fromCharCode(...patch.subarray(0, 5))
  if (format === 'BPS' ? !magic.startsWith('BPS1') : magic !== 'PATCH') {
    throw new Error('Le contenu du correctif ne correspond pas à son extension.')
  }
  const source = await library.rom(game.id)
  if (!source || game.patchSource || (await inspect(source)).id !== game.id) {
    throw new Error('Original introuvable ou empreinte SHA-256 incorrecte.')
  }
  const profile = await identifyProfile(game.id, source)
  if (profile && profile !== yellowFR) throw new Error('Sélectionnez la version originale du jeu.')
  if (format === 'IPS' && !confirm('Le format IPS ne vérifie ni la ROM source ni le résultat. Ce correctif est-il prévu pour « ' + game.name + ' » et sa version exacte ?')) return false
  const result = applyPatch(source, patch)
  const meta = await inspect(result)
  if (meta.id === game.id) throw new Error('Ce correctif ne change pas la ROM.')
  const target = await identifyProfile(meta.id, result)
  if (profile === yellowFR ? !target || target === yellowFR : target) {
    throw new Error('Empreintes SHA-256 incompatibles avec le profil Jaune Enhanced vérifié.')
  }
  if ((await library.list()).some(entry => entry.id === meta.id)) {
    throw new Error('Cette copie existe déjà. Aucun remplacement.')
  }
  meta.name = target?.title || game.name.slice(0, 75) + ' · Copie ' + format
  meta.patchSource = game.id
  meta.patchFormat = format
  if (!confirm('Créer « ' + meta.name + ' » avec des sauvegardes séparées ?\n' +
    (target ? 'Profil Jaune Enhanced vérifié.' : 'Aucun profil Pokémon reconnu.') +
    '\nSHA-256 de la copie\n' + meta.id)) return false
  // add() rejects duplicates even if another tab imported the same file
  // between the preview and confirmation. Both stores commit together.
  await transact(['games', 'roms'], 'readwrite', open => {
    open('games').add(meta, meta.id)
    open('roms').add(result, meta.id)
  })
  return true
}
