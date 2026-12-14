import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fetchPublished, mapPublished, imageName } from '../astro/live/published.mjs'
import { validatePublicNews } from '../src/utils/publicNews.js'
import { validatePublicTastings } from '../src/utils/publicTastings.js'
import { pageNumber } from '../astro/data/pageNumber.mjs'

const id = '11111111-1111-4111-8111-111111111111'
const image = 'a'.repeat(64) + '.webp'
const rows = () => [
  { kind: 'bottle', id, body: { name: 'Testwhisky', description: null, price_text: '90', sort_order: 1,
    category_id: '22222222-2222-4222-8222-222222222222', category_slug: 'whiskey', category: 'Whisky', category_sort_order: 10,
    metadata: { namn: 'Testwhisky', lagerantal: '7' }, revision: '3' } },
  { kind: 'menu', id: 'menu', body: { sections: [{ title: 'Mat', items: [{ name: 'Rätt', price: '100' }] }] } },
  { kind: 'contact', id: 'contact', body: { street: 'Testgatan 1', postalCode: '111 11', city: 'Teststad', telephone: '+46700000000', phoneDisplay: '070-000 00 00', email: 'test@example.com' } },
  { kind: 'hours', id: 'hours', body: { lines: ['Torsdag: 16-22', 'Fredag: 16-23'] } },
  { kind: 'news', id: 'b', body: { title: 'Andra', date: '2026-01-02', excerpt: '', content: '<p>x<script>alert(1)</script></p>', thumbnail: image, sort_order: 1 } },
  { kind: 'news', id: 'a', body: { title: 'Första', date: '2026-01-01', excerpt: '', content: '', thumbnail: '', sort_order: 0 } },
  { kind: 'tasting', id: 'prov', body: { title: 'Prov', date: '2026-12-31', excerpt: '', details: '<p>Info</p>', thumbnail: '', time: '18:00', price: 500, spots: 10 } },
]

test('published rows map to the page shapes without private fields', () => {
  const content = mapPublished(rows())
  assert.equal(content.bottles.length, 1)
  assert.deepEqual(content.bottles[0].metadata, { namn: 'Testwhisky' })
  assert.equal(content.bottles[0].revision, undefined)
  assert.deepEqual(content.home.hours.lines, ['Torsdag: 16-22', 'Fredag: 16-23'])
  assert.deepEqual(content.news.items.map(item => item.id), ['a', 'b'])
  assert.equal(content.news.items[1].thumbnail, '/images/cms/' + image)
  assert.doesNotMatch(content.news.items[1].content, /script/)
  assert.equal(content.tastings.items[0].id, 'prov')
})

test('mapped articles pass the same validation the pages apply', () => {
  const content = mapPublished(rows())
  assert.equal(validatePublicNews(content.news).length, 2)
  assert.equal(validatePublicTastings(content.tastings).length, 1)
})

test('a missing document or an empty catalogue is an error, empty news is not', () => {
  for (const kind of ['menu', 'contact', 'hours', 'bottle']) {
    assert.throws(() => mapPublished(rows().filter(row => row.kind !== kind)), undefined, kind)
  }
  assert.deepEqual(mapPublished(rows().filter(row => row.kind !== 'news')).news.items, [])
})

const answer = (body, range, status = 200) => async () => new Response(JSON.stringify(body), { status, headers: range ? { 'content-range': range } : {} })
const options = fetcher => ({ url: 'http://127.0.0.1:1', key: 'anon', fetcher })

test('failed and truncated responses are rejected', async () => {
  const all = rows()
  assert.equal((await fetchPublished(options(answer(all, `0-6/${all.length}`)))).bottles.length, 1)
  await assert.rejects(fetchPublished(options(answer({ message: 'no' }, null, 500))))
  await assert.rejects(fetchPublished(options(answer(all, `0-6/${all.length + 1}`))), /incomplete/)
  await assert.rejects(fetchPublished(options(answer(all))), /incomplete/)
  await assert.rejects(fetchPublished({ url: '', key: '' }), /required/)
})

test('only content-addressed image names and existing page numbers are accepted', () => {
  assert.ok(imageName.test(image))
  for (const bad of ['../x.png', 'a.png', image + '/..']) assert.ok(!imageName.test(bad), bad)
  assert.equal(pageNumber(undefined, 1), 1)
  assert.equal(pageNumber('sida/2', 2), 2)
  for (const bad of ['sida/1', 'sida/3', 'sida/02', '2', 'x']) assert.equal(pageNumber(bad, 2), null, bad)
})

test('the live view cannot fall back to bundled example data', async () => {
  assert.match(await readFile('astro/data/publicContent.mjs', 'utf8'), /PUBLIC_CONTENT_SOURCE === 'supabase'\) throw/)
})
