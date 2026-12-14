import test from 'node:test'
import assert from 'node:assert/strict'
import { sanitizeRichTextHtml as browser } from '../src/utils/sanitizeHtml.js'
import { sanitizeRichTextHtml as worker } from '../astro/live/sanitizeHtml.worker.mjs'

test('Worker sanitizer matches DOMPurify for CMS content', () => {
  for (const html of [
    '<p>Text med <strong>fet</strong>, <em>kursiv</em> och <u>under</u></p>',
    '<h2>Rubrik</h2><blockquote>Citat &amp; mer</blockquote><p><br></p>',
    '<p><a href="https://example.com/?a=1&amp;b=2" target="_blank" rel="noopener">länk</a></p>',
    '<p><img src="/images/cms/abc.png" alt="Bild"></p>',
    '<ol><li data-list="bullet">a</li><li data-list="ordered">b</li></ol>',
    '<ul><li>a</li></ul>',
  ]) assert.equal(worker(html), browser(html), html)
})

test('Worker sanitizer never emits scripts, handlers or unsafe addresses', () => {
  for (const html of [
    '<script>alert(1)</script>', '<scr<script>ipt>alert(1)</script>', '<p onclick="x()">a</p>',
    '<img src=x onerror=alert(1)>', '<a href="javascript:alert(1)">a</a>', '<a href="java&#10;script:alert(1)">a</a>',
    '<a href=" javascript:alert(1)">a</a>', '<a href="&#106;avascript:alert(1)">a</a>', '<svg onload=alert(1)><p>a</p></svg>',
    '<iframe src="https://example.com"></iframe>', '<p title=\'"><script>alert(1)</script>\'>a</p>',
    '<!-- <img onerror=1> --><p>a</p>', '<img src="/images/a.png"onerror="alert(1)">', '<p <img src=x onerror=alert(1)>>',
    '<style>body{}</style>', '<p>a', '</p><p>b</p></div>',
  ]) {
    const out = worker(html)
    // Every remaining "<" must open or close an allowed tag with quoted attributes only.
    for (const tag of out.match(/<[^>]*>/g) || []) {
      assert.match(tag, /^<\/?(?:a|blockquote|br|em|h[1-6]|img|li|ol|p|s|span|strong|u|ul)(?: (?:alt|height|href|rel|src|target|title|width)="[^"]*")*>$/, `${html} -> ${out}`)
      assert.doesNotMatch(tag, /(?:href|src)="\s*(?:java|&#)/i, html)
    }
    assert.doesNotMatch(out.replace(/<[^>]*>/g, ''), /[<>]/, html)
  }
})
