import assert from 'node:assert/strict'
import { bottle, data, stage } from './helpers/cms-stage1.mjs'
import { claimRelease, releaseProtocol, requestPath } from '../cloudflare/publication-release.mjs'

const samples = 20, latencyMs = 20
const percentile = (values, p) => Number(values.toSorted((a, b) => a - b)[Math.ceil(values.length * p) - 1].toFixed(1))
const results = {}
for (const mode of ['legacy-active', 'pinned-active', 'pinned-awaiting-worker']) {
  const f = await stage({ latencyMs }), api = await f.session()
  if (mode !== 'legacy-active') f.config.CMS_PUBLICATION_PROTOCOL = releaseProtocol
  const save = item => api('/items/' + item.id, 'PUT', { item, revision: null }, null, 'save', crypto.randomUUID())
  await data(await save(bottle(901)))
  await data(await api('/publish', 'POST', {}), 202)
  const request = f.value(requestPath)
  f.state.runs = [{ status: 'in_progress', display_title: 'Publish beta ' + request.id }]
  if (mode === 'pinned-awaiting-worker') {
    await claimRelease(f.client, {
      id: '550-1', commit: request.contentCommit, fingerprint: request.fingerprint,
      requestId: request.id, live: { ...f.config }, codeOnly: false,
    })
  }
  const sample = async (label, action, code) => {
    await data(await action(), code)
    const trace = f.traces.at(-1)
    results[mode][label].push({ ms: trace.ms, github: trace.github.length, http: trace.status })
  }
  results[mode] = { summary: [], save: [] }
  await data(await api('/publication?detail=summary'))
  for (let i = 0; i < samples; i++) await sample('summary', () => api('/publication?detail=summary'), 200)
  for (let i = 0; i < samples; i++) {
    await sample('save', () => save(bottle(1000 + i)), mode === 'legacy-active' ? 423 : 200)
  }
  assert.equal(f.value(requestPath).contentCommit, request.contentCommit)
  assert.equal(f.state.runs.length, 1)
  assert.equal(f.value('catalogue.json').items.length, mode === 'legacy-active' ? 184 : 204)
  for (const [label, traces] of Object.entries(results[mode])) {
    results[mode][label] = {
      p50Ms: percentile(traces.map(trace => trace.ms), .5),
      p95Ms: percentile(traces.map(trace => trace.ms), .95),
      githubP50: percentile(traces.map(trace => trace.github), .5),
      githubP95: percentile(traces.map(trace => trace.github), .95),
      status: traces[0].http,
    }
  }
}

console.log(JSON.stringify({ node: process.version, samples, latencyMs, initialBottles: 183, results }, null, 2))
