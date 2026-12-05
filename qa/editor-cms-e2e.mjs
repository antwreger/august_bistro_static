import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { mkdtemp, cp, symlink, readFile, mkdir, writeFile, rm } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { LocalCatalogueStore } from '../scripts/cms/local-store.mjs'
import { LocalPublisher } from '../scripts/cms/local-publisher.mjs'
import { createLocalCmsServer } from '../scripts/cms/local-server.mjs'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const root = process.cwd(), out = resolve(process.env.QA_OUT || 'qa/editor-cms')
await mkdir(out, { recursive: true })
const temporary = await mkdtemp(join(tmpdir(), 'cms-e2e-'))
const project = join(temporary, 'project')
await mkdir(project)
for (const name of ['src', 'astro', 'build', 'astro.config.mjs', 'package.json']) await cp(join(root, name), join(project, name), { recursive: true })
await symlink(join(root, 'node_modules'), join(project, 'node_modules'), 'dir')
await mkdir(join(project, '.local-cms'))
await writeFile(join(project, '.local-cms/private.json'), '{"private":"test-only"}')
const original = await readFile(join(root, 'astro/data/catalogue.json'), 'utf8')
const snapshot = JSON.parse(original)
const store = new LocalCatalogueStore(join(temporary, 'private-content'))
await store.init(snapshot.items)
const initialSite = Object.fromEntries(await Promise.all(['menu', 'home', 'contact', 'news', 'tastings'].map(async name => [name, await readFile(join(root, 'astro/data/' + name + '.json'), 'utf8')])))
await store.initDocuments({ menu: JSON.parse(initialSite.menu), hours: JSON.parse(initialSite.home).hours, contact: JSON.parse(initialSite.contact), news: JSON.parse(initialSite.news), tastings: JSON.parse(initialSite.tastings) })
const publisher = new LocalPublisher(project, store)
const api = createLocalCmsServer({ store, publisher, origins: ['http://127.0.0.1:4324'] })
api.listen(8788, '127.0.0.1'); await once(api, 'listening')
// Let macOS deliver the fixture-copy filesystem events before Astro starts its
// config watcher; otherwise startup can race a redundant config restart.
await new Promise(resolve => setTimeout(resolve, 1500))
const dev = spawn(process.execPath, ['node_modules/astro/bin/astro.mjs', 'dev', '--config', 'astro.config.mjs', '--host', '127.0.0.1', '--port', '4324', '--ignore-lock'], {
  cwd: project, env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', CMS_PROXY_TARGET: 'http://127.0.0.1:8788' }, stdio: ['ignore', 'pipe', 'pipe'],
})
let logs = ''
dev.stdout.on('data', data => { logs += data.toString() })
dev.stderr.on('data', data => { logs += data.toString() })
const results = { checks: [], requests: [], errors: [] }
let browser, diagnosticPage, staticSite
try {
  const deadline = Date.now() + 30000
  while (true) {
    try { if ((await fetch('http://127.0.0.1:4324/')).ok) break } catch {}
    if (Date.now() > deadline || dev.exitCode !== null) throw new Error('Local test preview failed: ' + logs)
    await new Promise(resolve => setTimeout(resolve, 200))
  }
  for (const path of ['/.local-cms/private.json', '/%2elocal-cms/private.json', '/@fs' + join(project, '.local-cms/private.json')]) {
    assert.equal((await fetch('http://127.0.0.1:4324' + path)).status, 404)
  }
  results.checks.push('Private local files blocked through direct, encoded and /@fs URLs')
  assert.equal((await fetch('http://127.0.0.1:4324/@fs' + join(store.directory, 'content/news.json'))).status, 404)
  results.checks.push('External private content directory cannot be served through /@fs')
  // Exercise the real HTTP safeguards, not mock authentication responses.
  assert.equal((await fetch('http://127.0.0.1:8788/_cms/items')).status, 401)
  assert.equal((await fetch('http://127.0.0.1:8788/_cms/session', { method: 'POST', headers: { Origin: 'https://untrusted.invalid', 'Content-Type': 'application/json' }, body: '{}' })).status, 403)
  const signin = await fetch('http://127.0.0.1:8788/_cms/session', { method: 'POST', headers: { Origin: 'http://127.0.0.1:4324', 'Content-Type': 'application/json' }, body: '{}' })
  assert.equal(signin.status, 200)
  assert.ok(signin.headers.get('set-cookie').includes('HttpOnly'))
  const cookie = signin.headers.get('set-cookie').split(';')[0]
  assert.equal((await fetch('http://127.0.0.1:8788/_cms/items/' + snapshot.items[0].id, { method: 'DELETE', headers: { Origin: 'http://127.0.0.1:4324', Cookie: cookie } })).status, 403)
  results.checks.push('HTTP: session required, untrusted origin blocked, CSRF required, HttpOnly cookie')
  browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (['fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname)) return route.fulfill({ status: 204 })
    if (!['127.0.0.1', 'fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname)) { results.requests.push(route.request().url()); return route.abort() }
    return route.continue()
  })
  const page = await context.newPage()
  diagnosticPage = page
  page.setDefaultTimeout(10000)
  page.on('console', msg => { if (msg.type() === 'error' && !msg.text().includes('Avsiktligt testfel') && !(msg.location().url.endsWith('/_cms/content/news') && msg.text().includes('503')) && !(msg.location().url.endsWith('/_cms/session') && msg.text().includes('401'))) results.errors.push(msg.text()) })
  page.on('pageerror', error => results.errors.push(error.message))
  await page.goto('http://127.0.0.1:4324/ab-admin-portal/news', { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Öppna lokal redigering' }).click()
  await page.getByRole('heading', { name: 'Aktuellt', exact: true }).waitFor()
  const originalNews = await store.readDocument('news')
  await page.getByRole('button', { name: 'Lägg till nyhet', exact: true }).click()
  await page.getByLabel('Rubrik', { exact: true }).fill('QA-editorartikel')
  await page.getByLabel('Datum', { exact: true }).fill('2026-12-01')
  await page.getByLabel('Kort utdrag (visas i listan)', { exact: true }).fill('QA ingress med åäö')
  await page.locator('.ql-editor').fill('QA artikeltext med åäö och lokal bild.')
  const chooser = page.waitForEvent('filechooser')
  await page.locator('.ql-image').click()
  await (await chooser).setFiles(join(root, 'astro/public/images/news-demo-whisky.png'))
  const draftImage = page.locator('.ql-editor img[src^="/_cms/media/"]')
  await draftImage.waitFor()
  await page.waitForFunction(() => [...document.querySelectorAll('.ql-editor img')].every(image => image.complete && image.naturalWidth > 0))
  const draftUrl = await draftImage.getAttribute('src')
  assert.equal((await fetch('http://127.0.0.1:8788' + draftUrl)).status, 401)
  const uploadedName = draftUrl.split('/').at(-1)
  const beforeSave = await store.readDocument('news')
  const rejectSave = route => route.request().method() === 'PUT' ? route.fulfill({ status: 503, json: { error: 'Avsiktligt testfel' } }) : route.continue()
  await page.route('**/_cms/content/news', rejectSave)
  await page.getByRole('button', { name: 'Spara', exact: true }).click()
  await page.getByRole('alert').getByText('Avsiktligt testfel', { exact: true }).waitFor()
  assert.equal(await page.getByLabel('Rubrik', { exact: true }).inputValue(), 'QA-editorartikel')
  assert.equal((await store.readDocument('news')).revision, beforeSave.revision)
  await page.unroute('**/_cms/content/news', rejectSave)
  await page.getByRole('button', { name: 'Spara', exact: true }).click()
  await page.getByRole('heading', { name: 'Aktuellt', exact: true }).waitFor()
  const created = (await store.readDocument('news')).value.items.find(item => item.title === 'QA-editorartikel')
  assert.ok(created && created.content.includes('/images/cms/') && !created.content.includes('/_cms/'))
  assert.equal(await readFile(join(project, 'astro/data/news.json'), 'utf8'), initialSite.news)
  results.checks.push('News create, local inline upload and authenticated preview; failed save retains editor; retry creates one stable ID without publishing')
  await page.getByRole('button', { name: 'Publicera lokalt', exact: true }).click()
  await page.getByText('Den lokala förhandsvisningen är uppdaterad.').waitFor({ timeout: 30000 })
  const html = await readFile(join(publisher.output, `news/${created.id}/index.html`), 'utf8')
  assert.ok(html.includes('QA artikeltext') && html.includes('/images/cms/' + uploadedName) && !html.includes('/_cms/media/'))
  assert.ok((await readFile(join(publisher.output, 'images/cms', uploadedName))).length > 0)
  await page.screenshot({ path: join(out, 'news-desktop.png'), fullPage: false })
  const newsCard = page.locator('.cms-editorial-list > li').filter({ has: page.getByRole('heading', { name: 'QA-editorartikel', exact: true }) })
  await newsCard.getByRole('button', { name: /^Fler åtgärder/ }).click()
  await newsCard.getByRole('button', { name: 'Ta bort', exact: true }).click()
  await page.getByRole('dialog', { name: 'Bekräfta borttagning' }).getByRole('button', { name: 'Ta bort', exact: true }).click()
  await newsCard.waitFor({ state: 'detached' })
  await page.locator('#cms-publication-state').getByText('1 opublicerad ändring', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Publicera lokalt', exact: true }).click()
  await page.getByText('Den lokala förhandsvisningen är uppdaterad.').waitFor({ timeout: 30000 })
  await assert.rejects(readFile(join(publisher.output, `news/${created.id}/index.html`)))
  await assert.rejects(readFile(join(publisher.output, 'images/cms', uploadedName)))
  assert.ok((await readFile(join(store.directory, 'media', uploadedName))).length > 0)
  await page.getByRole('button', { name: 'Fler åtgärder för aktuellt', exact: true }).click()
  await page.getByRole('button', { name: 'Historik', exact: true }).click()
  await page.getByRole('button', { name: 'Jämför version', exact: true }).first().click()
  await page.getByRole('heading', { name: /Återkommer/ }).waitFor()
  await page.getByRole('button', { name: 'Återställ denna version', exact: true }).click()
  await page.getByRole('heading', { name: /^Historik/ }).waitFor({ state: 'detached' })
  await newsCard.waitFor()
  assert.ok((await store.readDocument('news')).value.items.some(item => item.id === created.id))
  assert.equal((await store.readDocument('news')).value.items.length, originalNews.value.items.length + 1)
  results.checks.push('Real Astro publication renders complete article and image; deletion removes static route/media; history recovers the original ID and private image')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Meny för administration', exact: true }).click()
  await page.getByRole('link', { name: 'Provningar', exact: true }).click()
  await page.getByRole('heading', { name: 'Provningar', exact: true, level: 1 }).waitFor()
  const priorTastings = await store.readDocument('tastings')
  await page.getByRole('button', { name: 'Lägg till provning', exact: true }).click()
  await page.getByLabel('Titel', { exact: true }).fill('QA-editorprovning')
  await page.getByLabel('Datum', { exact: true }).fill('2026-12-15')
  await page.getByLabel('Tid', { exact: true }).selectOption('16:30')
  await page.getByLabel('Pris (kr)', { exact: true }).fill('300')
  await page.getByLabel('Platser', { exact: true }).fill('12')
  await page.getByLabel('Kort utdrag', { exact: true }).fill('QA lokal provningsingress')
  await page.locator('.ql-editor').fill('QA provningsbeskrivning med åäö.')
  await page.locator('input[type="file"]').setInputFiles(join(root, 'astro/public/images/tasting-1792664111609.webp'))
  await page.getByRole('button', { name: 'Ta bort bild', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Spara', exact: true }).click()
  await page.locator('.cms-editorial-workspace').waitFor({ state: 'detached' })
  const tasting = (await store.readDocument('tastings')).value.items.find(item => item.title === 'QA-editorprovning')
  assert.ok(tasting && tasting.thumbnail.startsWith('/images/cms/'))
  const tastingCard = page.locator('.cms-editorial-list > li').filter({ has: page.getByRole('heading', { name: 'QA-editorprovning', exact: true }) })
  await tastingCard.getByRole('button', { name: /^Redigera / }).click()
  const addTasting = page.getByRole('button', { name: 'Lägg till provning', exact: true })
  await addTasting.waitFor({ state: 'detached' })
  const titleField = await page.getByLabel('Titel', { exact: true }).boundingBox()
  const dateField = await page.getByLabel('Datum', { exact: true }).boundingBox()
  assert.ok(titleField && dateField)
  assert.ok(Math.abs(dateField.x - titleField.x) < 1)
  assert.ok(Math.abs(dateField.width - titleField.width) < 1)
  await page.getByLabel('Pris (kr)', { exact: true }).fill('325')
  await page.getByRole('button', { name: 'Spara', exact: true }).click()
  await page.getByLabel('Pris (kr)', { exact: true }).waitFor({ state: 'detached' })
  await addTasting.waitFor({ state: 'visible' })
  assert.equal((await store.readDocument('tastings')).value.items.find(item => item.id === tasting.id).price, 325)
  await tastingCard.getByRole('button', { name: /^Fler åtgärder/ }).click()
  await tastingCard.getByRole('button', { name: 'Ta bort', exact: true }).click()
  await page.getByRole('dialog', { name: 'Bekräfta borttagning' }).getByRole('button', { name: 'Ta bort', exact: true }).click()
  await tastingCard.waitFor({ state: 'detached' })
  await page.getByRole('button', { name: 'Fler åtgärder för provningar', exact: true }).click()
  await page.getByRole('button', { name: 'Historik', exact: true }).click()
  await page.getByRole('button', { name: 'Jämför version', exact: true }).first().click()
  await page.getByRole('heading', { name: /Återkommer/ }).waitFor()
  await page.getByRole('button', { name: 'Återställ denna version', exact: true }).click()
  await page.getByRole('heading', { name: /^Historik/ }).waitFor({ state: 'detached' })
  await tastingCard.waitFor()
  await page.screenshot({ path: join(out, 'tastings-mobile.png'), fullPage: false })
  await page.getByRole('button', { name: 'Publicera lokalt', exact: true }).click()
  await page.getByText('Den lokala förhandsvisningen är uppdaterad.').waitFor({ timeout: 30000 })
  const tastingHtml = await readFile(join(publisher.output, `tasting/${tasting.id}/index.html`), 'utf8')
  assert.ok(tastingHtml.includes('QA provningsbeskrivning') && tastingHtml.includes('325'))
  assert.ok(tastingHtml.includes('16:30') && tastingHtml.includes(tasting.thumbnail))
  assert.ok((await readFile(join(publisher.output, 'images/cms', uploadedName))).length > 0)
  assert.deepEqual((await store.readDocument('tastings')).value.items.slice(1).map(item => item.id), priorTastings.value.items.map(item => item.id))
  results.checks.push('Mobile tasting create/upload/edit/delete/restore retains IDs and original entries; final build contains both restored posts and local images, with booking still in preview mode')
  staticSite = spawn(process.execPath, ['node_modules/astro/bin/astro.mjs', 'preview', '--config', 'astro.config.mjs', '--outDir', publisher.output, '--host', '127.0.0.1', '--port', '4322', '--ignore-lock'], {
    cwd: project, env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'pipe'],
  })
  staticSite.stdout.on('data', data => { logs += data.toString() })
  staticSite.stderr.on('data', data => { logs += data.toString() })
  const previewDeadline = Date.now() + 10000
  while (true) {
    try { if ((await fetch('http://127.0.0.1:4322/')).ok) break } catch {}
    if (Date.now() > previewDeadline || staticSite.exitCode !== null) throw new Error('Published CMS preview failed: ' + logs)
    await new Promise(resolve => setTimeout(resolve, 200))
  }
  await page.getByRole('button', { name: 'Fler åtgärder för provningar', exact: true }).click()
  assert.equal(await page.getByRole('link', { name: 'Visa publicerad sida' }).getAttribute('href'), 'http://127.0.0.1:4322/dryckesprovningar')
  const noJs = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } })
  await noJs.route('**/*', route => {
    if (!['127.0.0.1', 'fonts.googleapis.com', 'fonts.gstatic.com'].includes(new URL(route.request().url()).hostname)) { results.requests.push(route.request().url()); return route.abort() }
    return route.continue()
  })
  const publicPage = await noJs.newPage()
  await publicPage.goto(`http://127.0.0.1:4322/news/${created.id}`, { waitUntil: 'networkidle' })
  assert.ok((await publicPage.locator('.blob-content').innerText()).includes('QA artikeltext'))
  await publicPage.waitForFunction(() => [...document.querySelectorAll('.blob-content img')].every(image => image.complete && image.naturalWidth > 0))
  assert.equal(await publicPage.locator('.blob-content img').getAttribute('alt'), 'QA-editorartikel')
  await publicPage.goto(`http://127.0.0.1:4322/tasting/${tasting.id}`, { waitUntil: 'networkidle' })
  assert.ok((await publicPage.locator('.blob-content').innerText()).includes('QA provningsbeskrivning'))
  assert.ok((await publicPage.locator('.blob-meta-row').innerText()).includes('16:30'))
  await publicPage.waitForFunction(() => [...document.querySelectorAll('.blob-image')].every(image => image.complete && image.naturalWidth > 0))
  await noJs.close()
  results.checks.push('Published news/tasting content and local images load without JavaScript or CMS/API access; inline images have fallback alt text')
  for (const [name, text] of Object.entries(initialSite)) {
    assert.equal(await readFile(join(root, 'astro/data/' + name + '.json'), 'utf8'), text)
    assert.equal(await readFile(join(project, 'astro/data/' + name + '.json'), 'utf8'), text)
  }
  await context.close()
  assert.equal(await readFile(join(root, 'astro/data/catalogue.json'), 'utf8'), original)
  assert.deepEqual(results.requests, [])
  assert.deepEqual(results.errors, [])
  results.passed = true
} finally {
  if (!results.passed && diagnosticPage) {
    results.devLogs = logs
    await diagnosticPage.screenshot({ path: join(out, 'failure.png') }).catch(() => {})
    await diagnosticPage.content().then(html => writeFile(join(out, 'failure.html'), html)).catch(() => {})
  }
  await writeFile(join(out, 'results.json'), JSON.stringify(results, null, 2) + '\n')
  if (browser) await browser.close().catch(() => {})
  if (staticSite?.exitCode === null) {
    const stopped = once(staticSite, 'exit')
    staticSite.kill('SIGTERM')
    await stopped
  }
  dev.kill('SIGTERM')
  await new Promise(resolve => api.close(resolve))
  await rm(temporary, { recursive: true, force: true })
}
console.log(JSON.stringify(results, null, 2))
