import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, webkit } from 'playwright'
import { serve } from '../scripts/serve.mjs'
import './fixtures/build-rom.mjs'

const payload = (name, buffer) => ({ name, buffer, mimeType: 'application/octet-stream' })
const dmg = await readFile(new URL('fixtures/pulse.gb', import.meta.url))
const cgb = await readFile(new URL('fixtures/pulse.gbc', import.meta.url))

async function validate(engine) {
  const chrome = engine === chromium
  const prefix = '/pocketwave/'
  const host = await serve(0, prefix)
  const profile = await mkdtemp(join(tmpdir(), 'pocketwave-test-'))
  const options = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true }
  const result = { moteur: engine.name() }
  const errors = []
  let context, page, stopped = false
  async function launch(offline = false) {
    context = await engine.launchPersistentContext(profile, { ...options, offline })
    context.setDefaultTimeout(7500)
    context.on('request', request => {
      if (!request.url().startsWith(host.url) && !request.url().startsWith('blob:')) errors.push('Requête externe ' + request.url())
    })
    result.version = context.browser()?.version()
  }
  async function open() {
    page = await context.newPage()
    page.on('pageerror', error => errors.push(error.message))
    page.on('dialog', dialog => dialog.accept())
    await page.goto(host.url)
    await page.waitForSelector('#offline.ready', { state: 'attached' })
    await page.evaluate(async () => { window.gameplay = (await import('./js/app.js')).player })
  }
  const click = selector => page.locator(selector).click()
  const close = () => click('#close-panel')
  const play = async () => {
    await page.waitForFunction(() => gameplay.running && gameplay.frames >= 15)
  }
  const pick = async (selector, data) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click(selector)])
    await chooser.setFiles(data)
  }
  const ram = () => page.evaluate(() => Array.from(gameplay.core.ram.read().slice(0, 3)))
  const held = async key => {
    await page.keyboard.down(key)
    await page.waitForTimeout(140)
    await page.keyboard.up(key)
    await page.waitForTimeout(85)
  }
  const colors = () => page.evaluate(() => {
    const rgba = document.querySelector('canvas').getContext('2d').getImageData(0, 0, 160, 144).data
    return new Set(new Uint32Array(rgba.buffer)).size
  })
  const log = line => console.log(engine.name(), '·', line)
  try {
    await launch()
    await open()
    await click('#tutorial-skip')
    for (const [width, height] of [[320,568],[375,667],[430,932],[844,390],[667,375],[1280,800],[390,844]]) {
      await page.setViewportSize({ width, height })
      const bounds = await page.evaluate(() => {
        const rects = [...document.querySelectorAll('.screen,.cross,.actions,.dock,[data-key]')]
          .map(element => element.getBoundingClientRect())
        const viewable = rects.every(r => r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1)
        const screen = rects[0]
        return { viewable, ratio: screen.width / screen.height }
      })
      assert(bounds.viewable && Math.abs(bounds.ratio - 10 / 9) < 0.01, JSON.stringify({ width, height, bounds }))
    }
    log('7 formats, commandes accessibles et écran au format 10:9')
    await pick('#import-main', payload('invalide.gb', Buffer.alloc(32768)))
    await page.getByText(/En-tête de ROM invalide/).waitFor()
    await pick('#import-main', payload('Pulse.gb', dmg))
    await play()
    assert.equal(await colors(), 4)
    assert.deepEqual(await ram(), [80, 0, 0])
    log('ROM corrompue refusée puis démarrage GB')
    if (chrome) {
      const cdp = await context.newCDPSession(page)
      const center = async (selector, id) => {
        const { x, y, width, height } = await page.locator(selector).boundingBox()
        return { x: x + width / 2, y: y + height / 2, id }
      }
      const touches = await Promise.all([center('[data-key="right"]', 1), center('[data-key="A"]', 2)])
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touches })
      await page.waitForFunction(() => gameplay.core.ram.read()[2] === 17)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await page.waitForFunction(() => gameplay.controls.mask === 0)
      log('deux contacts tactiles simulés, droite et A')
    } else {
      await page.keyboard.down('ArrowRight')
      await held('KeyX')
      await page.keyboard.up('ArrowRight')
    }
    await held('KeyZ')
    const before = await ram()
    assert.equal(before[2], 32)
    await click('#open-saves')
    await click('[aria-label="Sauver État 1"]')
    await page.getByText('État 1 enregistré').waitFor()
    let exported
    if (chrome) {
      const [download] = await Promise.all([page.waitForEvent('download'), click('#export-ram')])
      exported = await readFile(await download.path())
      assert.deepEqual([...exported.subarray(0, 3)], before)
      assert.equal(exported.length, 8192)
    } else {
      exported = Buffer.from(await page.evaluate(() => Array.from(gameplay.core.ram.read())))
    }
    await close()
    await play()
    await held('ArrowDown')
    assert.equal((await ram())[2], 8)
    await click('#open-saves')
    await click('[aria-label="Sauver État 2"]')
    await page.getByText('État 2 enregistré').waitFor()
    await click('[aria-label="Charger État 1"]')
    await play()
    assert.deepEqual(await ram(), before)
    log('deux emplacements et restauration de la mémoire')
    await click('#open-saves')
    await pick('#import-ram', payload('faux.sav', Buffer.alloc(32)))
    await page.getByText(/Fichier .sav incompatible/).waitFor()
    await close()
    await play()
    await held('KeyX')
    assert.equal((await ram())[2], 16)
    await click('#open-saves')
    await pick('#import-ram', payload('pulse.sav', exported))
    await play()
    assert.deepEqual(await ram(), before)
    await click('#open-settings')
    await click('[data-theme="mint"]')
    await click('#show-fps')
    await click('#reset-game')
    await play()
    assert.deepEqual(await ram(), before)
    log('import .sav, rejet de mauvaise taille, redémarrage')
    await click('#toggle')
    const paused = await page.evaluate(() => gameplay.frames)
    await page.waitForTimeout(200)
    assert.equal(await page.evaluate(() => gameplay.frames), paused)
    await click('#resume')
    for (const speed of [2, 4, 1]) {
      await click('#rate')
      assert.equal(await page.evaluate(() => gameplay.speed), speed)
      const ticks = await page.evaluate(() => [gameplay.core.ticks, performance.now()])
      await page.waitForTimeout(500)
      const ratio = await page.evaluate(([start, time]) =>
        (gameplay.core.ticks - start) / 4194304 * 1000 / (performance.now() - time), ticks)
      assert(Math.abs(ratio / speed - 1) < 0.25, 'Vitesse mesurée ' + ratio)
    }
    await click('#open-volume')
    await click('#mute-control')
    assert.equal(await page.evaluate(() => gameplay.sound.volume), 0)
    await click('#mute-control')
    await close()
    await click('#fullscreen')
    await page.waitForSelector('body.focus')
    await click('#fullscreen')
    await page.waitForSelector('body:not(.focus)')
    log('pause, reprise, trois vitesses, volume et mode plein écran')
    await click('#open-library')
    await pick('#import-file', payload('Couleur.gbc', cgb))
    await page.waitForFunction(() => gameplay.game?.model === 'GBC' && gameplay.frames > 15)
    assert((await colors()) > 4)
    await held('KeyX')
    const start = await page.evaluate(() => ({
      time: performance.now(), frames: gameplay.frames, blocks: gameplay.sound.blocks,
      gaps: gameplay.sound.gaps, memory: gameplay.core.module.HEAPU8.byteLength
    }))
    await page.waitForTimeout(10000)
    Object.assign(result, await page.evaluate(start => {
      const seconds = (performance.now() - start.time) / 1000
      return {
        secondes: seconds, fps: (gameplay.frames - start.frames) / seconds,
        blocsAudio: gameplay.sound.blocks - start.blocks, recalagesAudio: gameplay.sound.gaps - start.gaps,
        webAudio: gameplay.sound.context?.state || 'indisponible',
        octetsWasm: [start.memory, gameplay.core.module.HEAPU8.byteLength]
      }
    }, start))
    assert(Math.abs(result.fps - 59.73) < 4)
    if (chrome) assert(result.blocsAudio > 400)
    log(JSON.stringify(result))
    const auto = await page.evaluate(async () => {
      const { library } = await import('./js/storage.js')
      return library.save(gameplay.game.id, 'ram').then(data => data[2])
    })
    assert.equal(auto, 16)
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
    await page.waitForFunction(() => !gameplay.running)
    await click('#resume')
    await play()
    await click('#toggle')
    await page.evaluate(() => gameplay.pending)
    await host.stop()
    stopped = true
    await context.close()
    await launch(true)
    await open()
    await page.getByRole('button', { name: 'Reprendre', exact: true }).click()
    await play()
    assert.equal(await page.evaluate(() => gameplay.game.model), 'GBC')
    assert.equal((await ram())[2], 16)
    assert.equal(await page.getAttribute('html', 'data-color'), 'mint')
    await click('#open-library')
    await page.locator('button.game').filter({ hasText: 'Pulse' }).click()
    await page.waitForFunction(() => gameplay.game?.model === 'GB' && gameplay.frames > 15)
    await click('#open-saves')
    await click('[aria-label="Charger État 2"]')
    await play()
    assert.equal((await ram())[2], 8)
    await click('#open-library')
    await click('[aria-label="Supprimer Couleur"]')
    await page.waitForFunction(() => document.querySelectorAll('button.game').length === 1)
    assert.deepEqual(errors, [])
    log('serveur arrêté, relance hors réseau, bibliothèque, état 2 et suppression')
    await close()
    await play()
    await click('#toggle')
    await page.evaluate(async () => {
      await gameplay.pending
      const db = await new Promise(resolve => {
        const request = indexedDB.open('pocketwave:' + location.pathname)
        request.onsuccess = () => resolve(request.result)
      })
      const tx = db.transaction('saves', 'readwrite')
      const saves = tx.objectStore('saves')
      const key = [gameplay.game.id, 'auto']
      const request = saves.get(key)
      request.onsuccess = () => {
        const record = request.result
        record.bytes[30] ^= 1
        saves.put(record, key)
      }
      await new Promise(resolve => { tx.oncomplete = resolve })
      db.close()
    })
    await page.close()
    await open()
    const prompt = page.waitForEvent('dialog')
    await page.getByRole('button', { name: 'Reprendre', exact: true }).click()
    assert.match((await prompt).message(), /endommagé/)
    await play()
    assert.equal((await ram())[2], 8)
    assert.deepEqual(errors, [])
    log('récupération par la mémoire native après corruption de l’état automatique')
  } catch (error) {
    console.error('Échec', engine.name(), errors, await page?.locator('#message').textContent({ timeout: 500 }).catch(() => null))
    throw error
  } finally {
    await context?.close()
    if (!stopped) await host.stop()
    await rm(profile, { recursive: true, force: true, maxRetries: 3 })
  }
}

for (const engine of [chromium, webkit]) {
  if (!process.argv[2] || process.argv[2] === engine.name()) {
    try { await validate(engine) } catch (error) { console.error(error); process.exitCode = 1 }
  }
}
