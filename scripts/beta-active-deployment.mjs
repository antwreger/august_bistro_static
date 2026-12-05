import { uuid } from '../cloudflare/validation.mjs'

const worker = 'https://api.cloudflare.com/client/v4/accounts/ff2059543dc99f502013308f85bf1e21/workers/scripts/august-bistro-beta'

export async function activeBetaBindings(token, fetcher = fetch) {
  async function get(path) {
    const response = await fetcher(worker + path, { headers: { Authorization: 'Bearer ' + token }, redirect: 'error' })
    if (!response.ok) throw Error('Cannot verify the active beta deployment.')
    const body = await response.json()
    if (body.success !== true) throw Error('Cannot verify the active beta deployment.')
    return body.result
  }
  const { deployments } = (await get('/deployments')) || {}
  if (!Array.isArray(deployments) || !deployments.length || deployments.some(deployment => !Number.isFinite(Date.parse(deployment.created_on)))) {
    throw Error('Cannot identify the active beta deployment.')
  }
  const [active, previous] = deployments.toSorted((a, b) => Date.parse(b.created_on) - Date.parse(a.created_on))
  if (previous && Date.parse(active.created_on) === Date.parse(previous.created_on)) {
    throw Error('Cannot identify the active beta deployment.')
  }
  const [version] = Array.isArray(active.versions) ? active.versions : []
  if (active.versions?.length !== 1 || version?.percentage !== 100 || !uuid.test(version.version_id)) {
    throw Error('The active beta must serve one verified Worker version.')
  }
  const result = await get('/versions/' + version.version_id)
  if (result?.id !== version.version_id || !Array.isArray(result.resources?.bindings)) throw Error('Cannot verify the active beta Worker bindings.')
  return Object.fromEntries(result.resources.bindings.filter(binding => binding.type === 'plain_text').map(binding => [binding.name, binding.text]))
}
