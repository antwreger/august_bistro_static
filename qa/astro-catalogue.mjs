import assert from 'node:assert/strict'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { groupBottles } from '../src/utils/bottleData.js'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const out = resolve(process.env.QA_OUT || 'qa/astro-catalogue')
await mkdir(out, { recursive: true })
const snapshot = JSON.parse(await readFile('astro/data/catalogue.json', 'utf8'))
const home = JSON.parse(await readFile('astro/data/home.json', 'utf8'))
const data = groupBottles(snapshot.items), total = snapshot.items.length
const html = await readFile('dist-astro/dryck/index.html', 'utf8')
assert.equal((html.match(/data-bottle-id=/g) || []).length, total)
assert.equal((html.match(/class="dryck-details-panel"/g) || []).length, total)
assert.ok(!html.includes('lagerantal') && !html.includes('tenant_id'))
const astro = process.env.ASTRO_URL || 'http://127.0.0.1:4323'
const vite = process.env.VITE_URL || 'http://127.0.0.1:5173'
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
const results = { total, whiskey: data.whiskey.length, rum: data.rums.length, comparisons: [], requests: [], errors: [], checks: [] }
try {
  async function context(width, height, options = {}) {
    const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', ...options })
    await ctx.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url())
      if (req.frame().url().startsWith(astro) && (url.pathname.startsWith('/api/') || url.hostname === 'qa-api.august.invalid')) {
        results.requests.push(req.url()); return route.abort()
      }
      if (url.hostname === 'qa-api.august.invalid' && req.method() === 'GET') {
        if (url.pathname.endsWith('/items')) return route.fulfill({ json: snapshot.items })
        if (url.pathname.endsWith('/hours')) return route.fulfill({ json: { value: home.hours } })
      }
      if (req.method() !== 'GET' || !['127.0.0.1', 'fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname)) {
        results.requests.push(req.method() + ' ' + req.url()); return route.abort()
      }
      return route.continue()
    })
    return ctx
  }
  async function ready(page, url, hydrate = true) {
    page.on('pageerror', e => results.errors.push(e.message))
    page.on('console', m => { if (m.type() === 'error') results.errors.push(m.text()) })
    assert.ok((await page.goto(url, { waitUntil: 'networkidle' })).ok())
    if (url.startsWith(astro) && hydrate) await page.waitForFunction(() => [...document.querySelectorAll('astro-island')].every(el => !el.hasAttribute('ssr')))
    await page.evaluate(() => document.fonts.ready)
    await page.waitForFunction(n => document.querySelectorAll('.dryck-item').length === n, total)
  }
  async function geometry(page) {
    return page.evaluate(() => [...document.querySelectorAll('header,.dryck-intro,.dryck-top-bar,.dryck-container-flex,.dryck-column,.dryck-item-header')].slice(0, 15).map(el => {
      const r = el.getBoundingClientRect(), s = getComputedStyle(el)
      return { x: r.x, y: r.y + scrollY, width: r.width, height: r.height, font: s.fontFamily, size: s.fontSize, color: s.color }
    }))
  }
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const ctx = await context(width, height), ref = await ctx.newPage(), page = await ctx.newPage()
    await ready(ref, vite + '/dryck')
    await ready(page, astro + '/dryck/')
    const before = await geometry(ref), after = await geometry(page), differences = []
    assert.equal(before.length, after.length)
    before.forEach((value, i) => { for (const key of Object.keys(value)) if (typeof value[key] === 'number' ? Math.abs(value[key] - after[i][key]) > 1 : value[key] !== after[i][key]) differences.push({ i, key, reference: value[key], actual: after[i][key] }) })
    await ref.screenshot({ path: `${out}/vite-${width}.png`, animations: 'disabled' })
    await page.screenshot({ path: `${out}/astro-${width}.png`, animations: 'disabled' })
    results.comparisons.push({ width, differences })
    assert.deepEqual(differences, [])
    if (width <= 800) {
      assert.equal(await page.evaluate(() =>
        document.querySelector('.dryck-content-container').getBoundingClientRect().top -
        document.querySelector('header').getBoundingClientRect().bottom
      ), 0, 'Mobile catalogue content starts directly below the header')
    }
    assert.deepEqual(await page.locator('.dryck-name').allTextContents(), [...data.whiskey, ...data.rums].map(item => item.namn))
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), 'https://augustbistro.se/dryck')
    assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'noindex, nofollow')
    assert.equal(await page.locator('h1').count(), 1)
    const labels = await page.locator('.dryck-category-heading .dryck-cat-title').evaluateAll(elements => elements.map(el => ({ text: el.textContent.trim(), color: getComputedStyle(el).color })))
    assert.equal(labels.length, 2)
    assert.ok(labels[0].text.includes('Whiskey') && labels[1].text.includes('Rom'))
    for (const label of labels) assert.equal(label.color, 'rgb(202, 159, 114)')
    assert.equal(await page.getByRole('button', { name: 'Alla', exact: true }).count(), 0)
    const summary = page.locator('summary.dryck-item-header').first()
    await summary.focus(); await page.keyboard.press('Enter')
    assert.equal(await summary.locator('..').getAttribute('open'), '')
    await page.keyboard.press('Space')
    assert.equal(await summary.locator('..').getAttribute('open'), null)
    await page.getByRole('button', { name: 'Whiskey', exact: true }).click()
    assert.equal(await page.locator('.dryck-item').count(), data.whiskey.length)
    await page.getByRole('button', { name: 'Rom', exact: true }).click()
    assert.equal(await page.locator('.dryck-item').count(), data.rums.length)
    assert.equal(await page.getByRole('button', { name: 'Alla', exact: true }).count(), 0)
    await page.getByRole('button', { name: 'Rom', exact: true }).click()
    const started = Date.now()
    await page.getByRole('textbox', { name: 'Sök dryck' }).fill('Aberlour')
    const expected = data.whiskey.filter(item => item.destilleri === 'Aberlour').length
    await page.waitForFunction(n => document.querySelectorAll('.dryck-item').length === n, expected)
    results.checks.push({ width, searchResponseMs: Date.now() - started })
    assert.ok(new URL(page.url()).searchParams.get('q') === 'Aberlour')
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForFunction(n => document.querySelectorAll('.dryck-item').length === n, expected)
    await page.getByRole('button', { name: 'Rensa sökning', exact: true }).click()
    assert.equal(await page.locator('.dryck-item').count(), total)
    await page.getByRole('textbox', { name: 'Sök dryck' }).fill('no-such-bottle-qa-9821')
    assert.equal(await page.locator('.dryck-item').count(), 0)
    assert.ok((await page.locator('[role=status]').innerText()).includes('Inga drycker'))
    await page.getByRole('button', { name: 'Rensa alla filter' }).click()
    await page.getByRole('button', { name: /^Filter/ }).click()
    const group = page.locator('.filter-category-group').filter({ has: page.getByRole('heading', { name: /^Destilleri/ }) })
    await group.getByRole('button', { name: 'Aberlour', exact: true }).click()
    assert.equal(await page.locator('.dryck-item').count(), expected)
    await group.getByRole('button', { name: 'Ardbeg', exact: true }).click()
    assert.equal(await page.locator('.dryck-item').count(), [...data.whiskey, ...data.rums].filter(item => ['Aberlour', 'Ardbeg'].includes(item.destilleri)).length)
    assert.equal(new URL(page.url()).searchParams.getAll('filter').length, 2)
    const cask = data.whiskey.find(item => item.destilleri === 'Aberlour' && item.fat).fat.split('&')[0].trim()
    const casks = page.locator('.filter-category-group').filter({ has: page.getByRole('heading', { name: /^Fat/ }) })
    await casks.getByRole('button', { name: cask, exact: true }).click()
    assert.equal(await page.locator('.dryck-item').count(), [...data.whiskey, ...data.rums].filter(item => ['Aberlour', 'Ardbeg'].includes(item.destilleri) && item.fat.split('&').map(v => v.trim()).includes(cask)).length)
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForFunction(() => document.querySelectorAll('.active-filter-chip').length === 3)
    await page.getByRole('button', { name: 'Rensa alla filter' }).click()
    assert.equal(await page.locator('.dryck-item').count(), total)
    results.checks.push(`${width}px: categories, keyboard disclosure, search, empty state, grouped OR/AND filters, URL reload, clear filters`)
    if (width <= 800) {
      const anchorPage = await ctx.newPage()
      await ready(anchorPage, astro + '/dryck/#catalogue')
      await anchorPage.waitForFunction(() => window.scrollY > 0 && Math.abs(
        document.querySelector('.dryck-top-bar').getBoundingClientRect().top -
        document.querySelector('header').getBoundingClientRect().bottom
      ) <= 1)
      results.checks.push(`${width}px: mobile catalogue anchor aligns the controls below the header`)
    }
    await ctx.close()
  }
  const ctx = await context(390, 844, { javaScriptEnabled: false }), page = await ctx.newPage()
  await ready(page, astro + '/dryck/', false)
  assert.equal(await page.locator('.native-disclosure').count(), total)
  const card = page.locator('.native-disclosure').first()
  await card.locator('summary').click()
  assert.equal(await card.getAttribute('open'), '')
  assert.ok(await card.locator('.dryck-details-panel').isVisible())
  assert.ok((await card.locator('.dryck-details-panel').innerText()).length > 0)
  await page.screenshot({ path: `${out}/no-js-expanded.png`, animations: 'disabled' })
  results.checks.push('No JavaScript: full catalogue, metadata and expandable complete details work')
  await ctx.close()
  assert.deepEqual(results.requests, [])
  assert.deepEqual(results.errors, [])
  results.passed = true
} finally {
  await writeFile(`${out}/results.json`, JSON.stringify(results, null, 2) + '\n')
  await browser.close()
}
console.log(JSON.stringify(results, null, 2))
