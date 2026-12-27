import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium, webkit } from 'playwright'
import { serve } from '../scripts/serve.mjs'

const sample = await readFile(new URL('fixtures/pulse.gb', import.meta.url))
const steps = ['welcome', 'install', 'import', 'controls', 'saves', 'options', 'graphics', 'codes', 'pokemon', 'protection']
const portrait = { width: 390, height: 844 }
const landscape = { width: 667, height: 375 }

async function validate(engine) {
  const host = await serve(0, '/pocketwave/')
  const browser = await engine.launch()
  const errors = []
  try {
    const context = await browser.newContext({
      hasTouch: true, isMobile: true, viewport: portrait, reducedMotion: 'reduce'
    })
    const page = await context.newPage()
    page.setDefaultTimeout(7500)
    page.on('pageerror', error => errors.push(error.message))
    const tap = id => page.locator('#' + id).tap()
    const step = async id => {
      await page.locator('#tutorial[open][data-step="' + id + '"]').waitFor()
      assert(await page.locator('#tutorial-skip').isVisible())
      assert(await page.locator('#tutorial-next').isVisible())
      assert(await page.locator('#tutorial-previous').isVisible())
      const bounds = await page.evaluate(() => {
        const card = document.querySelector('#tutorial-card').getBoundingClientRect()
        const ring = document.querySelector('#tutorial-ring').getBoundingClientRect()
        const fits = rect => rect.top >= -5 && rect.bottom <= innerHeight + 5 &&
          rect.left >= -5 && rect.right <= innerWidth + 5 && rect.width > 0 && rect.height > 0
        const separated = card.left > ring.right || card.right < ring.left || card.top > ring.bottom || card.bottom < ring.top
        return { card: fits(card), ring: fits(ring), separated }
      })
      assert.deepEqual(bounds, { card: true, ring: true, separated: true }, id + ' ' + JSON.stringify(bounds))
    }
    const setting = name => page.evaluate(async key => (await import('./js/storage.js')).library.setting(key), name)
    const open = async () => {
      await page.goto(host.url)
      await page.locator('#offline.ready').waitFor({ state: 'attached' })
      await page.locator('#tutorial-cheats').waitFor({ state: 'attached' })
    }

    await open()
    await step('welcome')
    assert.equal(await page.locator('#tutorial-step').textContent(), 'Étape 1 sur 10')
    assert(await page.locator('#tutorial-previous').isDisabled())
    await tap('tutorial-next')
    await step('install')
    await tap('tutorial-previous')
    await step('welcome')
    await tap('tutorial-skip')
    assert.equal(await setting('tutorial'), 'skipped')
    await open()
    assert.equal(await page.locator('#tutorial[open]').count(), 0)
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
    await context.setOffline(true)
    await open()
    assert.equal(await page.locator('#tutorial[open]').count(), 0)
    await tap('open-settings')
    await page.locator('[data-theme="mint"]').tap()
    await tap('tutorial-start')
    for (const [index, id] of steps.entries()) {
      await page.setViewportSize(index % 2 ? landscape : portrait)
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      await step(id)
      const topics = page.locator('#tutorial-topics button:visible')
      for (let topic = 0; topic < await topics.count(); topic++) {
        await topics.nth(topic).tap()
        assert.equal(await topics.nth(topic).getAttribute('aria-pressed'), 'true')
        await step(id)
      }
      await tap('tutorial-next')
    }
    assert.equal(await setting('tutorial'), 'completed')
    assert.equal((await setting('preferences')).color, 'mint')
    await tap('tutorial-cheats')
    await step('codes')
    assert.equal(await page.locator('#tutorial-step').textContent(), 'Étape 1 sur 3')
    await tap('tutorial-skip')
    assert.equal(await setting('tutorial.cheats'), 'skipped')
    assert.equal(await setting('tutorial'), 'completed')
    await tap('close-panel')

    // Installation detection only. This flag does not simulate an actual iOS install.
    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))
    await open()
    assert.equal(await page.locator('#tutorial[open]').count(), 0)
    assert.equal(await page.locator('html').getAttribute('data-color'), 'mint')
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), tap('import-main')])
    await chooser.setFiles({ name: 'Pulse.gb', mimeType: 'application/octet-stream', buffer: sample })
    await page.evaluate(async () => { window.gameplay = (await import('./js/app.js')).player })
    await page.waitForFunction(() => gameplay.running && gameplay.frames >= 10)
    await tap('open-settings')
    const snapshot = () => page.evaluate(async () => {
      await gameplay.pending
      const library = (await import('./js/storage.js')).library
      const state = await library.save(gameplay.game.id, 'auto')
      const ram = await library.save(gameplay.game.id, 'ram')
      return {
        running: gameplay.running, frames: gameplay.frames, ticks: gameplay.core.ticks,
        savedAt: state.date, checksum: state.checksum, ram: Array.from(ram)
      }
    })
    const before = await snapshot()
    assert.equal(before.running, false)
    await tap('tutorial-start')
    await step('welcome')
    assert.equal(await page.locator('#tutorial-step').textContent(), 'Étape 1 sur 9')
    await tap('tutorial-next')
    await step('import')
    await tap('tutorial-next')
    await step('controls')
    await page.keyboard.press('ArrowRight')
    const light = await page.locator('#tutorial-ring').boundingBox()
    await page.touchscreen.tap(light.x + light.width / 2, light.y + light.height / 2)
    await tap('tutorial-skip')
    assert.deepEqual(await snapshot(), before)

    // This synthetic cartridge has no battle logic. Exercise the busy guard
    // explicitly, without changing any ROM bytes or invoking a game command.
    await page.evaluate(() => { gameplay.cheats.trainer = { active: true } })
    await tap('tutorial-start')
    await page.getByText('Terminez le combat avant de lancer le tutoriel.').waitFor()
    assert.equal(await page.locator('#tutorial[open]').count(), 0)
    await page.evaluate(() => { delete gameplay.cheats.trainer })
    assert.deepEqual(await snapshot(), before)
    await tap('close-panel')
    await page.waitForFunction(frames => gameplay.running && gameplay.frames > frames, before.frames)
    assert.deepEqual(errors, [])
    console.log(engine.name(), browser.version(), '· tutoriel, navigation, relance hors ligne, mini-guide et protection de la partie OK')
  } finally {
    await browser.close()
    await host.stop()
  }
}

for (const engine of [webkit, chromium]) await validate(engine)
