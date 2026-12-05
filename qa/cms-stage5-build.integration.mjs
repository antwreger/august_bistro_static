import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bottle, data, stage } from './helpers/cms-stage1.mjs'
import { buildSnapshot } from './helpers/cms-stage1-build.mjs'
import { claimRelease, releasePath, releaseProtocol, requestPath } from '../cloudflare/publication-release.mjs'

test('actual Astro build serves the pinned catalogue while later saves survive in Git', async t => {
  const root = await mkdtemp(join(tmpdir(), 'cms-stage5-release-'))
  t.after(() => rm(root, { force: true, recursive: true }))
  process.env.ASTRO_TELEMETRY_DISABLED = '1'
  const f = await stage({ size: 12 }), api = await f.session(), other = await f.session()
  f.config.CMS_PUBLICATION_PROTOCOL = releaseProtocol
  const baseline = await buildSnapshot(f, f.published.commit, f.config.PUBLISHED_CONTENT_FINGERPRINT, join(root, 'baseline'))
  let active = baseline
  f.config.ASSETS = { fetch: async () => new Response(await readFile(join(active.output, 'dryck', 'index.html'))) }
  const customerPage = async () => {
    const response = await f.dispatch('/dryck/')
    assert.equal(response.status, 200)
    return response.text()
  }
  const original = await customerPage()
  const publishedItem = { ...bottle(191), name: 'Syntetisk låst kandidat' }
  const laterItem = { ...bottle(192), name: 'Syntetisk senare ändring' }
  const put = (client, item) => client('/items/' + item.id, 'PUT', { item, revision: null }, null, 'create', crypto.randomUUID())
  await data(await put(api, publishedItem))
  const pinned = f.state.head
  await data(await api('/publish', 'POST', {}), 202)
  const request = f.value(requestPath)
  assert.equal(request.contentCommit, pinned)
  await data(await put(other, laterItem))
  const lease = { id: '100-1', commit: pinned, fingerprint: request.fingerprint, requestId: request.id }
  await assert.rejects(buildSnapshot(f, pinned, '0'.repeat(64), join(root, 'bad'), lease), /fingerprint/)
  assert.equal(f.files().has(releasePath), false)
  assert.equal(await customerPage(), original)

  const built = await buildSnapshot(f, pinned, request.fingerprint, join(root, 'pinned'), lease)
  const { vars } = JSON.parse(await readFile(built.configPath, 'utf8'))
  assert.equal(vars.CMS_PUBLICATION_PROTOCOL, releaseProtocol)
  assert.equal(vars.PUBLISHED_RELEASE_ID, lease.id)
  assert.equal(vars.PUBLISHED_REQUEST_ID, lease.requestId)
  assert.equal(vars.PUBLISHED_CONTENT_FINGERPRINT, lease.fingerprint)
  assert.equal(built.fingerprint, request.fingerprint)
  await claimRelease(f.client, { ...lease, live: { ...f.config }, codeOnly: false })
  f.state.runs = [{ status: 'completed', conclusion: 'failure', display_title: 'Publish beta ' + request.id }]
  const waiting = await data(await api('/publication'))
  assert.equal(waiting.releaseBlocked, true)
  assert.equal(waiting.publishedCommit, f.published.commit)
  assert.equal(await customerPage(), original)

  active = built // Simulated deployment becomes verifiable only when this version starts serving.
  Object.assign(f.config, {
    PUBLISHED_CONTENT_COMMIT: pinned, PUBLISHED_CONTENT_FINGERPRINT: vars.PUBLISHED_CONTENT_FINGERPRINT,
    PUBLISHED_REQUEST_ID: vars.PUBLISHED_REQUEST_ID, PUBLISHED_RELEASE_ID: vars.PUBLISHED_RELEASE_ID,
  })
  const live = await customerPage()
  assert.match(live, /Syntetisk låst kandidat/)
  assert.doesNotMatch(live, /Syntetisk senare ändring/)
  const after = await data(await other('/publication'))
  assert.equal(after.publishedCommit, pinned)
  assert.equal(after.running, false)
  assert.equal(after.pendingCount, 1)
  assert.equal(f.value('bottles/' + laterItem.id + '.json').name, laterItem.name)
  assert.equal(f.value('catalogue.json').items.length, 14)
  assert.equal(f.entriesAt(pinned).filter(([path]) => path.startsWith('bottles/')).length, 13)
})
