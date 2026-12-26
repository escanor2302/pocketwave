// Run after "node scripts/build.mjs" and "node tests/fixtures/build-rom.mjs".
// With no argument, use a temporary localhost mirror of the Pages subdirectory.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, webkit } from 'playwright'
import { serve } from '../scripts/serve.mjs'

const prefix = '/pocketwave/'
const target = process.argv[2] && new URL(process.argv[2])
if (target) {
  assert.equal(target.protocol, 'https:')
  assert.equal(target.href, target.origin + prefix, 'Utiliser l’URL HTTPS publique terminée par /pocketwave/')
}
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const fixture = await readFile(new URL('fixtures/pulse.gbc', import.meta.url))
assert.equal(hash(fixture), '746f7fd29d822148c0d98c2f12b9ce551b02c997d836ae54645a5505484a08c5',
  'Seule la cartouche de test Pulse GBC est autorisée')

// Verify the actual response bytes, including the JS loader and the WASM binary.
const root = fileURLToPath(new URL('../public/', import.meta.url))
const expected = {}
for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || entry.name === '.nojekyll') continue
  const path = join(entry.parentPath, entry.name)
  const name = relative(root, path).split(sep).join('/')
  expected[name] = hash(await readFile(path))
}

async function checkCache(page, base) {
  const report = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready
    const manifestUrl = document.querySelector('link[rel=manifest]').href
    const manifest = await (await fetch(manifestUrl)).json()
    const start = new URL(manifest.start_url, manifestUrl)
    const id = new URL(manifest.id || start.href, start.origin)
    const icons = [document.querySelector('link[rel=apple-touch-icon]').href,
      ...manifest.icons.map(icon => new URL(icon.src, manifestUrl).href)]
    const sizes = []
    for (const url of new Set(icons)) {
      const image = new Image()
      image.src = url
      await image.decode()
      sizes.push([image.naturalWidth, image.naturalHeight])
    }
    const paths = new Set([registration.active.scriptURL])
    for (const key of await caches.keys()) {
      const cache = await caches.open(key)
      for (const request of await cache.keys()) paths.add(request.url)
    }
    const assets = {}
    for (const url of paths) {
      if (!url.startsWith(location.href)) throw new Error('Ressource hors du périmètre de la PWA')
      const response = url === registration.active.scriptURL ? await fetch(url) : await caches.match(url)
      if (!response.ok) throw new Error('Ressource indisponible')
      const bytes = await response.arrayBuffer()
      if (url.endsWith('.wasm')) {
        if (!response.headers.get('Content-Type')?.startsWith('application/wasm')) throw new Error('Type MIME WebAssembly incorrect')
        await WebAssembly.compile(bytes)
      }
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
      assets[url.slice(location.href.length)] = Array.from(digest, n => n.toString(16).padStart(2, '0')).join('')
    }
    return {
      scope: registration.scope,
      worker: registration.active.scriptURL,
      display: manifest.display,
      endpoints: [id.href, new URL(manifest.scope, manifestUrl).href, start.href],
      apple: document.querySelector('meta[name=apple-mobile-web-app-capable]').content,
      sizes, assets
    }
  })
  assert.equal(report.scope, base)
  assert.equal(report.worker, base + 'sw.js')
  assert.equal(report.display, 'standalone')
  assert.deepEqual(report.endpoints, [base, base, base])
  assert.equal(report.apple, 'yes')
  assert.deepEqual(report.sizes, [[180, 180], [192, 192], [512, 512]])
  assert.deepEqual(report.assets, expected)
}

async function testPages(engine) {
  const host = target ? null : await serve(0, prefix)
  const base = target?.href ?? host.url
  const profile = await mkdtemp(join(tmpdir(), 'pocketwave-pages-'))
  const errors = []
  let context, stopped = false
  const log = line => console.log(engine.name(), '·', line)
  async function open(offline) {
    context = await engine.launchPersistentContext(profile, {
      offline, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true
    })
    context.setDefaultTimeout(20000)
    context.on('request', request => {
      if (request.url().startsWith('blob:')) return
      if (request.method() !== 'GET' || !request.url().startsWith(base)) errors.push('Requête imprévue')
    })
    const page = await context.newPage()
    page.on('pageerror', error => errors.push(error.message))
    const response = await page.goto(base)
    assert.equal(response.status(), 200)
    assert.equal(page.url(), base)
    await page.waitForSelector('#offline.ready')
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await page.evaluate(async () => { window.gameplay = (await import('./js/app.js')).player })
    return page
  }
  const playing = page => page.waitForFunction(() => gameplay.running && gameplay.frames >= 20)
  async function press(page, code, mask) {
    await page.keyboard.down(code)
    await page.waitForFunction(mask => gameplay.core.ram.read()[2] === mask, mask)
    await page.keyboard.up(code)
    await page.waitForFunction(() => gameplay.controls.mask === 0)
  }
  const progress = page => page.evaluate(() => Array.from(gameplay.core.ram.read().slice(0, 3)))
  try {
    let page = await open(false)
    await page.click('#tutorial-skip')
    await checkCache(page, base)
    log('HTTP 200, portée /pocketwave/, manifeste, icônes iOS, cache et moteur WebAssembly conformes')
    if (engine === chromium) {
      const protocol = await context.newCDPSession(page)
      const { manifest } = await protocol.send('Page.getAppManifest')
      assert.equal(manifest.id, base)
      const { installabilityErrors } = await protocol.send('Page.getInstallabilityErrors')
      assert.deepEqual(installabilityErrors, [])
      log('aucune erreur d’éligibilité à l’installation selon Chromium')
    }
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#import-main')])
    await chooser.setFiles({ name: 'Pulse.gbc', buffer: fixture, mimeType: 'application/octet-stream' })
    await playing(page)
    assert.deepEqual(await progress(page), [80, 0, 0])
    await press(page, 'KeyX', 16)
    await page.click('#open-saves')
    await page.click('[aria-label="Sauver État 1"]')
    await page.getByText('État 1 enregistré').waitFor()
    await page.click('#close-panel')
    await playing(page)
    await press(page, 'KeyZ', 32)
    await page.click('#toggle')
    await page.evaluate(() => gameplay.pending)
    assert.deepEqual(await progress(page), [80, 2, 32])
    log('import de Pulse GBC, état rapide et progression distincte dans la mémoire native')
    await context.close()
    if (host) {
      await host.stop()
      stopped = true
    }
    page = await open(true)
    const persisted = await page.evaluate(async () => {
      const { library } = await import('./js/storage.js')
      const [game] = await library.list()
      return Array.from((await library.save(game.id, 'ram')).slice(0, 3))
    })
    assert.deepEqual(persisted, [80, 2, 32])
    await page.getByRole('button', { name: 'Reprendre', exact: true }).click()
    await playing(page)
    assert.deepEqual(await progress(page), [80, 2, 32])
    await page.click('#open-saves')
    await page.click('[aria-label="Charger État 1"]')
    await playing(page)
    assert.deepEqual(await progress(page), [80, 1, 16])
    assert.deepEqual(errors, [])
    log('relance à froid sans réseau, récupération de la progression et de l’état 1, aucune exception JavaScript')
  } finally {
    await context?.close()
    if (host && !stopped) await host.stop()
    await rm(profile, { recursive: true, force: true, maxRetries: 3 })
  }
}

for (const engine of [chromium, webkit]) {
  try { await testPages(engine) } catch (error) {
    console.error(engine.name(), error)
    process.exitCode = 1
  }
}
