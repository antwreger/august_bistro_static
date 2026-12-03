import { validateSiteDocument } from '../src/utils/siteContent.js'
export const fail = (status, message) => Object.assign(new Error(message), { status })
export const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
export const documentKeys = ['menu', 'hours', 'contact', 'news', 'tastings']
export const encode = value => new TextEncoder().encode(JSON.stringify(value, null, 2) + '\n')
export const hex = bytes => [...new Uint8Array(bytes)].map(value => value.toString(16).padStart(2, '0')).join('')
export async function blobSha(bytes) {
  const prefix = new TextEncoder().encode(`blob ${bytes.length}\0`), input = new Uint8Array(prefix.length + bytes.length)
  input.set(prefix); input.set(bytes, prefix.length)
  return hex(await crypto.subtle.digest('SHA-1', input))
}
export async function fingerprint(snapshot) {
  const files = [...snapshot.files].filter(([path]) => /^(bottles|content|media)\//.test(path)).sort(([a], [b]) => a.localeCompare(b))
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(files))))
}
export function bottleValue(id, item, current = {}) {
  if (!uuid.test(id) || !item || typeof item.name !== 'string' || !item.name.trim() || !['whiskey', 'rum'].includes(item.category) || typeof item.is_active !== 'boolean' || item.price_text == null || item.price_text === '' || !Number.isFinite(Number(item.price_text)) || Number(item.price_text) < 0 || !item.metadata || typeof item.metadata !== 'object' || Array.isArray(item.metadata)) throw fail(400, 'Kontrollera namn, kategori och pris.')
  const stock = item.metadata.lagerantal
  if (stock !== '' && stock != null && (!Number.isInteger(Number(stock)) || Number(stock) < 0)) throw fail(400, 'Antal på lager måste vara ett heltal som är minst noll.')
  for (const value of Object.values(item.metadata)) if (value != null && !['string', 'number'].includes(typeof value)) throw fail(400, 'Ogiltiga flaskfält.')
  const row = { ...current, id, category: item.category, category_slug: item.category, name: item.name.trim(), description: typeof item.description === 'string' ? item.description : '', price_text: String(item.price_text), is_active: item.is_active, metadata: { ...current.metadata, ...item.metadata } }
  delete row.revision; delete row.metadata['ålder']; delete row.metadata['rökighet']; delete row.metadata['importör']
  return row
}

const tags = new Set(['a','blockquote','br','em','h1','h2','h3','h4','h5','h6','img','li','ol','p','s','span','strong','u','ul'])
const attrs = new Set(['alt','height','href','rel','src','target','title','width','data-list'])
// HTMLRewriter is the Worker's native HTML parser. Build-time DOMPurify is also
// retained. Do not replace either parser with regular-expression sanitization.
export async function sanitize(html) {
  const rewriter = new HTMLRewriter().on('*', { element(element) {
    const tag = element.tagName.toLowerCase()
    if (!tags.has(tag)) { if (['script','style','iframe','object','svg','math','template'].includes(tag)) element.remove(); else element.removeAndKeepContent(); return }
    for (const [name, value] of [...element.attributes]) {
      if (!attrs.has(name) || (['href','src'].includes(name) && !/^(?:\/(?:images\/|_cms\/media\/)|(?:https?|mailto|tel|sms):)/i.test(value))) element.removeAttribute(name)
    }
    if (tag === 'img' && !/^\/(?:images\/|_cms\/media\/)/.test(element.getAttribute('src') || '')) element.remove()
    if (tag === 'a' && element.getAttribute('target') === '_blank') element.setAttribute('rel', 'noopener noreferrer')
  } }).onDocument({ comments(comment) { comment.remove() } })
  return (await rewriter.transform(new Response(html)).text()).replaceAll('/_cms/media/', '/images/cms/')
}
export async function documentValue(key, value, cleanHtml = sanitize, options) {
  if (!documentKeys.includes(key)) throw fail(400, 'Ogiltig innehållstyp.')
  try {
    if (!['news','tastings'].includes(key)) {
      const clean = validateSiteDocument(key, value, options)
      if (key === 'menu' && clean.sections.some(section => !section.id || section.items.some(item => !item.id))) throw Error('Menyns stabila ID:n saknas.')
      return clean
    }
    if (!Array.isArray(value?.items) || value.items.length > 1000) throw Error('Ogiltig innehållslista.')
    const ids = new Set(), items = []
    for (const item of value.items) {
      if (!item || !/^[a-zA-Z0-9_-]+$/.test(String(item.id ?? '')) || ids.has(String(item.id)) || typeof item.title !== 'string' || !item.title.trim()) throw Error('Inläggen måste ha unika ID:n och titlar.')
      ids.add(String(item.id))
      if (typeof item.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.date) || !Number.isFinite(Date.parse(item.date)) || new Date(item.date).toISOString().slice(0,10) !== item.date) throw Error('Ange ett giltigt datum.')
      for (const field of ['excerpt','thumbnail',key === 'news' ? 'content' : 'details']) if (item[field] != null && typeof item[field] !== 'string') throw Error('Ogiltiga textfält.')
      const thumbnail = (item.thumbnail || '').replace('/_cms/media/', '/images/cms/')
      const localImage = /^\/images\/(?:[A-Za-z0-9_-]+\.(?:png|webp|jpe?g)|cms\/[a-f0-9]{64}\.(?:png|webp|jpg))$/
      if (thumbnail && !localImage.test(thumbnail)) throw Error('Använd lokalt uppladdade bilder.')
      const field = key === 'news' ? 'content' : 'details', html = await cleanHtml(item[field] || '')
      for (const match of html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/gi)) if (!localImage.test(match[1])) throw Error('Använd lokalt uppladdade bilder.')
      const clean = { id: String(item.id), title: item.title, date: item.date, excerpt: item.excerpt || '', thumbnail, [field]: html }
      if (key === 'tastings') {
        if (typeof (item.time ?? '') !== 'string' || (item.time && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(item.time))) throw Error('Ange tiden som HH:mm.')
        for (const name of ['price','spots']) if (item[name] != null && item[name] !== '' && (!['number','string'].includes(typeof item[name]) || !String(item[name]).trim() || !Number.isFinite(Number(item[name])) || Number(item[name]) < 0 || (name === 'spots' && !Number.isInteger(Number(item[name]))))) throw Error('Ogiltigt pris eller platsantal.')
        Object.assign(clean, { time: item.time || '', price: item.price ?? '', spots: item.spots ?? '' })
      }
      items.push(clean)
    }
    return { items }
  } catch (error) { throw fail(400, error.message) }
}
export function imageExtension(bytes, type) {
  if (!bytes.length || bytes.length > 1024 * 1024) throw fail(413, 'Bilden får vara högst 1 MB.')
  const ascii = (a,b) => String.fromCharCode(...bytes.subarray(a,b))
  if (type === 'image/png' && bytes.length >= 33 && [137,80,78,71,13,10,26,10].every((v,i) => bytes[i] === v) && ascii(12,16) === 'IHDR') return 'png'
  if (type === 'image/jpeg' && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 && bytes.at(-2) === 255 && bytes.at(-1) === 217) return 'jpg'
  if (type === 'image/webp' && bytes.length >= 20 && ascii(0,4) === 'RIFF' && ascii(8,12) === 'WEBP' && new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(4,true) + 8 === bytes.length && ['VP8 ','VP8L','VP8X'].includes(ascii(12,16))) return 'webp'
  throw fail(415, 'Bilden måste vara PNG, JPEG eller WebP med korrekt filsignatur.')
}
