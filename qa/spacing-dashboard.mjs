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
    for (const [path, selector] of [['/', '.btn_row, .home-news > *'], ['/meny', '.menu-content > .btn'], ['/dryck', '.dryck-item, .dryck-end > *'], ['/aktuellt', '.news-grid-footer'], ['/dryckesprovningar', '.tastings-page .about-content > *']]) {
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
      const publication = page.locator('.cms-publication-bar')
      const heading = page.getByRole('heading', { level: 1 })
      closeEnough((await publication.boundingBox()).x, (await heading.boundingBox()).x)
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
    const edit = page.getByRole('button', { name: /^Redigera / }).first()
    await edit.click()
    const editor = page.locator('.cms-bottle-editor')
    await editor.waitFor()
    assert.ok(await editor.getByRole('heading', { level: 1 }).evaluate(el => el === document.activeElement))
    const save = editor.getByRole('button', { name: 'Spara', exact: true })
    await save.focus()
    assert.ok(await save.evaluate(el => el === document.activeElement && el.getBoundingClientRect().bottom <= innerHeight))
    await editor.getByRole('button', { name: 'Avbryt', exact: true }).click()
    assert.ok(await edit.evaluate(el => document.activeElement === el))
    await page.getByRole('button', { name: /^Fler åtgärder för / }).first().click()
    await page.getByRole('button', { name: 'Historik', exact: true }).click()
    await centeredDialog()
    await page.getByRole('button', { name: 'Stäng historik', exact: true }).click()
    await goto(cmsUrl, '/ab-admin-portal/news')
    await page.getByRole('button', { name: /^Redigera / }).first().click()
    const heading = page.getByRole('heading', { name: 'Redigera nyhet', level: 1 })
    await heading.waitFor()
    assert.ok(await heading.evaluate(el => el === document.activeElement))
    await page.getByRole('button', { name: 'Aktuellt', exact: true }).click()
    await page.getByRole('heading', { name: 'Aktuellt', level: 1 }).waitFor()

  }
  results.checks.push('DS-01/DS-03: full-page bottle editor, visible Save and returned focus; centered history; news editor heading focus and back navigation')
  await page.setViewportSize({ width: 375, height: 900 }); await goto(cmsUrl, '/ab-admin-portal/tastings')
  const row = page.locator('.cms-editorial-item').first()
  const meta = await row.locator('.cms-editorial-meta').boundingBox(), actions = await row.locator('.cms-editorial-actions').boundingBox()
  assert.ok(actions.y >= meta.y + meta.height)
  results.checks.push('DS-05: provningsmetadata ligger före åtgärderna på mobil')
  assert.deepEqual(results.writes, [])
  assert.deepEqual(results.errors, [])
  results.passed = true
} finally {
  await writeFile(`${out}/assertions.json`, JSON.stringify(results, null, 2) + '\n')
  await browser.close()
}
console.log(JSON.stringify({ passed: results.passed, checks: results.checks, errors: results.errors, writes: results.writes }, null, 2))
