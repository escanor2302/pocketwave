import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium, webkit } from 'playwright'
import { serve } from '../scripts/serve.mjs'
import { buildPack } from '../public/js/hd/TexturePackManager.js'
import './fixtures/build-rom.mjs'

const sample = await readFile(new URL('fixtures/pulse.gbc', import.meta.url))
const other = await readFile(new URL('fixtures/pulse.gb', import.meta.url))
const upload = (name, buffer) => ({ name, buffer: Buffer.from(buffer), mimeType: 'application/octet-stream' })

async function validate(engine) {
  const host = await serve(0, '/pocketwave/')
  const browser = await engine.launch()
  const errors = []
  try {
    const context = await browser.newContext({
      hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, acceptDownloads: true
    })
    const page = await context.newPage()
    page.setDefaultTimeout(7500)
    page.on('pageerror', error => errors.push(error.message))
    page.on('dialog', dialog => dialog.accept())
    const tap = selector => page.locator(selector).tap()
    const visit = async () => {
      await page.goto(host.url)
      await page.locator('#offline.ready').waitFor({ state: 'attached' })
      await page.evaluate(async () => { window.gameplay = (await import('./js/app.js')).player })
    }
    const pick = async (selector, data) => {
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), tap(selector)])
      await chooser.setFiles(data)
    }
    const play = model => page.waitForFunction(value =>
      gameplay.game?.model === value && gameplay.running && gameplay.frames >= 20, model)
    const settings = async () => {
      await tap('#open-settings')
      await tap('#open-graphics')
      await page.locator('#graphics-options').waitFor()
    }
    const mode = value => page.locator('#mode-' + value + '[aria-pressed=true]').waitFor()
    const canvas = () => page.evaluate(() => {
      const screen = document.querySelector('.screen canvas')
      // Pulse has a star in the first tile. Sample the plain sky beside it.
      return { width: screen.width, pixel: Array.from(screen.getContext('2d').getImageData(screen.width / 20, 0, 1, 1).data) }
    })
    const snapshot = () => page.evaluate(async () => {
      await gameplay.pending
      const { checksum } = await import('./js/storage.js')
      return { ticks: gameplay.core.ticks, ram: checksum(gameplay.core.ram.read()), frames: gameplay.frames }
    })
    const install = async (name, data, message) => {
      await pick('#import-pack', upload(name, data))
      await page.locator('#message').filter({ hasText: message }).waitFor()
    }
    await visit()
    await tap('#tutorial-skip')
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await context.setOffline(true)
    await pick('#import-main', upload('Pulse.gbc', sample))
    await play('GBC')
    await settings()
    await mode('normal')
    const paused = await snapshot()
    const original = await canvas()
    assert.equal(original.width, 160)
    await tap('#mode-hd')
    await mode('hd')
    for (const scale of [1, 2, 4, 3]) {
      await page.selectOption('#hd-scale', String(scale))
      await page.waitForFunction(width => document.querySelector('.screen canvas').width === width, 160 * scale)
      await page.locator('#graphics-options[aria-busy=false]').waitFor()
    }
    assert.deepEqual(await snapshot(), paused)
    await tap('#close-panel')
    await page.waitForFunction(frame => gameplay.running && gameplay.frames >= frame + 5, paused.frames)
    await settings()
    const before = await snapshot()
    const scene = await page.evaluate(() => gameplay.exportTiles())
    assert(scene.tiles.length > 10)
    const tile = scene.tiles.find(entry => entry.layer === 'bg' && entry.key === 'ff'.repeat(16) && !entry.palette)
    assert(tile)
    const paint = (name, color, id = scene.rom) => buildPack({
      name, version: '1.0', roms: [id], resources: [{
        ...tile, scale: 2, rgba: Uint8Array.from({ length: 1024 }, (_, i) => color[i % 4])
      }]
    })
    const red = [251, 53, 71, 255], blue = [0, 191, 251, 255]
    const dawn = await paint('Aube', red)
    const night = await paint('Nuit', blue)
    await install('faux.pwhd', await paint('Autre', red, '0'.repeat(64)), /incompatible/)
    await install('tronque.pwhd', dawn.subarray(0, -1), /Intégrité/)
    assert.equal(await page.locator('.hd-pack').count(), 0)
    await install('aube.pwhd', dawn, /ajouté/)
    await install('aube.pwhd', dawn, /déjà installé/)
    await tap('[aria-label="Activer Aube"]')
    await mode('custom')
    assert.deepEqual((await canvas()).pixel, red)
    await install('nuit.pwhd', night, /ajouté/)
    await tap('[aria-label="Activer Nuit"]')
    await page.waitForFunction(() => document.querySelector('.screen canvas').getContext('2d').getImageData(24, 0, 1, 1).data[0] === 0)
    assert.deepEqual((await canvas()).pixel, blue)
    await tap('[aria-label="Monter Aube"]')
    await page.locator('[aria-label="Monter Aube"]:disabled').waitFor()
    assert.deepEqual((await canvas()).pixel, red)
    for (const [width, height] of [[320, 568], [667, 375], [390, 844]]) {
      await page.setViewportSize({ width, height })
      assert(await page.locator('#panel').evaluate(node => node.scrollWidth <= node.clientWidth + 1))
    }
    if (engine === chromium) {
      const [download] = await Promise.all([page.waitForEvent('download'), tap('[aria-label="Exporter Aube"]')])
      assert.deepEqual(await readFile(await download.path()), Buffer.from(dawn))
      const [keys] = await Promise.all([page.waitForEvent('download'), (async () => {
        await tap('#hd-author summary')
        await tap('#export-tiles')
      })()])
      assert.deepEqual(JSON.parse(await readFile(await keys.path(), 'utf8')), scene)
    }
    await tap('#mode-normal')
    await mode('normal')
    assert.deepEqual(await canvas(), original)
    await tap('#mode-custom')
    await mode('custom')
    assert.deepEqual(await snapshot(), before)
    await tap('#close-panel')
    await play('GBC')
    await visit()
    await tap('#import-main')
    await play('GBC')
    assert.deepEqual(await canvas(), { width: 480, pixel: red })
    await settings()
    await mode('custom')
    await tap('[aria-label="Supprimer Aube"]')
    await page.locator('[aria-label="Supprimer Aube"]').waitFor({ state: 'detached' })
    assert.deepEqual((await canvas()).pixel, blue)
    await tap('[aria-label="Activer Nuit"]')
    await mode('normal')
    assert.deepEqual(await canvas(), original)
    await tap('[aria-label="Activer Nuit"]')
    await mode('custom')
    await tap('#close-panel')
    await tap('#open-library')
    await pick('#import-file', upload('Autre.gb', other))
    await play('GB')
    assert.equal((await canvas()).width, 160)
    await settings()
    await mode('normal')
    assert.equal(await page.locator('.hd-pack').count(), 0)
    assert.deepEqual(errors, [])
    console.log(engine.name(), browser.version(), '· hors ligne, 4 résolutions, compatibilité, intégrité, priorité, suppression, isolation et reprise OK')
  } catch (error) {
    if (errors.length) console.error(errors)
    throw error
  } finally {
    await browser.close()
    await host.stop()
  }
}

for (const engine of [chromium, webkit]) await validate(engine)
