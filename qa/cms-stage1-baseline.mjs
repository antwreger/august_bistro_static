import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve, extname, sep } from 'node:path'
import { platform, arch, cpus } from 'node:os'
import { once } from 'node:events'
import { execFileSync } from 'node:child_process'
import { bottleId, data, stage } from './helpers/cms-stage1.mjs'
import { buildSnapshot } from './helpers/cms-stage1-build.mjs'
import { assertIndependentCrud, assertOrderedHistory, assertUnconfirmedDeletion } from './helpers/cms-stage3-browser.mjs'
import { assertStage4Browser } from './helpers/cms-stage4-browser.mjs'
import { assertStage5Browser } from './helpers/cms-stage5-browser.mjs'
import { releaseProtocol } from '../cloudflare/publication-release.mjs'

const stage5 = process.env.QA_STAGE5 === '1'
const stage4 = stage5 || process.env.QA_STAGE4 === '1'
const stage3 = stage4 || process.env.QA_STAGE3 === '1'
const stage2 = stage3 || process.env.QA_STAGE2 === '1'
const samples = Number(process.env.QA_SAMPLES ?? 20)
const latencyMs = Number(process.env.QA_GITHUB_MS ?? 20)
assert.ok(Number.isInteger(samples) && samples > 0 && samples <= 100)
assert.ok(Number.isFinite(latencyMs) && latencyMs >= 0)
process.env.ASTRO_TELEMETRY_DISABLED = '1'
const root = await mkdtemp(join(tmpdir(), 'cms-stage1-'))
const f = await stage({ latencyMs })
let operation = 'setup', browser, server
const metrics = [], sections = {
  bottles: 'Flaskor', menu: 'Matmeny', hours: 'Öppettider',
  contact: 'Kontaktuppgifter', news: 'Aktuellt', tastings: 'Provningar',
}
const mime = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html' }
let site
const serve = async request => {
  const name = decodeURIComponent(new URL(request.url).pathname)
  const file = resolve(site, '.' + name, ...(extname(name) ? [] : ['index.html']))
  if (!file.startsWith(site + sep)) return new Response(null, { status: 404 })
  try {
    return new Response(await readFile(file), { headers: {
      'Content-Type': mime[extname(file)] || 'application/octet-stream',
      'Cache-Control': extname(file) === '.html' ? 'no-cache' : 'public,max-age=3600',
    } })
  } catch { return new Response(null, { status: 404 }) }
}

