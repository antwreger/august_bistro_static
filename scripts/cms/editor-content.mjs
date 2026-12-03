import { validateSiteDocument } from '../../src/utils/siteContent.js'
import { validatePublicNews } from '../../src/utils/publicNews.js'
import { validatePublicTastings } from '../../src/utils/publicTastings.js'

export const documentKeys = ['menu', 'hours', 'contact', 'news', 'tastings']
export function validateCmsDocument(key, value, options) {
  if (!['news', 'tastings'].includes(key)) return validateSiteDocument(key, value, options)
  if (!value || !Array.isArray(value.items)) throw new Error('Ogiltig innehållslista.')
  const items = value.items.map(item => {
    if (!item || typeof item !== 'object') throw new Error('Ogiltigt inlägg.')
    const result = { ...item }
    for (const field of ['content', 'details', 'thumbnail']) if (typeof result[field] === 'string') result[field] = result[field].replaceAll('/_cms/media/', '/images/cms/')
    return result
  })
  const clean = (key === 'news' ? validatePublicNews : validatePublicTastings)({ schemaVersion: 1, items })
  for (const item of clean) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date) || !Number.isFinite(Date.parse(item.date)) || new Date(item.date).toISOString().slice(0, 10) !== item.date) throw new Error('Ange ett giltigt datum.')
    for (const src of imageSources(item)) {
      if (!/^\/images\/(?:[A-Za-z0-9_-]+\.(?:png|webp|jpe?g)|cms\/[a-f0-9]{64}\.(?:png|webp|jpg))$/.test(src)) throw new Error('Använd lokalt uppladdade bilder. Externa eller inbäddade bilder måste importeras först.')
    }
  }
  return { items: clean }
}
export function imageSources(item) {
  const sources = item.thumbnail ? [item.thumbnail] : []
  for (const match of (item.content || item.details || '').matchAll(/<img\b[^>]*\bsrc="([^"]+)"/gi)) sources.push(match[1])
  return sources
}
