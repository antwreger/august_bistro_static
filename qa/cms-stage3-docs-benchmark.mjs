import assert from 'node:assert/strict'
import { article, data, stage } from './helpers/cms-stage1.mjs'

const samples = Number(process.env.QA_SAMPLES ?? 20)
const latencyMs = Number(process.env.QA_GITHUB_MS ?? 20)
assert.ok(Number.isInteger(samples) && samples > 0 && samples <= 100)
assert.ok(Number.isFinite(latencyMs) && latencyMs >= 0)
const sections = ['menu', 'hours', 'contact', 'news', 'tastings']

function edit(key, original, variant) {
  const value = structuredClone(original)
  const title = variant === 1 ? 'Ny rad' : 'Ändrad rad'
  if (key === 'menu') value.sections[0].items.push({ id: 'qa-mat', name: title, price: '99' })
  if (key === 'hours') {
    value.extraLines.push(title)
    value.line1 = variant === 1 ? value.line1 : 'Måndag 09–19'
  }
  if (key === 'contact') value.city = title
  if (key === 'news') value.items.push(article('qa-news', { title, content: '<p>QA</p>' }))
  if (key === 'tastings') value.items.push(article('qa-tasting', { title, details: '<p>QA</p>', spots: 4, price: 99 }))
  return value
}
function stats(values) {
  const sorted = values.slice().sort((a, b) => a - b)
  const quantile = p => Number(sorted[Math.ceil(sorted.length * p) - 1].toFixed(2))
  return { p50: quantile(0.5), ...(values.length >= 20 ? { p95: quantile(0.95) } : {}) }
}

async function measureSection(key) {
  const path = '/content/' + key
  const f = await stage({ latencyMs }), api = await f.session()
  const original = (await data(await api(path))).value
  let revision = f.files().get('content/' + key + '.json')
  const operations = Object.fromEntries(['create-or-set', 'edit', 'delete-or-reset', 'restore'].map(name => [name, []]))
  async function measure(name, path, method, body) {
    const operationId = crypto.randomUUID()
    const result = await data(await api(path, method, body, undefined, name, operationId))
    operations[name].push(f.traces.at(-1))
    assert.notEqual(result.revision, revision)
    revision = result.revision
    return result.value
  }
  for (let n = 0; n < samples; n++) {
    await measure('create-or-set', path, 'PUT', { value: edit(key, original, 1), revision })
    const edited = await measure('edit', path, 'PUT', { value: edit(key, original, 2), revision })
    const commit = f.state.head
    const reset = await measure('delete-or-reset', path, 'PUT', { value: original, revision })
    assert.deepEqual(reset, original)
    const restored = await measure('restore', path + '/restore', 'POST', { commit, revision })
    assert.deepEqual(restored, edited)
    const next = await data(await api(path, 'PUT', { value: original, revision }, undefined, 'reset-fixture', crypto.randomUUID()))
    revision = next.revision
  }
  return { key, operations: Object.fromEntries(Object.entries(operations).map(([name, spans]) => [name, {
    workerMs: stats(spans.map(span => span.ms)),
    apiCalls: 1,
    githubCalls: stats(spans.map(span => span.github.length)),
  }])) }
}

const results = await Promise.all(sections.map(measureSection))
console.log(JSON.stringify({ samples, latencyMs, node: process.version, results }, null, 2))
