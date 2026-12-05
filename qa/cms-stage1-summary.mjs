import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const file = process.argv[2]
assert.ok(file, 'Usage: node qa/cms-stage1-summary.mjs RAW.json')
const { metadata, metrics, workflow, traces, network, stress } = JSON.parse(await readFile(file, 'utf8'))
function stats(values) {
  const valuesSorted = values.filter(Number.isFinite).sort((a, b) => a - b)
  const n = valuesSorted.length
  if (!n) return undefined
  const p = q => Number(valuesSorted[Math.ceil(n * q) - 1].toFixed(2))
  return { n, min: p(0.001), p50: p(0.50), ...(n >= 20 ? { p95: p(0.95) } : {}), max: p(1) }
}
const operations = Object.entries(Object.groupBy(metrics, m => m.name + '/' + m.mode)).map(([operation, rows]) => ({
  operation, n: rows.length, ...Object.fromEntries(
    ['firstMs', 'observedBlockedMs', 'committedMs', 'totalMs', 'apiCalls', 'githubCalls']
      .map(key => [key, stats(rows.map(row => row[key]))])),
}))
const net = new Map(network.map(entry => [entry.id, entry]))
const routes = Object.entries(Object.groupBy(traces.filter(span => metrics.some(row => row.operation === span.operation)), t => t.method + ' ' + new URL(t.path, 'http://qa.test').pathname
  .replace(/\/items\/[0-9a-f-]{36}/, '/items/:id'))).map(([route, rows]) => ({
  route, workerMs: stats(rows.map(row => row.ms)),
  browserMs: stats(rows.map(row => net.get(row.requestId)?.responseEnd)),
  githubCalls: stats(rows.map(row => row.github.length)),
  githubPerCallMs: stats(rows.flatMap(row => row.github.map(call => call.ms))),
}))
console.log(JSON.stringify({ metadata, operations, routes, workflow, stress }, null, 2))
