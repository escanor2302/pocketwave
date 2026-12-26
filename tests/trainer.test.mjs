import test from 'node:test'
import assert from 'node:assert/strict'
import { makeTrainer, nextRound, trainerMember, validateTrainer } from '../public/js/cheats/TrainerRoster.js'

const editor = {
  species: Array.from({ length: 151 }, (_, index) => ({ id: index + 1 })),
  moves: Array.from({ length: 165 }, (_, index) => ({ id: index + 1 })),
  trainers: Array.from({ length: 8 }, (_, index) => ({ type: index + 1 })),
  create(dex, level) {
    return { dex, level, moves: [{ id: 1 }, { id: 2 }, { id: 0 }, { id: 0 }] }
  }
}

test('A custom opponent can repeat one species six times with four separate moves each', () => {
  const spec = makeTrainer('custom', editor, [12])
  spec.team = Array.from({ length: 6 }, () => trainerMember(editor, 151, 100))
  spec.team[0].moves = [165, 108, 75, 4]
  assert.deepEqual(spec.team[1].moves, [1, 2, 0, 0])
  for (const xp of [1, 2, 5, 10]) {
    const updated = { ...spec, xp, money: 999999, heal: true }
    assert.equal(validateTrainer(updated, editor), updated)
  }
  assert.throws(() => makeTrainer('custom', editor, []))
})

test('Invalid trainer definitions cannot reach battle preparation', () => {
  const spec = makeTrainer('custom', editor, [10])
  for (const patch of [
    { type: 0 }, { type: 9 }, { type: '1' }, { mode: 'story' }, { xp: 7 }, { xp: '1' },
    { money: -1 }, { money: 1000000 }, { money: 1.5 }, { heal: 1 },
    { team: [] }, { team: Array(7).fill(spec.team[0]) }, { team: [null] }
  ]) assert.throws(() => validateTrainer({ ...spec, ...patch }, editor))
  for (const patch of [
    { dex: 0 }, { dex: 152 }, { level: 1 }, { level: 101 }, { level: NaN },
    { moves: [1] }, { moves: [1, 2, 3, 4, 5] }, { moves: [0, 0, 0, 0] },
    { moves: [1, 2, 2, 0] }, { moves: [1, 0, 3, 0] }, { moves: [166, 0, 0, 0] }
  ]) assert.throws(() => validateTrainer({ ...spec, team: [{ ...spec.team[0], ...patch }] }, editor))
})

test('Training mirrors player levels; random teams stay near the party average and within engine bounds', () => {
  const party = [2, 10, 52, 100]
  const training = makeTrainer('training', editor, party)
  assert.deepEqual(training.team.map(member => member.level), party)
  assert.equal(training.heal, true)
  assert.equal(training.xp, 2)
  assert.equal(training.money, 0)
  for (const levels of [party, [2], [100]]) {
    const team = makeTrainer('random', editor, levels).team
    const average = levels.reduce((total, x) => total + x, 0) / levels.length
    assert.ok(team.length >= 1 && team.length <= 6)
    assert.ok(team.every(member => Math.abs(member.level - average) <= 2 && member.level >= 2 && member.level <= 100))
  }
})

test('Survival grows to six opponents at level 100 while preserving the previous team and reward settings', () => {
  const initial = makeTrainer('survival', editor, [92])
  const saved = structuredClone(initial)
  let spec = { ...initial, xp: 10, money: 2000, heal: false }
  for (let round = 2; round <= 15; round++) {
    spec = nextRound(spec, editor, round)
    assert.equal(spec.team.length, Math.min(6, 1 + Math.floor(round / 2)))
    assert.ok(spec.team.every(member => member.level === Math.min(100, 92 + 2 * (round - 1))))
    assert.equal(spec.xp, 10)
    assert.equal(spec.money, 2000)
    assert.equal(spec.heal, false)
  }
  assert.deepEqual(initial, saved)
  assert.throws(() => nextRound(initial, editor, 0))
  assert.throws(() => nextRound({ ...initial, mode: 'custom' }, editor, 2))
})
