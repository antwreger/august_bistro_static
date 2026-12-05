import test from 'node:test'
import assert from 'node:assert/strict'

test('operation IDs survive reload, with separate locks for each item and document', async t => {
  const values = new Map()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'sessionStorage', original)
    else delete globalThis.sessionStorage
  })
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true, value: {
      getItem: key => values.get(key),
      setItem: (key, value) => values.set(key, value),
    },
  })
  const before = await import('../src/utils/cmsOperations.js?before-reload')
  before.selectCmsOperationsOwner('test-owner')
  const scope = 'bottles/' + crypto.randomUUID()
  const a = before.startCmsOperation(scope, 'Testflaska')
  assert.throws(() => before.startCmsOperation(scope), /samma innehåll/)
  const b = before.startCmsOperation('news')
  assert.equal(before.getCmsOperations().length, 2)
  before.markCmsOperationUnknown(a)
  assert.deepEqual(before.getCmsOperations().map(item => item.state), ['unknown', 'running'])
  const after = await import('../src/utils/cmsOperations.js?after-reload')
  after.selectCmsOperationsOwner('test-owner')
  assert.deepEqual(after.getCmsOperations().map(({ id, state }) => [id, state]), [[a, 'unknown'], [b, 'unknown']])
  assert.equal(after.getCmsOperations()[0].label, 'Testflaska')
  after.finishCmsOperation(a)
  assert.deepEqual(after.getCmsOperations().map(({ id }) => id), [b])
  assert.throws(() => after.startCmsOperation('news'), /samma innehåll/)
  assert.equal(after.operationScope('/content/news/restore'), 'news')
})
