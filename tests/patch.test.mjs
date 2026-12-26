import test from 'node:test'
import assert from 'node:assert/strict'
import { crc32 } from 'node:zlib'
import { applyPatch, createBps } from '../public/js/PatchCodec.js'

const limit = 8 * 1024 * 1024
const text = value => new TextEncoder().encode(value)
const hex = value => Buffer.from(value.replaceAll(' ', ''), 'hex')
const seed = text('abcd')
const ips = (records = '', suffix = '') =>
  Buffer.concat([text('PATCH'), hex(records), text('EOF'), hex(suffix)])

// Independently assemble small BPS files using manually encoded actions and
// Node's CRC implementation. This permits testing malformed but sealed files.
function seal(bytes) {
  bytes.writeUInt32LE(crc32(bytes.subarray(0, -4)), bytes.length - 4)
  return bytes
}

function fixture(source, target, actions) {
  const patch = Buffer.concat([
    text('BPS1'), Buffer.from([128 + source.length, 128 + target.length, 128]),
    hex(actions), Buffer.alloc(12)
  ])
  patch.writeUInt32LE(crc32(source), patch.length - 12)
  patch.writeUInt32LE(crc32(target), patch.length - 8)
  return seal(patch)
}

test('IPS applique les blocs bruts et RLE, les chevauchements, les extensions et EOF', () => {
  assert.deepEqual(applyPatch(seed, ips()), seed)
  const patch = ips('000001 0002 3132 000002 0000 0003 58 000007 0001 21')
  assert.deepEqual(applyPatch(seed, patch), text('a1XXX\0\0!'))
  assert.deepEqual(seed, text('abcd'))
  assert.deepEqual(applyPatch(seed, ips('', '000002')), text('ab'))
  assert.deepEqual(applyPatch(seed, ips('000001 0003 303132', '000002')), text('a0'))
  assert.equal(applyPatch(seed, ips('000100 0000 0004 00', '000000')).length, 0)
  assert.equal(applyPatch(seed, ips('7fffff 0001 01')).length, limit)
})

test('IPS refuse toute troncature imprévue, le RLE vide, les débordements et la surcharge RLE', () => {
  const valid = ips('000000 0002 fefe 000003 0000 0002 af')
  for (let end = 0; end < valid.length; end++) assert.throws(() => applyPatch(seed, valid.subarray(0, end)))
  for (const patch of [
    ips('000001 0000 0000 ff'), ips('', '00'), ips('', '0000'), ips('', '00000000'),
    ips('', '800001'), ips('800000 0001 00'), ips('7fffff 0000 0002 00'),
    ips('000000 0000 ffff 00'.repeat(513))
  ]) assert.throws(() => applyPatch(seed, patch))
})

test('BPS décode les quatre instructions, les deux curseurs relatifs et la copie chevauchante', () => {
  const expected = text('a!cda!cda!cda!bd')
  const patch = fixture(seed, expected, '80 81 21 86 84 a7 80 82 87 83 8f')
  assert.deepEqual(applyPatch(seed, patch), expected)
  const embedded = Buffer.concat([text('prefix'), patch, text('tail')])
  assert.deepEqual(applyPatch(seed.buffer, embedded.subarray(6, -4)), expected)
})

test('BPS encode uniquement les différences, avec vérification externe des trois CRC32', () => {
  const target = text('a!!d?')
  const actual = createBps(seed, target)
  const expected = fixture(seed, target, '80 85 2121 80 81 3f')
  assert.deepEqual(actual, new Uint8Array(expected))
  const info = 'Essai · été'
  const withInfo = createBps(seed, target, info)
  assert.equal(withInfo[6], 128 + text(info).length)
  assert.deepEqual(withInfo.slice(7, 7 + text(info).length), text(info))
  assert.deepEqual(applyPatch(seed, withInfo), target)
  assert.deepEqual(seed, text('abcd'))
  assert.deepEqual(target, text('a!!d?'))
})