try {
  const initial = await buildSnapshot(f, f.published.commit, f.config.PUBLISHED_CONTENT_FINGERPRINT, join(root, 'initial'))
  site = initial.output
  f.config.ASSETS = { fetch: serve }
  server = createServer(async (req, res) => {
    try {
      const current = operation, chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const id = crypto.randomUUID()
      const response = await f.dispatch(req.url, {
        method: req.method, headers: req.headers,
        body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks),
      }, id, current)
      res.writeHead(response.status, { ...Object.fromEntries(response.headers), 'X-QA-Request-ID': id })
      res.end(Buffer.from(await response.arrayBuffer()))
    } catch { res.writeHead(500).end() }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  f.config.BETA_ORIGIN = origin
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
    args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
  })
  const unexpected = [], network = [], pageErrors = []
  async function context() {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })
    // Browser routing disables HTTP cache. Use an HTTP-only forward boundary via origin
    // and a DNS fail-closed browser process so cold/warm use the actual browser cache.
    ctx.on('page', page => page.on('pageerror', error => pageErrors.push(error.message)))
    ctx.on('request', req => {
      if (new URL(req.url()).origin !== origin) unexpected.push(new URL(req.url()).hostname)
    })
    ctx.on('requestfinished', async req => {
      const response = await req.response()
      const id = response?.headers()['x-qa-request-id']
      if (id && new URL(req.url()).pathname.startsWith('/_cms/')) network.push({ id, ...req.timing() })
    })
    return ctx
  }
  async function measure(name, mode, action, check) {
    operation = name + ':' + metrics.length
    if (process.env.QA_VERBOSE) console.error(operation)
    const start = performance.now()
    const result = await action(start)
    const totalMs = performance.now() - start
    const spans = f.traces.filter(span => span.operation === operation && span.path.startsWith('/_cms/'))
    check?.(spans)
    metrics.push({ name, mode, operation, totalMs, apiCalls: spans.length,
      githubCalls: spans.reduce((sum, span) => sum + span.github.length, 0), ...result })
  }
  const elapsed = start => performance.now() - start
  const ready = p => p.locator('.cms-workspace-scroll:not([inert])').waitFor()
  const published = p => p.getByText('Webbplatsen är uppdaterad.', { exact: true })
  const pageUrl = (key = 'bottles') => origin + '/ab-admin-portal/' + key + '/'
  async function open(p) {
    await p.goto(pageUrl())
    await p.getByRole('button', { name: 'Öppna redigering' }).click()
    await p.getByRole('heading', { name: 'Flaskor', exact: true }).waitFor()
    await ready(p)
  }

  for (let i = 0; i < samples; i++) {
    const ctx = await context(), p = await ctx.newPage()
    p.setDefaultTimeout(10000)
    try {
      await measure('initial', 'cold', async start => {
        await p.goto(pageUrl(), { waitUntil: 'domcontentloaded' })
        await p.getByText('Kontrollerar redigeringssessionen…').or(p.getByRole('button', { name: 'Öppna redigering' })).first().waitFor()
        const firstMs = elapsed(start)
        await p.getByRole('button', { name: 'Öppna redigering' }).click()
        await p.locator('.cms-workspace-scroll').waitFor()
        const workspaceMs = elapsed(start)
        await ready(p)
        const readyMs = elapsed(start)
        await p.getByRole('button', { name: 'Lägg till flaska' }).waitFor()
        if (stage2) await published(p).waitFor()
        return { firstMs, observedBlockedMs: stage2 ? 0 : readyMs - workspaceMs }
      })
      await measure('initial', 'warm', async start => {
        await p.reload({ waitUntil: 'domcontentloaded' })
        await p.locator('.cms-workspace-scroll').waitFor()
        const firstMs = elapsed(start)
        await ready(p)
        const readyMs = elapsed(start)
        await p.getByRole('button', { name: 'Lägg till flaska' }).waitFor()
        if (stage2) await published(p).waitFor()
        return { firstMs, observedBlockedMs: stage2 ? 0 : readyMs - firstMs }
      })
      for (const key of ['menu', 'hours', 'contact', 'news', 'tastings', 'bottles']) {
        await measure('navigate/' + key, 'warm-session', async start => {
          const path = key === 'bottles' ? '/_cms/items' : '/_cms/content/' + key
          const content = !stage4 || key !== 'bottles'
            ? p.waitForResponse(resp => new URL(resp.url()).pathname === path) : null
          const link = p.getByRole('link', { name: sections[key], exact: true })
          await link.click()
          if (stage4) await link.and(p.locator('[aria-current="page"]')).waitFor()
          else await p.locator('.cms-workspace-scroll').waitFor()
          const firstMs = elapsed(start)
          await ready(p)
          const readyMs = elapsed(start)
          if (content) assert.ok((await content).ok())
          await p.getByRole('heading', { name: sections[key], exact: true }).first().waitFor()
          return { firstMs, observedBlockedMs: stage2 ? 0 : readyMs - firstMs }
        })
      }
      if (stage4) {
        for (const key of ['menu', 'hours', 'contact', 'news', 'tastings', 'bottles']) {
          await measure('navigate/' + key, 'retained', async start => {
            await p.getByRole('link', { name: sections[key], exact: true }).click()
            await p.getByRole('heading', { name: sections[key], exact: true }).first().waitFor()
            return { firstMs: elapsed(start) }
          }, spans => assert.equal(spans.length, 0))
        }
      }
      await measure('filter', 'warm', async start => {
        const rom = p.getByRole('button', { name: 'Rom', exact: true })
        await rom.click()
        await p.getByRole('rowheader', { name: /QA Dryck 6\b/ }).first().waitFor()
        return { firstMs: elapsed(start) }
      })
      await measure('search', 'warm', async start => {
        await p.getByRole('textbox', { name: 'Sök flaskor' }).fill('QA Dryck 120')
        await p.getByRole('rowheader', { name: /QA Dryck 120/ }).waitFor()
        assert.equal(await p.getByRole('rowheader').count(), 1)
        return { firstMs: elapsed(start) }
      })
    } finally { await ctx.close() }
  }

  const ctx = await context(), p = await ctx.newPage()
  p.setDefaultTimeout(10000)
  await open(p)
  if (stage3 || process.env.QA_HISTORY_REGRESSION === '1') {
    operation = 'stress/history-order'
    const rows = f.value('catalogue.json').items
    await assertOrderedHistory(p, [1, 2].map(n => rows.find(row => row.id === bottleId(n))))
  }
  const waitApi = (route, method) => p.waitForResponse(resp =>
    new URL(resp.url()).pathname === '/_cms' + route && resp.request().method() === method)
  const statusRefresh = () => waitApi('/publication', 'GET')
  const clickTen = locator => locator.evaluate(button => {
    for (let i = 0; i < 10; i++) button.click()
  })
  const confirmDeletion = () => p.getByRole('dialog', { name: 'Bekräfta borttagning' }).getByRole('button', { name: 'Ta bort', exact: true })
  for (let i = 0; i < samples; i++) {
    const title = 'Baslinje ' + i
    await p.getByRole('button', { name: 'Lägg till flaska', exact: true }).click()
    await p.getByLabel('Destilleri', { exact: true }).fill('QA')
    await p.getByLabel('Flaska', { exact: true }).fill(title)
    await p.getByLabel('Pris (kr/cl) *', { exact: true }).fill('42')
    await measure('create', 'warm', async start => {
      const refreshed = statusRefresh()
      await clickTen(p.getByRole('button', { name: 'Spara', exact: true }))
      await (stage3 ? p.locator('.cms-bottle-notice').getByText(/^Sparar/) : p.getByRole('button', { name: 'Sparar…', exact: true })).waitFor()
      const firstMs = elapsed(start)
      if (stage3) await p.locator('.cms-bottle-notice').getByText(/sparades\.$/).waitFor()
      else await p.locator('.cms-bottle-editor').waitFor({ state: 'detached' })
      const committedMs = elapsed(start)
      await refreshed
      return { firstMs, committedMs, observedBlockedMs: committedMs - firstMs }
    })
    const created = f.value('catalogue.json').items.find(row => row.name === 'QA ' + title)
    assert.ok(created)
    const itemPath = '/items/' + created.id
    await p.getByRole('button', { name: 'Redigera QA ' + title, exact: true }).click()
    await p.getByLabel('Flaska', { exact: true }).fill(title + ' ändrad')
    await measure('edit', 'warm', async start => {
      const refreshed = statusRefresh()
      await clickTen(p.getByRole('button', { name: 'Spara', exact: true }))
      await (stage3 ? p.locator('.cms-bottle-notice').getByText(/^Sparar/) : p.getByRole('button', { name: 'Sparar…', exact: true })).waitFor()
      const firstMs = elapsed(start)
      if (stage3) await p.locator('.cms-bottle-notice').getByText(/sparades\.$/).waitFor()
      else await p.locator('.cms-bottle-editor').waitFor({ state: 'detached' })
      const committedMs = elapsed(start)
      await refreshed
      return { firstMs, committedMs, observedBlockedMs: committedMs - firstMs }
    })
    assert.equal(f.value('bottles/' + created.id + '.json').name, 'QA ' + title + ' ändrad')
    const name = 'QA ' + title + ' ändrad'
    await p.getByRole('button', { name: 'Fler åtgärder för ' + name, exact: true }).click()
    p.on('dialog', accept)
    if (stage3) await p.getByRole('button', { name: 'Ta bort flaska', exact: true }).click()
    await measure('delete', 'warm', async start => {
      const refreshed = statusRefresh()
      const response = waitApi(itemPath, 'DELETE')
      if (stage3) {
        await clickTen(confirmDeletion())
        await p.locator('.cms-bottle-notice').getByText(/^Tar bort/).waitFor()
      } else {
        await p.getByRole('button', { name: 'Ta bort flaska', exact: true }).click()
        await p.getByRole('button', { name: 'Redigera ' + name, exact: true }).waitFor({ state: 'detached' })
      }
      const firstMs = elapsed(start)
      assert.ok((await response).ok())
      await p.getByText(name + ' har tagits bort i dashboarden.').waitFor()
      const committedMs = elapsed(start)
      await refreshed
      return { firstMs, committedMs, observedBlockedMs: committedMs - firstMs }
    })
    p.off('dialog', accept)
    assert.equal(f.files().has('bottles/' + created.id + '.json'), false)
    assert.equal(f.value('deleted.json').items.filter(row => row.id === created.id).length, 1)
    await p.getByRole('button', { name: 'Fler åtgärder för flaskorna' }).click()
    await p.getByRole('button', { name: 'Borttagna flaskor' }).click()
    await measure('restore', 'warm', async start => {
      const refreshed = statusRefresh()
      const result = waitApi(itemPath + '/restore', 'POST')
      if (stage3) await clickTen(p.getByRole('button', { name: 'Återställ flaska' }))
      else await p.getByRole('button', { name: 'Återställ flaska' }).click()
      await p.getByRole('button', { name: 'Återställer…', exact: true }).waitFor()
      const firstMs = elapsed(start)
      assert.ok((await result).ok())
      await p.getByText('Inga borttagna flaskor.').waitFor()
      const committedMs = elapsed(start)
      await refreshed
      return { firstMs, committedMs, observedBlockedMs: committedMs - firstMs }
    })
    await p.getByRole('button', { name: 'Stäng borttagna flaskor' }).click()
    assert.equal(f.value('bottles/' + created.id + '.json').name, name)
    assert.equal(f.value('deleted.json').items.length, 0)
    assert.equal(f.value('catalogue.json').items.length, 184 + i)
  }

  const api = await f.session()
  for (let i = 0; i < samples; i++) {
    await measure('publication/status', 'pending', async () => {
      const summary = await data(await api(stage4 ? '/publication?detail=summary' : '/publication', 'GET', undefined, undefined, operation))
      if (stage4) assert.equal(Object.hasOwn(summary, 'pendingCount'), false)
    })
  }
  assert.equal(f.value('catalogue.json').items.some(row => row.id === bottleId(1)), true)
  let request
  const started = performance.now()
  await measure('publication/dispatch', 'pending', async start => {
    const result = waitApi('/publish', 'POST')
    await p.getByRole('button', { name: 'Publicera ändringar' }).click()
    if (stage2) {
      await p.locator('#cms-publication-state[data-state="publishing"]').waitFor()
      assert.equal(await p.locator('.cms-workspace-scroll[inert], dialog.cms-publication-splash').count(), 0)
    } else await p.getByRole('dialog', { name: 'Publicerar ändringar', exact: true }).waitFor()
    const firstMs = elapsed(start)
    assert.equal((await result).status(), 202)
    request = f.value('publication/request.json')
    const dispatches = f.calls.filter(call => call.path.endsWith('/dispatches'))
    assert.equal(dispatches.length, 1)
    assert.equal(dispatches[0].body.inputs.request_id, request.id)
    assert.equal(dispatches[0].body.inputs.content_commit, request.contentCommit)
    return { firstMs, publicationId: request.id }
  })
  const workflow = { id: request.id, revision: request.contentCommit }
  const run = { status: 'in_progress', display_title: 'Publish beta ' + request.id }
  f.state.runs = [run]
  operation = 'publication/confirmation'
  const rejectedStart = performance.now()
  await assert.rejects(buildSnapshot(f, request.contentCommit, '0'.repeat(64), join(root, 'bad-build')), /fingerprint/)
  assert.equal(f.config.PUBLISHED_CONTENT_COMMIT, f.published.commit)
  workflow.rejectedPreflightMs = elapsed(rejectedStart)
  const buildStart = performance.now()
  const candidate = await buildSnapshot(f, request.contentCommit, request.fingerprint, join(root, 'candidate'))
  workflow.buildMs = elapsed(buildStart)
  assert.equal(candidate.counts.bottles, f.value('catalogue.json').items.filter(row => row.is_active).length)
  Object.assign(run, { status: 'completed', conclusion: 'success', updated_at: new Date().toISOString() })
  const deployed = performance.now()
  site = candidate.output
  f.config.PUBLISHED_CONTENT_COMMIT = request.contentCommit
  f.config.PUBLISHED_CONTENT_FINGERPRINT = candidate.fingerprint
  workflow.toDeploymentMs = deployed - started
  await published(p).waitFor()
  workflow.deploymentToCmsMs = elapsed(deployed)
  workflow.totalMs = elapsed(started)
  workflow.confirmationRequests = f.traces.filter(span => span.operation === operation && span.path.startsWith('/_cms/')).length
  workflow.confirmationGithubCalls = f.traces.filter(span => span.operation === operation && span.path.startsWith('/_cms/'))
    .reduce((sum, span) => sum + span.github.length, 0)
  const final = await data(await api('/publication'))
  assert.equal(final.pending, false)
  assert.equal(final.running, false)
  assert.equal(final.publishedCommit, request.contentCommit)
  const stress = []
  for (const interruption of ['navigate', 'reload', 'close']) {
    operation = 'stress/' + interruption
    const stressContext = await context()
    let stressPage = await stressContext.newPage()
    stressPage.setDefaultTimeout(10000)
    const name = 'QA Avbrott ' + interruption
    let release, accepted
    const held = new Promise(resolve => { release = resolve })
    const committed = new Promise(resolve => { accepted = resolve })
    try {
      await open(stressPage)
      await stressPage.getByRole('button', { name: 'Lägg till flaska', exact: true }).click()
      await stressPage.getByLabel('Destilleri', { exact: true }).fill('QA')
      await stressPage.getByLabel('Flaska', { exact: true }).fill('Avbrott ' + interruption)
      await stressPage.getByLabel('Pris (kr/cl) *', { exact: true }).fill('42')
      const head = f.state.head
      f.controls.after = async ({ route }) => {
        if (route === '/graphql' && f.state.head !== head) {
          accepted()
          await held
        }
      }
      await clickTen(stressPage.getByRole('button', { name: 'Spara', exact: true }))
      await Promise.race([committed, new Promise((_, reject) => {
        const deadline = AbortSignal.timeout(10000)
        deadline.addEventListener('abort', () => reject(deadline.reason), { once: true })
      })])
      const row = f.value('catalogue.json').items.find(entry => entry.name === name)
      assert.ok(row)
      stressPage.on('dialog', accept)
      if (interruption === 'close') {
        await stressPage.close()
        stressPage = await stressContext.newPage()
      } else if (interruption === 'reload') {
        await stressPage.reload({ waitUntil: 'domcontentloaded' })
      } else {
        await stressPage.getByRole('link', { name: 'Matmeny' }).click()
        await stressPage.getByRole('heading', { name: 'Matmeny' }).waitFor()
      }
      release()
      if (stage4 && interruption === 'navigate') {
        await stressPage.getByRole('link', { name: 'Flaskor', exact: true }).click()
        await stressPage.locator('.cms-bottle-notice').getByText(name + ' sparades.', { exact: true }).waitFor()
      } else await stressPage.goto(pageUrl())
      await stressPage.getByRole('button', { name: 'Redigera ' + name, exact: true }).waitFor()
      assert.equal(f.value('bottles/' + row.id + '.json').name, name)
      assert.equal(f.value('catalogue.json').items.filter(entry => entry.name === name).length, 1)
      assert.ok(f.value('catalogue.json').items.find(entry => entry.id === row.id).revision)
      stress.push(interruption)
    } finally {
      release()
      f.controls.after = null
      await stressContext.close()
    }
  }
  operation = 'stress/delete-burst'
  await p.reload({ waitUntil: 'domcontentloaded' })
  await ready(p)
  const target = f.value('catalogue.json').items.find(row => row.name === 'QA Avbrott close')
  assert.ok(target)
  const originalCount = f.value('catalogue.json').items.length
  await p.getByRole('button', { name: 'Fler åtgärder för ' + target.name, exact: true }).click()
  const deleteButton = p.getByRole('button', { name: 'Ta bort flaska', exact: true })
  const originalButton = await deleteButton.elementHandle()
  p.on('dialog', accept)
  const removed = waitApi('/items/' + target.id, 'DELETE')
  await deleteButton.click()
  await originalButton.evaluate(element => {
    for (let i = 0; i < 9; i++) element.click()
  })
  if (stage3) await clickTen(confirmDeletion())
  assert.ok((await removed).ok())
  await p.getByText(target.name + ' har tagits bort i dashboarden.').waitFor()
  p.off('dialog', accept)
  assert.equal(f.traces.filter(span => span.operation === operation && span.method === 'DELETE').length, 1)
  assert.equal(f.files().has('bottles/' + target.id + '.json'), false)
  assert.equal(f.value('catalogue.json').items.length, originalCount - 1)
  assert.deepEqual(f.value('deleted.json').items.map(row => row.id), [target.id])
  stress.push('delete-burst')
  if (stage2) {
    operation = 'stress/delete-lost-response'
    const candidate = f.value('catalogue.json').items.find(row => row.name === 'QA Avbrott reload')
    const unrelated = f.files().get('bottles/' + bottleId(1) + '.json')
    await p.getByRole('button', { name: 'Fler åtgärder för ' + candidate.name, exact: true }).click()
    f.controls.after = ({ route }) => { if (route === '/graphql') throw Error('Accepted deletion without client response') }
    p.on('dialog', accept)
    const result = waitApi('/items/' + candidate.id, 'DELETE')
    await p.getByRole('button', { name: 'Ta bort flaska', exact: true }).click()
    if (stage3) await clickTen(confirmDeletion())
    assert.equal((await result).status(), 503)
    f.controls.after = null
    if (stage3) {
      await p.getByText(/Väntar på besked/).waitFor()
      await p.reload({ waitUntil: 'domcontentloaded' })
      await p.getByRole('button', { name: 'Kontrollera åtgärden' }).click()
      await p.getByText('Ändringen är sparad.', { exact: true }).waitFor()
      await p.getByRole('button', { name: 'Redigera ' + candidate.name, exact: true }).waitFor({ state: 'detached' })
    } else await p.getByText('Flaskan finns inte kvar i listan.', { exact: true }).waitFor()
    p.off('dialog', accept)
    assert.equal(f.files().has('bottles/' + candidate.id + '.json'), false)
    assert.equal(f.files().get('bottles/' + bottleId(1) + '.json'), unrelated)
    assert.equal(f.value('deleted.json').items.find(row => row.id === candidate.id).revision, candidate.revision)
    assert.equal(await p.getByRole('button', { name: 'Redigera ' + candidate.name, exact: true }).count(), 0)
    stress.push('delete-lost-response')
  }
  operation = 'stress/publish-burst'
  const requestedHead = f.state.head
  const dispatchCount = f.calls.filter(call => call.path.endsWith('/dispatches')).length
  let browserPosts = 0
  const isPublish = req => new URL(req.url()).pathname === '/_cms/publish' && req.method() === 'POST'
  const peer = stage2 ? await ctx.newPage() : null
  if (peer) {
    await peer.goto(pageUrl())
    await peer.waitForFunction(() => document.querySelector('.cms-publish-button:not(:disabled)'))
  }
  for (const page of [p, peer].filter(Boolean)) page.on('request', req => { if (isPublish(req)) browserPosts++ })
  await p.waitForFunction(() => document.querySelector('.cms-publish-button:not(:disabled)'))
  const began = waitApi('/publish', 'POST')
  const peerAttempt = peer && p.waitForRequest(isPublish)
    .then(() => clickTen(peer.getByRole('button', { name: 'Publicera ändringar' })))
  await clickTen(p.getByRole('button', { name: 'Publicera ändringar' }))
  await peerAttempt
  assert.equal((await began).status(), 202)
  const pending = f.value('publication/request.json')
  assert.equal(pending.contentCommit, requestedHead)
  assert.equal(f.calls.filter(call => call.path.endsWith('/dispatches')).length, dispatchCount + 1)
  stress.push({ scenario: 'publish-burst', browserPosts, dispatchedJobs: 1 })
  if (stage2) {
    assert.equal(browserPosts, 1)
    operation = 'stress/unknown-publication'
    f.state.runs = [{ status: 'in_progress', display_title: 'Publish beta ' + pending.id }]
    f.controls.before = ({ route }) => route.endsWith('/runs') ? Response.json({}, { status: 503 }) : undefined
    await p.evaluate(() => window.dispatchEvent(new Event('online')))
    await p.getByText('Publiceringsstatus är tillfälligt okänd.', { exact: true }).waitFor()
    await p.getByRole('link', { name: 'Kontaktuppgifter' }).click()
    const city = p.getByLabel('Ort', { exact: true })
    await city.fill('Utkast vid nätverksfel')
    assert.ok(await p.getByRole('button', { name: 'Spara', exact: true }).isDisabled())
    await p.getByRole('link', { name: 'Flaskor' }).click()
    await p.getByRole('heading', { name: 'Flaskor', exact: true }).waitFor()
    await p.goBack()
    assert.equal(await city.inputValue(), 'Utkast vid nätverksfel')
    assert.equal(f.value('content/contact.json').city, 'Teststad')
    assert.equal(await p.getByText('Webbplatsen är uppdaterad.', { exact: true }).count(), 0)
    f.controls.before = null
    await ctx.setOffline(true)
    const offline = p.waitForEvent('requestfailed', req => new URL(req.url()).pathname === '/_cms/publication')
    await p.evaluate(() => window.dispatchEvent(new Event('online')))
    await offline
    await ctx.setOffline(false)
    await p.locator('#cms-publication-state[data-state="publishing"]').waitFor()
    assert.ok(await p.getByRole('button', { name: 'Spara', exact: true }).isDisabled())
    Object.assign(f.state.runs[0], { status: 'completed', conclusion: 'failure' })
    await p.evaluate(() => window.dispatchEvent(new Event('online')))
    await p.getByText('Publiceringen misslyckades.', { exact: true }).waitFor()
    assert.equal(await city.inputValue(), 'Utkast vid nätverksfel')
    assert.equal(await p.getByRole('button', { name: 'Spara', exact: true }).isDisabled(), false)
    assert.equal(f.config.PUBLISHED_CONTENT_COMMIT, request.contentCommit)
    assert.equal(f.value('publication/request.json').id, pending.id)
    assert.equal(f.value('content/contact.json').city, 'Teststad')
    stress.push('status-failure-reconnect-and-retained-draft')
    await peer.close()
  }
  if (stage3) {
    operation = 'stress/independent-crud'
    await p.getByRole('link', { name: 'Flaskor' }).click()
    await p.getByRole('heading', { name: 'Flaskor', exact: true }).waitFor()
    const rows = f.value('catalogue.json').items
    await assertIndependentCrud(p, f, [4, 5, 7].map(n => rows.find(row => row.id === bottleId(n))))
    operation = 'stress/unconfirmed-before-commit'
    await assertUnconfirmedDeletion(p, f, rows.find(row => row.id === bottleId(7)))
    stress.push('history-reversed-response-order', 'different-bottle-save-during-delete', 'delete-unconfirmed-before-commit')
  }
  if (stage4) {
    operation = 'stress/stage4-navigation'
    const isolated = await context()
    try {
      const navigation = await isolated.newPage()
      navigation.setDefaultTimeout(10000)
      await open(navigation)
      await navigation.getByRole('button', { name: 'Lägg till flaska' }).waitFor()
      await navigation.waitForFunction(() => document.querySelector('#cms-publication-state')?.textContent !== 'Kontrollerar status…')
      stress.push(...await assertStage4Browser(navigation, f))
    } finally { await isolated.close() }
  }
  if (stage5) {
    operation = 'stress/stage5-concurrent-publication'
    f.config.CMS_PUBLICATION_PROTOCOL = releaseProtocol
    const isolated = await context()
    try {
      const concurrent = await isolated.newPage()
      concurrent.setDefaultTimeout(10000)
      await open(concurrent)
      stress.push(...await assertStage5Browser(concurrent, f))
    } finally { await isolated.close() }
  }
  assert.deepEqual(pageErrors, [])
  const output = {
    metadata: { revision: process.env.QA_SOURCE_REVISION || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
      node: process.version, browser: browser.version(), platform: platform(), arch: arch(), cpu: cpus()[0]?.model,
      samples, latencyMs, seedBottles: 183, ...(stage2 ? { stage: stage5 ? 5 : stage4 ? 4 : stage3 ? 3 : 2 } : {}), externalRequestsBlockedByDns: [...new Set(unexpected)].sort() },
    metrics, workflow, stress, traces: f.traces.filter(span => span.path.startsWith('/_cms/')), network,
  }
  const path = resolve(process.env.QA_BASELINE_OUT || '/tmp/august-cms-baseline.json')
  await writeFile(path, JSON.stringify(output))
  console.log(path)
} finally {
  await browser?.close()
  if (server) await new Promise(resolve => server.close(resolve))
  await rm(root, { recursive: true, force: true })
}

function accept(dialog) { void dialog.accept().catch(() => {}) }
