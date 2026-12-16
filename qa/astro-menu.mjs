import assert from 'node:assert/strict'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const out = resolve(process.env.QA_OUT || 'qa/astro-menu')
await mkdir(out, { recursive: true })
const menu = JSON.parse(await readFile('astro/data/menu.json', 'utf8'))
const home = JSON.parse(await readFile('astro/data/home.json', 'utf8'))
const html = await readFile('dist-astro/meny/index.html', 'utf8')
const count = menu.sections.reduce((sum, section) => sum + section.items.length, 0)
assert.equal((html.match(/class="dyn-item__title"/g) || []).length, count)
assert.ok(html.includes('noindex, nofollow'))
assert.ok(!html.includes('file:///'))
const astro = process.env.ASTRO_URL || 'http://127.0.0.1:4323'
const vite = process.env.VITE_URL || 'http://127.0.0.1:5173'
const browser = await chromium.launch({ headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
})
const results = { sectionCount: menu.sections.length, itemCount: count, comparisons: [], unexpectedRequests: [], errors: [], checks: [] }
try {
  async function context(width, height, options = {}) {
    const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', ...options })
    await ctx.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url())
      if (req.frame().url().startsWith(astro) && (url.pathname.startsWith('/api/') || url.hostname === 'qa-api.august.invalid')) {
        results.unexpectedRequests.push(req.url())
        return route.abort()
      }
      if (url.hostname === 'qa-api.august.invalid' && req.method() === 'GET') {
        if (url.pathname.endsWith('/hours')) return route.fulfill({ json: { value: home.hours } })
        if (url.pathname.endsWith('/content/menu')) return route.fulfill({ json: { value: menu.sections } })
      }
      if (req.method() !== 'GET' || !['127.0.0.1', 'fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname)) {
        results.unexpectedRequests.push(req.method() + ' ' + req.url())
        return route.abort()
      }
      return route.continue()
    })
    return ctx
  }
  async function ready(page, url, hydrate = true) {
    page.on('pageerror', err => results.errors.push(err.message))
    page.on('console', msg => { if (msg.type() === 'error') results.errors.push(msg.text()) })
    assert.ok((await page.goto(url, { waitUntil: 'networkidle' })).ok())
    if (url.startsWith(astro) && hydrate) await page.waitForFunction(() => [...document.querySelectorAll('astro-island')].every(el => !el.hasAttribute('ssr')))
    await page.evaluate(() => document.fonts.ready)
    assert.equal(await page.locator('.dyn-item').count(), count)
    // Full-page capture does not itself scroll far enough to load lazy footer media.
    await page.locator('footer .findus-img').scrollIntoViewIfNeeded()
    await page.waitForFunction(() => [...document.images].every(image => image.complete && image.naturalWidth > 0))
    await page.evaluate(() => window.scrollTo(0, 0))
  }
  async function content(page) {
    return page.locator('.dyn-section').evaluateAll(sections => sections.map(section => ({
      title: section.querySelector('h2').textContent,
      items: [...section.querySelectorAll('.dyn-item')].map(item => ({
        name: item.querySelector('.dyn-item__title').textContent,
        price: item.querySelector('.dyn-item__price')?.textContent || '',
        ingredients: item.querySelector('.dyn-item__ingredients')?.textContent || '',
        addons: [...item.querySelectorAll('.dyn-item__addon')].map(el => el.textContent),
      })),
    })))
  }
  const expected = menu.sections.map(section => ({ title: section.title, items: section.items.map(item => ({
    name: item.name, price: item.price || '', ingredients: item.ingredients || '', addons: item.addons || [],
  })) }))
  async function layout(page) {
    return page.evaluate(() => [...document.querySelectorAll('header,.menu-section,.menu-content,#menu-title,.dyn-section,.dyn-item,.findus-section,.footer')].map(el => {
      const rect = el.getBoundingClientRect(), style = getComputedStyle(el)
      return { x: rect.x, y: rect.y + scrollY, width: rect.width, height: rect.height, font: style.fontFamily, size: style.fontSize, color: style.color, background: style.backgroundColor, gap: style.gap }
    }))
  }
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const ctx = await context(width, height)
    const ref = await ctx.newPage(), page = await ctx.newPage()
    await ready(ref, vite + '/meny')
    await ready(page, astro + '/meny/')
    assert.deepEqual(await content(page), expected)
    assert.deepEqual(await content(ref), expected)
    const before = await layout(ref), after = await layout(page), differences = []
    assert.equal(before.length, after.length)
    before.forEach((element, index) => {
      for (const key of Object.keys(element)) {
        if (typeof element[key] === 'number' ? Math.abs(element[key] - after[index][key]) > 1 : element[key] !== after[index][key]) differences.push({ index, key, reference: element[key], actual: after[index][key] })
      }
    })
    await ref.screenshot({ path: `${out}/vite-menu-${width}.png`, fullPage: true, animations: 'disabled' })
    await page.screenshot({ path: `${out}/astro-menu-${width}.png`, fullPage: true, animations: 'disabled' })
    results.comparisons.push({ width, height, differences })
    assert.deepEqual(differences, [], `Menu layout differs at ${width}px`)
    assert.equal(await page.locator('h1').count(), 1)
    assert.equal(await page.locator('h1').textContent(), 'Meny')
    assert.equal(await page.locator('html').getAttribute('lang'), 'sv')
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), 'https://augustbistro.se/meny')
    assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'noindex, nofollow')
    assert.equal(await page.title(), 'Meny – Personlig bistro nära Göteborg | August Bistro')
    assert.equal(await page.locator('meta[property="og:title"]').getAttribute('content'), await page.title())
    await page.locator('main').getByRole('button', { name: 'Boka bord', exact: true }).click()
    await page.getByRole('dialog').waitFor()
    await page.getByRole('button', { name: 'Avbryt', exact: true }).click()
    assert.equal(await page.getByRole('dialog').count(), 0)
    assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Boka bord')
    await page.locator('main').getByRole('button', { name: 'Boka bord', exact: true }).click()
    await page.locator('#booking-name').fill('POC-test')
    await page.locator('#booking-email').fill('poc@example.invalid')
    await page.locator('#booking-date').fill(new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10))
    await page.locator('#booking-time').fill('18:00')
    await page.locator('#booking-guests').fill('2')
    await page.getByRole('dialog').getByRole('button', { name: 'Boka', exact: true }).click()
    await page.getByRole('alert').filter({ hasText: 'ingen bokningsförfrågan har skickats' }).waitFor()
    await page.keyboard.press('Escape')
    assert.equal(await page.getByRole('dialog').count(), 0)
    // Exercise normal navigation from the static homepage to the menu anchor.
    await page.goto(astro + '/', { waitUntil: 'networkidle' })
    await page.getByRole('link', { name: 'Bistromeny', exact: true }).last().click()
    await page.waitForFunction(() => location.pathname.replace(/\/$/, '') === '/meny' && location.hash === '#matmeny')
    await page.waitForFunction(() => Math.abs(document.querySelector('#matmeny').getBoundingClientRect().top - document.querySelector('header').getBoundingClientRect().height) <= 2)
    if (width < 1151) await page.locator('#hamburger').click()
    await page.locator('#primary-nav').getByRole('button', { name: 'Boka bord', exact: true }).click()
    await page.getByRole('dialog').waitFor()
    await page.getByRole('button', { name: 'Stäng', exact: true }).click()
    results.checks.push(`content, metadata, menu CTA, focus return, preview submit, anchor, header/mobile navigation: ${width}px`)
    await ctx.close()
  }
  const ctx = await context(390, 844, { javaScriptEnabled: false })
  const page = await ctx.newPage()
  await ready(page, astro + '/meny/', false)
  assert.deepEqual(await content(page), expected)
  assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'noindex, nofollow')
  await page.screenshot({ path: `${out}/astro-menu-no-js.png`, fullPage: true })
  results.checks.push('No JavaScript: all 16 dishes, prices, ingredients, addons and metadata present')
  await ctx.close()
  assert.deepEqual(results.unexpectedRequests, [])
  assert.deepEqual(results.errors, [])
  results.passed = true
} finally {
  await writeFile(`${out}/results.json`, JSON.stringify(results, null, 2) + '\n')
  await browser.close()
}
console.log(JSON.stringify(results, null, 2))
