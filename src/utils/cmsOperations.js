const storagePrefix = 'august-cms-operations-v1'
let storageKey = null
const scopePattern = /^(?:bottles\/[a-f0-9-]{36}|menu|hours|contact|news|tastings|media)$/
const uuidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const empty = []
let entries
const listeners = new Set()

function storage() {
  try { return globalThis.sessionStorage } catch { return null }
}
function initialize() {
  if (entries) return
  try {
    const saved = JSON.parse((storageKey && storage()?.getItem(storageKey)) || '[]')
    entries = saved.filter(item => uuidPattern.test(item.id) && scopePattern.test(item.scope))
      .map(({ id, scope, label }) => ({ id, scope, label: typeof label === 'string' ? label.slice(0, 120) : undefined, state: 'unknown' }))
  } catch { entries = [] }
}
function update(next, requireStorage = false) {
  try {
    const target = storage()
    if ((!target || !storageKey) && requireStorage) throw Error()
    if (storageKey) target?.setItem(storageKey, JSON.stringify(next.map(({ id, scope, label }) => ({ id, scope, label }))))
  } catch {
    if (requireStorage) throw new Error('Webbläsaren kan inte spara status för åtgärden. Kontrollera webbläsarens inställningar.')
  }
  entries = next
  for (const listener of listeners) listener()
}
export function operationScope(path) {
  const match = /^\/(items|content)\/([^/]+)(?:\/restore)?$/.exec(path)
  if (match) return match[1] === 'items' ? 'bottles/' + match[2] : match[2]
  return path === '/media' ? 'media' : null
}
export function selectCmsOperationsOwner(owner) {
  const key = owner ? `${storagePrefix}:${owner}` : null
  if (key === storageKey) return
  storageKey = key
  entries = undefined
  for (const listener of listeners) listener()
}
export function getCmsOperations() { initialize(); return entries }
export const getServerCmsOperations = () => empty
export function subscribeCmsOperations(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export function startCmsOperation(scope, label) {
  if (getCmsOperations().some(entry => entry.scope === scope)) {
    throw new Error('En åtgärd för samma innehåll pågår eller väntar på besked.')
  }
  const id = crypto.randomUUID()
  update([...entries, { scope, id, label: label?.slice(0, 120), state: 'running' }], true)
  return id
}
export function markCmsOperationUnknown(id) {
  update(getCmsOperations().map(entry => entry.id === id ? { ...entry, state: 'unknown' } : entry))
}
export function finishCmsOperation(id) {
  update(getCmsOperations().filter(entry => entry.id !== id))
}
