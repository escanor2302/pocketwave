import test from 'node:test'
import assert from 'node:assert/strict'
import { artwork, terrainId, matchesHorizon, demo } from '../public/js/hd/Artwork.js'

const id = 'ccb5340f05e905b3d844a503fa42b38f2424edf5c005cc460e2c6ceb0502ff88'
const scene = { id, battle: true, map: 12, effects: 'high', shadows: true }
const colors = Uint32Array.of(0xffccddff, 0xffc7ff77, 0xff29bd33, 0xff442805)

// Synthetic 2bpp bar: a margin, outline and four colored rows of variable length.
function meter(fill) {
  const pattern = new Uint8Array(16)
  const mask = 255 << (8 - fill)
  pattern.fill(255, 2, 4)
  pattern.fill(255, 12, 14)
  pattern[4] = mask
  for (const i of [7, 9, 11]) pattern[i] = mask
  return { layer: 'win', index: 0x163 + fill, bank: 0, colors, palette: 0, key: Buffer.from(pattern).toString('hex') }
}

test('Field selection follows terrain, with water taking priority', () => {
  for (const [map, field] of [[12, 0], [51, 1], [217, 1], [59, 2], [37, 4], [54, 5], [245, 6]]) {
    assert.equal(terrainId({ map }), field)
    assert.equal(terrainId({ map, surf: true }), 3)
  }
})

test('All 49 health bar values preserve their exact length and opacity at 4x', () => {
  const empty = new Uint32Array(artwork(meter(0), scene).buffer, 16 * 32 * 4, 32)
  const cells = Array.from({ length: 9 }, (_, fill) => {
    const bytes = artwork(meter(fill), scene)
    assert.equal(bytes.length, 32 * 32 * 4)
    for (let i = 3; i < bytes.length; i += 4) assert.equal(bytes[i], 255)
    const row = new Uint32Array(bytes.buffer, 16 * 32 * 4, 32)
    // The full tile gets a darker vertical tick at its right edge.
    for (let x = 0; x < row.length; x++) assert.equal(row[x] !== empty[x], x < fill * 4)
    return row.filter((pixel, x) => pixel !== empty[x]).length
  })
  for (let width = 0; width <= 48; width++) {
    let count = 0
    for (let n = 0; n < 6; n++) count += cells[Math.max(0, Math.min(8, width - n * 8))]
    assert.equal(count, width * 4)
  }
})

test('Neither a matching palette nor the slot alone can activate an illustration', () => {
  const valid = meter(5)
  assert.equal(artwork({ ...valid, layer: 'obj' }, scene), null)
  assert.equal(artwork({ ...valid, bank: 1 }, scene), null)
  assert.equal(artwork({ ...valid, key: meter(4).key }, scene), null)
  assert.equal(artwork({ ...valid, index: valid.index - 1 }, scene), null)
  assert.equal(artwork(valid, { ...scene, id: 'another game' }), null)
  const blank = { ...valid, key: '0'.repeat(32), bank: 1, index: 128, palette: 5 }
  assert.equal(matchesHorizon(blank, scene), false)
  assert.equal(artwork(blank, scene), null)
})

test('A locally built demonstration pack requires the exact source SHA-256', async () => {
  await assert.rejects(demo(new Uint8Array(64)), /1\.1/)
  await assert.rejects(demo(new Uint8Array(1048576)), /1\.1/)
})
