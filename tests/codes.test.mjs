import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import { Core, FRAME_TICKS } from '../public/js/core.js'
import { CheatEngine, MAX_IMPORT_BYTES } from '../public/js/cheats/CheatEngine.js'
import { parseGameGenie } from '../public/js/cheats/GameGenieParser.js'
import { parseGameShark } from '../public/js/cheats/GameSharkParser.js'
import { MemoryAdapter } from '../public/js/cheats/MemoryAdapter.js'

const read = path => readFileSync(new URL(path, import.meta.url))
const vendor = '../public/vendor/binjgb/binjgb.'
const factory = vm.runInThisContext(read(vendor + 'js').toString() + '\nBinjgb')
const binary = new WebAssembly.Module(read(vendor + 'wasm'))
const dmg = read('fixtures/pulse.gb')
const cgb = read('fixtures/pulse.gbc')
const entry = (code, name = 'Test', enabled = true) => ({ name, code, enabled })

async function boot(t, bytes = dmg) {
  const module = await factory({
    print() {}, printErr() {},
    instantiateWasm(imports, receive) {
      const instance = new WebAssembly.Instance(binary, imports)
      receive(instance)
      return instance.exports
    }
  })
  const core = new Core(module, bytes)
  const memory = new MemoryAdapter(core)
  const engine = new CheatEngine(memory, createHash('sha256').update(bytes).digest('hex'))
  t.after(() => {
    engine.dispose()
    core.dispose()
  })
  return { core, engine, memory }
}

test('Décodage des deux formats et rejet des adresses hors plage', () => {
  assert.deepEqual(parseGameShark('01aa23c1'), { address: 0xc123, value: 0xaa, bank: null })
  assert.deepEqual(parseGameShark('90FF23D1'), { address: 0xd123, value: 255, bank: 1 })
  assert.deepEqual(parseGameGenie('0A1-B9F'), { address: 0x1b9, value: 10, compare: null })
  assert.deepEqual(parseGameGenie('068-5FF-E66'), { address: 0x85f, value: 6, compare: 3 })
  assert.deepEqual(parseGameGenie('05d49ce62'), { address: 0x3d49, value: 5, compare: 2 })
  for (const bad of ['01FF00A0', '01FF70FF', '01FF00E0', '910002C0', '980000D0', '00FF01D1', '01ZZ00C0']) {
    assert.throws(() => parseGameShark(bad))
  }
  for (const bad of ['010-007', '000-000', 'ABC-DEF-GHI', 'ABC-DEF-FF', '01-1B9F', 'ABCDEF-123']) {
    assert.throws(() => parseGameGenie(bad))
  }
})

test('Pulse sur binjgb exécute la ROM modifiée, puis les écritures GameShark à chaque appel', async t => {
  const { core, engine, memory } = await boot(t)
  // The immediate operand of Pulse's initial sprite X coordinate is at 01CD.
  assert.equal(dmg[0x1cd], 76)
  const codes = [entry(' 421-cdf-d5b \r\n\n 013003c0 ', 'Position')]
  assert.deepEqual(engine.targets(codes), { rom: new Set([0x1cd]), ram: new Set([0xc003]) })
  assert.equal(memory.readRom(0x1cd), 76)
  engine.setCodes(codes)
  assert.equal(engine.codes[0].code, '421-CDF-D5B\n013003C0')
  assert.equal(dmg[0x1cd], 76)
  core.advance(core.ticks + FRAME_TICKS * 20)
  assert.equal(memory.read(0xc002), 66)
  assert.equal(memory.read(0xc003), 55)
  engine.frame()
  assert.equal(memory.read(0xc003), 48)
  memory.write(0xc003, 5)
  engine.frame()
  assert.equal(memory.read(0xc003), 48)
  engine.setCodes([entry('441-CDF-D5B', 'Position modifiée')])
  assert.equal(memory.readRom(0x1cd), 68)
  assert.deepEqual(engine.disableAll(), [entry('441-CDF-D5B', 'Position modifiée', false)])
  assert.equal(memory.readRom(0x1cd), 76)
  memory.write(0xc003, 10)
  engine.frame()
  assert.equal(memory.read(0xc003), 10)
  engine.setCodes(codes)
  engine.dispose()
  assert.equal(memory.readRom(0x1cd), 76)
})

