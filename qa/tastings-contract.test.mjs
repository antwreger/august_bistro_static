import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { validatePublicTastings, tastingBookingPrefill } from '../src/utils/publicTastings.js'

const snapshot = JSON.parse(await readFile(new URL('../astro/data/tastings.json', import.meta.url), 'utf8'))
const first = snapshot.items[0]
test('tastings retain public source IDs, order, dates, prices and original full-booked title', () => {
  const rows = validatePublicTastings(snapshot)
  assert.equal(rows.length, 2)
  assert.deepEqual(rows.map(row => row.id), snapshot.items.map(row => String(row.id)))
  for (const [index, row] of rows.entries()) for (const field of ['title', 'date', 'time', 'price', 'spots', 'excerpt']) assert.equal(row[field], snapshot.items[index][field])
  assert.deepEqual(validatePublicTastings({ schemaVersion: 1, items: [] }), [])
})
test('bad dates, times, prices, capacity, details and duplicate URLs stop generation', () => {
  for (const patch of [{ date: '2026-02-30' }, { time: '24:00' }, { price: -1 }, { spots: 1.5 }, { details: {} }, { id: '../private' }]) {
    assert.throws(() => validatePublicTastings({ schemaVersion: 1, items: [{ ...first, ...patch }] }))
  }
  assert.throws(() => validatePublicTastings({ schemaVersion: 1, items: [first, first] }))
})
test('plain text and rich text are safe static HTML with administrative fields excluded', () => {
  const [plain] = validatePublicTastings({ schemaVersion: 1, items: [{ ...first, details: 'Rad ett\nRad två', revision: 'private', tenant_id: 'private' }] })
  assert.equal(plain.details, '<p>Rad ett</p><p>Rad två</p>')
  assert.ok(!('revision' in plain) && !('tenant_id' in plain))
  const [rich] = validatePublicTastings({ schemaVersion: 1, items: [{ ...first, details: '<p onclick="alert(1)">Provning</p><script>alert(1)</script>' }] })
  assert.equal(rich.details, '<p>Provning</p>')
})
test('booking prefill contains only the selected tasting context and never invents availability', () => {
  for (const item of validatePublicTastings(snapshot)) assert.deepEqual(tastingBookingPrefill(item), {
    booking_type: 'dryckesprovning', date: item.date, time: item.time, tastingTitle: item.title,
  })
})
