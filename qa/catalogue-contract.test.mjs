import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { apiItemToBottleUi, bottleUiToApiItem, groupBottles } from '../src/utils/bottleData.js'
import { createPublicCatalogue, validatePublicCatalogue } from '../src/utils/publicCatalogue.js'

const snapshot = JSON.parse(await readFile(new URL('../astro/data/catalogue.json', import.meta.url), 'utf8'))
const row = { id: 'existing-id', revision: 'original-revision', category: 'whiskey', name: 'Test distillery Special', price_text: '25.50', is_active: true,
  metadata: { alder: '12', rokighet: 'Lätt', importor: 'Importör', destilleri: 'Test distillery', serie: 'Special', flaska: '', lagerantal: 7, region: 'Region', land: 'Skottland', fat: 'Bourbon & Sherry', procent: '46%', stil: 'Single Malt', fritext: 'Beskrivning', buteljerad: '2024', buteljerare: 'Buteljerare' } }

test('current CMS mapping retains IDs, admin revisions and all editable bottle fields', () => {
  const item = apiItemToBottleUi(row)
  assert.equal(item.id, row.id)
  assert.equal(item.revision, row.revision)
  assert.equal(item.lagerantal, 7)
  assert.equal(item.ålder, '12')
  assert.equal(item.rökighet, 'Lätt')
  assert.equal(item.importör, 'Importör')
  const saved = bottleUiToApiItem(item, 'whiskey')
  assert.equal(saved.price_text, '25.5')
  for (const [key, value] of Object.entries(row.metadata)) {
    if (key !== 'pris') assert.equal(saved.metadata[key], value)
  }
  assert.equal(saved.is_active, true)
})

test('public JSON strips stock, revisions, tenant fields and inactive bottles', () => {
  const hidden = { ...row, id: 'hidden', is_active: false }
  const result = createPublicCatalogue([{ ...row, tenant_id: 'private' }, hidden])
  assert.equal(result.items.length, 1)
  for (const term of ['lagerantal', 'revision', 'tenant_id', 'original-revision', 'hidden']) assert.ok(!JSON.stringify(result).includes(term), term)
  assert.equal(validatePublicCatalogue(result)[0].id, row.id)
})

test('same CMS edit payload updates one local bottle without a database or changing unrelated IDs', () => {
  const source = structuredClone(snapshot.items)
  const original = source[0]
  const item = apiItemToBottleUi(original)
  const payload = bottleUiToApiItem({ ...item, pris: item.pris + 1, fat: 'CMS-testfat' }, 'whiskey')
  const edited = source.map(entry => entry.id === item.id ? { ...entry, ...payload, sort_order: entry.sort_order, metadata: { ...entry.metadata, ...payload.metadata } } : entry)
  const result = createPublicCatalogue(edited, { previous: snapshot })
  assert.deepEqual(result.items.map(entry => entry.id), source.map(entry => entry.id))
  assert.deepEqual(result.items.slice(1), snapshot.items.slice(1))
  assert.equal(apiItemToBottleUi(result.items[0]).fat, 'CMS-testfat')
  assert.equal(apiItemToBottleUi(result.items[0]).pris, item.pris + 1)
})

test('invalid imports and unexpected catalogue shrinkage fail rather than replacing published content', () => {
  assert.throws(() => createPublicCatalogue([]), /empty/)
  assert.throws(() => createPublicCatalogue([row, row]), /duplicate/)
  assert.throws(() => createPublicCatalogue([{ ...row, price_text: 'not a price' }]), /price/)
  assert.throws(() => createPublicCatalogue(snapshot.items.slice(0, 5), { previous: snapshot }), /20%/)
  const expanded = [...snapshot.items, ...snapshot.items.slice(0, 40).map(item => ({ ...item, id: 'added-' + item.id }))]
  assert.equal(createPublicCatalogue(expanded, { previous: snapshot, allowCountIncrease: true }).items.length, expanded.length)
  assert.throws(() => createPublicCatalogue(snapshot.items.slice(0, 5), { previous: snapshot, allowCountIncrease: true }), /20%/)
  const corrupted = structuredClone(snapshot)
  corrupted.items[0].metadata.lagerantal = 12
  assert.throws(() => validatePublicCatalogue(corrupted), /non-public/)
})

test('snapshot matches the public catalogue groups and stable unique IDs', () => {
  const items = validatePublicCatalogue(snapshot)
  const grouped = groupBottles(items)
  assert.equal(new Set(items.map(item => item.id)).size, items.length)
  assert.equal(grouped.whiskey.length, snapshot.counts.whiskey)
  assert.equal(grouped.rums.length, snapshot.counts.rums)
  assert.equal(items.length, grouped.whiskey.length + grouped.rums.length)
})

test('one-time import failure leaves the last valid local catalogue unchanged', async () => {
  const { mkdtemp, writeFile, rm } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { spawnSync } = await import('node:child_process')
  const directory = await mkdtemp(join(tmpdir(), 'catalogue-import-'))
  try {
    const input = join(directory, 'input.json'), output = join(directory, 'catalogue.json')
    const run = () => spawnSync(process.execPath, ['scripts/import-catalogue.mjs', '--input', input, '--output', output], { encoding: 'utf8' })
    await writeFile(input, JSON.stringify(snapshot.items))
    assert.equal(run().status, 0)
    const before = await readFile(output, 'utf8')
    await writeFile(input, JSON.stringify(snapshot.items.slice(0, 5)))
    const failure = run()
    assert.notEqual(failure.status, 0)
    assert.ok(failure.stderr.includes('20%'))
    assert.equal(await readFile(output, 'utf8'), before)
  } finally { await rm(directory, { recursive: true, force: true }) }
})
