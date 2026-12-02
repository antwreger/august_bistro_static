import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const publicUrl = process.env.ASTRO_URL || 'http://127.0.0.1:4323'
const cmsUrl = process.env.CMS_URL || 'http://127.0.0.1:4321'
const out = resolve(process.env.QA_OUT || 'qa/spacing-dashboard')
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) })
const results = { checks: [], public: [], cms: [], errors: [], writes: [] }
const context = await browser.newContext({ reducedMotion: 'reduce' })
await context.route('**/*', route => {
  const request = route.request(), url = new URL(request.url())
  if (request.method() !== 'GET' && !(request.method() === 'POST' && url.pathname === '/_cms/session')) {
    results.writes.push(`${request.method()} ${url.pathname}`)
    return route.abort()
  }
  return route.continue()
})
const page = await context.newPage()
page.on('pageerror', e => results.errors.push(e.message))
async function goto(base, path) {
  const response = await page.goto(base + path, { waitUntil: 'networkidle' })
  if (!response) await page.reload({ waitUntil: 'networkidle' })
  else assert.ok(response.ok())
  await page.waitForFunction(() => [...document.querySelectorAll('astro-island')].every(e => !e.hasAttribute('ssr')))
  await page.evaluate(() => document.fonts.ready)
}
const noOverflow = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
const box = selector => page.locator(selector).first().boundingBox()
const closeEnough = (a, b) => assert.ok(Math.abs(a - b) <= 1, `${a} vs ${b}`)
async function centeredDialog() {
  const dialog = page.getByRole('dialog')
  await dialog.waitFor({ state: 'visible' })
  const rect = await dialog.boundingBox(), viewport = page.viewportSize()
  closeEnough(rect.x, (viewport.width - rect.width) / 2)
  closeEnough(rect.y, (viewport.height - rect.height) / 2)
  assert.ok(rect.x >= 15 && rect.y >= 15)
  closeEnough((await dialog.locator('.modal-content').boundingBox()).width, rect.width)
  return dialog
}

