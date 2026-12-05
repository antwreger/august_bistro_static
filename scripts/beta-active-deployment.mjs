import { uuid } from '../cloudflare/validation.mjs'
import { activationRejected } from '../cloudflare/publication-release.mjs'

const worker = 'https://api.cloudflare.com/client/v4/accounts/ff2059543dc99f502013308f85bf1e21/workers/scripts/august-bistro-beta'

async function readBeta(token, path, fetcher) {
  const response = await fetcher(worker + path, {
    headers: { Authorization: 'Bearer ' + token }, redirect: 'error', signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) throw Error('Cannot verify the active beta deployment.')
  const body = await response.json()
  if (body.success !== true) throw Error('Cannot verify the active beta deployment.')
  return body.result
}

export async function betaVersion(token, versionId, fetcher = fetch) {
  if (!uuid.test(versionId || '')) throw Error('Invalid beta Worker version.')
  const result = await readBeta(token, '/versions/' + versionId, fetcher)
  if (result?.id !== versionId || !Array.isArray(result.resources?.bindings)) throw Error('Cannot verify the active beta Worker bindings.')
  const bindings = result.resources.bindings
  return {
    id: versionId,
    bindings: Object.fromEntries(bindings.filter(binding => binding.type === 'plain_text').map(binding => [binding.name, binding.text])),
    versionMetadata: bindings.some(binding => binding.type === 'version_metadata' && binding.name === 'CF_VERSION_METADATA'),
  }
}

export async function activeBetaVersion(token, fetcher = fetch) {
  const { deployments } = (await readBeta(token, '/deployments', fetcher)) || {}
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
  return { ...await betaVersion(token, version.version_id, fetcher), deploymentId: active.id }
}

export async function activeBetaBindings(token, fetcher = fetch) {
  return (await activeBetaVersion(token, fetcher)).bindings
}

export async function activateBetaVersion(token, { id, versionId }, fetcher = fetch) {
  const response = await fetcher(worker + '/deployments', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      strategy: 'percentage', versions: [{ version_id: versionId, percentage: 100 }],
      annotations: { 'workers/message': 'CMS beta release ' + id },
    }),
  })
  let body
  try {
    body = await response.json()
  } catch (error) {
    console.error('Unconfirmed activation reply: ' + JSON.stringify({ status: response.status, bodyType: 'unparseable' }))
    throw error
  }
  if (activationRejected(response.status) && body.success === false && body.result == null &&
      Array.isArray(body.errors) && body.errors.length && body.errors.every(error => error?.code === 10000)) {
    return { rejectionStatus: response.status }
  }
  const delivered = body.result?.versions
  // Observed on the beta 2026-12-05: Cloudflare replies with only the new deployment ID.
  // Acceptance is not confirmation, so the caller verifies the exact serving version by reading.
  if (response.ok && body.success === true && uuid.test(body.result?.id || '') && delivered === undefined) {
    return { deploymentId: body.result.id, unconfirmed: true }
  }
  if (!response.ok || body.success !== true || !uuid.test(body.result?.id || '') ||
      !Array.isArray(delivered) || delivered.length !== 1 || delivered[0]?.version_id !== versionId ||
      delivered[0]?.percentage !== 100) {
    // Evidence for the reply contract. The summary holds no tokens, bindings or content.
    console.error('Unconfirmed activation reply: ' + JSON.stringify(describeActivationReply(response.status, body, versionId)))
    throw Error('Cloudflare did not confirm the requested activation.')
  }
  return { deploymentId: body.result.id }
}

const typeOf = value => value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value

export function describeActivationReply(status, body, versionId) {
  const result = body?.result, versions = result?.versions
  return {
    status,
    bodyType: typeOf(body),
    success: typeOf(body?.success) === 'boolean' ? body.success : typeOf(body?.success),
    errorCodes: Array.isArray(body?.errors) ? body.errors.map(error => Number.isInteger(error?.code) ? error.code : typeOf(error?.code)).slice(0, 10) : typeOf(body?.errors),
    resultType: typeOf(result),
    resultKeys: result && typeof result === 'object' && !Array.isArray(result) ? Object.keys(result).sort().slice(0, 20) : [],
    idType: typeOf(result?.id),
    idMatchesUuidPattern: uuid.test(result?.id || ''),
    idVersionDigit: typeof result?.id === 'string' && result.id.length === 36 ? result.id[14] : null,
    versionsType: typeOf(versions),
    versions: Array.isArray(versions) ? versions.slice(0, 5).map(entry => ({
      keys: entry && typeof entry === 'object' ? Object.keys(entry).sort().slice(0, 10) : [],
      versionMatches: entry?.version_id === versionId,
      percentageType: typeOf(entry?.percentage),
      percentage: typeof entry?.percentage === 'number' ? entry.percentage : null,
    })) : [],
  }
}
