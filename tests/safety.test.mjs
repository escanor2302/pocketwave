import test from 'node:test'
import assert from 'node:assert/strict'
import { CORE_VERSION } from '../public/js/core.js'
import { checksum } from '../public/js/storage.js'
import { editionName, identifyProfile, yellowFR } from '../public/js/cheats/RomProfileRegistry.js'
import { SaveBackupManager } from '../public/js/cheats/SaveBackupManager.js'
import { FieldGate } from '../public/js/cheats/FieldGate.js'
import { EncounterManager } from '../public/js/cheats/EncounterManager.js'
import { CheatSession } from '../public/js/cheats/CheatSession.js'

function mockMemory() {
  const ram = new Uint8Array(65536)
  const rom = new Uint8Array(0x100000).fill(93)
  return {
    core: { mask: 0, handle: 1, module: { _emulator_get_PC: () => 0x40, _emulator_get_SP: () => 0xdffb } },
    read: a => ram[a], write: (a, v) => { ram[a] = v },
    readRom: i => rom[i], writeRom: (i, v) => { rom[i] = v }
  }
}

test('A profile requires matching cartridge bytes even after an IndexedDB lookup', async () => {
  const wrong = new Uint8Array(0x100000)
  assert.equal(await identifyProfile('unknown', wrong), null)
  await assert.rejects(identifyProfile(yellowFR.hash, wrong), /endommagée/)
})

test('Enhanced editions retain separate labels and reject a mismatched cartridge', async () => {
  const editions = [
    ['d50bbefdd005a4bf275648b47698559e269f96a35d2726473d090a205a575772', 'Jaune Enhanced · FR 1.0'],
    ['ccb5340f05e905b3d844a503fa42b38f2424edf5c005cc460e2c6ceb0502ff88', 'Jaune Enhanced · FR 1.1']
  ]
  for (const [hash, name] of editions) {
    assert.equal(editionName(hash), name)
    assert.equal(editionName(name), null)
    await assert.rejects(identifyProfile(hash, new Uint8Array(0x100000)), /endommagée/)
  }
})

test('Independent checksums cover the machine and cartridge copies', () => {
  const bytes = Uint8Array.of(1, 2, 3)
  const ram = Uint8Array.of(4, 5)
  const manager = new SaveBackupManager('test', { state: { size: 3 }, ram: { size: 2 } })
  const record = { bytes, ram, checksum: checksum(bytes), ramChecksum: checksum(ram), version: CORE_VERSION, id: 'test' }
  assert.equal(manager.verify(record), record)
  for (const change of [{ bytes: new Uint8Array(3) }, { ram: new Uint8Array(2) }, { id: 'other' }, { version: '' }]) {
    assert.throws(() => manager.verify({ ...record, ...change }), /endommagée/)
  }
})

test('The field gate needs consecutive idle frames and rejects an active script, input or battle', () => {
  const memory = mockMemory()
  const gate = new FieldGate(memory)
  memory.write(0xdffb, 0x65)
  memory.write(0xdffc, 0x1e)
  memory.write(0xdffe, 2)
  function sample(phase) {
    memory.write(0xdffd, phase)
    gate.onFrame()
    return gate.ready
  }
  for (const address of [0xcd6b, 0xcd38, 0xd05b, 0xd05d, 0xcfc9, 0xd52c]) {
    assert.equal(sample(0x45), false)
    assert.equal(sample(0x48), false)
    assert.equal(sample(0x45), true)
    memory.write(address, 1)
    assert.equal(sample(0x48), false)
    memory.write(address, 0)
  }
  memory.core.mask = 16
  for (const phase of [0x45, 0x48, 0x45]) assert.equal(sample(phase), false)
})

test('A one-shot waits for the selected species and level, then restores all original bytes', () => {
  const memory = mockMemory()
  const p = yellowFR
  let fired = 0
  const manager = new EncounterManager(memory, p, { species: [{ dex: 1, id: 33 }] }, () => fired++)
  const choice = { dex: 1, level: 29, repeat: false }
  assert.throws(() => manager.configure(new Set(['quiet']), choice))
  assert.throws(() => manager.configure(new Set(), { ...choice, level: 101 }))
  manager.configure(new Set(), choice)
  memory.write(p.battle, 2)
  memory.write(p.enemy, 33)
  memory.write(p.enemy + 14, 29)
  manager.frame()
  assert.equal(fired, 0)
  memory.write(p.battle, 1)
  memory.write(p.enemy + 14, 28)
  manager.frame()
  assert.equal(fired, 0)
  memory.write(p.enemy + 14, 29)
  manager.frame()
  manager.frame()
  assert.equal(fired, 1)
  for (let i = 0; i < 14; i++) assert.equal(memory.readRom(p.wild + i), 93)
})

test('Conflicting patches and failed safety writes abort before any mutation', async () => {
  const session = new CheatSession()
  const memory = mockMemory()
  session.manager = new EncounterManager(memory, yellowFR, {}, () => {})
  session.engine = { codes: [], targets: () => ({ ram: new Set(), rom: new Set([yellowFR.capture]) }) }
  session.backups = { capture: async () => { throw new Error('No space') } }
  await assert.rejects(session.change('test', [], new Set(['catch'])), /Conflit/)
  await assert.rejects(session.change('test', [], new Set(['quiet'])), /No space/)
  assert.equal(memory.readRom(yellowFR.chance), 93)
  assert.equal(memory.readRom(yellowFR.capture), 93)
})
