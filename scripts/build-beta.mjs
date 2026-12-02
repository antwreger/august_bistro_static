import { execFileSync, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readFile, writeFile, mkdir, cp, rm, realpath } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { imageExtension } from './cms/local-media.mjs'
import { fileURLToPath } from 'node:url'
import { LocalCatalogueStore } from './cms/local-store.mjs'
import { documentKeys, validateCmsDocument, imageSources } from './cms/editor-content.mjs'
import { createPublicCatalogue } from '../src/utils/publicCatalogue.js'
import { fingerprint } from '../cloudflare/validation.mjs'
const run = promisify(execFile)
const json = async path => JSON.parse(await readFile(path, 'utf8'))

export function assertEditorialCounts(baseline, counts, approvedNewsReduction = '') {
  if (approvedNewsReduction && (
    counts.news >= baseline.news || approvedNewsReduction !== `${baseline.news}->${counts.news}`
  )) throw Error('Approved news reduction does not match the deployed and candidate counts.')

  for (const key of ['news', 'tastings']) {
    const reduction = baseline[key] - counts[key]
    if (reduction > Math.max(1, baseline[key] * .2) && !(key === 'news' && approvedNewsReduction)) {
      throw Error('Unexpected editorial shrinkage: ' + key)
    }
  }
}

