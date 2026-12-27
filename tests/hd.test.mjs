import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import { Core, FRAME_TICKS, inspectRom } from '../public/js/core.js'
import { HDRenderer } from '../public/js/hd/HDRenderer.js'
import { PerformanceMonitor } from '../public/js/hd/PerformanceMonitor.js'
import { cutout } from '../public/js/hd/SpriteReplacementEngine.js'

const read = name => readFileSync(new URL(name, import.meta.url))
const bin = '../public/vendor/binjgb/binjgb.'
const instantiate = vm.runInThisContext(read(bin + 'js').toString() + '\nBinjgb')
const binary = new WebAssembly.Module(read(bin + 'wasm'))
async function boot(t, ext = 'gbc') {
  const { bytes, meta } = await inspectRom(new File([read('fixtures/pulse.' + ext)], 'Pulse.' + ext))
  const module = await instantiate({
    print() {}, printErr() {},
    instantiateWasm(imports, receive) {
      const instance = new WebAssembly.Instance(binary, imports)
      receive(instance)
      return instance.exports
    }
  })
  const core = new Core(module, bytes)
  t.after(() => core.dispose())
  const canvas = {
    getContext() { return this },
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData(image) { this.data = image.data }
  }
  const renderer = new HDRenderer(canvas, core, meta.id)
  const run = frames => {
    for (let i = 0; i < frames; ++i) core.advance(core.ticks + FRAME_TICKS)
  }
  run(40)
  return { canvas, core, renderer, run }
}

for (const ext of ['gb', 'gbc']) {
  test(ext + ' • provenance native, OAM, déplacement et changements sans modification de l’état', async t => {
    const { core, renderer, canvas, run } = await boot(t, ext)
    const { layers } = renderer
    const state = core.state.read(), ram = core.ram.read()
    const before = core.ticks
    for (const scale of [4, 3, 2, 1]) {
      assert(renderer.configure({ settings: { mode: 'hd', scale } }))
      assert(renderer.paint())
      assert.equal(canvas.data.length, 160 * 144 * 4 * scale ** 2)
      assert(renderer.status.hits > 0)
    }
    assert.equal(before, core.ticks)
    assert.deepEqual(core.state.read(), state)
    assert.deepEqual(core.ram.read(), ram)
    core.setButtons(1)
    let first
    for (let i = 0; i < 16; ++i) {
      run(1)
      assert(renderer.paint())
      let objects = 0
      for (let j = 0; j < layers.tags.length; ++j) {
        const tag = layers.tags[j]
        const tile = layers.inspect(tag >>> 8)
        const shade = tile.indices[tag & 63]
        assert.equal(tile.colors[shade], layers.native[j])
        if (tile.layer === 'obj') {
          ++objects
          assert.notEqual(shade, 0)
          assert.equal(layers.inspect(layers.bg[j] >>> 8).layer, 'bg')
        }
      }
      if (!i) first = layers.tags.slice()
      assert(objects > 50)
    }
    assert.notDeepEqual(first, layers.tags)
    assert(renderer.configure({ settings: { mode: 'normal' } }))
    assert(renderer.paint())
    assert.deepEqual(canvas.data, core.pixels)
  })
}

test('Pack partiel, tuiles retournées, couleurs RGBA et priorité de la première ressource', async t => {
  const { renderer, canvas } = await boot(t)
  const { layers } = renderer
  const scene = renderer.exportTiles()
  const src = layers.bg[0] >>> 8
  const { key, palette, index, bank } = layers.inspect(src)
  const tile = scene.tiles.find(v => v.layer === 'bg' && v.key === key &&
    v.palette === palette && v.bank === bank && v.index === index)
  assert(tile)
  const rgba = new Uint8Array(16 * 16 * 4)
  for (let i = 0; i < rgba.length; i += 4) rgba.set([i / 4 % 16, i >> 6, 201, 255], i)
  const options = { settings: { mode: 'custom', scale: 2 },
    resources: [{ ...tile, scale: 2, rgba }, { ...tile, scale: 2, rgba: rgba.map(() => 255) }] }
  // Mutate only the diagnostic metadata, never emulated memory.
  for (const [flags, x, y] of [[0, 0, 0], [64, 1, 0], [128, 0, 1], [192, 1, 1]]) {
    layers.tags[0] = layers.bg[0] = src << 8 | flags | 7 * 8 + 5
    renderer.configure(options)
    assert(renderer.paint())
    assert.deepEqual(Array.from(canvas.data.slice(0, 4)), [10 + x, 14 + y, 201, 255])
    assert.equal(renderer.status.hits, 1)
  }
  const obj = layers.tags.findIndex((value, i) => value !== layers.bg[i])
  assert(obj >= 0)
  const p = ((obj / 160 | 0) * 640 + (obj % 160) * 2) * 4
  assert.deepEqual(canvas.data.slice(p, p + 4), renderer.core.pixels.slice(obj * 4, obj * 4 + 4))
})

test('Retour au rendu natif lors d’une erreur de texture, économie et pression prolongée', async t => {
  const { renderer, core, canvas, run } = await boot(t)
  renderer.configure({ settings: { mode: 'hd', scale: 4, battery: true } })
  assert.equal(renderer.status.scale, 2)
  assert.equal(renderer.engine.context.effects, 'low')
  renderer.engine.texture = () => { throw new Error('test') }
  assert.equal(renderer.paint(), false)
  assert.equal(renderer.status.mode, 'normal')
  assert.deepEqual(canvas.data, core.pixels)
  run(1)
  assert(renderer.paint())
  const monitor = new PerformanceMonitor()
  for (let n = 0; n < 119; n++) assert(!monitor.sample(12, n * 16))
  assert(monitor.sample(12, 119 * 16))
  for (let n = 0; n < 240; n++) assert(!monitor.sample(1, n * 17))
})

test('Le détourage distingue un reflet enfermé de la lumière extérieure', () => {
  const sheet = []
  const indices = new Uint8Array(64)
  for (const i of [1, 8, 10, 17]) indices[i] = 3
  sheet[0] = { indices }
  const shape = cutout(sheet, 0)
  assert.equal(shape[59], 4)
  assert.equal(shape[118], 0)
  assert.equal(shape[60], 3)
})
