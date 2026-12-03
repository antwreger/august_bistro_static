import assert from 'node:assert/strict'
import { test } from 'node:test'
import { focusCmsWorkspaceTarget } from '../src/utils/cmsWorkspaceFocus.js'

test('returning to an editor opener scrolls only its workspace and retains safe-area space', () => {
  const original = globalThis.getComputedStyle
  globalThis.getComputedStyle = () => ({ scrollPaddingTop: '16px' })
  try {
    for (const [bounds, expected] of [
      [{ top: 50, bottom: 94 }, -46],
      [{ top: 580, bottom: 624 }, 40],
      [{ top: 100, bottom: 144 }, 0],
    ]) {
      const scrolls = [], focuses = []
      const workspace = {
        getBoundingClientRect: () => ({ top: 80, bottom: 600 }),
        scrollBy: options => scrolls.push(options),
      }
      const target = {
        focus: options => focuses.push(options),
        closest: selector => { assert.equal(selector, '.cms-workspace-scroll'); return workspace },
        getBoundingClientRect: () => bounds,
      }
      focusCmsWorkspaceTarget(target)
      assert.deepEqual(focuses, [{ preventScroll: true }])
      assert.deepEqual(scrolls, expected ? [{ top: expected, behavior: 'instant' }] : [])
    }
  } finally { globalThis.getComputedStyle = original }
})

test('missing openers and controls outside the workspace never scroll the document', () => {
  focusCmsWorkspaceTarget(null)
  let focused = false
  focusCmsWorkspaceTarget({
    focus: options => { assert.deepEqual(options, { preventScroll: true }); focused = true },
    closest: () => null,
  })
  assert.equal(focused, true)
})
