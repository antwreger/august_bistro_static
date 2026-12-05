import assert from 'node:assert/strict'

export async function assertOrderedHistory(page, [first, second]) {
  const request = '/_cms/items/' + first.id + '/history'
  const pattern = '**' + request
  const requested = Promise.withResolvers(), release = Promise.withResolvers()
  await page.route(pattern, async route => {
    requested.resolve()
    await release.promise
    await route.continue()
  }, { times: 1 })
  const choose = async row => {
    await page.getByRole('button', { name: 'Fler åtgärder för ' + row.name, exact: true }).click()
    await page.getByRole('button', { name: 'Historik', exact: true }).click()
  }
  try {
    await choose(first)
    await requested.promise
    await choose(second)
    await page.getByRole('heading', { name: 'Historik – ' + second.name, exact: true }).waitFor()
    const oldResponse = page.waitForResponse(response => new URL(response.url()).pathname === request)
    release.resolve()
    await (await oldResponse).finished()
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    const history = page.getByRole('dialog', { name: /^Historik/ })
    assert.equal(await history.count(), 1)
    assert.equal(await history.getByRole('heading', { level: 2 }).textContent(), 'Historik – ' + second.name)
    await history.getByRole('button', { name: 'Stäng historik' }).click()
  } finally { release.resolve() }
}

export async function assertIndependentCrud(page, fixture, [a, b, unrelated]) {
  const path = '/_cms/items/' + a.id
  const unrelatedVersion = fixture.files().get('bottles/' + unrelated.id + '.json')
  const entered = Promise.withResolvers(), release = Promise.withResolvers()
  const routeA = '**' + path
  await page.route(routeA, async route => {
    if (route.request().method() !== 'DELETE') return route.continue()
    entered.resolve()
    await release.promise
    await route.continue()
  })
  const edit = name => page.getByRole('button', { name: 'Redigera ' + name, exact: true })
  try {
    await page.getByRole('button', { name: 'Fler åtgärder för ' + a.name, exact: true }).click()
    await page.getByRole('button', { name: 'Ta bort flaska', exact: true }).click()
    await page.getByRole('dialog', { name: 'Bekräfta borttagning' }).getByRole('button', { name: 'Ta bort', exact: true }).click()
    await entered.promise
    assert.ok(await edit(a.name).isDisabled())
    assert.ok(await edit(b.name).isEnabled())
    await edit(b.name).click()
    await page.getByLabel('Pris (kr/cl) *', { exact: true }).fill('99')
    await page.getByRole('button', { name: 'Spara', exact: true }).click()
    await page.locator('.cms-bottle-notice').getByText(/sparades\.$/).waitFor()
    assert.equal(fixture.value('bottles/' + b.id + '.json').price_text, '99')
    assert.ok(fixture.files().has('bottles/' + a.id + '.json'))
    const response = page.waitForResponse(response => new URL(response.url()).pathname === path && response.request().method() === 'DELETE')
    release.resolve()
    assert.ok((await response).ok())
    await edit(a.name).waitFor({ state: 'detached' })
    assert.equal(fixture.files().get('bottles/' + unrelated.id + '.json'), unrelatedVersion)
    assert.equal(fixture.value('deleted.json').items.filter(item => item.id === a.id).length, 1)
    assert.equal(fixture.value('catalogue.json').items.filter(item => item.id === a.id).length, 0)
  } finally {
    release.resolve()
    await page.unroute(routeA)
  }
}

export async function assertUnconfirmedDeletion(page, fixture, row) {
  const request = '/_cms/items/' + row.id, path = 'bottles/' + row.id + '.json'
  const entered = Promise.withResolvers(), release = Promise.withResolvers(), accepted = Promise.withResolvers()
  fixture.controls.before = async ({ route }) => {
    if (route !== '/graphql') return
    fixture.controls.before = null
    entered.resolve()
    await release.promise
  }
  await page.route('**' + request, async route => {
    const original = route.request()
    const saved = fixture.dispatch(request, { method: original.method(), headers: await original.allHeaders() })
    void saved.then(accepted.resolve, accepted.reject)
    await entered.promise
    await route.abort('connectionreset')
  }, { times: 1 })
  const edit = page.getByRole('button', { name: 'Redigera ' + row.name, exact: true })
  try {
    await page.getByRole('button', { name: 'Fler åtgärder för ' + row.name, exact: true }).click()
    await page.getByRole('button', { name: 'Ta bort flaska', exact: true }).click()
    await page.getByRole('dialog', { name: 'Bekräfta borttagning' }).getByRole('button', { name: 'Ta bort', exact: true }).click()
    const recovery = page.getByRole('region', { name: 'Sparåtgärder' })
    const check = recovery.getByRole('button', { name: 'Kontrollera åtgärden' })
    await check.click()
    await recovery.getByText(/Besked saknas fortfarande/).waitFor()
    assert.ok(await edit.isDisabled())
    assert.equal(fixture.files().get(path), row.revision)
    assert.equal(fixture.value('deleted.json').items.some(item => item.id === row.id), false)
    release.resolve()
    assert.ok((await accepted.promise).ok)
    await check.click()
    await page.getByText('Ändringen är sparad.', { exact: true }).waitFor()
    await edit.waitFor({ state: 'detached' })
    assert.equal(fixture.files().has(path), false)
    assert.deepEqual(fixture.value('deleted.json').items.filter(item => item.id === row.id).map(item => item.revision), [row.revision])
  } finally {
    release.resolve()
    fixture.controls.before = null
  }
}
