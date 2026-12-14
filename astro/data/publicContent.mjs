// Content for the public pages. Static builds use the bundled snapshot. The live
// view puts one request's published rows in Astro.locals (astro/live/middleware.js).
import { readFile } from 'node:fs/promises'
import { validatePublicCatalogue } from '../../src/utils/publicCatalogue.js'
import defaultCatalogue from './catalogue.json' with { type: 'json' }
import { home, contact, menu } from './siteContent.mjs'
import { news, tastings } from './editorialContent.mjs'

const snapshot = process.env.CMS_CATALOGUE_SNAPSHOT
  ? JSON.parse(await readFile(process.env.CMS_CATALOGUE_SNAPSHOT, 'utf8'))
  : defaultCatalogue
const bundled = {
  home, contact, menu, news, tastings,
  bottles: validatePublicCatalogue(snapshot, { allowEmpty: process.env.CMS_DASHBOARD_TEST === '1' }),
}

export function loadContent(locals) {
  if (locals?.content) return locals.content
  // The live view must never fall back to example data.
  if (import.meta.env?.PUBLIC_CONTENT_SOURCE === 'supabase') throw new Error('Published content is missing.')
  return bundled
}
