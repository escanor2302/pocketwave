import { library, transact } from '../storage.js'
import { readLocalFile } from '../core.js'

// PWHD v1 is a flat, uncompressed archive with no filenames, URLs or offsets.
// The manifest determines the exact length and order of all RGBA blocks.
const header = Uint8Array.of(80, 87, 72, 68, 1, 0, 0, 0)
const prefix = 12
const trailer = 32
const mib = 1024 * 1024
const maxManifest = 512 * 1024
const maxSize = 12 * mib
const maxTiles = 4096
const sha = /^[a-f0-9]{64}$/
const tileKey = /^[a-f0-9]{32}$/
const hex = data => Array.from(data, byte => byte.toString(16).padStart(2, '0')).join('')
const digest = async data => new Uint8Array(await crypto.subtle.digest('SHA-256', data))
const tileSize = tile => (8 * tile.scale) ** 2 * 4
const invalid = 'Manifeste du pack incorrect.'

function check(test, detail = invalid) {
  if (!test) throw new Error(detail)
}

function object(value, keys) {
  check(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).every(key => keys.includes(key)))
}

function name(value, maxLength) {
  return typeof value === 'string' && value.length <= maxLength && value.trim().length &&
    !/[\p{Cc}\p{Cf}\p{Cs}<>/\\:]/u.test(value)
}

function validate(manifest) {
  object(manifest, ['name', 'version', 'roms', 'tiles'])
  const { roms, tiles } = manifest
  check(name(manifest.name, 48) && name(manifest.version, 16))
  check(Array.isArray(roms) && roms.length && roms.length <= 32 &&
    roms.every(value => typeof value === 'string' && sha.test(value)) && new Set(roms).size === roms.length)
  check(Array.isArray(tiles) && tiles.length && tiles.length <= maxTiles, 'Un pack doit contenir entre 1 et 4 096 tuiles.')
  const unique = new Set()
  let bytes = 0
  for (const tile of tiles) {
    object(tile, ['key', 'layer', 'scale', 'bank', 'index', 'palette'])
    check(typeof tile.key === 'string' && tileKey.test(tile.key) &&
      ['bg', 'win', 'obj'].includes(tile.layer) && [2, 3, 4].includes(tile.scale))
    for (const [field, upper] of [['index', 383], ['palette', 7], ['bank', 1]]) {
      if (field in tile) check(Number.isInteger(tile[field]) && tile[field] >= 0 && tile[field] <= upper)
    }
    const identity = [tile.key, tile.layer, tile.bank, tile.index, tile.palette].join(':')
    check(!unique.has(identity), 'Deux tuiles ciblent la même ressource dans ce pack.')
    unique.add(identity)
    bytes += tileSize(tile)
  }
  return bytes
}

function checkSize(size) {
  check(size > prefix + trailer && size <= maxSize, 'Taille du pack incorrecte. Maximum 12 Mio.')
}

export async function buildPack({ name, version, roms, resources }) {
  check(Array.isArray(resources) && resources.length <= maxTiles)
  const tiles = resources.map(({ rgba, ...tile }) => tile)
  const manifest = { name, version, roms, tiles }
  const size = validate(manifest)
  const json = new TextEncoder().encode(JSON.stringify(manifest))
  check(json.length <= maxManifest)
  const length = prefix + json.length + size + trailer
  checkSize(length)
  const output = new Uint8Array(length)
  output.set(header)
  new DataView(output.buffer).setUint32(8, json.length, true)
  output.set(json, prefix)
  let offset = prefix + json.length
  for (const resource of resources) {
    check(resource.rgba instanceof Uint8Array && resource.rgba.length === tileSize(resource),
      'Dimensions RGBA incorrectes.')
    output.set(resource.rgba, offset)
    offset += resource.rgba.length
  }
  output.set(await digest(output.subarray(0, offset)), offset)
  return output
}

