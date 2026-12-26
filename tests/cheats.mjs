import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, webkit } from 'playwright'
import { serve } from '../scripts/serve.mjs'
import './fixtures/build-rom.mjs'

const dmg = await readFile(new URL('fixtures/pulse.gb', import.meta.url))
const cgb = await readFile(new URL('fixtures/pulse.gbc', import.meta.url))
const file = (name, buffer) => ({ name, buffer, mimeType: 'application/octet-stream' })

async function validate(browser) {
  const host = await serve(0, '/pocketwave/')
  const profile = await mkdtemp(join(tmpdir(), 'pocketwave-codes-'))
  const errors = []
  let context, page, stopped = false
  const click = selector => page.locator(selector).click()
  const button = name => page.getByRole('button', { name, exact: true })
  const log = line => console.log(browser.name(), '·', line)
  const codes = () => page.evaluate(() => gameplay.cheats.engine.codes)
  const backups = () => page.evaluate(async () => (await gameplay.cheats.backups.list()).length)
  const position = () => page.evaluate(() => gameplay.cheats.memory.read(0xc002))
  const operand = () => page.evaluate(() => gameplay.cheats.memory.readRom(0x1cd))
  const play = () => page.waitForFunction(() => gameplay.running && gameplay.frames >= 15)

  async function launch(offline = false) {
    context = await browser.launchPersistentContext(profile, {
      viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true, acceptDownloads: true, offline
    })
    context.setDefaultTimeout(10000)
    context.on('request', request => {
      if (!request.url().startsWith(host.url) && !request.url().startsWith('blob:')) errors.push(request.url())
    })
    page = await context.newPage()
    page.on('pageerror', error => errors.push(error.message))
    page.on('dialog', dialog => dialog.accept())
    await page.goto(host.url)
    await page.waitForSelector('#offline.ready', { state: 'attached' })
    if (!offline) await click('#tutorial-skip')
    await page.evaluate(async () => { window.gameplay = (await import('./js/app.js')).player })
  }

  async function pick(trigger, data) {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), trigger.click()])
    await chooser.setFiles(data)
  }

  async function openCodes() {
    await click('#open-cheats')
    await button('Codes').click()
    await button('Ajouter un code').waitFor()
  }

  async function submit(name, code) {
    await page.locator('.code-form input[type=text]').fill(name)
    await page.locator('.code-form textarea').fill(code)
    await button('Enregistrer').click()
  }

  try {
    await launch()
    await pick(page.locator('#import-main'), file('Pulse.gb', dmg))
    await play()
    await openCodes()
    assert.equal(await position(), 76)
    const before = await backups()
    await button('Ajouter un code').click()
    await submit('Décalage', '012A02C0\n421-CDF-D5B')
    await button('Modifier').waitFor()
    assert.equal(await operand(), 66)
    assert.equal(await backups(), before + 1)
    await button('Ajouter un code').click()
    await submit('Conflit', '010002C0')
    await page.locator('.code-panel [role=alert]').filter({ hasText: 'Conflit avec' }).waitFor()
    assert.equal((await codes()).length, 1)
    assert.equal(await backups(), before + 1)
    await button('Annuler').click()
    await button('Modifier').click()
    await submit('Position', '012B02C0\n431-CDF-D5B')
    await page.locator('.code-entry b').filter({ hasText: 'Position' }).waitFor()
    assert.equal(await operand(), 67)
    const expected = [{ name: 'Position', code: '012B02C0\n431-CDF-D5B', enabled: true }]
    assert.deepEqual(await codes(), expected)
    await page.setViewportSize({ width: 320, height: 568 })
    assert(await page.locator('dialog[open]').evaluate(node => node.scrollWidth <= node.clientWidth + 1))
    await page.setViewportSize({ width: 375, height: 667 })
    const [download] = await Promise.all([page.waitForEvent('download'), button('Exporter').click()])
    const exported = await readFile(await download.path())
    assert.deepEqual(JSON.parse(exported).codes, expected)
    await click('#close-panel')
    await play()
    await page.waitForFunction(() => gameplay.cheats.memory.read(0xc002) === 43)
    log('édition multiligne, conflit bloqué, copie de secours, export JSON et application dans Pulse')

    await click('#toggle')
    await page.evaluate(() => gameplay.pending)
    await host.stop()
    stopped = true
    await context.close()
    await launch(true)
    await button('Reprendre').click()
    await play()
    await openCodes()
    assert.deepEqual(await codes(), expected)
    assert.equal(await position(), 43)
    assert.equal(await operand(), 67)
    await button('Tout désactiver').click()
    await page.waitForFunction(() => gameplay.cheats.engine.codes.every(entry => !entry.enabled))
    assert.equal(await operand(), 76)
    await button('Secours').click()
    await button('Restaurer').last().click()
    await page.locator('#panel').waitFor({ state: 'hidden' })
    await play()
    assert.equal(await position(), 76)
    assert.equal(await operand(), 76)
    log('relance hors réseau, codes persistants, arrêt global et restauration de la position initiale')

    await openCodes()
    await button('Supprimer').click()
    await page.waitForFunction(() => !gameplay.cheats.engine.codes.length)
    const json = file('pocketwave-triches.json', exported)
    await pick(button('Importer'), json)
    await button('Modifier').waitFor()
    assert.deepEqual(await codes(), [{ ...expected[0], enabled: false }])
    await click('.code-entry input[type=checkbox]')
    await page.waitForFunction(() => gameplay.cheats.engine.codes[0].enabled)
    assert.equal(await operand(), 67)
    await click('.code-entry input[type=checkbox]')
    await page.waitForFunction(() => !gameplay.cheats.engine.codes[0].enabled)
    assert.equal(await operand(), 76)
    await click('#close-panel')
    await click('#open-library')
    await pick(page.locator('#import-file'), file('Couleur.gbc', cgb))
    await page.waitForFunction(() => gameplay.game?.model === 'GBC' && gameplay.frames > 15)
    await openCodes()
    assert.deepEqual(await codes(), [])
    await pick(button('Importer'), json)
    await page.locator('.code-panel [role=alert]').filter({ hasText: 'autre ROM' }).waitFor()
    assert.deepEqual(await codes(), [])
    assert.deepEqual(errors, [])
    log('suppression, import inactif, interrupteur individuel et isolation de deux ROM')
  } catch (error) {
    console.error(browser.name(), errors, await page?.locator('dialog[open]').innerText({ timeout: 500 }).catch(() => null))
    throw error
  } finally {
    await context?.close()
    if (!stopped) await host.stop()
    await rm(profile, { recursive: true, force: true, maxRetries: 3 })
  }
}

for (const browser of [chromium, webkit]) {
  if (!process.argv[2] || process.argv[2] === browser.name()) {
    try { await validate(browser) } catch (error) { console.error(error); process.exitCode = 1 }
  }
}