try {
  for (const width of [375, 768, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    for (const [path, selector] of [['/', '.btn_row'], ['/meny', '.menu-content > .btn'], ['/dryck', '.dryck-item'], ['/aktuellt', '.news-grid-footer'], ['/dryckesprovningar', '.news-grid-footer']]) {
      await goto(publicUrl, path)
      const gap = await page.evaluate(selector => {
        const bottom = Math.max(...[...document.querySelectorAll(selector)].map(e => e.getBoundingClientRect().bottom))
        return document.querySelector('.findus-content h2').getBoundingClientRect().top - bottom
      }, selector)
      assert.ok(gap >= 110 && gap <= 170, `${path} ${width}px transition ${gap}`)
      await noOverflow()
      results.public.push({ path, width, transitionGap: gap })
    }
    await goto(publicUrl, '/dryck')
    assert.ok((await box('h1')).y - (await box('header')).height >= 24)
    const buttons = await page.locator('.category-toggles .cat-btn').all()
    closeEnough((await buttons[0].boundingBox()).width, (await buttons[1].boundingBox()).width)
    const search = page.getByRole('textbox', { name: 'Sök dryck' })
    await search.focus()
    assert.equal(await search.evaluate(e => getComputedStyle(e).outlineStyle), 'none')
    await page.screenshot({ path: `${out}/catalogue-${width}.png` })
    await goto(publicUrl, '/dryck#catalogue')
    if (width > 800) await page.waitForFunction(() => scrollY === 0)
    else closeEnough((await box('.dryck-top-bar')).y, (await box('header')).height)
    for (const path of ['/news/demo-lorem-1', '/tasting/1793368104770']) {
      await goto(publicUrl, path)
      const measurements = await page.evaluate(() => {
        const root = document.querySelector('.blob-rich-text-content'), p = root.querySelector('p:not(.article-paragraph-break)')
        const first = p.getBoundingClientRect(), next = p.nextElementSibling?.getBoundingClientRect()
        return { titleX: document.querySelector('h1').getBoundingClientRect().x, textX: first.x, gap: next.top - first.bottom }
      })
      closeEnough(measurements.titleX, measurements.textX)
      closeEnough(measurements.gap, 16)
      for (const spacer of await page.locator('.article-paragraph-break').all()) {
        const gap = await spacer.evaluate(e => e.nextElementSibling.getBoundingClientRect().top - e.previousElementSibling.getBoundingClientRect().bottom)
        closeEnough(gap, 16)
      }
      await noOverflow()
      if (width === 375) await page.screenshot({ path: `${out}/${path.startsWith('/news') ? 'article' : 'tasting'}-${width}.png`, fullPage: true })
    }
  }
  for (const width of [601, 640, 720, 768]) {
    await page.setViewportSize({ width, height: 900 }); await goto(publicUrl, '/meny')
    const edge = await page.locator('.dyn-item__price').first().evaluate(e => innerWidth - e.getBoundingClientRect().right)
    assert.ok(edge >= 16, `price edge ${edge}`)
  }
  results.checks.push('SP01–SP05: section rhythm, mobile title clearance and anchors, tablet price gutters, paragraph/blank-line rhythm and text alignment; equal buttons and quiet search focus preserved')

  await goto(cmsUrl, '/ab-admin-portal/bottles')
  await page.getByRole('button', { name: 'Öppna lokal redigering', exact: true }).click()
  await page.locator('.admin-layout').waitFor()
  for (const width of [375, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    for (const section of ['bottles', 'menu', 'hours', 'contact', 'news', 'tastings']) {
      await goto(cmsUrl, `/ab-admin-portal/${section}`)
      const headers = page.locator('.admin-page-header')
      closeEnough((await headers.nth(0).boundingBox()).x, (await headers.nth(1).boundingBox()).x)
      if (width <= 900) {
        assert.ok((await box('.admin-sidebar')).height <= 80)
        assert.equal(await page.locator('.cms-nav-toggle').getAttribute('aria-expanded'), 'false')
        assert.equal(await page.locator('#cms-sidebar-panel').isVisible(), false)
      }
      await noOverflow()
      results.cms.push({ width, section, contentX: (await headers.nth(1).boundingBox()).x })
    }
  }
  results.checks.push('DS-02/DS-04: all six sections align to the shell; compact mobile header and no horizontal overflow across 375–1920px')

  await page.setViewportSize({ width: 375, height: 900 }); await goto(cmsUrl, '/ab-admin-portal/bottles')
  const toggle = page.locator('.cms-nav-toggle')
  await toggle.click()
  assert.equal(await page.locator('#cms-sidebar-panel').getByRole('link').count(), 6)
  await toggle.focus(); await page.keyboard.press('Tab')
  assert.ok(await page.evaluate(() => !!document.activeElement.closest('#cms-sidebar-panel')))
  await page.keyboard.press('Escape')
  assert.ok(await toggle.evaluate(e => document.activeElement === e))
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false')
  await toggle.click()
  await page.getByRole('navigation', { name: 'Administration' }).getByRole('link', { name: 'Aktuellt', exact: true }).click()
  await page.waitForURL('**/ab-admin-portal/news')
  await page.waitForFunction(() => document.querySelector('.cms-nav-toggle')?.getAttribute('aria-expanded') === 'false')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.locator('#cms-sidebar-panel a').first().focus()
  await page.setViewportSize({ width: 375, height: 900 })
  await page.waitForFunction(() => document.activeElement.classList.contains('cms-nav-toggle'))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.waitForFunction(() => !!document.activeElement.closest('#cms-sidebar-panel'))
  results.checks.push('DS-04: menu links, Tab, Escape/focus return, navigation reset and focus across both breakpoints')

  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 }); await goto(cmsUrl, '/ab-admin-portal/bottles')
    const edit = page.getByRole('button', { name: 'Redigera', exact: true }).first()
    await edit.click()
    const dialog = await centeredDialog()
    const heading = await dialog.locator('h2').boundingBox(), close = await dialog.getByRole('button', { name: 'Stäng', exact: true }).boundingBox()
    assert.ok(close.x > heading.x + heading.width && close.y < heading.y + heading.height)
    await dialog.getByRole('button', { name: 'Spara Flaska', exact: true }).focus()
    assert.ok(await dialog.evaluate(e => e.scrollTop > 0))
    await page.keyboard.press('Tab')
    // Chrome can insert a browser-chrome Tab stop after the final native
    // dialog control. The next stop must return to the dialog, not the page.
    if (await page.evaluate(() => document.activeElement === document.body)) await page.keyboard.press('Tab')
    assert.ok(await dialog.evaluate(e => e.contains(document.activeElement)))
    await page.keyboard.press('Escape')
    assert.ok(await edit.evaluate(e => document.activeElement === e))
    await page.getByRole('button', { name: 'Historik', exact: true }).first().click()
    await centeredDialog()
    await page.getByRole('button', { name: 'Stäng historik', exact: true }).click()
    await goto(cmsUrl, '/ab-admin-portal/news')
    await page.getByRole('button', { name: 'Redigera', exact: true }).first().click()
    const header = page.locator('.editor-header').first(), h = await header.locator('h2').boundingBox(), c = await header.getByRole('button', { name: 'Stäng', exact: true }).boundingBox()
    assert.ok(c.x > h.x + h.width && c.y < h.y + h.height)
  }
  results.checks.push('DS-01/DS-03: centered full-width inner panels, close controls at top right, scroll to Save, native Tab traversal, Escape/return and centered history; news editor close position')
  await page.setViewportSize({ width: 375, height: 900 }); await goto(cmsUrl, '/ab-admin-portal/tastings')
  const row = page.locator('.card-actions-bottom').first()
  const meta = await row.locator('.tasting-card-meta').boundingBox(), actions = await row.locator(':scope > .layout-flex').last().boundingBox()
  assert.ok(actions.y >= meta.y + meta.height)
  assert.equal(await row.locator('.tasting-card-meta > span').first().evaluate(e => getComputedStyle(e).whiteSpace), 'nowrap')
  results.checks.push('DS-05: whole price/capacity units and a separate action row on mobile')
  assert.deepEqual(results.writes, [])
  assert.deepEqual(results.errors, [])
  results.passed = true
} finally {
  await writeFile(`${out}/assertions.json`, JSON.stringify(results, null, 2) + '\n')
  await browser.close()
}
console.log(JSON.stringify({ passed: results.passed, checks: results.checks, errors: results.errors, writes: results.writes }, null, 2))
