// Writes SQL that fills an EMPTY demo database with the repository's sample data.
// Every row passes the database validation; nothing is read from any live system.
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises'
import { createHash, randomUUID } from 'node:crypto'
import { join, extname } from 'node:path'
import { sanitizeRichTextHtml, normalizeRichTextHtml } from '../../src/utils/sanitizeHtml.js'

const out = process.argv[2]
if (!out) throw new Error('Ange en tom arbetskatalog för SQL och bilder.')
const read = async name => JSON.parse(await readFile(new URL(`../../astro/data/${name}.json`, import.meta.url), 'utf8'))
const [catalogue, menu, home, contact, news, tastings] = await Promise.all(
  ['catalogue', 'menu', 'home', 'contact', 'news', 'tastings'].map(read))

await mkdir(join(out, 'media'), { recursive: true })
const media = []
async function image(path) {
  if (!path) return ''
  const file = new URL('../../astro/public' + path, import.meta.url)
  const name = createHash('sha256').update(await readFile(file)).digest('hex') + extname(path)
  await copyFile(file, join(out, 'media', name))
  media.push(name)
  return name
}
// The database accepts only the bare tags and links that the editor produces.
const rich = html => sanitizeRichTextHtml(html).replace(/<a href="([^"]+)"[^>]*>/g, '<a href="$1">')

const categories = new Map()
const drafts = []
for (const item of catalogue.items) {
  categories.set(item.category_id, { id: item.category_id, slug: item.category, name: item.category === 'rum' ? 'Rom' : 'Whisky', sort_order: item.category_sort_order })
  drafts.push({ kind: 'bottle', id: item.id, body: { category_id: item.category_id, name: item.name, description: item.description ?? null,
    price_text: item.price_text, metadata: item.metadata, is_active: true, sort_order: item.sort_order } })
}
drafts.push({ kind: 'menu', id: 'menu', body: { sections: menu.sections.map((section, s) => ({ id: section.id || `s${s}`, title: section.title,
  items: section.items.map((dish, d) => ({ id: dish.id || `s${s}d${d}`, name: dish.name, price: dish.price ?? '', ingredients: dish.ingredients ?? '',
    ...(dish.addons ? { addons: dish.addons } : {}) })) })) } })
drafts.push({ kind: 'hours', id: 'hours', body: { lines: home.hours.lines.filter(line => line.trim()) } })
const { street, postalCode, city, telephone, phoneDisplay, email } = contact
drafts.push({ kind: 'contact', id: 'contact', body: { street, postalCode, city, telephone, phoneDisplay, email } })
for (const [position, item] of news.items.entries()) {
  drafts.push({ kind: 'news', id: String(item.id), body: { title: item.title, date: item.date, excerpt: item.excerpt, content: rich(item.content),
    thumbnail: await image(item.thumbnail), sort_order: position } })
}
for (const [position, item] of tastings.items.entries()) {
  drafts.push({ kind: 'tasting', id: String(item.id), body: { title: item.title, date: item.date, excerpt: item.excerpt, details: rich(normalizeRichTextHtml(item.details)),
    time: item.time, price: Number(item.price), spots: Number(item.spots), thumbnail: await image(item.thumbnail), sort_order: position } })
}

const data = Buffer.from(JSON.stringify({ categories: [...categories.values()], drafts, actor: randomUUID() })).toString('base64')
await writeFile(join(out, 'seed.sql'), `do $seed$
declare j jsonb := convert_from(decode('${data}','base64'),'UTF8')::jsonb;
begin
  perform august.valid(not exists(select from august.drafts) and not exists(select from august.categories)
    and not exists(select from public.august_published));
  insert into august.categories select c.* from jsonb_to_recordset(j->'categories') c(id uuid,slug text,name text,sort_order integer);
  perform august.validate(d.kind,d.body) from jsonb_to_recordset(j->'drafts') d(kind text,id text,body jsonb);
  insert into august.drafts(kind,id,body,revision,dirty) select d.kind,d.id,d.body,1,false from jsonb_to_recordset(j->'drafts') d(kind text,id text,body jsonb);
  insert into august.history(kind,id,revision,body,deleted,actor) select kind,id,revision,body,deleted,(j->>'actor')::uuid from august.drafts;
  insert into public.august_published(kind,id,body) select kind,id,body from (select d.kind,d.id,august.project(d) as body from august.drafts d offset 0) p where body is not null;
  update august.state set draft=1,published=1 where singleton;
end $seed$;
`)
console.log(`${drafts.length} rader, ${media.length} bilder`)
