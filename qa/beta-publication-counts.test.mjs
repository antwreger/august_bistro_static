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
