import assert from 'node:assert/strict'
import { test } from 'node:test'
import { saveItemByTenant } from '../platform-api/helpers/bottles.js'

const itemId = '11111111-1111-4111-8111-111111111111'
const tenantId = '22222222-2222-4222-8222-222222222222'
const item = { name: 'Test whisky', category: 'whiskey', description: '', price_text: '25.50', is_active: true, metadata: { alder: '12', lagerantal: 2 } }
function database(current = null, failWrite = false) {
  const statements = []
  const pool = {
    async query(sql, args = []) {
      statements.push({ sql, args })
      if (sql.includes('SELECT id, slug, name')) return { rows: [{ id: tenantId }] }
      if (sql.includes('SELECT *, updated_at')) return { rows: current ? [current] : [] }
      if (sql.includes('SELECT id FROM public.categories')) return { rows: [{ id: 'category' }] }
      if (/^(UPDATE public.items|INSERT INTO public.items)/.test(sql)) {
        if (failWrite) throw new Error('simulated database failure')
        return { rows: [{ id: args[1], revision: 'new-revision' }] }
      }
      return { rows: [] }
    },
    async connect() { return { query: pool.query, release() { statements.push({ sql: 'RELEASE' }) } } },
  }
  return { pool, statements }
}

test('create uses the supplied permanent ID and commits without deleting records', async () => {
  const { pool, statements } = database()
  assert.deepEqual(await saveItemByTenant(pool, 'venue', itemId, { item, revision: null }), { id: itemId, revision: 'new-revision' })
  assert.ok(statements.some(x => x.sql === 'COMMIT'))
  assert.ok(!statements.some(x => x.sql.includes('DELETE')))
  assert.ok(statements.some(x => x.sql.includes('FOR UPDATE')))
})

test('edit updates exactly the tenant-owned record and preserves unedited metadata', async () => {
  const { pool, statements } = database({ revision: 'old', category_id: 'category' })
  await saveItemByTenant(pool, 'venue', itemId, { item, revision: 'old' })
  const update = statements.find(x => x.sql.startsWith('UPDATE public.items'))
  assert.deepEqual(update.args.slice(0, 3), [tenantId, itemId, 'category'])
  assert.match(update.sql, /metadata = \(metadata - 'ålder' - 'rökighet' - 'importör'\) \|\|/)
  assert.match(update.sql, /WHERE tenant_id = \$1 AND id = \$2/)
})

test('stale edits and deleted records return conflicts without writes', async () => {
  for (const current of [null, { revision: 'newer', name: 'Another editor' }]) {
    const { pool, statements } = database(current)
    await assert.rejects(saveItemByTenant(pool, 'venue', itemId, { item, revision: 'old' }), { code: 'ITEM_CONFLICT' })
    assert.ok(statements.some(x => x.sql === 'ROLLBACK'))
    assert.ok(!statements.some(x => /^(INSERT|UPDATE|DELETE)/.test(x.sql)))
  }
})

test('retries of successful creates and edits return the saved revision', async () => {
  for (const revision of [null, 'old']) {
    const { pool, statements } = database({ ...item, revision: 'saved' })
    assert.deepEqual(await saveItemByTenant(pool, 'venue', itemId, { item, revision }), { id: itemId, revision: 'saved' })
    assert.ok(!statements.some(x => /^(INSERT|UPDATE|DELETE)/.test(x.sql)))
  }
})

test('invalid names, prices, stock and missing revision fail before database access', async () => {
  for (const patch of [{ name: '' }, { price_text: -1 }, { price_text: 'invalid' }, { metadata: { lagerantal: -1 } }]) {
    const { pool, statements } = database()
    await assert.rejects(saveItemByTenant(pool, 'venue', itemId, { item: { ...item, ...patch }, revision: null }), { code: 'INVALID_ITEM' })
    assert.equal(statements.length, 0)
  }
  await assert.rejects(saveItemByTenant(database().pool, 'venue', itemId, { item }), { code: 'INVALID_ITEM' })
})

test('database failures roll back and release the connection', async () => {
  const { pool, statements } = database({ revision: 'old', category_id: 'category' }, true)
  await assert.rejects(saveItemByTenant(pool, 'venue', itemId, { item, revision: 'old' }), /simulated/)
  assert.deepEqual(statements.slice(-2).map(x => x.sql), ['ROLLBACK', 'RELEASE'])
})
