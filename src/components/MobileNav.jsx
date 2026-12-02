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
    const background = new Map()
    let lastFocused = document.activeElement
    const controls = () => [...nav.querySelectorAll('a[href], button:not(:disabled)'), burger]
    function restoreBackground() {
      for (const [element, inert] of background) element.inert = inert
      background.clear()
    }
    function disableBackground(parent = document.body) {
      for (const element of parent.children) {
        if (element === nav || element === burger || element === overlay) continue
        if (element.contains(nav) || element.contains(burger)) disableBackground(element)
        else {
          background.set(element, element.inert)
          element.inert = true
        }
      }
    }
    function setOpen(isOpen, restoreFocus = false) {
      isOpen = isOpen && mobile.matches
      restoreBackground()
      nav.inert = mobile.matches && !isOpen
      nav.classList.toggle('open', isOpen)
      burger.classList.toggle('is-active', isOpen)
      document.body.classList.toggle('nav-open', isOpen)
      burger.setAttribute('aria-expanded', String(isOpen))
      burger.setAttribute('aria-label', isOpen ? 'Stäng meny' : 'Öppna meny')
      overlay.hidden = !isOpen
      if (isOpen) {
        disableBackground()
        const first = nav.querySelector('a, button')
        if (first) first.focus()
      } else if (restoreFocus && mobile.matches) burger.focus()
    }

    function onBurger() {
      setOpen(!nav.classList.contains('open'), true)
    }
    function onOverlay() {
      setOpen(false, true)
    }
    function onKey(e) {
      if (!nav.classList.contains('open')) return
      if (e.key === 'Escape') { e.preventDefault(); setOpen(false, true); return }
      if (e.key !== 'Tab') return
      const list = controls(), first = list[0], last = list.at(-1)
      if (e.shiftKey && (document.activeElement === first || !list.includes(document.activeElement))) {
        e.preventDefault(); last.focus()
      } else if (!e.shiftKey && (document.activeElement === last || !list.includes(document.activeElement))) {
        e.preventDefault(); first.focus()
      }
    }
    function onFocus(e) {
      if (e.target !== document.body) lastFocused = e.target
      if (nav.classList.contains('open') && !nav.contains(e.target) && e.target !== burger) controls()[0]?.focus()
    }
    function onNavClick(e) {
      if (e.target.closest('a, button')) setOpen(false, true)
    }

    const onBreakpoint = () => {
      // CSS visibility can blur a desktop nav link before matchMedia fires.
      const focused = document.activeElement === document.body ? lastFocused : document.activeElement
      setOpen(false, nav.contains(focused))
    }
    setOpen(false)
    mobile.addEventListener('change', onBreakpoint)
    burger.addEventListener('click', onBurger)
    overlay.addEventListener('click', onOverlay)
    document.addEventListener('keydown', onKey)
    document.addEventListener('focusin', onFocus)
    nav.addEventListener('click', onNavClick)

    return () => {
      mobile.removeEventListener('change', onBreakpoint)
      restoreBackground()
      document.body.classList.remove('nav-open')
      nav.classList.remove('open')
      burger.classList.remove('is-active')
      burger.setAttribute('aria-expanded', 'false')
      burger.setAttribute('aria-label', 'Öppna meny')
      overlay.hidden = true
      nav.inert = false
      burger.removeEventListener('click', onBurger)
      overlay.removeEventListener('click', onOverlay)
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('focusin', onFocus)
      nav.removeEventListener('click', onNavClick)
      if (ownsOverlay) overlay.remove()
    }
  }, [])

  return null // DOM is already present in App header
}
