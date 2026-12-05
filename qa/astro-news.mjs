import assert from 'node:assert/strict'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const out = resolve(process.env.QA_OUT || 'qa/astro-news')
await mkdir(out, { recursive: true })
const snapshot = JSON.parse(await readFile('astro/data/news.json', 'utf8'))
const home = JSON.parse(await readFile('astro/data/home.json', 'utf8'))
const astro = process.env.ASTRO_URL || 'http://127.0.0.1:4323'
const vite = process.env.VITE_URL || 'http://127.0.0.1:5173'
const results = { comparisons: [], requests: [], errors: [], checks: [] }
for (const item of snapshot.items) {
  const html = await readFile(`dist-astro/news/${item.id}/index.html`, 'utf8')
  assert.ok(html.includes(item.title) && html.includes('Lorem ipsum dolor sit amet'))
  assert.ok(html.includes('noindex, nofollow') && html.includes(`https://augustbistro.se/news/${item.id}`))
  assert.ok(!html.includes('file:///') && !html.includes('api.augustbistro.se'))
}
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
try {
  async function context(width, height, options = {}) {
    const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', ...options })
    await ctx.route('**/*', route => {
      const req = route.request(), url = new URL(req.url())
      if (url.origin === vite && url.pathname === '/images/news-demo-whisky.png') return route.fulfill({ path: resolve('astro/public/images/news-demo-whisky.png'), contentType: 'image/png' })
      if (url.pathname.includes('/api/public/') && req.method() === 'GET') {
        // Only the Vite reference may fetch content. Astro must never use this API.
        if (req.frame().url().startsWith(astro)) { results.requests.push(req.url()); return route.abort() }
        if (url.pathname.endsWith('/content/news')) return route.fulfill({ json: { value: snapshot.items } })
        if (url.pathname.endsWith('/hours')) return route.fulfill({ json: { value: home.hours } })
      }
      if (req.method() !== 'GET' || !['127.0.0.1', 'fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname)) { results.requests.push(req.url()); return route.abort() }
      return route.continue()
    })
    return ctx
  }
  async function ready(page, url, expectedCards) {
    page.on('pageerror', err => results.errors.push(err.message))
    page.on('console', msg => {
      const expected404 = msg.location().url.includes('/news/does-not-exist') && msg.text().includes('404')
      if (msg.type() === 'error' && !expected404) results.errors.push(msg.text())
    })
    assert.ok((await page.goto(url, { waitUntil: 'networkidle' })).ok())
    if (expectedCards !== undefined) assert.equal(await page.locator('.news-card').count(), expectedCards)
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
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const ctx = await context(width, height), ref = await ctx.newPage(), page = await ctx.newPage()
    await ready(ref, vite + '/aktuellt', 4)
    await ready(page, astro + '/aktuellt/', 4)
    const selector = 'header,.news-section,.news-content,.news-header h1,.news-grid,.news-card,.news-wrapper,.news-title,.news-excerpt,.news-grid-footer,.page-btn,.findus-section,.footer'
    const before = await layout(ref, selector), after = await layout(page, selector), differences = []
    assert.equal(before.length, after.length)
    before.forEach((element, index) => {
      for (const key of Object.keys(element)) if (typeof element[key] === 'number' ? Math.abs(element[key] - after[index][key]) > 1 : element[key] !== after[index][key]) differences.push({ index, key, reference: element[key], actual: after[index][key] })
    })
    await ref.screenshot({ path: `${out}/vite-news-${width}.png`, fullPage: true })
    await page.screenshot({ path: `${out}/astro-news-${width}.png`, fullPage: true })
    results.comparisons.push({ width, page: 'listing', differences })
    assert.deepEqual(differences, [])
    await page.getByRole('link', { name: 'Sida 2', exact: true }).click()
    assert.equal(await page.locator('.news-card').count(), 1)
    assert.ok(page.url().includes('/aktuellt/sida/2'))
    await page.reload({ waitUntil: 'networkidle' })
    assert.equal(await page.locator('.news-card').count(), 1)
    await page.getByRole('link', { name: 'Sida 1', exact: true }).click()
    const item = snapshot.items[0]
    await ready(ref, vite + '/news/' + item.id)
    await page.locator(`.news-grid a[href="/news/${item.id}"]`).click()
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    assert.equal(await page.locator('h1').count(), 1)
    assert.ok(await page.locator('.blob-content').innerText().then(text => text.includes('Lorem ipsum')))
    const detailSelector = 'header,.blob-container,.blob-title,.blob-image,.blob-content,.blob-actions,.blob-actions .btn'
    const detailBefore = await layout(ref, detailSelector), detailAfter = await layout(page, detailSelector), detailDifferences = []
    assert.equal(detailBefore.length, detailAfter.length)
    detailBefore.forEach((element, index) => {
      for (const key of Object.keys(element)) if (typeof element[key] === 'number' ? Math.abs(element[key] - detailAfter[index][key]) > 1 : element[key] !== detailAfter[index][key]) detailDifferences.push({ index, key, reference: element[key], actual: detailAfter[index][key] })
    })
    await ref.screenshot({ path: `${out}/vite-article-${width}.png`, fullPage: true })
    await page.screenshot({ path: `${out}/astro-article-${width}.png`, fullPage: true })
    results.comparisons.push({ width, page: 'article', differences: detailDifferences })
    assert.deepEqual(detailDifferences, [])
    await page.locator('.blob-actions').getByRole('button', { name: 'Boka bord', exact: true }).click()
    await page.getByRole('dialog').waitFor()
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'detached' })
    if (width === 390) {
      await page.getByRole('button', { name: 'Öppna meny', exact: true }).click()
      assert.equal(await page.locator('#hamburger').getAttribute('aria-expanded'), 'true')
      await page.keyboard.press('Escape')
      assert.equal(await page.locator('#hamburger').getAttribute('aria-expanded'), 'false')
    }
    results.checks.push(`${width}px: static articles, pagination/reload, detail, booking open/close and visual comparison`)
    await ctx.close()
  }
  const noJs = await context(390, 844, { javaScriptEnabled: false }), page = await noJs.newPage()
  await ready(page, astro + '/aktuellt/', 4)
  await page.getByRole('link', { name: 'Sida 2', exact: true }).click()
  assert.equal(await page.locator('.news-card').count(), 1)
  await page.locator('.news-grid a').click()
  assert.ok((await page.locator('.blob-content').innerText()).includes('Lorem ipsum'))
  assert.equal(await page.locator('html').getAttribute('lang'), 'sv')
  assert.equal(await page.locator('meta[property="og:title"]').count(), 1)
  await page.getByRole('link', { name: 'Tillbaka till aktuellt', exact: true }).click()
  assert.equal(await page.locator('.news-card').count(), 4)
  const missing = await page.goto(astro + '/news/does-not-exist', { waitUntil: 'networkidle' })
  assert.equal(missing.status(), 404)
  assert.ok(await page.getByRole('heading', { name: 'Sidan hittades inte' }).isVisible())
  results.checks.push('No JavaScript: article content, image, pagination and return links; missing article returns HTTP 404')
  await noJs.close()
  assert.deepEqual(results.requests, [])
  assert.deepEqual(results.errors, [])
  results.passed = true
} finally {
  await writeFile(`${out}/results.json`, JSON.stringify(results, null, 2) + '\n')
  await browser.close()
}
console.log(JSON.stringify(results, null, 2))