test('Game Genie filtre les banques commutables selon leur octet initial', async t => {
  const rom = Buffer.alloc(65536)
  rom.set(dmg)
  rom[0x148] = 1
  rom[0x4000] = 3
  rom[0x8000] = 2
  rom[0xc000] = 3
  rom[0x14d] = rom.subarray(0x134, 0x14d).reduce((sum, byte) => sum - byte - 1, 0)
  rom.writeUInt16BE(0, 0x14e)
  rom.writeUInt16BE(rom.reduce((sum, byte) => sum + byte, 0) & 65535, 0x14e)
  const { memory, engine } = await boot(t, rom)
  const readBanks = () => [0x4000, 0x8000, 0xc000].map(offset => memory.readRom(offset))
  engine.setCodes([entry('060-00B-E66')])
  assert.deepEqual(engine.targets().rom, new Set([0x4000, 0xc000]))
  assert.deepEqual(readBanks(), [6, 2, 6])
  engine.setCodes([entry('060-00B-E66\n070-00B-E62')])
  assert.deepEqual(readBanks(), [6, 7, 6])
  engine.setCodes([entry('FF0-00B')])
  assert.deepEqual(readBanks(), [255, 255, 255])
  engine.setCodes([])
  assert.deepEqual(readBanks(), [3, 2, 3])
  // A preset already changed the first matching bank. Collision detection
  // must still find it before either set of patches is committed.
  memory.writeRom(0x4000, 9)
  assert.deepEqual(engine.targets([entry('060-00B-E66')]).rom, new Set([0x4000, 0xc000]))
  assert.deepEqual(readBanks(), [9, 2, 3])
  memory.writeRom(0x4000, 3)
  assert.equal(memory.originalBytes.size, 0)
})

test('Protection des zones mémoire, des octets et des banques de travail GBC', async t => {
  const { core, memory, engine } = await boot(t, cgb)
  for (const address of [-1, 0xbfff, 0xe000, 0xffff, NaN, 0xd100 + 0.1]) {
    assert.throws(() => memory.read(address))
    assert.throws(() => memory.write(address, 255))
  }
  for (const value of [-1, 256, NaN, Infinity, 4.5, '2']) {
    assert.throws(() => memory.write(0xc000, value))
    assert.throws(() => memory.writeRom(1, value))
  }
  assert.throws(() => memory.readRom(-1))
  assert.throws(() => memory.writeRom(memory.romSize, 0))
  assert.throws(() => memory.write(0xd000, 1, 8))
  engine.setCodes([entry('901234D0\n925634D0\n97FF34D0')])
  engine.frame()
  assert.equal(memory.read(0xd034), 0x12)
  // Only test code touches SVBK to observe the physical banks through binjgb.
  core.module._emulator_write_mem(core.handle, 0xff70, 2)
  assert.equal(memory.read(0xd034), 0x56)
  core.module._emulator_write_mem(core.handle, 0xff70, 7)
  assert.equal(memory.read(0xd034), 255)
  assert.throws(() => engine.targets([...engine.codes, entry('01EE34D0')]), /Conflit/)
  assert.throws(() => engine.targets([...engine.codes, entry('91EE34D0')]), /Conflit/)
})

test('Aucune application partielle lors d’un conflit ou d’une incompatibilité', async t => {
  const { engine, memory } = await boot(t)
  const valid = [entry('421-CDF-D5B\n012302C0')]
  engine.setCodes(valid)
  assert.throws(() => engine.setCodes([entry('441-CDF\nINVALID')]), /ligne 2/)
  assert.throws(() => engine.setCodes([entry('01\ufb0002C0')]), /ligne 1/)
  assert.throws(() => engine.setCodes([entry('012302C0', 'Code\u202e')]), /nom/)
  assert.throws(() => engine.setCodes([...valid, entry('441-CDF')]), /Conflit/)
  assert.throws(() => engine.setCodes([...valid, entry('01FF02C0')]), /Conflit/)
  assert.throws(() => engine.setCodes([entry('01FF02C0\n010002C0')]), /Conflit/)
  assert.throws(() => engine.setCodes([entry('441-CDF-E66')]), /incompatible/)
  assert.throws(() => engine.setCodes([entry('910000D0')]), /GBC/)
  assert.deepEqual(engine.codes, valid)
  assert.equal(memory.readRom(0x1cd), 66)
  engine.frame()
  assert.equal(memory.read(0xc002), 0x23)
  engine.setCodes([...valid, entry('441-CDF', 'Alternative', false)])
  assert.equal(memory.readRom(0x1cd), 66)
})

test('Import JSON lié à l’empreinte de ROM, sans activation ni modification implicite', async t => {
  const { engine } = await boot(t)
  engine.setCodes([entry('012302C0', 'Position')])
  const json = engine.exportCodes()
  const source = JSON.parse(json)
  assert.deepEqual(engine.importCodes(json), [entry('012302C0', 'Position', false)])
  const invalid = [
    { ...source, version: 2 }, { ...source, romId: 'other' },
    { ...source, codes: [entry('invalid')] }, { ...source, codes: [null] },
    { ...source, codes: [entry('012302C0', '')] },
    { ...source, codes: [{ ...source.codes[0], unexpected: true }] },
    { ...source, codes: Array(129).fill(source.codes[0]) },
    { ...source, codes: Array(100).fill(entry('012302C0\n012302C0\n012302C0')) }
  ]
  for (const data of invalid) assert.throws(() => engine.importCodes(JSON.stringify(data)))
  assert.throws(() => engine.importCodes('}'))
  assert.throws(() => engine.importCodes(' '.repeat(MAX_IMPORT_BYTES + 1)))
  assert.equal(engine.exportCodes(), json)
})