export async function parsePack(bytes, rom) {
  check(bytes instanceof Uint8Array, 'Pack absent ou illisible.')
  checkSize(bytes.length)
  check(header.every((byte, i) => byte === bytes[i]), 'Format ou version du pack inconnu. Choisissez un fichier .pwhd.')
  const size = new DataView(bytes.buffer, bytes.byteOffset, prefix).getUint32(8, true)
  const end = bytes.length - trailer
  check(size > 0 && size <= maxManifest && prefix + size < end)
  const hash = await digest(bytes.subarray(0, end))
  check(hash.every((byte, i) => byte === bytes[end + i]), 'Intégrité du pack incorrecte. Vérifiez le fichier.')
  let manifest
  try {
    const json = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes.subarray(prefix, prefix + size))
    manifest = JSON.parse(json)
    // Reject ambiguous manifests including duplicate JSON member names.
    check(JSON.stringify(manifest) === json)
  } catch { throw new Error(invalid) }
  const expected = validate(manifest)
  check(prefix + size + expected === end, 'Données graphiques incomplètes ou excédentaires.')
  check(!rom || manifest.roms.includes(rom), 'Pack incompatible avec la version de ROM ouverte.')
  const { name, version, roms, tiles } = manifest
  let offset = prefix + size
  const resources = tiles.map(tile => {
    const start = offset
    offset += tileSize(tile)
    return { ...tile, rgba: bytes.subarray(start, offset) }
  })
  return { name, version, roms, resources, hash: hex(hash), size: bytes.length }
}

// Keep small previews in a separate index so unused packs stay on disk.
const catalog = id => 'packs:' + id
const archive = (id, hash) => ['texture', id, hash]

function checkLimits(packs) {
  check(packs.length <= 24 && packs.reduce((sum, pack) => sum + pack.size, 0) <= 48 * mib,
    'Limite de 24 packs ou 48 Mio pour ce jeu. Supprimez un pack avant cet import.')
  const enabled = packs.filter(pack => pack.enabled)
  check(enabled.reduce((sum, pack) => sum + pack.size, 0) <= 16 * mib &&
    enabled.reduce((sum, pack) => sum + pack.count, 0) <= 8192,
  'Packs actifs limités à 16 Mio et 8 192 tuiles. Désactivez un autre pack.')
}

export class TexturePackManager {
  constructor(id) {
    check(sha.test(id), 'Ouvrez une ROM avant de gérer les packs.')
    this.id = id
    this.packs = []
    this.revision = 0
  }

  async load() {
    const index = await library.setting(catalog(this.id))
    this.packs = index?.packs || []
    this.revision = index?.revision || 0
    checkLimits(this.packs)
    return this
  }

  async resources() {
    const resources = []
    for (const entry of this.packs) {
      if (!entry.enabled) continue
      const pack = await parsePack(await library.setting(archive(this.id, entry.hash)), this.id)
      check(pack.hash === entry.hash && pack.size === entry.size && pack.resources.length === entry.count,
        'Le pack enregistré a changé. Supprimez-le puis réimportez-le.')
      resources.push(...pack.resources)
    }
    return resources
  }

  async exportFile(hash) {
    const data = await library.setting(archive(this.id, hash))
    check((await parsePack(data, this.id)).hash === hash, 'Le pack enregistré a changé.')
    return data
  }

  async importFile(file) {
    check(/\.pwhd$/i.test(file.name), 'Sélectionnez un fichier .pwhd dans Fichiers.')
    checkSize(file.size)
    const data = await readLocalFile(file)
    const { hash, name, version, size, resources, roms } = await parsePack(data, this.id)
    check(!this.packs.some(pack => pack.hash === hash), 'Ce pack est déjà installé.')
    const preview = resources.slice(0, 6).map(tile => tile.rgba.slice())
    const entry = { hash, name, version, roms, size, preview, count: resources.length, enabled: false }
    await this.commit([entry, ...this.packs], store => store.put(data, archive(this.id, hash)))
  }

  async update(hash, action) {
    const index = this.packs.findIndex(entry => entry.hash === hash)
    check(index >= 0)
    const next = this.packs.slice()
    const entry = next[index]
    if (action === 'delete') {
      next.splice(index, 1)
      return this.commit(next, store => store.delete(archive(this.id, hash)))
    }
    if (action === 'toggle') {
      next[index] = { ...entry, enabled: !entry.enabled }
    } else {
      const dest = action === 'up' ? index - 1 : index + 1
      check(dest >= 0 && dest < next.length && ['up', 'down'].includes(action))
      next.splice(index, 1)
      next.splice(dest, 0, entry)
    }
    await this.commit(next)
  }

  async commit(packs, edit) {
    checkLimits(packs)
    const key = catalog(this.id)
    const revision = this.revision + 1
    // Serialize across windows. The archive and its catalog always change together.
    let conflict = false
    await transact('settings', 'readwrite', open => {
      const store = open('settings')
      const request = store.get(key)
      request.onsuccess = () => {
        if ((request.result?.revision || 0) !== this.revision) {
          conflict = true
          return
        }
        edit?.(store)
        store.put({ revision, packs }, key)
      }
    })
    check(!conflict, 'Les packs ont changé dans une autre fenêtre. Rouvrez Graphismes.')
    this.revision = revision
    this.packs = packs
  }
}
