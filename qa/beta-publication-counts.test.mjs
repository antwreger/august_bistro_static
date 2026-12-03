import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assertEditorialCounts, buildBeta } from '../scripts/build-beta.mjs'

test('a large news reduction requires approval of the exact before and after counts', () => {
  const baseline = { news: 5, tastings: 2 }

  assert.throws(() => assertEditorialCounts(baseline, { news: 2, tastings: 2 }), /Unexpected editorial shrinkage: news/)
  assert.doesNotThrow(() => assertEditorialCounts(baseline, { news: 2, tastings: 2 }, '5->2'))
  assert.doesNotThrow(() => assertEditorialCounts(baseline, { news: 4, tastings: 2 }))
  assert.throws(() => assertEditorialCounts(baseline, { news: 1, tastings: 2 }, '5->2'), /does not match/)
  assert.throws(() => assertEditorialCounts({ news: 4, tastings: 2 }, { news: 2, tastings: 2 }, '5->2'), /does not match/)
  assert.throws(() => assertEditorialCounts(baseline, { news: 2, tastings: 0 }, '5->2'), /Unexpected editorial shrinkage: tastings/)
})

test('an approval cannot use fallback counts or unpinned content', async () => {
  const approval = { approvedNewsReduction: '5->2' }
  await assert.rejects(buildBeta(approval), /deployed baseline and pinned content/)
  await assert.rejects(buildBeta({ ...approval, baseline: {}, expectedCommit: 'commit' }), /deployed baseline and pinned content/)
})

test('validate-only and publication use the same deployed baseline', async () => {
  const { mkdtemp, readFile, rm } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { checkBetaPublication } = await import('../scripts/beta-publication-check.mjs')
  const directory = await mkdtemp(join(tmpdir(), 'august-baseline-'))
  const BETA_BASELINE_FILE = join(directory, 'baseline.json')
  const contentCommit = 'a'.repeat(40), fingerprint = 'b'.repeat(64), id = 'c'.repeat(36)
  const baseline = { bottles: 182, menu: 15, news: 2, tastings: 2 }
  const opts = { BETA_CONTENT_BRANCH: 'dashboard-test', CONTENT_COMMIT: contentCommit, CONTENT_FINGERPRINT: fingerprint, REQUEST_ID: id, BETA_BASELINE_FILE }
  const checked = []
  let activeTest = false
  const fetcher = async url => {
    if (url.startsWith('https://api.cloudflare.com/')) {
      const bindings = activeTest ? [
        { name: 'BETA_CONTENT_BRANCH', text: 'dashboard-test' },
        { name: 'PUBLISHED_BASELINE', text: JSON.stringify({ bottles: 0, menu: 0, news: 0, tastings: 0 }) },
        { name: 'PUBLISHED_MAIN_BASELINE', text: JSON.stringify(baseline) },
      ] : [{ name: 'PUBLISHED_BASELINE', text: JSON.stringify(baseline) }]
      return Response.json({ success: true, result: { bindings } })
    }
    if (!url.includes('/contents/')) return Response.json({ private: true })
    checked.push(url)
    return Response.json({ content: Buffer.from(JSON.stringify({ id, contentCommit, fingerprint })).toString('base64') })
  }
  try {
    await assert.rejects(checkBetaPublication({ ...opts, BETA_CONTENT_BRANCH: 'main' }, fetcher), /Only dashboard-test/)
    await checkBetaPublication({ ...opts, BETA_CONTENT_BRANCH: 'main', VALIDATE_ONLY: 'true' }, fetcher)
    assert.deepEqual(JSON.parse(await readFile(BETA_BASELINE_FILE, 'utf8')), baseline)
    assert.equal(checked.length, 0)
    await checkBetaPublication(opts, fetcher)
    assert.deepEqual(JSON.parse(await readFile(BETA_BASELINE_FILE, 'utf8')), baseline)
    assert.equal(checked.length, 1)
    activeTest = true
    await checkBetaPublication(opts, fetcher)
    assert.deepEqual(JSON.parse(await readFile(BETA_BASELINE_FILE, 'utf8')), baseline)
  } finally { await rm(directory, { recursive: true, force: true }) }
})
