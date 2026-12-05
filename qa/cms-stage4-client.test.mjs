import test from 'node:test'
import assert from 'node:assert/strict'
import { clearCmsSession, localCmsRequest } from '../src/utils/localCmsData.js'
import { getCmsOperations, startCmsOperation } from '../src/utils/cmsOperations.js'

test('late private reads are dropped at session change and outstanding operations remain account-local', async t => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  const persisted = new Map()
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true, value: {
      getItem: key => persisted.get(key),
      setItem: (key, value) => persisted.set(key, value),
    },
  })
  t.after(() => {
    clearCmsSession()
    if (descriptor) Object.defineProperty(globalThis, 'sessionStorage', descriptor)
    else delete globalThis.sessionStorage
  })
  const waiting = Promise.withResolvers()
  let owner = 'first-owner'
  t.mock.method(globalThis, 'fetch', path => {
    if (path === '/_cms/session') return Response.json({ csrfToken: 'test', operationNamespace: owner, operationReceipts: true })
    return waiting.promise
  })
  await localCmsRequest('/session')
  const operation = startCmsOperation('contact', 'Första utkastet')
  const read = localCmsRequest('/content/contact')
  clearCmsSession()
  owner = 'second-owner'
  await localCmsRequest('/session')
  assert.deepEqual(getCmsOperations(), [])
  waiting.resolve(Response.json({ value: { city: 'Privat ort för första ägaren' }, revision: 'old' }))
  await assert.rejects(read, /sessionen har ändrats/)
  clearCmsSession()
  owner = 'first-owner'
  await localCmsRequest('/session')
  assert.deepEqual(getCmsOperations().map(({ id, state }) => [id, state]), [[operation, 'unknown']])
})
