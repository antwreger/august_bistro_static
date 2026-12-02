// Input has already been sanitized. Mark only genuinely empty paragraphs so
// editorial blank lines can share the same spacing as normal paragraph gaps.
// Persisted content is left intact; text ending in a <br> must remain visible.
export function formatArticleHtml(html) {
  return html
    .replace(/<(\/?)(h1)(?=[\s>])/gi, '<$1h2')
    .replace(/<p>\s*(?:<br\s*\/?>\s*)?<\/p>/gi,
      '<p class="article-paragraph-break" aria-hidden="true"></p>')
}
