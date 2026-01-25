import { useEffect } from 'react'

export default function useScrollToMiddle() {
  useEffect(() => {
    const links = Array.from(document.querySelectorAll('a[href^="#"]'))
    if (!links.length) return

    const customScrollRules = {
      '#meny': { behavior: 'smooth', block: 'start', offset: 80 },
      '#about': { behavior: 'smooth', block: 'start', offset: 80 },
      '#findus': { behavior: 'smooth', block: 'start', offset: 80 },
      '#booking-form': { behavior: 'smooth', block: 'start', offset: 80 },
    }

    function scrollToId(id) {
      if (!id || !id.startsWith('#')) return false
      if (id.startsWith('#/')) return false // HashRouter route, not a DOM id

      const target = document.querySelector(id)
      if (!target) return false

      const rule = customScrollRules[id]
      if (rule && rule.block === 'start' && rule.offset) {
        const rect = target.getBoundingClientRect()
        const scrollTop = window.scrollY + rect.top - rule.offset
        window.scrollTo({ top: scrollTop, behavior: rule.behavior })
      } else {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }

      return true
    }

    function parseHrefToAnchorId(href) {
      // supports:
      //  - "#meny"
      //  - "#/#meny" (go home then scroll)
      // rejects:
      //  - "#/dryckesprovningar" (router route)
      if (!href || !href.startsWith('#')) return null

      if (href.startsWith('#/#')) {
        return `#${href.slice(3)}` // "#/#meny" -> "#meny"
      }

      if (href.startsWith('#/')) {
        return null
      }

      return href // "#meny"
    }

    // We use event delegation on the document to avoid attaching
    // listeners to individual links (which can cause leaks if nodes are replaced).
    function onClick(event) {
      // Find the closest anchor tag
      const link = event.target.closest('a[href^="#"]')
      if (!link) return

      const href = link.getAttribute('href')
      const targetId = parseHrefToAnchorId(href)

      // Not an in-page anchor we manage => do nothing
      if (!targetId) return

      // If it's "#/#meny", we handle cross-route logic
      if (href && href.startsWith('#/#')) {
        event.preventDefault()

        const currentHash = window.location.hash
        // If we are already on the home root (e.g. "#/" or "#/#something")
        // we can scroll immediately.
        const isHomeRoute =
          currentHash === '#/' ||
          currentHash === '' ||
          currentHash.startsWith('#/#')

        if (isHomeRoute) {
          scrollToId(targetId)
          // Update URL only if it changed, to avoid pushing duplicates or no-op
          if (currentHash !== href) {
            window.history.pushState(null, '', href)
          }
        } else {
          // We are on another route (e.g. #/dryckesprovningar), so navigate to home
          // The onHashChange listener will pick this up after the router switches page
          window.location.hash = href
        }
        return
      }

      // Same-page anchor (traditional #id): smooth scroll now
      event.preventDefault()
      if (scrollToId(targetId)) {
        window.history.pushState(null, '', targetId)
      }
    }

    function onHashChange() {
      const hash = window.location.hash
      const id = parseHrefToAnchorId(hash)
      if (!id) return

      setTimeout(() => {
        scrollToId(id)
      }, 0)
    }

    document.addEventListener('click', onClick)
    window.addEventListener('hashchange', onHashChange)

    // Run once on load
    onHashChange()

    return () => {
      document.removeEventListener('click', onClick)
      window.removeEventListener('hashchange', onHashChange)
    }
  }, [])
}