export async function buildBeta({ projectRoot, contentRoot, stage, expectedCommit, expectedFingerprint, baseline, approvedNewsReduction, build }) {
  if (approvedNewsReduction && (!baseline || !expectedCommit || !expectedFingerprint)) {
    throw Error('A news reduction approval requires a deployed baseline and pinned content.')
  }
  projectRoot = await realpath(projectRoot); contentRoot = await realpath(contentRoot); stage = resolve(stage)
  // Never reuse an existing build directory or overwrite source documentation.
  const { assertSafeBuildOutput } = await import('../build/safe-output.mjs')
  assertSafeBuildOutput(stage)
  const store = new LocalCatalogueStore(contentRoot), commit = store.head()
  if (expectedCommit && commit !== expectedCommit) throw Error('Checkout does not match the requested content commit.')
  if (store.git(['status','--porcelain','--','bottles','content','media'])) throw Error('Private checkout has uncommitted content.')
  const entries = store.git(['ls-tree','-r',commit]).split('\n').map(line => line.match(/^(\d+) (\w+) ([a-f0-9]{40})\t(.+)$/)).filter(Boolean)
  for (const entry of entries) if (/^(bottles|content|media)\//.test(entry[4]) && (entry[1] !== '100644' || entry[2] !== 'blob' || !/^(?:bottles\/[a-f0-9-]{36}\.json|content\/(?:menu|hours|contact|news|tastings)\.json|media\/[a-f0-9]{64}\.(?:png|webp|jpg))$/.test(entry[4]))) throw Error('Unsupported file or symlink in private content.')
  const files = new Map(entries.filter(entry => entry[1] === '100644' && entry[2] === 'blob').map(entry => [entry[4], entry[3]]))
  const contentFingerprint = await fingerprint({ files })
  if (expectedFingerprint && contentFingerprint !== expectedFingerprint) throw Error('Content fingerprint does not match publication request.')
  const rows = await store.list()
  for (const row of rows) store.validate(row)
  const docs = Object.fromEntries(await Promise.all(documentKeys.map(async key => {
    const entry = await store.readDocument(key)
    if (!entry) throw Error('Incomplete private content: ' + key)
    return [key, validateCmsDocument(key, entry.value)]
  })))
  const defaults = Object.fromEntries(await Promise.all(['catalogue','menu','news','tastings'].map(async key => [key, await json(join(projectRoot, 'astro/data', key + '.json'))])))
  baseline ||= { bottles: defaults.catalogue.items.length, menu: defaults.menu.sections.reduce((sum, section) => sum + section.items.length, 0), news: defaults.news.items.length, tastings: defaults.tastings.items.length }
  for (const name of ['bottles','menu','news','tastings']) if (!Number.isInteger(baseline[name]) || baseline[name] < 0 || baseline[name] > 100000) throw Error('Invalid publication baseline.')
  const snapshot = createPublicCatalogue(rows, { source: 'Private beta Git ' + commit, previous: { items: Array(baseline.bottles) } })
  const counts = { bottles: snapshot.items.length, menu: docs.menu.sections.reduce((sum, section) => sum + section.items.length, 0), news: docs.news.items.length, tastings: docs.tastings.items.length }
  if (baseline.menu && counts.menu < baseline.menu * .8) throw Error('Unexpected menu shrinkage.')
  assertEditorialCounts(baseline, counts, approvedNewsReduction)
  await mkdir(stage)
  const publicDir = join(stage,'public'), output = join(stage,'site')
  await cp(join(projectRoot,'astro/public'), publicDir, { recursive: true })
  await rm(join(publicDir,'images/cms'), { recursive: true, force: true })
  await mkdir(join(publicDir,'images/cms'), { recursive: true })
  for (const key of ['news','tastings']) for (const item of docs[key].items) for (const src of imageSources(item)) {
    if (src.startsWith('/images/cms/')) {
      const name = src.slice('/images/cms/'.length), bytes = await readFile(join(contentRoot,'media',name))
      const type = name.endsWith('.jpg') ? 'image/jpeg' : name.endsWith('.png') ? 'image/png' : 'image/webp'
      const extension = imageExtension(bytes,type)
      if (createHash('sha256').update(bytes).digest('hex') + '.' + extension !== name) throw Error('Media hash does not match file contents.')
      await cp(join(contentRoot,'media',name),join(publicDir,src.slice(1)))
    }
    else await readFile(join(publicDir,src.slice(1)))
  }
  const cataloguePath = join(stage,'catalogue.json'), sitePath = join(stage,'site-content.json')
  await writeFile(cataloguePath,JSON.stringify(snapshot))
  await writeFile(sitePath,JSON.stringify(docs))
  const env = { ...process.env, CMS_HOSTED: '1', ASTRO_TELEMETRY_DISABLED: '1', CMS_CATALOGUE_SNAPSHOT: cataloguePath, CMS_SITE_SNAPSHOT: sitePath, CMS_PUBLIC_DIR: publicDir, CMS_BUILD_CACHE_DIR: join(stage,'cache') }
  const buildOperation = build || (async () => run(process.execPath,['node_modules/astro/bin/astro.mjs','build','--config','astro.config.mjs','--outDir',output], { cwd: projectRoot, env, maxBuffer: 4 * 1024 * 1024 }))
  await buildOperation({ output, env, snapshot, docs })
  const catalogueHtml = await readFile(join(output,'dryck/index.html'),'utf8'), menuHtml = await readFile(join(output,'meny/index.html'),'utf8'), homeHtml = await readFile(join(output,'index.html'),'utf8')
  if ((catalogueHtml.match(/data-bottle-id=/g) || []).length !== counts.bottles || (menuHtml.match(/class="dyn-item__title"/g) || []).length !== counts.menu) throw Error('Static HTML does not match saved content counts.')
  const schema = JSON.parse(homeHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] || '{}')
  if (schema.telephone !== docs.contact.telephone || schema.address?.streetAddress !== docs.contact.street) throw Error('Contact metadata does not match saved content.')
  if (!homeHtml.includes('noindex') || !homeHtml.includes('<title>')) throw Error('Missing beta SEO protection.')
  for (const key of ['news','tastings']) for (const item of docs[key].items) await readFile(join(output,key === 'news' ? 'news' : 'tasting',item.id,'index.html'))
  const config = await json(join(projectRoot,'wrangler.beta.jsonc'))
  config.main = join(projectRoot,'cloudflare/worker.mjs')
  config.assets.directory = output
  Object.assign(config.vars,{ PUBLISHED_CONTENT_COMMIT: commit, PUBLISHED_CONTENT_FINGERPRINT: contentFingerprint, PUBLISHED_BASELINE: JSON.stringify(counts) })
  const configPath = join(stage,'wrangler.json')
  await writeFile(configPath,JSON.stringify(config,null,2) + '\n')
  await writeFile(join(stage,'build-manifest.json'),JSON.stringify({ commit, fingerprint: contentFingerprint, counts },null,2) + '\n')
  return { commit, fingerprint: contentFingerprint, counts, configPath, output }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [contentRoot,stage] = process.argv.slice(2)
  if (!contentRoot || !stage) throw Error('Usage: node scripts/build-beta.mjs PRIVATE_CHECKOUT NEW_BUILD_DIRECTORY')
  const baseline = process.env.BETA_BASELINE_FILE ? await json(process.env.BETA_BASELINE_FILE) : undefined
  console.log(JSON.stringify(await buildBeta({ projectRoot: process.cwd(), contentRoot, stage, expectedCommit: process.env.CONTENT_COMMIT, expectedFingerprint: process.env.CONTENT_FINGERPRINT, baseline, approvedNewsReduction: process.env.APPROVED_NEWS_REDUCTION }),null,2))
}
