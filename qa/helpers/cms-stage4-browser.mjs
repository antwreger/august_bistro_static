import assert from 'node:assert/strict'
import { article, data } from './cms-stage1.mjs'

const section = (page, key) => page.locator(`[data-cms-section="${key}"]:visible`)
const online = page => page.evaluate(() => window.dispatchEvent(new Event('online')))
const isSummary = response => new URL(response.url()).searchParams.get('detail') === 'summary'
const paint = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))

function probe(promise) {
  const deadline = AbortSignal.timeout(10000)
  return Promise.race([promise, new Promise((_, reject) => {
    deadline.addEventListener('abort', () => reject(deadline.reason), { once: true })
  })])
}

async function navigate(page, label) {
  const link = page.getByRole('link', { name: label, exact: true })
  await link.click()
  await link.and(page.locator('[aria-current="page"]')).waitFor()
}

export async function assertStage4Browser(page, fixture) {
  const report = []
  const pageIdentity = await page.evaluate(() => (window.cmsNavigationWitness = crypto.randomUUID()))
  const adminRequests = []
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/_cms/')) adminRequests.push(path)
  })
  const heldNews = Promise.withResolvers(), resumeNews = Promise.withResolvers()
  await page.route('**/_cms/content/news', async route => {
    const response = await route.fetch()
    heldNews.resolve()
    await resumeNews.promise
    await route.fulfill({ response })
  }, { times: 1 })
  try {
    await navigate(page, 'Aktuellt')
    await probe(heldNews.promise)
    await navigate(page, 'Kontaktuppgifter')
    const city = section(page, 'contact').getByLabel('Ort', { exact: true })
    await city.fill('Mitt lokala utkast')
    await navigate(page, 'Öppettider')
    await section(page, 'hours').getByRole('button', { name: 'Spara', exact: true }).waitFor()
    const oldNews = page.waitForResponse(response => new URL(response.url()).pathname === '/_cms/content/news')
    resumeNews.resolve()
    await (await oldNews).finished()
    await paint(page)
    assert.equal(await section(page, 'hours').count(), 1)
    assert.equal(await section(page, 'news').count(), 0)
    await page.goBack()
    assert.equal(await city.inputValue(), 'Mitt lokala utkast')
    await page.goForward()
    assert.equal(await section(page, 'hours').count(), 1)
    await navigate(page, 'Kontaktuppgifter')
    assert.equal(await city.inputValue(), 'Mitt lokala utkast')
    assert.equal(await page.evaluate(() => window.cmsNavigationWitness), pageIdentity)
    assert.equal(adminRequests.filter(path => path === '/_cms/session').length, 0)
    assert.equal(adminRequests.filter(path => path === '/_cms/content/contact').length, 1)
    report.push('fast-sections-delayed-read-history-and-retained-draft')

    const peer = await fixture.session(), original = await data(await peer('/content/contact'))
    await data(await peer('/content/contact', 'PUT', {
      value: { ...original.value, city: 'Sparad från annan session' }, revision: original.revision,
    }))
    const observed = page.waitForResponse(isSummary)
    await online(page)
    await (await observed).finished()
    await paint(page)
    assert.equal(await city.inputValue(), 'Mitt lokala utkast')
    assert.ok(await section(page, 'contact').getByRole('button', { name: 'Spara', exact: true }).isDisabled())
    assert.equal(fixture.value('content/contact.json').city, 'Sparad från annan session')
    await city.fill(original.value.city)
    await page.waitForFunction(() => document.getElementById('contact-city')?.value === 'Sparad från annan session')
    assert.equal(await city.inputValue(), 'Sparad från annan session')
    assert.equal(adminRequests.filter(path => path === '/_cms/content/hours').length, 1)
    report.push('peer-revision-refreshes-only-clean-affected-section')

    const news = await data(await peer('/content/news'))
    await data(await peer('/content/news', 'PUT', {
      value: { items: [...news.value.items, article('stage4-count', { content: '<p>QA</p>' })] }, revision: news.revision,
    }))
    const countHeld = Promise.withResolvers(), releaseCount = Promise.withResolvers()
    await page.route('**/_cms/publication/changes?**', async route => {
      const current = await route.fetch()
      countHeld.resolve()
      await releaseCount.promise
      if (current.ok()) {
        const obsolete = { ...await current.json(), pendingCount: 999 }
        await route.fulfill({ response: current, json: obsolete }).catch(() => {})
      } else await route.fulfill({ response: current }).catch(() => {})
    }, { times: 1 })
    try {
      await online(page)
      await probe(countHeld.promise)
      await navigate(page, 'Öppettider')
      assert.ok(await section(page, 'hours').getByRole('button', { name: 'Spara', exact: true }).isEnabled())
      const newContact = await data(await peer('/content/contact'))
      await data(await peer('/content/contact', 'PUT', {
        value: { ...newContact.value, city: 'Nyare publiceringsunderlag' }, revision: newContact.revision,
      }))
      const latest = page.waitForResponse(response => new URL(response.url()).pathname === '/_cms/publication/changes')
      await online(page)
      const details = await (await latest).json()
      assert.ok(Number.isInteger(details.pendingCount))
      releaseCount.resolve()
      await paint(page)
      assert.equal(await page.getByText('999 opublicerade ändringar', { exact: true }).count(), 0)
      report.push('slow-pending-count-does-not-lock-or-replace-newer-status')
    } finally { releaseCount.resolve() }
    const heldMenu = Promise.withResolvers(), releaseMenu = Promise.withResolvers()
    await page.route('**/_cms/content/menu', async route => {
      const current = await route.fetch()
      heldMenu.resolve()
      await releaseMenu.promise
      await route.fulfill({ response: current }).catch(() => {})
    }, { times: 1 })
    try {
      await navigate(page, 'Matmeny')
      await probe(heldMenu.promise)
      await page.getByRole('button', { name: 'Stäng redigering', exact: true }).click()
      await page.getByRole('button', { name: 'Öppna redigering', exact: true }).waitFor()
      releaseMenu.resolve()
      await paint(page)
      assert.equal(await page.locator('.cms-workspace-scroll').count(), 0)
      const current = await data(await peer('/content/menu'))
      current.value.sections[0].title = 'Meny från ny session'
      await data(await peer('/content/menu', 'PUT', current))
      await page.getByRole('button', { name: 'Öppna redigering', exact: true }).click()
      await section(page, 'menu').getByText('Meny från ny session', { exact: true }).waitFor()
      report.push('session-change-discards-private-views-and-delayed-reads')
    } finally { releaseMenu.resolve() }
    return report
  } finally { resumeNews.resolve() }
}
