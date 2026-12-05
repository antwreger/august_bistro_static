import test from 'node:test'
import assert from 'node:assert/strict'
import { article, data, stage } from './helpers/cms-stage1.mjs'

const statusPath = '/publication?detail=summary'
const changesPath = summary => '/publication/changes?' + new URLSearchParams({
  head: summary.savedCommit, published: summary.publishedCommit,
})
const callRoutes = (fixture, offset) => fixture.calls.slice(offset).map(call => call.path)

test('verified sessions reuse immutable reads but resolve current head and repo access on every read', async () => {
  const f = await stage({ size: 12 }), one = await f.session(), two = await f.session()
  const original = await data(await one('/content/contact'))
  let start = f.calls.length
  assert.deepEqual(await data(await two('/content/contact')), original)
  assert.deepEqual(callRoutes(f, start), ['', '/git/ref/heads/dashboard-test'])
  const old = await data(await two(statusPath))
  assert.equal(old.revisions.contact, original.revision)

  f.state.setFile('content/hours.json', { ...f.value('content/hours.json'), line1: 'Ny tid' })
  const current = await data(await two(statusPath))
  assert.notEqual(current.savedCommit, old.savedCommit)
  assert.notEqual(current.revisions.hours, old.revisions.hours)
  assert.equal(current.revisions.contact, original.revision)
  assert.equal(current.revisions.bottles, old.revisions.bottles)

  const [catalogue, contact] = await Promise.all([one('/items'), two('/content/contact')])
  assert.equal(catalogue.headers.get('X-CMS-Read-Revision'), current.revisions.bottles)
  assert.deepEqual(await data(contact), original)
  start = f.calls.length
  const unauthenticated = await f.dispatch('/_cms/content/contact')
  assert.equal(unauthenticated.status, 401)
  assert.deepEqual(callRoutes(f, start), [])
  f.state.private = false
  await data(await two('/content/contact'), 503)
  await data(await two(statusPath), 503)
  await data(await two('/content/contact', 'PUT', original), 503)
})

test('pending count can be slow or fail independently and is bound to the exact saved and served revisions', async () => {
  const f = await stage({ size: 12 }), one = await f.session(), two = await f.session()
  f.state.setFile('content/news.json', { items: [] })
  const summary = await data(await one(statusPath))
  assert.equal(summary.pending, true)
  assert.equal(summary.running, false)
  assert.equal(Object.hasOwn(summary, 'pendingCount'), false)

  const parked = Promise.withResolvers(), proceed = Promise.withResolvers()
  f.controls.before = async ({ route }) => {
    if (!route.startsWith('/git/blobs/')) return
    f.controls.before = null
    parked.resolve()
    await proceed.promise
  }
  const counting = one(changesPath(summary))
  try {
    await Promise.race([parked.promise, counting.then(() => { throw Error('Expected count blob read') })])
    const separateStatus = await data(await two(statusPath))
    assert.equal(separateStatus.savedCommit, summary.savedCommit)
    assert.equal((await data(await two('/content/contact'))).value.city, 'Teststad')
  } finally { proceed.resolve() }
  assert.equal((await data(await counting)).pendingCount, 2)
  const start = f.calls.length
  assert.equal((await data(await two(changesPath(summary)))).pendingCount, 2)
  assert.deepEqual(callRoutes(f, start), ['', '/git/ref/heads/dashboard-test'])

  f.state.setFile('content/contact.json', { ...f.value('content/contact.json'), city: 'Ny stad' })
  await data(await one(changesPath(summary)), 409)
  f.state.setFile('content/news.json', { items: [article('replacement')] })
  const newer = await data(await one(statusPath))
  f.controls.before = ({ route }) => route.startsWith('/git/blobs/') ? Response.json({}, { status: 503 }) : undefined
  assert.equal((await data(await one(changesPath(newer)))).pendingCount, null)
  assert.equal((await data(await two(statusPath))).savedCommit, newer.savedCommit)
  f.controls.before = null
  assert.equal((await data(await one(changesPath(newer)))).pendingCount, 4)
  f.config.PUBLISHED_CONTENT_COMMIT = newer.savedCommit
  await data(await two(changesPath(newer)), 409)
})

test('a later session write sees new content and the uncached server publication guard while a read is delayed', async () => {
  const f = await stage({ size: 12 }), one = await f.session(), two = await f.session()
  const path = '/content/contact', original = await data(await one(path))
  const parked = Promise.withResolvers(), proceed = Promise.withResolvers()
  f.controls.after = async ({ route }) => {
    if (!route.startsWith('/git/ref/heads/')) return
    f.controls.after = null
    parked.resolve()
    await proceed.promise
  }
  const delayed = two(path)
  try {
    await Promise.race([parked.promise, delayed.then(() => { throw Error('Expected a delayed ref') })])
    const saved = await data(await one(path, 'PUT', { value: { ...original.value, city: 'Session ett' }, revision: original.revision }))
    assert.notEqual(saved.revision, original.revision)
    assert.equal((await data(await two(path))).revision, saved.revision)
    await data(await one('/publish', 'POST', {}), 202)
    await data(await two(path, 'PUT', { value: original.value, revision: original.revision }), 423)
    assert.equal((await data(await two(statusPath))).running, true)
  } finally { proceed.resolve() }
  assert.equal((await data(await delayed)).revision, original.revision)
  assert.equal(f.value('content/contact.json').city, 'Session ett')
})
