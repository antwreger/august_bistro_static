import DOMPurify from 'isomorphic-dompurify'

const RICH_TEXT_ALLOWED_TAGS = [
  'a',
  'blockquote',
  'br',
  'em',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'img',
  'li',
  'ol',
  'p',
  's',
  'span',
  'strong',
  'u',
  'ul',
]

const RICH_TEXT_ALLOWED_ATTR = [
  'alt',
  'height',
  'href',
  'rel',
  'src',
  'target',
  'title',
  'width',
]

const RICH_TEXT_URI_PATTERN =
  /^(?:(?:https?|mailto|tel|sms):|data:image\/(?:avif|gif|jpeg|jpg|png|webp);base64,)/i

const NON_BREAKING_SPACE_PATTERN = /(?:&nbsp;|&#160;|&#xA0;|\u00a0)/gi
const EMPTY_PARAGRAPH_PATTERN = /<p>\s*<\/p>/gi
const RICH_TEXT_ELEMENT_PATTERN =
  /<\/?(?:a|blockquote|br|em|h[1-6]|img|li|ol|p|s|span|strong|u|ul)(?:\s|>|\/)/i

function escapeHtml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function sanitizeRichTextHtml(html) {
  if (typeof html !== 'string' || !html.trim()) {
    return ''
  }

  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: RICH_TEXT_ALLOWED_TAGS,
    ALLOWED_ATTR: RICH_TEXT_ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    ALLOWED_URI_REGEXP: RICH_TEXT_URI_PATTERN,
    FORBID_TAGS: ['script', 'style'],
  })
    .replace(NON_BREAKING_SPACE_PATTERN, ' ')
    .replace(EMPTY_PARAGRAPH_PATTERN, '<p><br></p>')
}

export function sanitizeNewsItem(item) {
  if (!item || typeof item !== 'object') {
    return item
  }

  return {
    ...item,
    content: sanitizeRichTextHtml(item.content),
  }
}

export function sanitizeNewsItems(items) {
  return Array.isArray(items) ? items.map(sanitizeNewsItem) : []
}

export function normalizeRichTextHtml(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return ''
  }

  if (RICH_TEXT_ELEMENT_PATTERN.test(value)) {
    return sanitizeRichTextHtml(value)
  }

  return value
    .split(/\r?\n/)
    .map((line) => `<p>${line ? escapeHtml(line) : '<br>'}</p>`)
    .join('')
}

export function sanitizeTastingItem(item) {
  if (!item || typeof item !== 'object') {
    return item
  }

  return {
    ...item,
    details: normalizeRichTextHtml(item.details),
  }
}

export function sanitizeTastingItems(items) {
  return Array.isArray(items) ? items.map(sanitizeTastingItem) : []
}
