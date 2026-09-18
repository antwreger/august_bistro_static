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

  const fragment = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: RICH_TEXT_ALLOWED_TAGS,
    ALLOWED_ATTR: [...RICH_TEXT_ALLOWED_ATTR, 'data-list'],
    RETURN_DOM_FRAGMENT: true,
    ADD_URI_SAFE_ATTR: ['data-list'],
    ALLOW_DATA_ATTR: false,
    ALLOWED_URI_REGEXP: RICH_TEXT_URI_PATTERN,
    FORBID_TAGS: ['script', 'style'],
  })
  for (const list of [...fragment.querySelectorAll('ol')]) {
    if (!list.querySelector('li[data-list]')) continue
    const replacement = list.ownerDocument.createDocumentFragment()
    let group = null
    for (const item of [...list.children]) {
      const tag = item.getAttribute('data-list') === 'bullet' ? 'UL' : 'OL'
      if (!group || group.tagName !== tag) {
        group = list.ownerDocument.createElement(tag)
        replacement.appendChild(group)
      }
      item.removeAttribute('data-list')
      group.appendChild(item)
    }
    list.replaceWith(replacement)
  }
  for (const item of fragment.querySelectorAll('[data-list]')) item.removeAttribute('data-list')
  const container = fragment.ownerDocument.createElement('div')
  container.appendChild(fragment)
  return container.innerHTML.replace(NON_BREAKING_SPACE_PATTERN, ' ')

}

function sanitizeNewsItem(item) {
  if (!item || typeof item !== 'object') {
    return item
  }

  return {
    ...item,
    content: sanitizeRichTextHtml(item.content),
  }
}

export function sanitizeNewsValue(value) {
  return Array.isArray(value) ? value.map(sanitizeNewsItem) : []
}

export function sanitizeTastingValue(value) {
  return Array.isArray(value) ? value.map(item => item && typeof item === 'object'
    ? { ...item, details: sanitizeRichTextHtml(item.details) } : item) : []
}
