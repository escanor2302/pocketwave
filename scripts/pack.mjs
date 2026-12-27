// Local authoring utility. The PWA accepts only PWHD, never a PNG or a directory.
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { crc32, deflateSync, inflateSync } from 'node:zlib'
import { buildPack, parsePack } from '../public/js/hd/TexturePackManager.js'

const signature = Buffer.from('89504e470d0a1a0a', 'hex')
const create = (path, data) => writeFile(path, data, { flag: 'wx' })
const json = value => JSON.stringify(value, null, 2) + '\n'
const check = (test, message = 'PNG invalide. Conservez les dimensions, en RGBA 8 bits non entrelacé.') => {
  if (!test) throw new Error(message)
}

async function read(path, limit) {
  const info = await lstat(path)
  check(info.isFile() && info.size > 0 && info.size <= limit, 'Fichier vide, trop volumineux ou lien interdit.')
  return readFile(path)
}

function u32(number) {
  const bytes = Buffer.alloc(4)
  bytes.writeUInt32BE(number)
  return bytes
}

function chunk(name, data) {
  const bytes = Buffer.concat([Buffer.from(name), data])
  return Buffer.concat([u32(data.length), bytes, u32(crc32(bytes))])
}

function png(width, height, rgba) {
  const stride = 4 * width
  const scanlines = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) rgba.copy(scanlines, (stride + 1) * y + 1, stride * y, stride * (y + 1))
  return Buffer.concat([
    signature, chunk('IHDR', Buffer.concat([u32(width), u32(height), Buffer.from([8, 6, 0, 0, 0])])),
    chunk('IDAT', deflateSync(scanlines)), chunk('IEND', Buffer.alloc(0))
  ])
}

function paeth(a, b, c) {
  const p = a + b - c
  const x = Math.abs(p - a), y = Math.abs(p - b), z = Math.abs(p - c)
  return x <= y && x <= z ? a : y <= z ? b : c
}

// Bound inflation by the atlas dimensions before decoding any rows.
function decode(data, width, height) {
  check(data.subarray(0, 8).equals(signature))
  const blocks = []
  let end = false
  for (let p = 8; p < data.length;) {
    check(p + 12 <= data.length)
    const size = data.readUInt32BE(p)
    check(p + size + 12 <= data.length)
    const type = data.toString('latin1', p + 4, p + 8)
    const bytes = data.subarray(p + 8, p + 8 + size)
    check(data.readUInt32BE(p + 8 + size) === crc32(data.subarray(p + 4, p + 8 + size)))
    if (p === 8) {
      check(type === 'IHDR' && size === 13 && bytes.readUInt32BE(0) === width &&
        bytes.readUInt32BE(4) === height && bytes.subarray(8).equals(Buffer.from([8, 6, 0, 0, 0])))
    } else if (type === 'IDAT') {
      check(blocks.length < 8192)
      blocks.push(bytes)
    } else if (type === 'IEND') {
      check(!size && p + 12 === data.length)
      end = true
    } else check(/^[a-z]/.test(type) && type !== 'acTL')
    p += size + 12
  }
  check(end && blocks.length)
  const stride = 4 * width
  const length = height * (stride + 1)
  const bytes = inflateSync(Buffer.concat(blocks), { maxOutputLength: length })
  check(bytes.length === length)
  const out = Buffer.alloc(stride * height)
  for (let y = 0, i = 0, p = 0; y < height; y++) {
    const filter = bytes[p++]
    check(filter <= 4)
    for (let x = 0; x < stride; x++, i++) {
      const a = x < 4 ? 0 : out[i - 4]
      const b = y ? out[i - stride] : 0
      const c = x >= 4 && y ? out[i - stride - 4] : 0
      out[i] = bytes[p++] + (filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b
        : filter === 3 ? (a + b) >> 1 : paeth(a, b, c))
    }
  }
  return out
}

