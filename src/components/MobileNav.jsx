import React, { useEffect } from 'react'

export default function MobileNav() {
  useEffect(() => {
    const burger = document.getElementById('hamburger')
    const nav = document.getElementById('primary-nav')
    const existingOverlay = document.getElementById('nav-overlay')
    const overlay = existingOverlay || document.createElement('div')
    const ownsOverlay = !existingOverlay
    overlay.className = 'nav-overlay'
    overlay.id = 'nav-overlay'
    overlay.hidden = true

    if (!burger || !nav) return

    if (ownsOverlay) {
      document.body.appendChild(overlay)
    }

    function setOpen(isOpen) {
      nav.classList.toggle('open', isOpen)
      burger.classList.toggle('is-active', isOpen)
      document.body.classList.toggle('nav-open', isOpen)
      burger.setAttribute('aria-expanded', String(isOpen))
      overlay.hidden = !isOpen
      if (isOpen) {
        const first = nav.querySelector('a, button, select')
        if (first) first.focus()
      }
    }

    function onBurger() {
      setOpen(!nav.classList.contains('open'))
    }
    function onOverlay() {
      setOpen(false)
    }
    function onKey(e) {
      if (e.key === 'Escape') setOpen(false)
    }
    function onNavClick(e) {
      if (e.target.matches('a')) setOpen(false)
    }

    burger.addEventListener('click', onBurger)
    overlay.addEventListener('click', onOverlay)
    document.addEventListener('keydown', onKey)
    nav.addEventListener('click', onNavClick)

    return () => {
      burger.removeEventListener('click', onBurger)
      overlay.removeEventListener('click', onOverlay)
      document.removeEventListener('keydown', onKey)
      nav.removeEventListener('click', onNavClick)
      if (ownsOverlay) overlay.remove()
    }
  }, [])

  return null // DOM is already present in App header
}
