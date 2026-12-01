import { readFile } from 'node:fs/promises'
import defaultNews from './news.json' with { type: 'json' }
import defaultTastings from './tastings.json' with { type: 'json' }
import { validatePublicNews } from '../../src/utils/publicNews.js'
import { validatePublicTastings } from '../../src/utils/publicTastings.js'

const staged = process.env.CMS_SITE_SNAPSHOT ? JSON.parse(await readFile(process.env.CMS_SITE_SNAPSHOT, 'utf8')) : null
export const news = { ...defaultNews, items: validatePublicNews({ schemaVersion: 1, items: staged?.news?.items || defaultNews.items }) }
export const tastings = { ...defaultTastings, items: validatePublicTastings({ schemaVersion: 1, items: staged?.tastings?.items || defaultTastings.items }) }
