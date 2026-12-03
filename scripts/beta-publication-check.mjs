// CI-only preflight. Token values and private file contents are never printed.
import { appendFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { assertContentBranch, DASHBOARD_TEST_BRANCH } from '../cloudflare/github-content.mjs'

export async function checkBetaPublication(env, fetcher = fetch) {
  const { GITHUB_TOKEN, CONTENT_COMMIT, CONTENT_FINGERPRINT, REQUEST_ID, CLOUDFLARE_API_TOKEN, BETA_BASELINE_FILE } = env
  const branch = assertContentBranch(env.BETA_CONTENT_BRANCH)
  const validateOnly = env.VALIDATE_ONLY === 'true'
  if (!validateOnly && branch !== DASHBOARD_TEST_BRANCH) throw Error('Only dashboard-test can deploy to the current beta.')
  if (!/^[a-f0-9]{40}$/.test(CONTENT_COMMIT || '') || !/^[a-f0-9]{64}$/.test(CONTENT_FINGERPRINT || '') || (!validateOnly && !/^[a-f0-9-]{36}$/.test(REQUEST_ID || ''))) {
    throw Error('Invalid workflow inputs.')
  }

  const base = 'https://api.github.com/repos/antwreger/august_bistro_beta_content'
  const headers = { Authorization: 'Bearer ' + GITHUB_TOKEN, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'August-Beta-Publisher' }
  const repository = await fetcher(base, { headers, redirect: 'error' })
  if (!repository.ok) throw Error('Cannot verify private content repository.')
  if (!(await repository.json()).private) throw Error('Content repository must remain private.')

  if (!validateOnly) {
    const response = await fetcher(base + '/contents/publication/request.json?ref=' + branch, { headers, redirect: 'error' })
    if (!response.ok) throw Error('Publication request is missing.')
    const file = await response.json()
    const request = JSON.parse(Buffer.from(file.content, 'base64').toString('utf8'))
    if (request.id !== REQUEST_ID || request.contentCommit !== CONTENT_COMMIT || request.fingerprint !== CONTENT_FINGERPRINT) {
      throw Error('This publication request has been superseded.')
    }
  }

  if (BETA_BASELINE_FILE) {
    const response = await fetcher('https://api.cloudflare.com/client/v4/accounts/ff2059543dc99f502013308f85bf1e21/workers/scripts/august-bistro-beta/settings', {
      headers: { Authorization: 'Bearer ' + CLOUDFLARE_API_TOKEN }, redirect: 'error',
    })
    if (!response.ok) throw Error('Cannot verify currently deployed baseline.')
    const settings = await response.json()
    if (!settings.success) throw Error('Cannot verify currently deployed baseline.')
    const bindings = new Map(settings.result.bindings.map(binding => [binding.name, binding.text]))
    const activeBranch = assertContentBranch(bindings.get('BETA_CONTENT_BRANCH'))
    const baseline = bindings.get(activeBranch === DASHBOARD_TEST_BRANCH ? 'PUBLISHED_MAIN_BASELINE' : 'PUBLISHED_BASELINE')
    if (activeBranch === DASHBOARD_TEST_BRANCH && !baseline) throw Error('Cannot recover the regular beta baseline.')
    if (baseline) await writeFile(BETA_BASELINE_FILE, baseline)
    else if (env.GITHUB_ENV) await appendFile(env.GITHUB_ENV, 'BETA_BASELINE_FILE=\n')
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await checkBetaPublication(process.env)
  console.log('Beta publication checks passed.')
}
