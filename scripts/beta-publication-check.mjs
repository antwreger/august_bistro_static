// CI-only preflight. Token values and private file contents are never printed.
import { writeFile } from 'node:fs/promises'
const { GITHUB_TOKEN, CONTENT_COMMIT, CONTENT_FINGERPRINT, REQUEST_ID, CLOUDFLARE_API_TOKEN } = process.env
if (!/^[a-f0-9]{40}$/.test(CONTENT_COMMIT || '') || !/^[a-f0-9]{64}$/.test(CONTENT_FINGERPRINT || '') || !/^[a-f0-9-]{36}$/.test(REQUEST_ID || '')) throw Error('Invalid workflow inputs.')
const base='https://api.github.com/repos/antwreger/august_bistro_beta_content'
const headers={Authorization:'Bearer '+GITHUB_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'August-Beta-Publisher'}
const repository=await fetch(base,{headers,redirect:'error'}).then(response => { if (!response.ok) throw Error('Cannot verify private content repository.'); return response.json() })
if (!repository.private) throw Error('Content repository must remain private.')
const response=await fetch(base+'/contents/publication/request.json?ref=main',{headers,redirect:'error'})
if (!response.ok) throw Error('Publication request is missing.')
const file=await response.json(), request=JSON.parse(Buffer.from(file.content,'base64').toString('utf8'))
if (request.id !== REQUEST_ID || request.contentCommit !== CONTENT_COMMIT || request.fingerprint !== CONTENT_FINGERPRINT) throw Error('This publication request has been superseded.')
if (process.env.BETA_BASELINE_FILE) {
  const settings=await fetch('https://api.cloudflare.com/client/v4/accounts/ff2059543dc99f502013308f85bf1e21/workers/scripts/august-bistro-beta/settings',{headers:{Authorization:'Bearer '+CLOUDFLARE_API_TOKEN},redirect:'error'}).then(response => { if(!response.ok) throw Error('Cannot verify currently deployed baseline.'); return response.json() })
  if (!settings.success) throw Error('Cannot verify currently deployed baseline.')
  const binding=settings.result.bindings.find(binding=>binding.name==='PUBLISHED_BASELINE')
  if (binding) await writeFile(process.env.BETA_BASELINE_FILE, binding.text)
  else { delete process.env.BETA_BASELINE_FILE; if(process.env.GITHUB_ENV) await import('node:fs/promises').then(fs=>fs.appendFile(process.env.GITHUB_ENV,'BETA_BASELINE_FILE=\n')) }
}
console.log('Private repository and latest publication request verified.')
