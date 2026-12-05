import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bottle, data, stage } from './helpers/cms-stage1.mjs'
import { buildSnapshot } from './helpers/cms-stage1-build.mjs'

test('rejected build and simulated deploy failure preserve the last served catalogue and pending revision', async t => {
  const root = await mkdtemp(join(tmpdir(), 'cms-stage1-release-'))
  t.after(() => rm(root, { force: true, recursive: true }))
  process.env.ASTRO_TELEMETRY_DISABLED = '1'
  const f = await stage({ size: 12 }), api = await f.session()
  const previous = await buildSnapshot(f, f.published.commit, f.config.PUBLISHED_CONTENT_FINGERPRINT, join(root, 'previous'))
  const catalogueHtml = async build => readFile(join(build.output, 'dryck', 'index.html'), 'utf8')
  let live = previous
  f.config.ASSETS = { fetch: async () => new Response(await catalogueHtml(live)) }
  const oldHtml = await (await f.dispatch('/dryck/')).text()
  const item = { ...bottle(901), name: 'Syntetisk kandidatflaska' }
  const mutation = await data(await api('/items/' + item.id, 'PUT', { item, revision: null }))
  await data(await api('/publish', 'POST', {}), 202)
  const record = f.value('publication/request.json')
  assert.equal(record.contentCommit, mutation.commit)
  await assert.rejects(buildSnapshot(f, record.contentCommit, '0'.repeat(64), join(root, 'bad')), /fingerprint/)
  const candidate = await buildSnapshot(f, record.contentCommit, record.fingerprint, join(root, 'candidate'))
  assert.match(await catalogueHtml(candidate), /Syntetisk kandidatflaska/)
  assert.doesNotMatch(oldHtml, /Syntetisk kandidatflaska/)

  async function promote(build, deploy) {
    await deploy(build)
    live = build
    f.config.PUBLISHED_CONTENT_COMMIT = record.contentCommit
    f.config.PUBLISHED_CONTENT_FINGERPRINT = build.fingerprint
  }
  await assert.rejects(promote(candidate, async () => { throw Error('Injected deployment failure') }), /Injected/)
  f.state.runs = [{ status: 'completed', conclusion: 'failure', display_title: 'Publish beta ' + record.id }]
  const status = await data(await api('/publication'))
  assert.equal(status.publishedCommit, f.published.commit)
  assert.equal(status.requestedCommit, mutation.commit)
  assert.equal(status.running, false)
  assert.equal(status.pending, true)
  assert.ok(status.lastError)
  assert.equal(await (await f.dispatch('/dryck/')).text(), oldHtml)
  assert.equal(f.value('bottles/' + item.id + '.json').name, item.name)
  assert.equal(f.value('catalogue.json').items.length, 13)
})
