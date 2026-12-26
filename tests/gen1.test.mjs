import test from 'node:test'
import assert from 'node:assert/strict'
import { PokemonGen1Editor, updateChecksums, verifySave } from '../public/js/cheats/PokemonGen1Editor.js'
import { decodeText, encodeNickname } from '../public/js/cheats/Gen1Data.js'

// Synthetic table fixtures only. There is no executable game or commercial data.
function syntheticTables() {
  const rom = new Uint8Array(0x100000)
  rom.set(new TextEncoder().encode('POKEMON YELAPSF'), 0x134)
  for (let i = 0; i < 151; i++) {
    const dex = 151 - i
    rom[0x41036 + i] = dex
    rom.set([0x80 + i % 26, 0x50], 0xe8000 + 10 * i)
    const base = 0x383de + 28 * (dex - 1)
    rom.set([dex, 100, 50, 80, 60, 90, 2, 4, 20], base)
    rom.set([1, 0, 0, 0, [0, 3, 4, 5][(dex - 1) % 4], 1], base + 15)
    rom.set([0, 0x78], 0x3b1e8 + 2 * i)
  }
  rom.set([0, 5, 2, 10, 3, 0], 0x3b800)
  rom[0x1233c] = 4
  for (let i = 0; i < 8; i++) rom.set([0x80 + i, 0x50], 0x3997e + i * 2)
  for (let i = 0; i < 165; i++) {
    rom[0x38000 + i * 6 + 5] = i === 0 ? 40 : 10
    rom.set([0x80 + i % 26, 0x50], 0xbc000 + 2 * i)
  }
  return rom
}

function emptySave() {
  const bytes = Buffer.alloc(32768)
  bytes.set(encodeNickname('Test'), 0x2598)
  bytes.set([42, 33], 0x2605)
  bytes[0x2f2d] = bytes[0x30c1] = 0xff
  bytes.fill(0xa6, 0x4000)
  return updateChecksums(bytes)
}

const editor = new PokemonGen1Editor(syntheticTables())
const add = (bytes, box, dex = 1) => editor.apply(bytes, { type: 'add', box, mon: editor.create(dex, 30) })

test('Gen I tables decode internal IDs independently from dex numbers and support French characters', () => {
  assert.equal(editor.species.length, 151)
  assert.equal(editor.species[150].id, 1)
  assert.equal(editor.moves.length, 165)
  assert.equal(editor.trainers.length, 8)
  assert.equal(decodeText(encodeNickname('Noël♀éô')), 'Noël♀éô')
  assert.throws(() => encodeNickname('0123456789A'))
  assert.throws(() => encodeNickname('🌱'))
  assert.throws(() => new PokemonGen1Editor(new Uint8Array(255)))
  const damaged = syntheticTables()
  damaged[0x41036] = 0
  assert.throws(() => new PokemonGen1Editor(damaged))
})

test('Gen I experience groups, DV parity, stat experience rounding and 40 PP bonus cap', () => {
  assert.deepEqual([1, 2, 3, 4].map(dex => editor.experience(dex, 100)), [1000000, 1059860, 800000, 1250000])
  for (const dex of [1, 2, 3, 4]) {
    for (let level = 2; level < 100; level++) {
      assert.equal(editor.level(dex, editor.experience(dex, level)), level)
      assert.equal(editor.level(dex, editor.experience(dex, level + 1) - 1), level)
    }
  }
  assert.equal(editor.maxPP(1, 3), 61)
  assert.deepEqual(editor.stats({ dex: 1, level: 100, dv: [1, 0, 1, 0], statExp: [0, 9, 10, 65535, 16] }),
    [330, 107, 166, 190, 186])
  assert.throws(() => editor.experience(1, 1))
  assert.throws(() => editor.level(1, 1000001))
})

