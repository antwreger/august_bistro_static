import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validatePublicNews } from '../src/utils/publicNews.js'

const item = { id: 'existing-id', title: 'Rubrik med åäö', date: '2026-12-01', excerpt: 'Ingress', content: '<p>Artikel</p>' }
test('news supports an empty public source and preserves existing article IDs and order', () => {
  assert.deepEqual(validatePublicNews({ schemaVersion: 1, items: [] }), [])
  const rows = validatePublicNews({ schemaVersion: 1, items: [item, { ...item, id: 2 }] })
  assert.deepEqual(rows.map(row => row.id), ['existing-id', '2'])
})
test('invalid article IDs, duplicates and malformed fields stop the build', () => {
  for (const rows of [[{ ...item, id: '../secret' }], [item, item], [{ ...item, content: {} }], [{ ...item, title: '' }]]) {
    assert.throws(() => validatePublicNews({ schemaVersion: 1, items: rows }))
  }
})
test('static news excludes administrative fields and sanitizes stored rich text', () => {
  const [row] = validatePublicNews({ schemaVersion: 1, items: [{ ...item, revision: 'private', tenant_id: 'private', content: '<p onclick="alert(1)">Säker text</p><script>alert(1)</script><a href="javascript:alert(1)">Länk</a>' }] })
  assert.ok(row.content.includes('Säker text'))
  assert.ok(!/onclick|<script|javascript:/i.test(row.content))
  assert.ok(!('revision' in row) && !('tenant_id' in row))
  assert.throws(() => validatePublicNews({ schemaVersion: 1, items: [{ ...item, thumbnail: 'https://api.example.invalid/image' }] }))
})
