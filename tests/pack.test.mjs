import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildPack, parsePack, TexturePackManager } from '../public/js/hd/TexturePackManager.js'
import { defaults, sanitize } from '../public/js/hd/GraphicsSettings.js'

const rom = 'abcd'.repeat(16)
const key = 'f001'.repeat(8)
const tile = { key, layer: 'bg', bank: 1, index: 383, palette: 7 }
const manifest = { name: 'Étoiles', version: '1.0', roms: [rom] }
const texture = (scale, fields = {}) => ({
  ...tile, scale, rgba: Uint8Array.from({ length: 256 * scale * scale }, (_, i) => (i * 3) & 255), ...fields
})
const sample = () => buildPack({ ...manifest, resources: [texture(2)] })
const resign = data => Buffer.concat([data, createHash('sha256').update(data).digest()])

test('PWHD · exact RGBA round trip, 3 layers, 3 resolutions, nonzero offset', async () => {
  const resources = [texture(2), texture(3, { layer: 'win' }), texture(4, { layer: 'obj', index: 10 })]
  const bytes = await buildPack({ ...manifest, resources })
  const input = new Uint8Array(bytes.length + 3)
  input.set(bytes, 2)
  const result = await parsePack(input.subarray(2, 2 + bytes.length), rom)
  assert.deepEqual(result.resources, resources)
  assert.equal(result.size, bytes.length)
  assert.equal(result.hash, Buffer.from(bytes.subarray(-32)).toString('hex'))
  assert.equal(result.name, manifest.name)
  await assert.rejects(parsePack(bytes, '1'.repeat(64)), /incompatible/)
})

test('PWHD · corrupt, oversized, short, trailing and ambiguous data rejected', async () => {
  const bytes = Buffer.from(await sample())
  for (const index of [0, 4, 8, 24, bytes.length - 40, bytes.length - 1]) {
    const data = Buffer.from(bytes)
    data[index] ^= 128
    await assert.rejects(parsePack(data, rom))
  }
  const payload = bytes.subarray(0, -32)
  await assert.rejects(parsePack(resign(payload.subarray(0, -1))), /incomplètes/)
  await assert.rejects(parsePack(resign(Buffer.concat([payload, Buffer.alloc(1)]))), /excédentaires/)
  const size = payload.readUInt32LE(8)
  const raw = payload.toString('utf8', 12, 12 + size)
  for (const field of ['"name":"test"', '"__proto__":{}', '"path":"../x"', '"url":"file:///x"']) {
    const json = Buffer.from('{' + field + ',' + raw.slice(1))
    const changed = Buffer.concat([payload.subarray(0, 12), json, payload.subarray(12 + size)])
    changed.writeUInt32LE(json.length, 8)
    await assert.rejects(parsePack(resign(changed)), /Manifeste/)
  }
  const manager = new TexturePackManager(rom)
  const file = { name: 'x.pwhd', size: 12 * 1024 ** 2 + 1, arrayBuffer() { assert.fail() } }
  await assert.rejects(manager.importFile(file), /Taille/)
  await assert.rejects(manager.importFile({ ...file, name: 'x.zip' }), /pwhd/)
  await assert.rejects(parsePack(new Uint8Array(10)))
})

test('PWHD · identity, sizes, bounds, duplicate resources and unsafe names', async () => {
  for (const fields of [
    { key: 'bad' }, { palette: 8 }, { index: 384 }, { bank: -1 }, { bank: 0.5 }, { scale: 1 },
    { scale: '2' }, { layer: 'background' }, { path: '../x' }, { rgba: new Uint8Array(17) }
  ]) await assert.rejects(buildPack({ ...manifest, resources: [texture(2, fields)] }))
  for (const fields of [
    { name: '../pack' }, { name: '<img>' }, { name: '\u202etest' }, { version: '' }, { roms: [rom, rom] },
    { roms: ['abcd'] }, { resources: [] }, { resources: [texture(2), texture(3)] }
  ]) await assert.rejects(buildPack({ ...manifest, resources: [texture(2)], ...fields }))
})

test('HD settings · invalid preferences use safe defaults', () => {
  assert.deepEqual(sanitize(null), defaults)
  assert.deepEqual(sanitize({ mode: 'other', scale: 0, sharpness: '100', color: 1, effects: {}, url: 'x' }), defaults)
  const values = { mode: 'custom', scale: 4, sharpness: 37, color: true, effects: 'low', shadows: false, battery: true }
  assert.deepEqual(sanitize(values), values)
})

test('PWHD CLI · generate atlas, import painted tiles, check game, preserve existing outputs', async t => {
  const root = await mkdtemp(join(tmpdir(), 'pwhd-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const cli = fileURLToPath(new URL('../scripts/pack.mjs', import.meta.url))
  const run = (...args) => execFileSync(process.execPath, [cli, ...args], { encoding: 'utf8', stdio: 'pipe' })
  const scene = join(root, 'scene.json')
  const folder = join(root, 'art')
  const out = join(root, 'out.pwhd')
  await writeFile(scene, JSON.stringify({ rom, tiles: [tile, { ...tile, index: 42 }] }))
  run('init', scene, folder, '3')
  assert.throws(() => run('init', scene, folder))
  assert.throws(() => run('build', folder, out), /Dessinez/)
  // Synthetic 2bpp sample only. Real references stay private.
  await copyFile(join(folder, 'reference.png'), join(folder, 'textures.png'))
  run('build', folder, out)
  assert.equal(JSON.parse(run('check', out, rom)).tiles, 2)
  assert.throws(() => run('check', out, '1'.repeat(64)), /incompatible/)
  assert.throws(() => run('build', folder, out), /déjà/)
  const pack = await parsePack(await readFile(out), rom)
  assert.equal(pack.resources[0].rgba.length, 24 * 24 * 4)
  assert.deepEqual(Array.from(pack.resources[0].rgba.subarray(0, 4)), [170, 170, 170, 255])
  const png = await readFile(join(folder, 'textures.png'))
  png[20] ^= 1
  await writeFile(join(folder, 'textures.png'), png)
  assert.throws(() => run('build', folder, out), /PNG/)
})
