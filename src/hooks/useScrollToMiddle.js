import { useEffect } from 'react'

export default function useScrollToMiddle() {
  useEffect(() => {
    const links = Array.from(document.querySelectorAll('a[href^="#"]'))
    if (!links.length) return

    const customScrollRules = { '#meny': { behavior: 'smooth', block: 'start', offset: 36 } }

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

    function onClick(event) {
      const link = event.currentTarget
      const href = link.getAttribute('href')
      const id = parseHrefToAnchorId(href)

      // Not an in-page anchor we manage => do nothing
      if (!id) return

      // If it's "#/#meny", we want to navigate to home first.
      // Setting location.hash does that with HashRouter.
      if (href && href.startsWith('#/#')) {
        event.preventDefault()
        // Navigate to home + anchor. Router will switch route, then we scroll after render.
        window.location.hash = href
        return
      }

      // Same-page anchor: smooth scroll now
      event.preventDefault()
      if (scrollToId(id)) {
        history.pushState(null, '', id)
      }
    }

    // After route changes, try to scroll if the hash is "#/#something"
    function onHashChange() {
      const hash = window.location.hash // e.g. "#/#meny"
      const id = parseHrefToAnchorId(hash)
      if (!id) return

      // Wait a tick so React can render the home page DOM first
      setTimeout(() => {
        scrollToId(id)
      }, 0)
    }

    links.forEach((l) => l.addEventListener('click', onClick))
    window.addEventListener('hashchange', onHashChange)

    // Run once on load in case user landed on "#/#meny" directly
    onHashChange()

    return () => {
      links.forEach((l) => l.removeEventListener('click', onClick))
      window.removeEventListener('hashchange', onHashChange)
    }
  }, [])
}