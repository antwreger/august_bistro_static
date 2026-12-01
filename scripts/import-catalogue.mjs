import { readFile, writeFile, rename, mkdir } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { createPublicCatalogue } from '../src/utils/publicCatalogue.js'

const args = process.argv.slice(2)
const option = name => { const index = args.indexOf(name); return index < 0 ? undefined : args[index + 1] }
const input = option('--input')
if (!input || option('--url')) throw new Error('Provide --input <local public JSON export>. This one-time import does not connect to any API or database.')
const output = resolve(option('--output') || 'astro/data/catalogue.json')
const rows = JSON.parse(await readFile(input, 'utf8'))
const source = option('--source') || 'local public catalogue import'
if (/https?:\/\/[^\s/@:]+:[^\s/@]+@/.test(source)) throw new Error('Source provenance must not contain credentials.')
let previous
try { previous = JSON.parse(await readFile(output, 'utf8')) } catch (error) { if (error.code !== 'ENOENT') throw error }
const snapshot = createPublicCatalogue(rows, { source, previous, allowCountChange: args.includes('--allow-count-change') })
await mkdir(dirname(output), { recursive: true })
const temporary = output + '.tmp'
await writeFile(temporary, JSON.stringify(snapshot, null, 2) + '\n')
await rename(temporary, output)
console.log(`Imported ${snapshot.counts.whiskey} whiskey and ${snapshot.counts.rums} rum. Other categories omitted: ${snapshot.counts.excludedOtherCategories}. Local JSON only; no API, database or CMS writes performed.`)
