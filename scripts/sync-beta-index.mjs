import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LocalCatalogueStore } from './cms/local-store.mjs'
import { GithubContent } from '../cloudflare/github-content.mjs'
import { encode } from '../cloudflare/validation.mjs'

// Administrative migration only. Bottle files and their Git blob revisions
// remain byte-for-byte unchanged. Never silently repairs drift during a save.
export async function syncBetaIndex(git, store) {
  if (store.git(['status','--porcelain','--','bottles','content','media','catalogue.json'])) throw Error('Review uncommitted content before index synchronization.')
  const head=store.head(), rows=await store.list()
  for (const row of rows) store.validate(row)
  const bytes=encode({schemaVersion:2,items:rows})
  const result=await git.commit(snapshot=>{
    if(snapshot.commit!==head) throw Error('Private checkout must match remote main before index synchronization.')
    return [{path:'catalogue.json',expected:snapshot.files.get('catalogue.json')||null,bytes}]
  },'Initialize revision-aware private catalogue index')
  return {...result,count:rows.length}
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  if(!process.argv[2]) throw Error('Usage: node scripts/sync-beta-index.mjs PRIVATE_CHECKOUT')
  const git=new GithubContent({owner:'antwreger',repository:'august_bistro_beta_content',token:process.env.GITHUB_CONTENT_TOKEN})
  console.log(JSON.stringify(await syncBetaIndex(git,new LocalCatalogueStore(process.argv[2])),null,2))
}
