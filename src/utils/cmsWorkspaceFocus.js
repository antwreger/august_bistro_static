// Keep focus restoration inside the workspace; Safari must not scroll the page
// (and its safe-area header) when returning from an editor or preview.
export function focusCmsWorkspaceTarget(target) {
  if (!target) return
  target.focus({ preventScroll: true })
  const workspace = target.closest('.cms-workspace-scroll')
  if (!workspace) return

  const viewport = workspace.getBoundingClientRect()
  const bounds = target.getBoundingClientRect()
  const padding = parseFloat(getComputedStyle(workspace).scrollPaddingTop) || 0
  const top = viewport.top + padding
  const bottom = viewport.bottom - padding
  const delta = bounds.top < top ? bounds.top - top
    : bounds.bottom > bottom ? bounds.bottom - bottom : 0
  if (delta) workspace.scrollBy({ top: delta, behavior: 'instant' })
}
