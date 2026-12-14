import { createHash } from 'node:crypto'
import { isDeepStrictEqual as equal } from 'node:util'
import { apiItemToBottleUi, bottleUiToApiItem } from '../../src/utils/bottleData.js'
import { validateSiteDocument } from '../../src/utils/siteContent.js'
import { sanitizeRichTextHtml } from '../../src/utils/sanitizeHtml.js'

export const hash = data => createHash('sha256').update(data).digest('hex')
export function reject(status = 400, message = 'Kontrollera innehållet.', challenge) {
  throw Object.assign(new Error(message), { status, challenge })
}
function conflict() { reject(409, 'Versionen har ändrats. Kontrollera senaste versionen innan du sparar.') }
const kinds = { bottles: 'bottle', hours: 'hours', contact: 'contact', menu: 'menu', news: 'news', tastings: 'tasting' }
const list = kind => kind === 'news' || kind === 'tasting'
const revision = rows => hash(JSON.stringify(rows.map(r => [r.id, r.revision]).sort()))
const version = row => row.id + ':' + row.revision

function documentValue(kind, rows) {
  const active = rows.filter(r => !r.deleted)
  if (list(kind)) return { items: active.sort((a,b) => (a.body.sort_order ?? -1) - (b.body.sort_order ?? -1) ||
    b.body.date.localeCompare(a.body.date) || a.id.localeCompare(b.id)).map(({id, body}) => ({
    ...body, id, ...(body.thumbnail ? { thumbnail: '/images/cms/' + body.thumbnail } : {}),
  })) }
  const body = active[0]?.body
  if (kind === 'hours') {
    const lines = body?.lines || []
    return { lines, line1: lines[0] || '', line2: lines[1] || '', line3: lines[2] || '', extraLines: lines.slice(3) }
  }
  return body || (kind === 'menu' ? { sections: [] } : validateSiteDocument('contact', {
    street:'', postalCode:'', city:'', telephone:'', phoneDisplay:'', email:'',
  }, {allowEmpty:true}))
}

