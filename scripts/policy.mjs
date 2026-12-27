import { createHash } from 'node:crypto'

// Binary files are pinned so a renamed ROM or save cannot be published as an asset.
const binaries = new Map([
  ['assets/dusk.png', '175a9e149ccf35456a0c08b35f2c0f57eb0365ae1af0b4c2c2b73bc223bb9f12'],
  ['assets/grain.png', '92d4e1c20901bcaf3f29fe39c0ff0427e41df1ee7b76a00bb3e2855d011ad97a'],
  ['assets/icon-180.png', 'd5e5c107495975e912e62d9faf6a90f5ebae05e7eddb4db226e7b95e16989b12'],
  ['assets/icon-192.png', '632db3a7e3d29f709f58ad09376f2a079d188b46df3f669c80a391a7363aabba'],
  ['assets/icon-512.png', '2e3dd96cae51b7f97e830a90385c69b7a0e607a8e5d787d988026492eca768dc'],
  ['vendor/binjgb/binjgb.wasm', '2d0f16e0b91b0ba7efc18c55d2136c088064b00cb0b38c1b327929bd5838d971'],
  ['vendor/space-grotesk/SpaceGrotesk.ttf', 'acad6de1fc93436f5c0f1f4137751ef04f1aea3063e7036535970ffcfbd79f72']
])
export const safeSite = new Set([
  ...binaries.keys(), '.nojekyll', 'index.html', 'manifest.webmanifest', 'style.css', 'sw.js',
  'js/app.js', 'js/audio.js', 'js/core.js', 'js/input.js', 'js/player.js', 'js/storage.js',
  'js/tutorial.js', 'tutorial.css', 'graphics.css',
  ...['Artwork', 'BattleScene', 'GraphicsPanel', 'GraphicsSettings', 'HDRenderer', 'NativeFallbackRenderer',
    'PaletteManager', 'PerformanceMonitor', 'RenderLayerManager', 'SpriteReplacementEngine',
    'TexturePackManager', 'TileReplacementEngine'].map(name => 'js/hd/' + name + '.js'),
  'js/PatchCodec.js', 'js/PatchManager.js',
  ...['CheatEngine', 'CheatSession', 'CodePanel', 'CheatPanel', 'EncounterManager',
    'FieldGate', 'GameGenieParser', 'GameSharkParser', 'Gen1Data', 'Gen1Save',
    'InventoryEditor', 'InventoryPanel', 'MemoryAdapter', 'PokemonGen1Editor', 'PokemonPanel',
    'RomProfileRegistry', 'SaveBackupManager', 'TrainerBattle', 'TrainerPanel',
    'TrainerRoster'].map(name => 'js/cheats/' + name + '.js'),
  'vendor/binjgb/binjgb.js', 'vendor/binjgb/EMSCRIPTEN.txt', 'vendor/binjgb/LICENSE',
  'vendor/binjgb/MUSL.txt', 'vendor/space-grotesk/OFL.txt'
])

const forbidden = [
  /-----BEGIN (?:\w+ )*PRIVATE KEY-----/,
  /\b(?:github_pat_[a-z\d_]{20,}|gh[pousr]_[a-z\d]{20,}|AKIA[A-Z\d]{16})/i,
  /https?:\/\/[^/\s]+:[^/\s]+@/i,
  /(?:password|access_token|secret|api_key)\s*[:=]\s*['"][^'"]{8,}['"]/i,
  /(?:[a-z]:[\\/]+Users[\\/]+|\/(?:home|Users)\/)[^\s/\\]+/i,
  /[A-Za-z0-9+/]{2048,}={0,2}/
]

export function checkContent(path, bytes, historical = false) {
  const asset = path.startsWith('public/') && path.slice(7)
  if (asset && !safeSite.has(asset)) throw new Error('Ressource hors inventaire')
  if (binaries.has(asset)) {
    if (historical && asset === 'vendor/binjgb/binjgb.wasm' &&
      createHash('sha256').update(bytes).digest('hex') === '53115a4b2915c71b188923238326816a48567f0a5d87a804ee266bb30602a3a6') return
    if (createHash('sha256').update(bytes).digest('hex') !== binaries.get(asset)) {
      throw new Error('Contenu binaire inattendu dans ' + asset)
    }
    return
  }
  if (bytes.length > 512 * 1024 || bytes.includes(0)) throw new Error('Fichier binaire ou volumineux inattendu')
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  if (forbidden.some(pattern => pattern.test(text))) throw new Error('Donnée à vérifier dans ' + path)
}
