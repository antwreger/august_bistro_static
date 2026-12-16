import assert from 'node:assert/strict'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

// Uses a separately available Playwright installation; no app dependency needed.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const out = resolve(process.env.QA_OUT || 'qa/astro-poc')
await mkdir(out, { recursive: true })
const snapshot = JSON.parse(await readFile('astro/data/home.json', 'utf8'))
const html = await readFile('dist-astro/index.html', 'utf8')
assert.ok(html.includes('Välkommen till August Bistro'))
for (const line of snapshot.hours.lines) assert.ok(html.includes(line), line)
assert.ok(html.includes('noindex, nofollow'))
assert.ok(!html.includes('file:///'))
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  headless: true,
})
const results = { staticHtml: true, comparisons: [], requests: [], errors: [], checks: [] }
try {
  const astro = process.env.ASTRO_URL || 'http://127.0.0.1:4321'
  const vite = process.env.VITE_URL || 'http://127.0.0.1:5173'
  async function context(width, height, options = {}) {
    const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', ...options })
    await ctx.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url())
      if (req.frame().url().startsWith(astro) && (url.pathname.startsWith('/api/') || url.hostname === 'qa-api.august.invalid')) {
        results.requests.push({ method: req.method(), url: req.url() })
        return route.abort()
      }
      if (url.hostname === 'qa-api.august.invalid' && req.method() === 'GET') {
        return route.fulfill({ json: { value: snapshot.hours } })
      }
      if (req.method() !== 'GET' || (!['127.0.0.1', 'fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname))) {
        results.requests.push({ method: req.method(), url: req.url() })
        return route.abort()
      }
      await route.continue()
    })
    return ctx
  }
  async function ready(page, url, hydrate = true) {
    page.on('pageerror', err => results.errors.push(err.message))
    page.on('console', msg => {
      if (msg.type() === 'error') results.errors.push(msg.text())
    })
    await page.goto(url, { waitUntil: 'networkidle' })
    if (url.startsWith(astro) && hydrate) await page.waitForFunction(() => [...document.querySelectorAll('astro-island')].every(el => !el.hasAttribute('ssr')))
    await page.evaluate(() => document.fonts.ready)
    await page.locator('.hero-bg img.is-visible').waitFor()
    await page.waitForFunction(() => [...document.images].filter(el => el.loading !== 'lazy').every(el => el.complete && el.naturalWidth > 0))
  }
  async function geometry(page) {
    return page.evaluate(() => {
      const selectors = ['header', '.hero-section', '.hero-content', '.hero-logo', '.description', '.hero-cta-group', '.about-section', '.about-content', '.findus-section', '.contact-info', '.footer']
      return Object.fromEntries(selectors.map(selector => {
        const el = document.querySelector(selector), r = el.getBoundingClientRect(), s = getComputedStyle(el)
        return [selector, { x: r.x, y: r.y + scrollY, width: r.width, height: r.height, font: s.fontFamily, size: s.fontSize, color: s.color, background: s.backgroundColor, gap: s.gap }]
      }))
    })
  }
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const ctx = await context(width, height)
    const old = await ctx.newPage(), page = await ctx.newPage()
    await ready(old, vite)
    await ready(page, astro)
    const a = await geometry(old), b = await geometry(page)
    const differences = []
    for (const [selector, values] of Object.entries(a)) {
      for (const [key, value] of Object.entries(values)) {
        const actual = b[selector][key]
        if (typeof value === 'number' ? Math.abs(value - actual) > 1 : value !== actual) differences.push({ selector, key, expected: value, actual })
      }
    }
    await old.screenshot({ path: `${out}/vite-${width}.png`, fullPage: true, animations: 'disabled' })
    await page.screenshot({ path: `${out}/astro-${width}.png`, fullPage: true, animations: 'disabled' })
    results.comparisons.push({ width, height, differences, fonts: await page.evaluate(() => [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family)) })
    assert.deepEqual(differences, [], `Layout differs at ${width}px`)
    assert.equal(await page.locator('h1').count(), 1)
    assert.equal(await page.locator('html').getAttribute('lang'), 'sv')
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), 'https://augustbistro.se/')
    assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'noindex, nofollow')
    assert.equal(await page.locator('meta[property="og:title"]').getAttribute('content'), await page.title())
    const schema = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent())
    assert.equal(schema['@type'], 'Restaurant')
    assert.equal(schema.telephone, '+46706730442')
    const nav = page.locator('#primary-nav')
    if (width < 1151) {
      await page.locator('#hamburger').click()
      assert.equal(await page.locator('#hamburger').getAttribute('aria-expanded'), 'true')
      await page.keyboard.press('Escape')
      assert.equal(await page.locator('#hamburger').getAttribute('aria-expanded'), 'false')
      await page.locator('#hamburger').click()
    }
    assert.equal(await nav.getByRole('link', { name: 'Bistromeny', exact: true }).getAttribute('href'), '/meny#matmeny')
    await nav.getByRole('button', { name: 'Boka bord', exact: true }).click()
    const booking = page.getByRole('dialog', { name: 'Boka bord' })
    await booking.waitFor()
    if (width < 680) {
      const fieldBounds = await booking.locator('input, textarea').evaluateAll(fields =>
        fields.map(field => [field.offsetLeft, field.offsetWidth])
      )
      assert.equal(fieldBounds.length, 6)
      for (const bounds of fieldBounds) assert.deepEqual(bounds, fieldBounds[0])
      // Desktop emulation does not apply the iOS theme's sizing overrides.
      for (const type of ['date', 'time']) {
        assert.equal(await booking.locator(`input[type="${type}"]`).evaluate(field => getComputedStyle(field).appearance), 'none')
      }
    }
    await page.locator('#booking-name').fill('POC-test')
    await page.locator('#booking-email').fill('poc@example.invalid')
    const date = new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10)
    await page.locator('#booking-date').fill(date)
    await page.locator('#booking-time').fill('18:00')
    await page.locator('#booking-guests').fill('2')
    await page.getByRole('dialog').getByRole('button', { name: 'Boka', exact: true }).click()
    await page.getByRole('alert').filter({ hasText: 'ingen bokningsförfrågan har skickats' }).waitFor()
    await page.keyboard.press('Escape')
    assert.equal(await page.getByRole('dialog').count(), 0)
    if (width < 1151) await page.locator('#hamburger').click()
    await nav.getByRole('button', { name: 'Boka bord', exact: true }).click()
    await page.getByRole('button', { name: 'Stäng', exact: true }).click()
    assert.equal(await page.getByRole('dialog').count(), 0)
    if (width < 1151) await page.locator('#hamburger').click()
    await nav.getByRole('link', { name: 'Om oss', exact: true }).click()
    await page.waitForFunction(() => location.hash === '#about' && scrollY > 0)
    await page.waitForFunction(() => Math.abs(document.querySelector('#about').getBoundingClientRect().top - 80) <= 2)
    results.checks.push(`desktop/mobile navigation, anchor, modal open/close/Escape, preview submit: ${width}px`)
    await ctx.close()
  }
  const nojs = await context(390, 844, { javaScriptEnabled: false })
  const staticPage = await nojs.newPage()
  await ready(staticPage, astro, false)
  assert.ok((await staticPage.locator('main').innerText()).includes('Campbeltown'))
  for (const line of snapshot.hours.lines) assert.ok((await staticPage.locator('footer').innerText()).includes(line))
  assert.ok((await staticPage.locator('.hero-bg img').boundingBox()).height > 0)
  await staticPage.screenshot({ path: `${out}/astro-no-js.png`, fullPage: true })
  results.checks.push('JavaScript disabled: content, hours, hero and metadata present')
  await nojs.close()
  const motion = await context(1440, 900, { reducedMotion: 'no-preference' })
  const carousel = await motion.newPage()
  await ready(carousel, astro)
  const first = await carousel.locator('.carousel-image.is-visible').getAttribute('src')
  await carousel.waitForFunction(src => document.querySelector('.carousel-image.is-visible')?.getAttribute('src') !== src, first, { timeout: 10000 })
  await carousel.waitForFunction(() => { const el = document.querySelector('.carousel-image.is-visible'); const opacity = Number(getComputedStyle(el).opacity); return opacity > 0.05 && opacity < 0.95 }, null, { timeout: 1000 })
  const fade = await carousel.evaluate(() => {
    const incoming = document.querySelector('.carousel-image.is-visible')
    const outgoing = [...document.querySelectorAll('.carousel-image.is-zooming')].find(el => el !== incoming)
    return { incoming: Number(getComputedStyle(incoming).opacity), outgoing: Number(getComputedStyle(outgoing).opacity), duration: getComputedStyle(incoming).transitionDuration }
  })
  assert.ok(fade.incoming > 0 && fade.incoming < 1, 'Incoming image must fade, not appear fully opaque')
  assert.ok(fade.outgoing > 0 && fade.outgoing < 1, 'Outgoing image must fade out')
  assert.equal(fade.duration, '1.6s')
  results.carouselFade = fade
  results.checks.push('Carousel crossfades over 1.6s; reduced-motion comparison held first image')
  await motion.close()
  assert.deepEqual(results.requests, [], 'Unexpected external requests or writes')
  assert.deepEqual(results.errors, [], 'Browser or hydration errors')
  results.passed = true
} finally {
  await writeFile(`${out}/results.json`, JSON.stringify(results, null, 2))
  await browser.close()
}
console.log(JSON.stringify(results, null, 2))
