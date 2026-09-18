import { useEffect } from 'react'

const DEFAULTS = {
  title: 'Whiskeyprovning och Bistro nära Göteborg',
  description:
    'Guidad whiskeyprovning och romprovning, endast en kort bit från Göteborg. God klassisk bistromeny och personlig atmosfär med ett stort utbud av whisky.',
  siteName: 'August Bistro',
  locale: 'sv_SE',
  author: 'August Bistro',
  robots: 'index, follow',
}

function ensureMeta(name, content, property = false) {
  const attr = property ? 'property' : 'name'
  const selector = `meta[${attr}="${name}"]`
  let element = document.head.querySelector(selector)

  if (!content) {
    if (element) {
      document.head.removeChild(element)
    }
    return
  }

  if (!element) {
    element = document.createElement('meta')
    element.setAttribute(attr, name)
    document.head.appendChild(element)
  }

  element.content = content
}

function ensureLink(rel, href) {
  if (!href) return
  let element = document.head.querySelector(`link[rel="${rel}"]`)

  if (!element) {
    element = document.createElement('link')
    element.setAttribute('rel', rel)
    document.head.appendChild(element)
  }

  element.href = href
}

function createCanonicalUrl(rawUrl) {
  if (rawUrl) return rawUrl
  if (typeof window === 'undefined') return 'https://augustbistro.se/'
  return `${window.location.origin}${window.location.pathname}`
}

export default function Seo({
  title,
  description,
  keywords,
  url,
  image,
  type = 'website',
  robots,
  noIndex,
  author,
  twitterCard = 'summary_large_image',
  locale,
  jsonLd,
}) {
  const pageTitle = title
    ? `${title} | August Bistro`
    : DEFAULTS.title
  const pageDescription = description || DEFAULTS.description
  const pageUrl = createCanonicalUrl(url)
  const pageRobots = noIndex ? 'noindex, nofollow' : robots || DEFAULTS.robots
  const pageLocale = locale || DEFAULTS.locale
  const pageAuthor = author || DEFAULTS.author

  useEffect(() => {
    document.title = pageTitle
    document.documentElement.lang = pageLocale.replace('_', '-')

    ensureMeta('description', pageDescription)
    ensureMeta('robots', pageRobots)
    ensureMeta('author', pageAuthor)
    ensureMeta('keywords', keywords)
    ensureMeta('og:title', pageTitle, true)
    ensureMeta('og:description', pageDescription, true)
    ensureMeta('og:type', type, true)
    ensureMeta('og:site_name', DEFAULTS.siteName, true)
    ensureMeta('og:url', pageUrl, true)
    ensureMeta('og:locale', pageLocale, true)
    ensureMeta('twitter:card', twitterCard)
    ensureMeta('twitter:title', pageTitle)
    ensureMeta('twitter:description', pageDescription)
    ensureMeta('twitter:site', DEFAULTS.siteName)

    if (image) {
      ensureMeta('og:image', image, true)
      ensureMeta('twitter:image', image)
    }

    ensureLink('canonical', pageUrl)

    // Handle JSON-LD
    if (jsonLd) {
      const id = 'seo-json-ld'
      let script = document.getElementById(id)
      if (!script) {
        script = document.createElement('script')
        script.id = id
        script.type = 'application/ld+json'
        document.head.appendChild(script)
      }
      script.textContent = JSON.stringify(jsonLd)
    } else {
      document.getElementById('seo-json-ld')?.remove()
    }
    return () => document.getElementById('seo-json-ld')?.remove()
  }, [
    pageTitle,
    pageDescription,
    keywords,
    pageUrl,
    image,
    type,
    pageRobots,
    pageAuthor,
    twitterCard,
    pageLocale,
    jsonLd,
  ])

  return null
}
