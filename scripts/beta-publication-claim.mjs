import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { GithubContent, DASHBOARD_TEST_BRANCH } from '../cloudflare/github-content.mjs'
import { claimRelease, releaseProtocol } from '../cloudflare/publication-release.mjs'
import { activeBetaBindings } from './beta-active-deployment.mjs'

export async function authorizeBetaDeploy(env, config, fetcher = fetch) {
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
  if (env.VALIDATE_ONLY === 'true' || BETA_CONTENT_BRANCH !== DASHBOARD_TEST_BRANCH ||
      config.name !== 'august-bistro-beta' || Object.entries(expected).some(([key, value]) => config.vars?.[key] !== value)) {
    throw Error('Built Worker does not match the authorized beta release.')
  }
  const live = await activeBetaBindings(CLOUDFLARE_API_TOKEN, fetcher)
  if (live.BETA_CONTENT_BRANCH !== BETA_CONTENT_BRANCH) throw Error('Active Worker uses a different content branch.')
  const git = new GithubContent({
    owner: 'antwreger', repository: 'august_bistro_beta_content', token: GITHUB_TOKEN, branch: BETA_CONTENT_BRANCH, fetch: fetcher,
  })
  await claimRelease(git, { id: CMS_RELEASE_ID, commit: CONTENT_COMMIT, fingerprint: CONTENT_FINGERPRINT, requestId, codeOnly, live })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const config = JSON.parse(await readFile(process.argv[2], 'utf8'))
  await authorizeBetaDeploy(process.env, config)
  console.log('Exclusive beta deployment reserved.')
}
