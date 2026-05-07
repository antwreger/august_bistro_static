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
  }).replace(NON_BREAKING_SPACE_PATTERN, ' ')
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