test('Gen I native party edit, four PP counters, healing and original trainer preservation', () => {
  const source = emptySave()
  const backup = Buffer.from(source)
  let bytes = add(source, -1)
  assert.deepEqual(source, backup)
  const mon = editor.read(bytes).party[0]
  mon.nickname = 'Noël'
  mon.moves = [1, 2, 3, 4].map((id, ups) => ({ id, pp: 2, ups }))
  mon.statExp = [1000, 300, 65535, 777, 12345]
  mon.dv = [0, 15, 5, 9]
  mon.level = 55
  mon.experience = editor.experience(1, 55) + 1
  bytes = editor.apply(bytes, { type: 'edit', box: -1, index: 0, mon })
  const edited = editor.read(bytes).party[0]
  assert.deepEqual(edited, { ...mon, hp: editor.stats(mon)[0], stats: editor.stats(mon) })
  assert.deepEqual(Array.from(bytes.slice(0x2f34 + 12, 0x2f34 + 14)), [42, 33])
  assert.equal(decodeText(bytes.slice(0x303c, 0x3047)), 'Test')
  assert.deepEqual(Buffer.from(bytes.slice(0x4000)), source.slice(0x4000))
  bytes[0x2f34 + 4] = 8
  bytes[0x2f34 + 2] = 1
  updateChecksums(bytes)
  const healed = editor.apply(bytes, { type: 'heal', box: -1, index: 0 })
  assert.equal(healed[0x2f34 + 4], 0)
  assert.equal(editor.read(healed).party[0].hp, edited.stats[0])
  assert.deepEqual(editor.read(healed).party[0].moves.map(move => move.pp), [40, 12, 14, 16])
})

test('Gen I rejects invalid moves, stats, experience and species before committing; free mode bypasses learnsets only', () => {
  const bytes = emptySave()
  const backup = Buffer.from(bytes)
  const draft = editor.create(1, 5)
  const request = mon => ({ type: 'add', box: -1, mon })
  assert.deepEqual(editor.allowedMoves(1, 5), [1, 2, 4])
  const bad = [
    { dex: 152 }, { dv: [1, 1, 1, 16] }, { statExp: [0, 0, 0, 0, 65536] },
    { moves: [] }, { experience: 1 }, { level: 1 }, { level: 110 }
  ]
  for (const patch of bad) assert.throws(() => editor.apply(bytes, { ...request({ ...draft, ...patch }), free: true }))
  for (const patch of [{ id: 2 }, { id: 0, pp: 0 }, { pp: 41 }, { ups: 4 }, { id: 166 }]) {
    const mon = structuredClone(draft)
    Object.assign(mon.moves[0], patch)
    assert.throws(() => editor.apply(bytes, { ...request(mon), free: true }))
  }
  draft.moves[1].id = 3
  assert.throws(() => editor.apply(bytes, request(draft)))
  assert.equal(editor.read(editor.apply(bytes, { ...request(draft), free: true })).party[0].moves[1].id, 3)
  assert.deepEqual(bytes, backup)
})

test('Gen I moves between both PC banks, the active box and the party, checking every checksum', () => {
  let bytes = add(add(emptySave(), -1), -1, 2)
  const before = editor.read(bytes).party
  for (const [box, to] of [[-1, 0], [0, 7], [7, 11], [11, -1]]) {
    bytes = editor.apply(bytes, { type: 'move', box, index: 0, to })
    assert.equal(verifySave(bytes), true)
  }
  assert.deepEqual(editor.read(bytes).party, before.reverse())
  assert.equal(bytes[0x284c], 0x80)
  for (const index of [0x2605, 0x3523, 0x4002, 0x5a4c, 0x5a52, 0x6002, 0x7a4c, 0x7a52]) {
    const copy = bytes.slice()
    copy[index] ^= 1
    assert.equal(verifySave(copy), false)
    assert.throws(() => add(copy, 1))
  }
  const invalid = bytes.slice()
  invalid[0x2f2d]++
  assert.equal(verifySave(updateChecksums(invalid)), false)
  assert.equal(verifySave(bytes.subarray(1)), false)
})

test('Gen I caps party and box lists, protects the last party member and preserves untouched records', () => {
  let bytes = add(emptySave(), -1)
  assert.throws(() => editor.apply(bytes, { type: 'delete', box: -1, index: 0 }))
  assert.throws(() => editor.apply(bytes, { type: 'move', box: -1, index: 0, to: 0 }))
  for (let i = 0; i < 5; i++) bytes = add(bytes, -1)
  for (let i = 0; i < 20; i++) bytes = add(bytes, 10, i + 1)
  assert.throws(() => add(bytes, -1))
  assert.throws(() => add(bytes, 10))
  assert.throws(() => editor.apply(bytes, { type: 'move', box: -1, index: 0, to: 10 }))
  const expected = editor.read(bytes)
  expected.boxes[10].splice(5, 1)
  assert.deepEqual(editor.read(editor.apply(bytes, { type: 'delete', box: 10, index: 5 })), expected)
})
