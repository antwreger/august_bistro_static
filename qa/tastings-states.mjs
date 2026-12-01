import assert from 'node:assert/strict'
import { mkdtemp, cp, symlink, readFile, writeFile, rm } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const root = process.cwd(), run = promisify(execFile)
const fixture = await mkdtemp(resolve('../../work/tastings-states-'))
try {
  for (const name of ['src', 'astro', 'build', 'astro.config.mjs', 'package.json']) await cp(join(root, name), join(fixture, name), { recursive: true })
  await symlink(join(root, 'node_modules'), join(fixture, 'node_modules'), 'dir')
  const file = join(fixture, 'astro/data/tastings.json')
  const snapshot = JSON.parse(await readFile(file, 'utf8'))
  async function build(items) {
    await writeFile(file, JSON.stringify({ ...snapshot, items }))
    await run(process.execPath, ['node_modules/astro/bin/astro.mjs', 'build', '--config', 'astro.config.mjs'], {
      cwd: fixture, env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', CMS_BUILD_CACHE_DIR: join(fixture, '.astro/cache') }, maxBuffer: 4 * 1024 * 1024,
    })
  }
  await build([])
  const empty = await readFile(join(fixture, 'dist-astro/dryckesprovningar/index.html'), 'utf8')
  assert.ok(empty.includes('Inga kommande provningar just nu'))
  assert.equal((empty.match(/class="news-card"/g) || []).length, 0)
  const items = [...snapshot.items, ...Array.from({ length: 3 }, (_, index) => ({ ...snapshot.items[0], id: `qa-pagination-${index}`, title: `Isolerat sidindelningstest ${index}` }))]
  await build(items)
  const first = await readFile(join(fixture, 'dist-astro/dryckesprovningar/index.html'), 'utf8')
  const second = await readFile(join(fixture, 'dist-astro/dryckesprovningar/sida/2/index.html'), 'utf8')
  assert.equal((first.match(/class="news-card"/g) || []).length, 4)
  assert.equal((second.match(/class="news-card"/g) || []).length, 1)
  assert.ok(first.includes('href="/dryckesprovningar/sida/2"'))
  assert.ok(second.includes('href="/dryckesprovningar"'))
  assert.ok(second.includes('https://augustbistro.se/dryckesprovningar/sida/2'))
  for (const item of items) assert.ok((await readFile(join(fixture, `dist-astro/tasting/${item.id}/index.html`), 'utf8')).includes(item.title))
  console.log('PASS isolated empty source and five-tasting static pagination; original snapshot unchanged')
} finally {
  await rm(fixture, { recursive: true, force: true })
}
