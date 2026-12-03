import { readFile } from 'node:fs/promises'
import defaultHome from './home.json' with { type: 'json' }
import defaultMenu from './menu.json' with { type: 'json' }
import defaultContact from './contact.json' with { type: 'json' }
import { validateSiteDocument } from '../../src/utils/siteContent.js'

const staged = process.env.CMS_SITE_SNAPSHOT ? JSON.parse(await readFile(process.env.CMS_SITE_SNAPSHOT, 'utf8')) : null
const options = { allowEmpty: process.env.CMS_DASHBOARD_TEST === '1' }
export const home = { ...defaultHome, hours: validateSiteDocument('hours', staged?.hours || defaultHome.hours, options) }
export const menu = { ...defaultMenu, ...validateSiteDocument('menu', staged?.menu || defaultMenu, options) }
export const contact = validateSiteDocument('contact', staged?.contact || defaultContact, options)
