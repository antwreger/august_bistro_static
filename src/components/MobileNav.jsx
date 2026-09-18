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

    const mobile = window.matchMedia('(max-width: 1150px)')
    function setOpen(isOpen, restoreFocus = false) {
      isOpen = isOpen && mobile.matches
      nav.inert = mobile.matches && !isOpen
      if (restoreFocus && mobile.matches) burger.focus()
      nav.classList.toggle('open', isOpen)
      burger.classList.toggle('is-active', isOpen)
      document.body.classList.toggle('nav-open', isOpen)
      burger.setAttribute('aria-expanded', String(isOpen))
      overlay.hidden = !isOpen
      if (isOpen) {
        const first = nav.querySelector('a, button')
        if (first) first.focus()
      }
    }

    function onBurger() {
      setOpen(!nav.classList.contains('open'))
    }
    function onOverlay() {
      setOpen(false, true)
    }
    function onKey(e) {
      if (e.key === 'Escape' && nav.classList.contains('open')) setOpen(false, true)
    }
    function onNavClick(e) {
      if (e.target.closest('a, button')) setOpen(false)
    }

    const onBreakpoint = () => setOpen(false)
    setOpen(false)
    mobile.addEventListener('change', onBreakpoint)
    burger.addEventListener('click', onBurger)
    overlay.addEventListener('click', onOverlay)
    document.addEventListener('keydown', onKey)
    nav.addEventListener('click', onNavClick)

    return () => {
      mobile.removeEventListener('change', onBreakpoint)
      document.body.classList.remove('nav-open')
      nav.inert = false
      burger.removeEventListener('click', onBurger)
      overlay.removeEventListener('click', onOverlay)
      document.removeEventListener('keydown', onKey)
      nav.removeEventListener('click', onNavClick)
      if (ownsOverlay) overlay.remove()
    }
  }, [])

  return null // DOM is already present in App header
}
