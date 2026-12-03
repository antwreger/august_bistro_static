import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

export async function validatePublicationOutput(output, counts, docs) {
  const catalogueHtml = await readFile(join(output, 'dryck/index.html'), 'utf8')
  if ((catalogueHtml.match(/data-bottle-id=/g) || []).length !== counts.bottles) {
    throw Error('Built catalogue does not match the saved bottles.')
  }
  if (!docs.menu) return
  const menuHtml = await readFile(join(output, 'meny/index.html'), 'utf8')
  if ((menuHtml.match(/class="dyn-item__title"/g) || []).length !== counts.menu) {
    throw Error('Built menu does not match the saved content.')
  }
  const homeHtml = await readFile(join(output, 'index.html'), 'utf8')
  const schema = JSON.parse(homeHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] || '{}')
  if (schema.telephone !== docs.contact.telephone || schema.address?.streetAddress !== docs.contact.street) {
    throw Error('Built contact metadata does not match the saved content.')
  }
  for (const [key, path] of [['news', 'news'], ['tastings', 'tasting']]) {
    for (const item of docs[key]?.items || []) await readFile(join(output, path, item.id, 'index.html'))
  }
  return homeHtml
}
