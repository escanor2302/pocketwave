import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { serve } from '../scripts/serve.mjs'

// Use full Chrome for Testing, not the headless shell. An empty profile path
// asks Playwright to create a fresh, disposable browser profile.
const input = process.argv[2]
const local = input ? null : await serve(0, '/pocketwave/')
const url = new URL(input || local.url)
const app = { manifestId: url.href }
let context
let session
let installed = false
let stopped = false

try {
  if (input) {
    assert.equal(url.protocol, 'https:')
    assert.equal(url.username + url.password + url.search + url.hash, '')
    assert.equal(url.pathname, '/pocketwave/')
  }
  context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true, serviceWorkers: 'allow'
  })
  context.setDefaultTimeout(20000)
  const page = await context.newPage()
  session = await context.newCDPSession(page)
  await page.goto(url.href)
  assert.equal(page.url(), url.href)
  await page.waitForSelector('#offline.ready', { state: 'attached' })
  const manifest = await session.send('Page.getAppManifest')
  assert.deepEqual(manifest.errors, [])
  assert.equal(manifest.url, new URL('manifest.webmanifest', url).href)
  const data = JSON.parse(manifest.data)
  assert.equal(data.name, 'Pocketwave')
  assert.equal(data.display, 'standalone')
  for (const key of ['start_url', 'scope']) {
    assert.equal(new URL(data[key], manifest.url).href, app.manifestId)
  }
  // Chromium resolves an explicit manifest id relative to the origin.
  assert.equal(manifest.manifest.id, app.manifestId)
  assert.equal((await session.send('Page.getAppId')).appId, app.manifestId)
  const { installabilityErrors } = await session.send('Page.getInstallabilityErrors')
  assert.deepEqual(installabilityErrors, [])
  console.log('Chrome pour les tests', context.browser().version(), '· manifeste et critères d’installation vérifiés')

  await session.send('PWA.install', app)
  installed = true
  await session.send('PWA.getOsAppState', app)
  console.log('Installation confirmée dans le profil temporaire')
  // Chrome's DevTools install flow may default to opening the app in a tab.
  // Choose the user's "open as window" setting only in this test profile.
  await session.send('PWA.changeAppUserSettings', { ...app, displayMode: 'standalone' })
  console.log('Ouverture en fenêtre sélectionnée pour le profil de test')
  for (const offline of [false, true]) {
    if (offline) {
      if (local) {
        await local.stop()
        stopped = true
      }
      await context.setOffline(true)
    }
    const [{ targetId }, window] = await Promise.all([
      session.send('PWA.launch', app), context.waitForEvent('page')
    ])
    await window.waitForSelector('#offline.ready', { state: 'attached' })
    const { targetInfo } = await session.send('Target.getTargetInfo', { targetId })
    assert.equal(targetInfo.url, url.href)
    assert.equal(window.url(), app.manifestId)
    assert.equal(await window.evaluate(() => matchMedia('(display-mode: standalone)').matches), true)
    assert.equal(await window.evaluate(() => navigator.onLine), !offline)
    assert.equal(await window.evaluate(() => navigator.serviceWorker.controller?.scriptURL), new URL('sw.js', url).href)
    console.log(offline ? 'Relance autonome hors connexion vérifiée' : 'Lancement en fenêtre autonome vérifié')
    await window.close()
  }
} finally {
  try {
    if (installed) {
      await session.send('PWA.uninstall', app)
      console.log('Désinstallation de la copie de test confirmée')
    }
  } finally {
    await context?.close()
    if (local && !stopped) await local.stop()
  }
}