test('BPS détecte séparément les CRC32 incorrects, la mauvaise source et les fichiers tronqués', () => {
  const patch = fixture(seed, text('abcd'), '8c')
  for (const [location, reason] of [[-12, /source/], [-8, /cible/], [-4, /correctif/]]) {
    const broken = Buffer.from(patch)
    broken[broken.length + location] ^= 1
    if (location !== -4) seal(broken)
    assert.throws(() => applyPatch(seed, broken), reason)
  }
  assert.throws(() => applyPatch(text('abce'), patch), /source/)
  assert.throws(() => applyPatch(text('abc'), patch), /source/)
  for (let end = 0; end < patch.length; end++) assert.throws(() => applyPatch(seed, patch.subarray(0, end)))
})

test('BPS refuse aussi les commandes invalides lorsque les CRC32 sont valides', () => {
  for (const [actions, reason] of [
    ['90', /Écriture/], ['81', /littérales/], ['88', /incomplète/],
    ['82', /tronqué/], ['82 83', /source/], ['82 88', /source/],
    ['83 80', /non écrite/], ['80 83 83', /non écrite/], ['80 83 82', /non écrite/],
    ['00 00 00 00 80', /limites/], ['8c 80', /Écriture/]
  ]) assert.throws(() => applyPatch(seed, fixture(seed, seed, actions)), reason)
  assert.throws(() => applyPatch(seed, fixture(seed, text('abcde'), '90')), /Lecture/)
  const metadataOverrun = fixture(seed, seed, '8c')
  metadataOverrun[6] = 0x82
  assert.throws(() => applyPatch(seed, seal(metadataOverrun)), /Métadonnées/)
  const enormous = fixture(seed, seed, '00 00 00 00 00 00 00 00')
  enormous[5] = 0
  enormous[6] = 0
  assert.throws(() => applyPatch(seed, seal(enormous)), /limites/)
})

test('BPS gère les seuils de longueur et les variations de taille jusqu’à 8 Mio', () => {
  for (const [length, expected] of [[0, '80'], [127, 'ff'], [128, '0080'], [16511, '7fff'], [16512, '000080']]) {
    const source = new Uint8Array(length)
    const patch = createBps(source, source)
    assert.deepEqual(patch.slice(4, 4 + hex(expected).length), new Uint8Array(hex(expected)))
    assert.deepEqual(applyPatch(source, patch), source)
  }
  for (const length of [0, 1, 5, 127, 128, 32768, 65535, 65536, 1048576, limit]) {
    const source = new Uint8Array(length)
    const target = new Uint8Array(length)
    if (length) target[length - 1] = 11
    const compact = createBps(source, target)
    assert(compact.length < 40)
    assert.deepEqual(applyPatch(source, compact), target)
    assert.deepEqual(applyPatch(source, createBps(source, seed)), seed)
    assert.deepEqual(applyPatch(seed, createBps(seed, target)), target)
  }
})

test('Les entrées et les résultats restent indépendants, y compris les vues partielles', () => {
  const source = Buffer.from('abcd')
  const target = Buffer.from('zzza!cdzzz').subarray(3, -3)
  for (const patch of [ips('000001 0001 21'), createBps(source, target)]) {
    const previous = Uint8Array.from(patch)
    const result = applyPatch(source, patch)
    assert.deepEqual(result, text('a!cd'))
    result.fill(0)
    assert.deepEqual(source, Buffer.from('abcd'))
    assert.deepEqual(Uint8Array.from(patch), previous)
  }
  const oversized = new Uint8Array(limit + 1)
  for (const value of [null, 'PATCH', [], oversized, new Uint16Array(4)]) {
    assert.throws(() => applyPatch(value, ips()))
    assert.throws(() => createBps(seed, value))
  }
  assert.throws(() => applyPatch(seed, text('IPS32')))
  assert.throws(() => applyPatch(seed, new Uint8Array(4 * limit + 1)))
  assert.throws(() => createBps(seed, seed, {}))
  assert.throws(() => createBps(seed, seed, 'é'.repeat(524289)))
})
