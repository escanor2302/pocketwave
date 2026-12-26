import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import {
  BLOCK, CLOCK, Core, FRAME_TICKS, SAMPLE_RATE, checkSize, inspectRom
} from '../public/js/core.js'
import { direction, padMask } from '../public/js/input.js'

const read = path => readFileSync(new URL(path, import.meta.url))
const vendor = '../public/vendor/binjgb/binjgb.'
const factory = vm.runInThisContext(read(vendor + 'js').toString() + '\nBinjgb')
const binary = new WebAssembly.Module(read(vendor + 'wasm'))
const dmg = read('fixtures/pulse.gb')
const cgb = read('fixtures/pulse.gbc')
const inspect = (rom, name = 'pulse.gb') => inspectRom(new File([rom], name))

async function boot(t, bytes) {
  const module = await factory({
    print() {}, printErr() {},
    instantiateWasm(imports, receive) {
      const instance = new WebAssembly.Instance(binary, imports)
      receive(instance)
      return instance.exports
    }
  })
  const game = new Core(module, bytes)
  t.after(() => game.dispose())
  return game
}

function advance(game, count, mask = 0) {
  game.setButtons(mask)
  return game.advance(game.ticks + count * FRAME_TICKS)
}

// Keep valid checksums so these tests exercise individual header fields.
function cartridge(rom, fields, size = rom.length) {
  const data = Buffer.alloc(size)
  data.set(rom)
  Object.assign(data, fields)
  data[0x14d] = data.subarray(0x134, 0x14d).reduce((sum, byte) => sum - byte - 1, 0)
  data.writeUInt16BE(0, 0x14e)
  data.writeUInt16BE(data.reduce((sum, byte) => sum + byte, 0) & 0xffff, 0x14e)
  return data
}

test('Import, identité indépendante du nom et alerte de somme globale', async () => {
  const first = await inspect(dmg)
  const second = await inspect(dmg, 'Autre nom.GB')
  assert.equal(first.meta.id, second.meta.id)
  assert.equal(second.meta.name, 'Autre nom')
  assert.match(first.meta.id, /^[0-9a-f]{64}$/)
  const modified = Buffer.from(dmg)
  modified[0x2000] ^= 1
  const changed = await inspect(modified)
  assert.equal(changed.warning, true)
  assert.notEqual(changed.meta.id, first.meta.id)
})

test('Refus des extensions, tailles, en-têtes et contrôleurs invalides', async () => {
  await assert.rejects(inspect(dmg, 'jeu.gb.zip'), /\.gb/)
  for (const size of [0, 32767, 32769, 8388608 + 32768]) assert.throws(() => checkSize(size))
  for (const size of [32768, 8388608]) assert.doesNotThrow(() => checkSize(size))
  await assert.rejects(inspect(dmg.subarray(0, 1024)), /taille/i)
  const broken = Buffer.from(dmg)
  broken[0x134] ^= 1
  await assert.rejects(inspect(broken), /en-tête/i)
  await assert.rejects(inspect(cartridge(dmg, { 0x148: 1 })), /taille/i)
  await assert.rejects(inspect(cartridge(dmg, { 0x148: 9 })), /taille/i)
  await assert.rejects(inspect(cartridge(dmg, { 0x149: 6 })), /taille/i)
  await assert.rejects(inspect(cartridge(dmg, { 0x147: 0x77 })), /cartouche/i)
})

test('Arrêt contrôlé sur une instruction invalide malgré un en-tête valide', async t => {
  const { bytes, warning } = await inspect(cartridge(dmg, { 0x100: 0xd3 }))
  assert.equal(warning, false)
  const game = await boot(t, bytes)
  assert.throws(() => advance(game, 1), /instruction invalide/i)
})

test('Croix virtuelle, zones neutres, axes et diagonales', () => {
  for (const [x, y, expected] of [
    [0, 0, 0], [0.1, -0.1, 0], [1.5, 0, 0], [0, -1.5, 0],
    [0.7, 0.1, 1], [-1, 0, 2], [0, -1, 4], [0, 1, 8],
    [1, -1, 5], [-1, -1, 6], [1, 1, 9], [-1, 1, 10]
  ]) assert.equal(direction(x, y), expected)
})

test('Manette standard, boutons, stick et combinaisons', () => {
  const pad = { mapping: 'standard', axes: [0.2, -0.3], buttons: [] }
  assert.equal(padMask(null), 0)
  assert.equal(padMask(pad), 0)
  for (const [bit, index] of [15, 14, 12, 13, 0, 1, 8, 9].entries()) {
    pad.buttons[index] = { pressed: true }
    assert.equal(padMask(pad), 1 << bit)
    pad.buttons[index].pressed = false
  }
  pad.axes = [-0.8, 0.9]
  pad.buttons[0].pressed = true
  assert.equal(padMask(pad), 2 | 8 | 16)
  assert.equal(padMask({ ...pad, mapping: '' }), 0)
})

// Sample each indicator on the cartridge display, independent of SRAM writes.
function lights(game) {
  const pixels = new Uint32Array(game.pixels.buffer, game.pixels.byteOffset, 160 * 144)
  return [7, 1, 3, 5, 12, 14, 16, 18].map(column => pixels[122 * 160 + column * 8 + 3])
}

