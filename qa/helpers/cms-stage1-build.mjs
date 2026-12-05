import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { buildBeta } from '../../scripts/build-beta.mjs'

export async function buildSnapshot(fixture, ref, expectedFingerprint, root, deployment) {
  for (const key of ['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY']) {
    assert.ok(!process.env[key], `Unset ${key} before starting isolated Git fixtures.`)
  }
  const checkout = join(root, 'content')
  await mkdir(checkout, { recursive: true })
  const git = (...args) => execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8' }).trim()
  git('init', '-b', 'dashboard-test')
  git('config', 'core.hooksPath', '/dev/null')
  git('config', 'commit.gpgsign', 'false')
  git('config', 'user.name', 'August QA')
  git('config', 'user.email', 'qa@example.test')
  assert.equal(git('remote'), '')
  for (const [path, bytes] of fixture.entriesAt(ref)) {
    if (!/^(bottles|content)\//.test(path)) continue
    const target = join(checkout, path)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, bytes, { flag: 'wx' })
  }
  git('add', 'bottles', 'content')
  git('commit', '-m', 'Isolated CMS QA data')
  const result = await buildBeta({
    projectRoot: resolve('.'), contentRoot: checkout, stage: join(root, 'build'),
    expectedCommit: git('rev-parse', 'HEAD'), expectedFingerprint, contentBranch: 'dashboard-test', deployment,
  })
  assert.equal(result.fingerprint, expectedFingerprint)
  return result
}
