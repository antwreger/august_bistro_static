import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { GithubContent } from '../../cloudflare/github-content.mjs'
const encode=value=>new TextEncoder().encode(JSON.stringify(value)+'\n')
const menuPath='content/menu.json', hoursPath='content/hours.json'
const sha=value=>createHash('sha1').update(value).digest('hex')
export function fixture(branch = 'main') {
  const blobs = new Map(), trees = new Map(), commits = new Map(), calls = []
  const state = { private: true, race: null, truncated: false, rejectRef: false, runs: [] }
  const blob = bytes => {
    const id = sha(Buffer.concat([Buffer.from(`blob ${bytes.length}\0`), Buffer.from(bytes)]))
    blobs.set(id, Buffer.from(bytes)); return id
  }
  const tree = files => { const id = sha(JSON.stringify([...files])); trees.set(id, new Map(files)); return id }
  const commit = (treeId, parent = state.head) => {
    const id = sha(JSON.stringify({ treeId, parent, salt: commits.size }))
    commits.set(id, { tree: { sha: treeId }, parents: parent ? [{ sha: parent }] : [], date: new Date().toISOString() }); return id
  }
  state.head = commit(tree(new Map([[menuPath, blob(encode({ title: 'Mat' }))], [hoursPath, blob(encode({ line1: 'Kontakta oss' }))], ['README.md', blob(encode({ untouched: true }))]])), null)
  const currentFiles = () => trees.get(commits.get(state.head).tree.sha)
  state.setFile = (path, value) => {
    const files = new Map(currentFiles()); files.set(path, blob(encode(value)))
    state.head = commit(tree(files))
  }
  const json = (value, status = 200) => Response.json(value, { status })
  const fetcher = async (url, options) => {
    const graph = url === 'https://api.github.com/graphql'
    assert.ok(graph || url.startsWith('https://api.github.com/repos/example/august-content-beta'))
    assert.equal(options.headers.Authorization, 'Bearer fixture-secret')
    assert.equal(options.redirect, 'manual')
    const path = graph ? '/graphql' : url.slice('https://api.github.com/repos/example/august-content-beta'.length)
    const body = options.body ? JSON.parse(options.body) : null
    calls.push({ path, method: options.method, body })
    if (graph) {
      assert.equal(options.method, 'POST')
      assert.match(body.query, /createCommitOnBranch/)
      const { branch: target, expectedHeadOid, fileChanges } = body.variables.input
      assert.deepEqual(target, { repositoryNameWithOwner: 'example/august-content-beta', branchName: branch })
      if (state.race) { const race = state.race; state.race = null; race() }
      if (state.rejectRef || expectedHeadOid !== state.head) return json({ errors: [{ type: 'STALE_DATA' }] })
      const files = new Map(currentFiles())
      for (const { path } of fileChanges.deletions) assert.ok(files.delete(path))
      for (const { path, contents } of fileChanges.additions) files.set(path, blob(Buffer.from(contents, 'base64')))
      state.head = commit(tree(files), expectedHeadOid)
      return json({ data: { createCommitOnBranch: { commit: { oid: state.head } } } })
    }
    if (path.startsWith('/contents/')) {
      const url = new URL(path, 'https://fixture.test'), filePath = url.pathname.slice('/contents/'.length), ref = url.searchParams.get('ref')
      const entry = commits.get(ref), files = entry && trees.get(entry.tree.sha), id = files?.get(filePath)
      return id ? json({ type: 'file', encoding: 'base64', content: blobs.get(id).toString('base64') }) : json({},404)
    }
    if (path.startsWith('/commits?')) {
      const filePath = new URL('https://fixture.test'+path).searchParams.get('path'), entries=[]
      let head=state.head
      while(head && entries.length<20) {
        const entry=commits.get(head), parent=entry.parents[0]?.sha, before=(parent ? trees.get(commits.get(parent).tree.sha).get(filePath) : null) || null, after=trees.get(entry.tree.sha).get(filePath) || null
        if (before!==after) entries.push({sha:head,commit:{committer:{date:entry.date}}})
        head=parent
      }
      return json(entries)
    }
    if (path.includes('/actions/workflows/')) {
      if (path.endsWith('/dispatches')) return new Response(null,{status:204})
      return json({workflow_runs:path.includes('event=') ? [] : state.runs})
    }
    if (!path) return json({ private: state.private, full_name: 'example/august-content-beta' })
    if (path === '/git/ref/heads/' + branch) return json({ object: { sha: state.head } })
    if (options.method === 'GET' && path.startsWith('/git/commits/')) return json(commits.get(path.split('/').at(-1)))
    if (options.method === 'GET' && path.startsWith('/git/trees/')) {
      const id = path.split('/').at(-1).split('?')[0]
      return json({ truncated: state.truncated, tree: [...trees.get(id)].map(([path, sha]) => ({ path, sha, mode: '100644', type: 'blob' })) })
    }
    if (options.method === 'GET' && path.startsWith('/git/blobs/')) return json({ encoding: 'base64', content: blobs.get(path.split('/').at(-1)).toString('base64') })
    throw Error('Unexpected fixture API request: ' + path)
  }
  const client = new GithubContent({ owner: 'example', repository: 'august-content-beta', token: 'fixture-secret', branch, fetch: fetcher })
  const entriesAt = ref => {
    const files = trees.get(commits.get(ref).tree.sha)
    return [...files].map(([path, id]) => [path, Buffer.from(blobs.get(id))])
  }
  return { client, state, calls, files: currentFiles, entriesAt, value: path => JSON.parse(blobs.get(currentFiles().get(path))) }
}
