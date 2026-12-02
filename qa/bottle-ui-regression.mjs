import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { JSDOM } from 'jsdom'
import { build, stop } from 'esbuild'
const directory = await mkdtemp(path.join(tmpdir(), 'august-bottle-ui-'))
const output = path.join(directory, 'ui.mjs')
const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/dryck' })
globalThis.window = dom.window
globalThis.document = dom.window.document
globalThis.HTMLElement = dom.window.HTMLElement
globalThis.IS_REACT_ACT_ENVIRONMENT = true
dom.window.HTMLDialogElement.prototype.showModal = function () { this.open = true }
dom.window.HTMLDialogElement.prototype.close = function () { this.open = false }
const bottle = (id, distillery) => ({ id, revision: 'initial', namn: distillery, destilleri: distillery, ålder: '12', procent: '40%', pris: 25, land: 'Skottland', isActive: true })
globalThis.catalogue = { whiskey: [bottle('a', 'Alpha'), bottle('b', 'Beta')], rums: [] }
globalThis.saveCalls = []
globalThis.failRead = false
globalThis.failSave = false
globalThis.deleteCalls = []
globalThis.failDelete = false
dom.window.confirm = () => true
try {
  await build({ stdin: { contents: `export { default as React, act } from 'react'; export { createRoot } from 'react-dom/client'; export { BrowserRouter } from 'react-router-dom'; export { default as Catalogue } from './src/pages/Dryck.jsx'; export { default as Manager } from './src/components/admin/BottleManager.jsx';`, resolveDir: process.cwd(), loader: 'jsx' }, banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" }, outfile: output, bundle: true, platform: 'node', format: 'esm', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"development"' }, loader: { '.css': 'empty' }, plugins: [{ name: 'local-fixtures', setup(build) {
    build.onResolve({ filter: /^(react|react-dom|react-router-dom)(\/.*)?$/ }, args => ({ path: require.resolve(args.path), external: true }))
    build.onResolve({ filter: /dataProvider$/ }, () => ({ path: 'data', namespace: 'fixture' }))
    build.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: `export async function getBottles() { if(globalThis.failRead) throw Error('load failed'); return globalThis.catalogue }; export async function saveBottle(item) { globalThis.saveCalls.push(item); if(globalThis.failSave) throw Error('Test save failure'); return {...item, revision:'saved'} }; export async function deleteTenantItem(id, revision) { globalThis.deleteCalls.push({id, revision}); if(globalThis.deleteResponse) await globalThis.deleteResponse; if(globalThis.failDelete) throw Error("Test delete failure") };` }))
    build.onResolve({ filter: /\/(Header|Footer|Seo|useFadeOnScroll|useFadeNearHeader|useScrollToMiddle)$/ }, () => ({ path: 'empty', namespace: 'empty' }))
    build.onLoad({ filter: /.*/, namespace: 'empty' }, () => ({ contents: 'export default function Empty() { return null }' }))
  } }] })
  const { React, act, createRoot, BrowserRouter, Catalogue, Manager } = await import(output)
  let root
  async function mount(Component) {
    if (root) await act(() => root.unmount())
    root = createRoot(document.getElementById('root'))
    await act(async () => { root.render(React.createElement(BrowserRouter, null, React.createElement(Component))); await Promise.resolve() })
  }
  async function click(element) { assert.ok(element); await act(async () => { element.click() }) }
  await mount(Catalogue)
  assert.equal(document.querySelectorAll('.dryck-item').length, 2)
  await click([...document.querySelectorAll('.filter-tag')].find(x => x.textContent === 'Alpha'))
  assert.equal(document.querySelectorAll('.dryck-item').length, 1)
  await click([...document.querySelectorAll('.filter-tag')].find(x => x.textContent === 'Beta'))
  assert.equal(document.querySelectorAll('.dryck-item').length, 2)
  assert.equal(new URL(window.location.href).searchParams.getAll('filter').length, 2)
  await mount(Catalogue)
  assert.equal(document.querySelectorAll('.active-filter-chip').length, 2)
  console.log('PASS filter alternatives and URL restoration')
  globalThis.failRead = true
  await mount(Manager)
  assert.ok(document.querySelector('[role="alert"]'))
  assert.ok(![...document.querySelectorAll('button')].some(x => x.textContent.includes('Lägg till ny')))
  globalThis.failRead = false
  await mount(Manager)
  await click(document.querySelector('[aria-label="Redigera"]'))
  assert.ok(document.querySelector('dialog').open)
  globalThis.failSave = true
  await act(async () => { document.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); await Promise.resolve() })
  assert.match(document.querySelector('[role="alert"]').textContent, /Test save failure/)
  assert.ok(document.querySelector('dialog').open)
  globalThis.failSave = false
  await act(async () => { document.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); await Promise.resolve() })
  assert.equal(document.querySelector('dialog'), null)
  assert.equal(globalThis.saveCalls[0].id, 'a')
  assert.equal(globalThis.saveCalls[0].revision, 'initial')
  console.log('PASS failed loads block editing; failed saves retain editor; retry saves one stable ID')
  globalThis.failDelete = true
  let finishDelete
  globalThis.deleteResponse = new Promise(resolve => { finishDelete = resolve })
  await click(document.querySelector('[aria-label="Ta bort"]'))
  assert.deepEqual([...document.querySelectorAll('.bottle-summary h2')].map(heading => heading.textContent), ['Beta'])
  assert.match(document.querySelector('[role="status"]').textContent, /Tar bort Alpha/)
  await act(async () => finishDelete())
  globalThis.deleteResponse = null
  assert.match(document.querySelector('[role="alert"]').textContent, /Test delete failure/)
  assert.equal(document.querySelectorAll('.bottle-summary').length, 2)
  globalThis.failDelete = false
  globalThis.failRead = true
  await click(document.querySelector('[aria-label="Ta bort"]'))
  assert.deepEqual(globalThis.deleteCalls.at(-1), { id: 'a', revision: 'saved' })
  assert.deepEqual([...document.querySelectorAll('.bottle-summary h2')].map(heading => heading.textContent), ['Beta'])
  assert.match(document.querySelector('.tab-btn.active').textContent, /Whiskey \(1\)/)
  assert.equal(document.querySelector('[role="alert"]'), null)
  console.log('PASS deletion removes the card immediately, restores it on failure and keeps it removed on success')
  await act(() => root.unmount())
} finally {
  stop()
  dom.window.close()
  await rm(directory, { recursive: true, force: true })
}
