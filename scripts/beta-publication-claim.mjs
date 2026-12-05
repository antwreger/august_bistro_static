import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { GithubContent, DASHBOARD_TEST_BRANCH } from '../cloudflare/github-content.mjs'
import { beginReleaseActivation, claimRelease, recordActivationRejection, releaseIsServing, releaseProtocol } from '../cloudflare/publication-release.mjs'
import { uuid } from '../cloudflare/validation.mjs'
import { activeBetaVersion, activateBetaVersion, betaVersion } from './beta-active-deployment.mjs'

const workerName = 'august-bistro-beta'

export function uploadedBetaVersion(output) {
  const uploads = output.trim().split(/\r?\n/).map(line => JSON.parse(line)).filter(entry => entry.type === 'version-upload')
  if (uploads.length !== 1 || uploads[0].version !== 1 || uploads[0].worker_name !== workerName ||
      !uuid.test(uploads[0].version_id || '')) throw Error('Cannot identify the uploaded beta Worker version.')
  return uploads[0].version_id
}

export async function authorizeBetaDeploy(env, config, fetcher = fetch, versionId) {
  const { CMS_RELEASE_ID, CONTENT_COMMIT, CONTENT_FINGERPRINT, CMS_CONTENT_REQUEST_ID, CODE_ONLY, REQUEST_ID,
    BETA_CONTENT_BRANCH, GITHUB_TOKEN, CLOUDFLARE_API_TOKEN } = env
  const codeOnly = CODE_ONLY === 'true'
  const requestId = (codeOnly ? CMS_CONTENT_REQUEST_ID : REQUEST_ID) || ''
  const expected = {
    CMS_PUBLICATION_PROTOCOL: releaseProtocol,
    PUBLISHED_RELEASE_ID: CMS_RELEASE_ID,
    PUBLISHED_REQUEST_ID: requestId,
    PUBLISHED_CONTENT_COMMIT: CONTENT_COMMIT,
    PUBLISHED_CONTENT_FINGERPRINT: CONTENT_FINGERPRINT,
    BETA_CONTENT_BRANCH,
  }
  const matches = bindings => Object.entries(expected).every(([key, value]) => bindings?.[key] === value)
  if (env.VALIDATE_ONLY === 'true' || BETA_CONTENT_BRANCH !== DASHBOARD_TEST_BRANCH ||
      config.name !== workerName || !matches(config.vars)) {
    throw Error('Built Worker does not match the authorized beta release.')
  }
  if (versionId !== undefined) {
    const candidate = await betaVersion(CLOUDFLARE_API_TOKEN, versionId, fetcher)
    if (!candidate.versionMetadata || !matches(candidate.bindings)) throw Error('Uploaded Worker does not match the authorized beta release.')
  }
  const serving = await activeBetaVersion(CLOUDFLARE_API_TOKEN, fetcher)
  const live = { ...serving.bindings, CF_VERSION_METADATA: { id: serving.id } }
  if (live.BETA_CONTENT_BRANCH !== BETA_CONTENT_BRANCH) throw Error('Active Worker uses a different content branch.')
  const git = new GithubContent({
    owner: 'antwreger', repository: 'august_bistro_beta_content', token: GITHUB_TOKEN, branch: BETA_CONTENT_BRANCH, fetch: fetcher,
  })
  await claimRelease(git, { id: CMS_RELEASE_ID, commit: CONTENT_COMMIT, fingerprint: CONTENT_FINGERPRINT,
    requestId, codeOnly, live, versionId })
  return git
}

// Reads only. A missing or malformed activation reply may still become visible after a short delay.
export async function awaitServingRelease(token, release, branch, fetcher = fetch, { attempts = 6, delayMs = 5000, sleep = ms => new Promise(done => setTimeout(done, ms)) } = {}) {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const active = await activeBetaVersion(token, fetcher).catch(() => null)
    if (active?.versionMetadata && uuid.test(active.deploymentId || '') && active.bindings.BETA_CONTENT_BRANCH === branch &&
        releaseIsServing(release, { ...active.bindings, CF_VERSION_METADATA: { id: active.id } })) return active
    if (attempt < attempts) await sleep(delayMs)
  }
  return null
}

const releaseFor = (env, config, id, versionId) => ({
  id, versionId, commit: config.vars.PUBLISHED_CONTENT_COMMIT,
  fingerprint: config.vars.PUBLISHED_CONTENT_FINGERPRINT, requestId: config.vars.PUBLISHED_REQUEST_ID,
})

export async function activateBetaDeploy(env, config, versionId, fetcher = fetch, reconcile = {}) {
  if (!uuid.test(versionId || '')) throw Error('Invalid uploaded Worker version.')
  const { CMS_RELEASE_ID: id, CLOUDFLARE_API_TOKEN: token } = env
  const git = await authorizeBetaDeploy(env, config, fetcher, versionId)
  await beginReleaseActivation(git, id, versionId)
  // Never resend an activation, even if the request reached Cloudflare and the reply did not reach this runner.
  let result
  try {
    result = await activateBetaVersion(token, { id, versionId }, fetcher)
  } catch (error) {
    // The deploy may already be live even when the response is absent or malformed.
    const active = await awaitServingRelease(token, releaseFor(env, config, id, versionId), env.BETA_CONTENT_BRANCH, fetcher, reconcile)
    if (!active) throw error
    return { deploymentId: active.deploymentId, reconciled: true }
  }
  if (result.unconfirmed) {
    const active = await awaitServingRelease(token, releaseFor(env, config, id, versionId), env.BETA_CONTENT_BRANCH, fetcher, reconcile)
    if (!active) throw Error('Cloudflare accepted beta activation ' + result.deploymentId + ' but the version is not serving yet.')
    return { deploymentId: result.deploymentId, activeDeploymentId: active.deploymentId }
  }
  if (result.rejectionStatus) {
    await recordActivationRejection(git, id, versionId, result.rejectionStatus)
    throw Error('Cloudflare explicitly rejected beta activation.')
  }
  return result
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [configPath, outputPath] = process.argv.slice(2)
  const config = JSON.parse(await readFile(configPath, 'utf8'))
  if (outputPath) {
    const versionId = uploadedBetaVersion(await readFile(outputPath, 'utf8'))
    const { deploymentId, reconciled, activeDeploymentId } = await activateBetaDeploy(process.env, config, versionId)
    console.log(reconciled ? 'Verified active beta deployment ' + deploymentId
      : 'Cloudflare accepted beta activation ' + deploymentId + (activeDeploymentId ? '; verified active deployment ' + activeDeploymentId : ''))
  } else {
    // Compatibility for the already installed workflow during a coordinated rollout.
    await authorizeBetaDeploy(process.env, config)
    console.log('Exclusive beta deployment reserved.')
  }
}
