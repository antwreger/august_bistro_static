import { readFile } from 'node:fs/promises'
import defaultHome from './home.json' with { type: 'json' }
import defaultMenu from './menu.json' with { type: 'json' }
import defaultContact from './contact.json' with { type: 'json' }
import { validateSiteDocument } from '../../src/utils/siteContent.js'

const staged = process.env.CMS_SITE_SNAPSHOT ? JSON.parse(await readFile(process.env.CMS_SITE_SNAPSHOT, 'utf8')) : null
export const home = { ...defaultHome, hours: validateSiteDocument('hours', staged?.hours || defaultHome.hours) }
export const menu = { ...defaultMenu, ...validateSiteDocument('menu', staged?.menu || defaultMenu) }
export const contact = validateSiteDocument('contact', staged?.contact || defaultContact)
