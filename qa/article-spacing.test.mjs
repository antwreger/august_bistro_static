import assert from 'node:assert/strict'
import test from 'node:test'
import { formatArticleHtml } from '../src/utils/articleHtml.js'

test('article rendering marks blank spacer paragraphs without removing text or line breaks', () => {
  const html = '<p>Första stycket</p><p><br></p><p>Text<br></p><p>Fortsättning<br>på ny rad</p><p> </p>'
  const result = formatArticleHtml(html)
  assert.equal((result.match(/class="article-paragraph-break"/g) || []).length, 2)
  assert.ok(result.includes('<p>Första stycket</p>'))
  assert.ok(result.includes('<p>Text<br></p>'))
  assert.ok(result.includes('<p>Fortsättning<br>på ny rad</p>'))
})

test('article formatting preserves lists, media and links while retaining the existing heading hierarchy', () => {
  const html = '<h1>Rubrik</h1><p><strong>Innehåll</strong> <a href="mailto:info@example.com">Kontakt</a></p><ul><li>Första</li></ul><p><img src="/images/example.png" alt="Bild"></p>'
  assert.equal(formatArticleHtml(html), html.replace('<h1>', '<h2>').replace('</h1>', '</h2>'))
})