function layout(tiles, scale) {
  check([2, 3, 4].includes(scale), 'Choisissez une échelle de 2, 3 ou 4.')
  check(Array.isArray(tiles) && tiles.length && tiles.length <= 4096, 'Scène vide ou supérieure à 4 096 tuiles.')
  const edge = scale * 8
  const columns = Math.min(16, tiles.length)
  const width = edge * columns
  const height = edge * Math.ceil(tiles.length / columns)
  const offset = (index, y) => ((Math.floor(index / columns) * edge + y) * width + (index % columns) * edge) * 4
  return { edge, width, height, offset }
}

async function init(source, folder, scale) {
  const { rom, tiles } = JSON.parse(await read(source, 2 * 1024 ** 2))
  const { edge, width, height, offset } = layout(tiles, scale)
  const art = Buffer.alloc(width * height * 4)
  const blank = png(width, height, art)
  check(typeof rom === 'string' && /^[a-f0-9]{64}$/.test(rom), 'Identifiant de ROM invalide.')
  for (const [i, tile] of tiles.entries()) {
    check(typeof tile.key === 'string' && /^[a-f0-9]{32}$/.test(tile.key), 'Tuile incorrecte.')
    const planes = Buffer.from(tile.key, 'hex')
    for (let y = 0; y < edge; y++) {
      const row = 2 * Math.floor(y / scale)
      for (let x = 0; x < edge; x++) {
        const bit = 7 - Math.floor(x / scale)
        const shade = ((planes[row] >> bit) & 1) + 2 * ((planes[row + 1] >> bit) & 1)
        const color = (3 - shade) * 85
        art.set([color, color, color, 255], offset(i, y) + 4 * x)
      }
    }
  }
  await mkdir(folder)
  await create(join(folder, 'manifest.json'), json({ name: 'Mon pack', version: '1.0', roms: [rom], scale, tiles }))
  await create(join(folder, 'reference.png'), png(width, height, art))
  await create(join(folder, 'textures.png'), blank)
  console.log(tiles.length, 'tuiles ·', edge, 'px par côté · dessinez dans textures.png. Gardez les références privées.')
}

async function build(folder, target) {
  check(/\.pwhd$/i.test(target), 'Choisissez un nom de sortie .pwhd.')
  const { name, version, roms, scale, tiles } = JSON.parse(await read(join(folder, 'manifest.json'), 2 * 1024 ** 2))
  const { edge, width, height, offset } = layout(tiles, scale)
  const image = decode(await read(join(folder, 'textures.png'), 20 * 1024 ** 2), width, height)
  const resources = []
  for (const [i, tile] of tiles.entries()) {
    const rgba = new Uint8Array(edge * edge * 4)
    for (let y = 0; y < edge; y++) {
      const p = offset(i, y)
      rgba.set(image.subarray(p, p + 4 * edge), y * 4 * edge)
    }
    if (rgba.some((byte, i) => (i & 3) === 3 && byte)) resources.push({ ...tile, scale, rgba })
  }
  check(resources.length, 'Dessinez au moins une tuile dans textures.png.')
  const bytes = await buildPack({ name, version, roms, resources })
  await parsePack(bytes)
  await create(target, bytes)
  console.log(resources.length, 'tuiles ·', bytes.length, 'octets')
}

const [action, source, target, scale] = process.argv.slice(2)
try {
  if (action === 'init' && source && target) await init(source, target, Number(scale || 4))
  else if (action === 'build' && source && target) await build(source, target)
  else if (action === 'check' && source) {
    const { name, version, hash, roms, resources } = await parsePack(await read(source, 12 * 1024 ** 2), target)
    console.log(json({ name, version, hash, roms, tiles: resources.length }))
  } else throw new Error('node scripts/pack.mjs init scene.json atelier [2|3|4] | build atelier sortie.pwhd | check sortie.pwhd [SHA256]')
} catch (error) {
  console.error(error.code === 'EEXIST' ? 'La destination existe déjà. Choisissez un autre nom.' : error.message)
  process.exitCode = 1
}