for (const [model, rom] of [['GB', dmg], ['GBC', cgb]]) {
  test(model + ' • vidéo, cadence émulée et tonalité stéréo', async t => {
    const { bytes, meta, warning } = await inspect(rom, 'pulse.' + model.toLowerCase())
    assert.equal(warning, false)
    assert.equal(meta.model, model)
    const game = await boot(t, bytes)
    advance(game, 20)
    const initial = game.pixels.slice()
    assert.equal(initial.length, 160 * 144 * 4)
    const colors = new Set(new Uint32Array(initial.buffer)).size
    assert.ok(model === 'GB' ? colors === 4 : colors > 4)

    // Measure emulated time, independent of wall-clock speed or audio hardware.
    let frames = 0, samples = 0, rises = 0, previous = 0
    const start = game.ticks
    for (let i = 1; i <= 600; i++) {
      frames += game.advance(start + i * FRAME_TICKS, audio => {
        assert.equal(audio.length, BLOCK * 2)
        for (let j = 0; j < audio.length; j += 2) {
          assert.equal(audio[j], audio[j + 1])
          if (previous <= 5 && audio[j] > 5) rises++
          previous = audio[j]
          samples++
        }
      })
    }
    const seconds = (game.ticks - start) / CLOCK
    assert.equal(frames, 600)
    assert.ok(Math.abs(frames / seconds - 59.7275) < 0.001)
    assert.ok(Math.abs(samples - SAMPLE_RATE * seconds) <= BLOCK)
    assert.ok(Math.abs(rises * SAMPLE_RATE / samples - 439.84) < 1)
    assert.notDeepEqual(game.pixels, initial)
  })

  test(model + ' • huit touches, appuis simultanés et relâchement', async t => {
    const game = await boot(t, rom)
    advance(game, 20)
    const off = lights(game)
    let presses = 0
    for (const mask of [1, 2, 4, 8, 16, 32, 64, 128, 17, 26, 37, 138, 89]) {
      advance(game, 3, mask)
      const observed = lights(game).reduce((sum, value, bit) =>
        sum | (value === off[bit] ? 0 : 1 << bit), 0)
      assert.equal(observed, mask)
      assert.equal(game.ramChanged, true)
      assert.equal(game.ramChanged, false)
      advance(game, 3)
      assert.deepEqual(lights(game), off)
      assert.deepEqual([...game.ram.read().slice(0, 3)], [80, ++presses, mask])
    }
  })

  test(model + ' • restauration d’état et sauvegarde native après redémarrage', async t => {
    const game = await boot(t, rom)
    advance(game, 20)
    assert.equal(game.ram.size, 8192)
    assert.deepEqual([...game.ram.read().slice(0, 3)], [80, 0, 0])
    advance(game, 15, 17)
    advance(game, 3)
    const ticks = game.ticks
    const saved = game.state.read()
    const ram = game.ram.read()
    advance(game, 4)
    const expected = game.pixels.slice()
    advance(game, 10, 2)
    advance(game, 2)
    assert.notDeepEqual(game.ram.read(), ram)
    game.state.load(saved)
    assert.equal(game.ticks, ticks)
    advance(game, 4)
    assert.deepEqual(game.pixels, expected)
    assert.deepEqual(game.ram.read(), ram)
    assert.throws(() => game.ram.load(ram.subarray(1)))
    assert.throws(() => game.state.load(saved.subarray(1)))
    const damaged = saved.slice()
    damaged[0] ^= 1
    assert.throws(() => game.state.load(damaged), /endommagée/i)
    const restarted = await boot(t, rom)
    restarted.ram.load(ram)
    advance(restarted, 20)
    assert.deepEqual(restarted.ram.read(), ram)
  })
}

test('Réinitialisation de l’historique des commandes après 3 500 changements', async t => {
  const game = await boot(t, dmg)
  advance(game, 20)
  for (let i = 0; i < 3510; i++) game.setButtons(i % 2 ? 0 : 1)
  advance(game, 4, 17)
  assert.deepEqual([...game.ram.read().slice(0, 3)], [80, 1, 17])
})

for (const [family, type] of [['MBC3', 0x13], ['MBC5', 0x1b]]) {
  test('Cartouche synthétique ' + family + ' avec batterie, 1 Mio de ROM et 32 Kio de RAM', async t => {
    const rom = cartridge(cgb, { 0x143: 0x80, 0x147: type, 0x148: 5, 0x149: 3 }, 1024 * 1024)
    const { bytes, warning } = await inspect(rom, 'test.gbc')
    assert.equal(warning, false)
    const game = await boot(t, bytes)
    advance(game, 20)
    advance(game, 5, 32)
    const ram = game.ram.read()
    assert.equal(ram.length, 32768)
    assert.deepEqual([...ram.slice(0, 3)], [80, 1, 32])
    // Sentinels outside bank zero detect truncated save files.
    for (const offset of [8192, 16384, 24576, 32767]) ram[offset] = offset >> 8
    const restarted = await boot(t, bytes)
    restarted.ram.load(ram)
    advance(restarted, 20)
    assert.deepEqual(restarted.ram.read(), ram)
  })
}

test('Mémoire maximale MBC5 avec ROM de 8 Mio et sauvegarde de 128 Kio', async t => {
  const bytes = cartridge(cgb, { 0x147: 0x1b, 0x148: 8, 0x149: 4 }, 8 * 1024 * 1024)
  const game = await boot(t, bytes)
  advance(game, 20)
  assert.equal(game.ram.read().length, 131072)
  assert.equal(game.ram.read()[0], 80)
  const snapshot = game.state.read()
  for (let frame = 0; frame < 500; frame++) advance(game, 1)
  game.state.load(snapshot)
  assert.deepEqual(game.state.read(), snapshot)
})
