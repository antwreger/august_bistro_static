import assert from 'node:assert/strict'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const out = resolve(process.env.QA_OUT || 'qa/astro-tastings')
await mkdir(out, { recursive: true })
const snapshot = JSON.parse(await readFile('astro/data/tastings.json', 'utf8'))
const home = JSON.parse(await readFile('astro/data/home.json', 'utf8'))
const astro = process.env.ASTRO_URL || 'http://127.0.0.1:4323', vite = process.env.VITE_URL || 'http://127.0.0.1:5173'
const results = { comparisons: [], requests: [], errors: [], checks: [] }
for (const item of snapshot.items) {
  const html = await readFile(`dist-astro/tasting/${item.id}/index.html`, 'utf8')
  assert.ok(html.includes(item.title) && html.includes(item.date) && html.includes(String(item.price)))
  assert.ok(html.includes('noindex, nofollow') && html.includes(`https://augustbistro.se/tasting/${item.id}`))
  assert.ok(!html.includes('api.augustbistro.se') && !html.includes('file:///'))
}
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
try {
  async function context(width, height, options = {}) {
    const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', ...options })
    await ctx.route('**/*', route => {
      const req = route.request(), url = new URL(req.url())
      if (url.origin === vite && url.pathname.startsWith('/images/tasting-')) return route.fulfill({ path: resolve('astro/public' + url.pathname), contentType: 'image/webp' })
      if (url.pathname.includes('/api/public/') && req.method() === 'GET') {
        if (req.frame().url().startsWith(astro)) { results.requests.push(req.url()); return route.abort() }
        if (url.pathname.endsWith('/content/tastings')) return route.fulfill({ json: { value: snapshot.items } })
        if (url.pathname.endsWith('/hours')) return route.fulfill({ json: { value: home.hours } })
      }
      if (req.method() !== 'GET' || !['127.0.0.1', 'fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname)) { results.requests.push(req.method() + ' ' + req.url()); return route.abort() }
      return route.continue()
    })
    return ctx
  }
  async function ready(page, url) {
    page.on('pageerror', err => results.errors.push(err.message))
    page.on('console', msg => {
      if (msg.type() === 'error' && !(msg.location().url.includes('/tasting/does-not-exist') && msg.text().includes('404'))) results.errors.push(msg.text())
    })
    assert.ok((await page.goto(url, { waitUntil: 'networkidle' })).ok())
    await page.evaluate(() => document.fonts.ready)
    if (await page.locator('footer').count()) await page.locator('footer').scrollIntoViewIfNeeded()
    await page.waitForFunction(() => [...document.images].every(img => img.complete && img.naturalWidth > 0))
    await page.evaluate(() => window.scrollTo(0, 0))
  }
  async function layout(page, selector) {
    return page.locator(selector).evaluateAll(elements => elements.map(el => {
      const box = el.getBoundingClientRect(), style = getComputedStyle(el)
      return { x: box.x, y: box.y + scrollY, width: box.width, height: box.height, font: style.fontFamily, size: style.fontSize, color: style.color, background: style.backgroundColor }
    }))
  }
  async function compare(ref, page, selector, name, width) {
    const before = await layout(ref, selector), after = await layout(page, selector), differences = []
    assert.equal(before.length, after.length)
    before.forEach((element, index) => {
      for (const key of Object.keys(element)) if (typeof element[key] === 'number' ? Math.abs(element[key] - after[index][key]) > 1 : element[key] !== after[index][key]) differences.push({ index, key, reference: element[key], actual: after[index][key] })
    })
    await ref.screenshot({ path: `${out}/vite-${name}-${width}.png`, fullPage: true })
    await page.screenshot({ path: `${out}/astro-${name}-${width}.png`, fullPage: true })
    results.comparisons.push({ width, page: name, differences })
    assert.deepEqual(differences, [])
  }
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const ctx = await context(width, height), ref = await ctx.newPage(), page = await ctx.newPage()
    await ready(ref, vite + '/dryckesprovningar')
    await ready(page, astro + '/dryckesprovningar/')
    assert.equal(await page.locator('.news-card').count(), snapshot.items.length)
    await compare(ref, page, 'header,.news-section,.news-content,.news-header h1,.news-grid,.news-card,.news-wrapper,.news-title,.news-excerpt,.news-grid-footer,.findus-section,.footer', 'listing', width)
    for (const item of snapshot.items) {
      await ready(ref, vite + '/tasting/' + item.id)
      await ready(page, astro + '/tasting/' + item.id)
      assert.equal(await page.locator('h1').count(), 1)
      await compare(ref, page, 'header,.blob-container,.blob-title,.blob-meta-row,.blob-meta-item,.blob-image,.blob-content,.blob-actions,.blob-actions .btn', 'tasting-' + item.id, width)
      await page.getByRole('button', { name: 'Boka plats', exact: true }).click()
      const dialog = page.getByRole('dialog')
      await dialog.waitFor()
      assert.equal(await dialog.getByRole('heading').innerText(), 'Boka plats')
      await page.waitForFunction(({ date, time }) => document.querySelector('#booking-date')?.value === date && document.querySelector('#booking-time')?.value === time, { date: item.date, time: item.time })
      assert.equal(await page.locator('#booking-date').inputValue(), item.date)
      assert.equal(await page.locator('#booking-time').inputValue(), item.time)
      if (item === snapshot.items[0]) {
        await page.locator('#booking-name').fill('Lokalt test')
        await page.locator('#booking-email').fill('test@example.invalid')
        await page.locator('#booking-guests').fill('2')
        await dialog.getByRole('button', { name: 'Boka', exact: true }).click()
        assert.ok(await dialog.getByText('Testläge: ingen bokningsförfrågan har skickats.', { exact: true }).isVisible())
      }
      await page.keyboard.press('Escape')
      await dialog.waitFor({ state: 'detached' })
      assert.ok(await page.getByRole('button', { name: 'Boka plats', exact: true }).evaluate(el => el === document.activeElement))
      if (width === 390) await page.getByRole('button', { name: 'Öppna meny', exact: true }).click()
      await page.locator('#primary-nav').getByRole('button', { name: 'Boka', exact: true }).click()
      await dialog.waitFor()
      await page.waitForFunction(() => document.querySelector('#booking-date')?.value === '' && document.querySelector('#booking-time')?.value === '')
      assert.equal(await dialog.getByRole('heading').innerText(), 'Boka bord')
      assert.equal(await page.locator('#booking-date').inputValue(), '')
      assert.equal(await page.locator('#booking-time').inputValue(), '')
      await dialog.getByRole('button', { name: 'Avbryt', exact: true }).click()
      await dialog.waitFor({ state: 'detached' })
      await page.getByRole('link', { name: 'Tillbaka till provningar', exact: true }).click()
      assert.equal(await page.locator('.news-card').count(), snapshot.items.length)
    }
    results.checks.push(`${width}px: listing and both details match reference; selected date/time, safe submit, close/focus, header reset and return navigation`)
    await ctx.close()
  }
  const noJs = await context(390, 844, { javaScriptEnabled: false }), page = await noJs.newPage()
  await ready(page, astro + '/dryckesprovningar/')
  for (const item of snapshot.items) {
    await page.locator(`.news-grid a[href="/tasting/${item.id}"]`).click()
    assert.equal(await page.locator('h1').innerText(), item.title)
    assert.ok((await page.locator('.blob-meta-row').innerText()).includes(item.time))
    assert.ok((await page.locator('.blob-content').innerText()).length > 100)
    assert.equal(await page.locator('html').getAttribute('lang'), 'sv')
    assert.equal(await page.locator('meta[property="og:title"]').count(), 1)
    await page.getByRole('link', { name: 'Tillbaka till provningar', exact: true }).click()
  }
  const missing = await page.goto(astro + '/tasting/does-not-exist', { waitUntil: 'networkidle' })
  assert.equal(missing.status(), 404)
  results.checks.push('No JavaScript: both complete details, local images, metadata and return links; missing tasting returns HTTP 404')
  await noJs.close()
  assert.deepEqual(results.requests, [])
  assert.deepEqual(results.errors, [])
  results.passed = true
} finally {
  await writeFile(`${out}/results.json`, JSON.stringify(results, null, 2) + '\n')
  await browser.close()
}
console.log(JSON.stringify(results, null, 2))
