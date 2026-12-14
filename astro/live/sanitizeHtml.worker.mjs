// Workers have no DOM, so DOMPurify cannot run there. This rebuilds every allowed
// tag from scratch and writes everything else as text. Same allow-list as
// src/utils/sanitizeHtml.js; only the demo Worker build uses this file.
const tags = new Set(['a', 'blockquote', 'br', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'img', 'li', 'ol', 'p', 's', 'span', 'strong', 'u', 'ul'])
const voids = new Set(['br', 'img'])
const attributes = ['alt', 'height', 'href', 'rel', 'src', 'target', 'title', 'width']
const safeUrl = /^(?:\/(?:images\/|_cms\/media\/)|(?:https?|mailto|tel|sms):|data:image\/(?:avif|gif|jpeg|jpg|png|webp);base64,)/i
const escape = value => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const text = value => value.replace(/&(?!(?:[a-z][a-z0-9]*|#\d+|#x[0-9a-f]+);)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const decode = value => value.replace(/&(amp|quot|#39|lt|gt);/g, (_, name) => ({ amp: '&', quot: '"', '#39': "'", lt: '<', gt: '>' }[name]))

const token = /<!--[\s\S]*?(?:-->|$)|<(script|style)\b[\s\S]*?(?:<\/\1\s*>|$)|<(\/?)([a-z][a-z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/gi
const attribute = /([^\s"'=<>\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g

function read(source) {
  const found = {}
  for (const [, name, double, single, bare] of source.matchAll(attribute)) {
    const key = name.toLowerCase()
    if (!Object.hasOwn(found, key)) found[key] = decode(double ?? single ?? bare ?? '')
  }
  return found
}

export function sanitizeRichTextHtml(html, { imageAlt } = {}) {
  if (typeof html !== 'string' || !html.trim()) return ''
  const root = { children: [] }, stack = [root]
  const add = node => stack.at(-1).children.push(node)
  let end = 0
  for (const match of html.matchAll(token)) {
    add(text(html.slice(end, match.index)))
    end = match.index + match[0].length
    const [, , closing, rawName, rest = ''] = match
    const name = rawName?.toLowerCase()
    if (!tags.has(name)) continue
    if (closing) {
      const open = stack.findLastIndex(node => node.name === name)
      if (open > 0) stack.length = open
      continue
    }
    const node = { name, attrs: read(rest), children: [] }
    add(node)
    if (!voids.has(name)) stack.push(node)
  }
  add(text(html.slice(end)))

  const render = node => {
    if (typeof node === 'string') return node
    let { name, attrs, children } = node
    let inner = null
    // Quill stores both list types as <ol> with data-list on the items.
    if (name === 'ol' && children.some(child => child.name === 'li' && child.attrs['data-list'])) {
      const groups = []
      for (const child of children.filter(child => child.name)) {
        const type = child.attrs['data-list'] === 'bullet' ? 'ul' : 'ol'
        if (groups.at(-1)?.type !== type) groups.push({ type, items: [] })
        groups.at(-1).items.push(render(child))
      }
      return groups.map(group => `<${group.type}>${group.items.join('')}</${group.type}>`).join('')
    }
    if (name === 'img' && imageAlt && !attrs.alt?.trim()) attrs = { ...attrs, alt: imageAlt }
    const kept = Object.keys(attrs).filter(key => attributes.includes(key) &&
      // As in DOMPurify: only alt and title are exempt from the address pattern.
      (key === 'alt' || key === 'title' || safeUrl.test(attrs[key])))
      .map(key => ` ${key}="${escape(attrs[key])}"`).join('')
    if (voids.has(name)) return `<${name}${kept}>`
    inner = children.map(render).join('')
    return `<${name}${kept}>${inner}</${name}>`
  }
  return root.children.map(render).join('').replace(/(?:&nbsp;|&#160;|&#xA0;| )/gi, ' ')
}

export function normalizeRichTextHtml(value) {
  if (typeof value !== 'string' || !value.trim()) return ''
  if (/<\/?(?:a|blockquote|br|em|h[1-6]|img|li|ol|p|s|span|strong|u|ul)(?:\s|>|\/)/i.test(value)) return sanitizeRichTextHtml(value)
  return value.split(/\r?\n/).map(line => `<p>${line ? escape(line).replace(/'/g, '&#39;') : '<br>'}</p>`).join('')
}

const items = (list, clean) => Array.isArray(list) ? list.map(clean) : []
export const sanitizeNewsItem = item => item && typeof item === 'object' ? { ...item, content: sanitizeRichTextHtml(item.content) } : item
export const sanitizeNewsItems = list => items(list, sanitizeNewsItem)
export const sanitizeTastingItem = item => item && typeof item === 'object' ? { ...item, details: normalizeRichTextHtml(item.details) } : item
export const sanitizeTastingItems = list => items(list, sanitizeTastingItem)
