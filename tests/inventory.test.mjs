import assert from 'node:assert/strict'
import test from 'node:test'
import { updateChecksums, verifySave } from '../public/js/cheats/Gen1Save.js'
import { InventoryEditor } from '../public/js/cheats/InventoryEditor.js'
import { itemCatalog } from '../public/js/cheats/InventoryPanel.js'

// A synthetic, empty save. Tests require no commercial ROM or personal files.
function fixture() {
  const bytes = new Uint8Array(32768)
  bytes.set([0x80, 0x50], 0x2598)
  for (const address of [0x25c9, 0x27e6, 0x2f2c, 0x30c0]) bytes.set([0, 0xff], address)
  bytes.set([0, 0x30, 0], 0x25f3)
  return updateChecksums(bytes)
}

test('Sac, PC et argent persistent dans des plages distinctes après mise à jour du checksum', () => {
  const original = fixture()
  const editor = new InventoryEditor(original)
  assert.equal(editor.money, 3000)
  editor.add('bag', 0x01, 53)
  editor.add('bag', 0x28, 79)
  editor.add('pc', 0x21, 21)
  editor.add('pc', 0xfa, 7)
  editor.setMoney(904017)
  const bytes = editor.serialize()
  const expected = fixture()
  expected.set([2, 1, 53, 0x28, 79, 0xff], 0x25c9)
  expected.set([2, 0x21, 21, 0xfa, 7, 0xff], 0x27e6)
  expected.set([0x90, 0x40, 0x17], 0x25f3)
  assert.deepEqual(bytes, expected)
  assert.deepEqual(original, fixture())
  assert.equal(verifySave(bytes), false)
  assert.ok(verifySave(updateChecksums(bytes)))
  const loaded = new InventoryEditor(bytes)
  assert.equal(loaded.money, 904017)
  assert.deepEqual(loaded.list('bag'), editor.list('bag'))
  loaded.remove('pc', 0)
  loaded.setQuantity('pc', 0, 98)
  assert.deepEqual([...loaded.serialize().slice(0x27e6, 0x27ea)], [1, 0xfa, 98, 0xff])
  for (const amount of [0, 1, 999999]) {
    loaded.setMoney(amount)
    assert.equal(new InventoryEditor(loaded.serialize()).money, amount)
  }
})

test('La limite de 99 par pile et les capacités 20/50 sont atomiques', () => {
  for (const [pocket, capacity] of [['bag', 20], ['pc', 50]]) {
    const editor = new InventoryEditor(fixture())
    editor.add(pocket, 1, 96)
    for (let i = 1; i < capacity; i++) editor.add(pocket, 1, 99)
    assert.equal(editor.list(pocket).length, capacity)
    assert.equal(editor.list(pocket)[0].quantity, 99)
    assert.equal(editor.list(pocket).at(-1).quantity, 96)
    const before = editor.serialize()
    assert.throws(() => editor.add(pocket, 1, 4))
    assert.throws(() => editor.add(pocket, 2, 1))
    assert.deepEqual(editor.serialize(), before)
    editor.add(pocket, 1, 3)
    const restored = new InventoryEditor(editor.serialize())
    assert.equal(restored.list(pocket).at(-1).quantity, 99)
    assert.equal(restored.money, 3000)
  }
})

test('Les objets de quête et CS existantes sont protégés, même via une copie de la liste', () => {
  const original = fixture()
  original.set([2, 0x46, 1, 0xc4, 1, 0xff], 0x25c9)
  const editor = new InventoryEditor(original)
  for (const index of [0, 1]) {
    editor.list('bag')[index].locked = false
    assert.throws(() => editor.remove('bag', index))
    assert.throws(() => editor.setQuantity('bag', index, 2))
    assert.throws(() => editor.add('pc', editor.list('bag')[index].id, 1))
  }
  assert.throws(() => editor.add('pc', 0xc8, 2))
  editor.add('pc', 0xc8, 1)
  assert.throws(() => editor.add('bag', 0xc8, 1))
  assert.throws(() => new InventoryEditor(editor.serialize()).remove('pc', 0))
  editor.remove('pc', 0)
  assert.deepEqual(editor.serialize(), original)
})

test('Sauvegardes mal formées et valeurs hors limites sont rejetées sans modification', () => {
  assert.throws(() => new InventoryEditor(new Uint8Array(32)))
  for (const [address, value] of [[0x25c9, 21], [0x27e6, 51], [0x25ca, 0], [0x25f3, 0xfa]]) {
    const invalid = fixture()
    invalid[address] = value
    assert.throws(() => new InventoryEditor(invalid))
  }
  const editor = new InventoryEditor(fixture())
  for (const value of [-1, 0.1, 1000000, NaN, Infinity, '10']) assert.throws(() => editor.setMoney(value))
  for (const value of [0, 1.1, 100, '4', NaN]) assert.throws(() => editor.add('bag', 1, value))
  for (const id of [0, 7, 8, 9, 0x15, 0x2c, 0x32, 0x3b, 0x54, 0xfb, 0xff, 256, 1.1]) {
    assert.throws(() => editor.add('pc', id, 1))
  }
  assert.throws(() => editor.remove('pc', 0))
  assert.throws(() => editor.add('invalid', 1, 1))
  assert.deepEqual(editor.serialize(), fixture())
})

test('Les noms des objets et attaques des CT/CS viennent des tables locales', () => {
  const rom = new Uint8Array(1024 * 1024)
  assert.throws(() => itemCatalog(rom))
  for (let i = 0; i < 83; i++) rom.set([0x80 + (i % 26), 0x50], 0x45b8 + 2 * i)
  for (let i = 0; i < 165; i++) {
    rom.set([0x80 + (i % 26), 0x50], 0xbc000 + 2 * i)
    rom[0x38000 + 6 * i + 5] = 15
  }
  for (let i = 0; i < 55; i++) rom[0x1233c + i] = 1 + i
  const catalog = itemCatalog(rom)
  assert.equal(catalog.size, 124)
  assert.equal(catalog.get(0x01), 'A')
  assert.equal(catalog.get(0xc9), 'CT01 · A')
  assert.equal(catalog.get(0xfa), 'CT50 · X')
  assert.equal(catalog.get(0xc4), 'CS01 · Y')
  assert.equal(catalog.get(0xc8), 'CS05 · C')
})