// Managers send their current list. Convert it to one ID-scoped operation, never replace the list.
function articleChange(kind, rows, items) {
  if (!Array.isArray(items)) reject()
  const before = new Map(documentValue(kind, rows).items.map(item => [item.id, item]))
  const after = new Map()
  for (const item of items) {
    if (typeof item?.id !== 'string' || after.has(item.id)) reject()
    const field = kind === 'news' ? 'content' : 'details'
    const copy = { ...item, [field]: item[field]?.replaceAll('/_cms/media/', '/images/cms/') }
    if (copy.thumbnail) copy.thumbnail = copy.thumbnail.replace(/^\/_cms\/media\//, '/images/cms/')
    after.set(item.id, copy)
  }
  const changed = [...new Set([...before.keys(), ...after.keys()])].filter(id => !equal(before.get(id), after.get(id)))
  if (changed.length !== 1) reject(400, 'Spara en post i taget.')
  const [id] = changed
  if (!after.has(id)) return { id, action: 'delete' }
  const body = { ...after.get(id) }
  delete body.id
  if (body.thumbnail) body.thumbnail = body.thumbnail.replace(/^\/images\/cms\//, '')
  const field = kind === 'news' ? 'content' : 'details'
  body[field] = sanitizeRichTextHtml(body[field]).replace(/<a href="([^"]+)"[^>]*>/g, '<a href="$1">')
  return { id, body, action: 'save' }
}

function bottleBody(item, old, categories) {
  const category = categories.find(c => c.slug === item?.category && c.slug !== 'gin')
  if (!category || !item.metadata) reject()
  const body = { ...item }
  delete body.category
  body.category_id = category.id
  body.sort_order = old?.sort_order ?? 0
  if (!old) return body
  // Preserve nulls, spelling, types and optional fields that the form normalises.
  const baseline = bottleUiToApiItem(apiItemToBottleUi(old), category.slug)
  body.metadata = { ...old.metadata }
  for (const [key, value] of Object.entries(item.metadata)) {
    if (value === baseline.metadata[key] || (key === 'lagerantal' && String(value) === String(baseline.metadata[key]))) continue
    const alias = { alder:'ålder', rokighet:'rökighet', importor:'importör' }[key]
    body.metadata[alias && Object.hasOwn(old.metadata, alias) ? alias : key] = value
  }
  if (body.price_text === baseline.price_text) body.price_text = old.price_text
  if (body.description === baseline.description) {
    if (Object.hasOwn(old, 'description')) body.description = old.description
    else delete body.description
  }
  return body
}

export async function content({ path, method, params, data, headers, rpc, snapshot, res }) {
  const byKind = kind => snapshot.rows.filter(r => r.kind === kind)
  const bottle = row => ({ ...row.body, id: row.id, revision: String(row.revision),
    category: snapshot.categories.find(c => c.id === row.body.category_id)?.slug })
  if (method === 'GET' && path === '/revisions') return {
    pending:false, running:false, concurrentWrites:true,
    revisions:Object.fromEntries(Object.entries(kinds).map(([key,kind]) => [key,revision(byKind(kind))])),
  }
  if (method === 'GET' && path === '/items') {
    const rows = byKind('bottle')
    res.setHeader('X-CMS-Read-Revision', revision(rows))
    return rows.filter(r => !r.deleted).map(bottle)
  }
  if (method === 'GET' && path === '/items/deleted') {
    const history = await rpc('versions', {p_kind:'bottle'})
    return byKind('bottle').filter(r => r.deleted).map(row => {
      const prev = history.find(h => h.id === row.id && h.revision < row.revision && !h.deleted)
      const deletion = history.find(h => h.id === row.id && h.revision === row.revision)
      if (!prev || !deletion) conflict()
      return { ...bottle(row), deletedAt:deletion.recorded_at, restoreCommit:version(prev)+':'+row.revision }
    })
  }
  const match = /^\/(items|content)\/([a-z0-9-]+)(?:\/(history|restore))?$/.exec(path)
  if (!match) reject(404)
  const [, resource, key, sub] = match
  const individual = resource === 'items'
  const kind = individual ? 'bottle' : kinds[key]
  if (!individual && (!Object.hasOwn(kinds,key) || kind === 'bottle')) reject(404)
  const rows = byKind(kind).filter(r => !individual || r.id === key)
  const view = group => individual ? bottle(group[0]) : documentValue(kind, group)
  if (method === 'GET' && !sub) return individual
    ? { item: rows.length && !rows[0].deleted ? bottle(rows[0]) : null }
    : { value:view(rows), revision:revision(rows) }

  let action, id, body, restore
  if ((sub === 'history' && method === 'GET') || (sub === 'restore' && method === 'POST')) {
    const versions = (await rpc('versions',{p_kind:kind})).filter(h => !individual || h.id === key)
    const target = sub === 'history' ? params.get('version') : data.commit
    if (!target && sub === 'history') return versions.map(h => {
      const current = rows.some(r => r.id === h.id && r.revision === h.revision)
      const label = list(kind) ? h.body.title + ' · ' + (h.deleted ? 'Borttagen' : current ? 'Aktuell' : 'Tidigare version') : undefined
      return { current, label, date:h.recorded_at, commit:version(h), restorable:!h.deleted }
    })
    const removed = individual && rows[0]?.deleted && sub === 'restore' && data.revision === null
    const selected = versions.find(h => !h.deleted && version(h)+(removed ? ':'+rows[0].revision : '') === target)
    if (!selected) conflict()
    id = selected.id
    const current = rows.find(r => r.id === id)
    if (!current) conflict()
    if (method === 'GET') return {current:view([current]), value:view([selected]), revision:String(current.revision)}
    if (!removed && data.revision !== String(current.revision)) conflict()
    action = 'restore'
    restore = selected.revision
    body = selected.body
  } else if (!sub && individual && ['PUT','DELETE'].includes(method)) {
    id = key
    action = method === 'DELETE' ? 'delete' : 'save'
    const expected = method === 'DELETE' ? headers['if-match'] : data.revision
    if (expected !== (rows.length ? String(rows[0].revision) : null)) conflict()
    if (method === 'PUT') body = bottleBody(data.item, rows[0]?.body, snapshot.categories)
  } else if (!sub && method === 'PUT' && !individual) {
    if (data.revision !== revision(rows)) conflict()
    if (list(kind)) {
      ({action,id,body} = articleChange(kind, rows, data.value?.items))
    } else {
      action = 'save'
      id = kind
      try { body = validateSiteDocument(kind,data.value) } catch (error) { reject(400,error.message) }
      if (kind === 'hours') body = { lines:body.lines }
    }
  } else reject(404)
  const existing = rows.find(r => r.id === id)
  const result = await rpc('commit', {p_op:headers['x-cms-operation'],p_action:action,p_kind:kind,p_id:id,
    p_expected:existing?.revision ?? 0,p_body:action === 'save' ? body : undefined,p_restore:restore,p_ack:data.ack})
  if (result.state === 'cancelled') conflict()
  if (individual) return { id, revision:String(result.revision) }
  const next = [...rows.filter(r => r.id !== id),{id,body,revision:result.revision,deleted:action === 'delete'}]
  return {value:view(next),revision:revision(next)}
}
