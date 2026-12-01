import { useCallback, useEffect, useRef, useState } from 'react'
import MobileNav from '../../src/components/MobileNav'
import BookingModal from '../../src/components/BookingModal'
import useFadeOnScroll from '../../src/hooks/useFadeOnScroll'
import useFadeNearHeader from '../../src/hooks/useFadeNearHeader'
import { scrollToId } from '../../src/hooks/useScrollToMiddle'

const EMPTY_PREFILL = {}

function FadeEffects() {
  useFadeOnScroll()
  useFadeNearHeader()
  return null
}

export default function HomeInteractions({ hours, fadeEffects = true, bookingPrefill = EMPTY_PREFILL }) {
  const [open, setOpen] = useState(false)
  const [prefill, setPrefill] = useState(EMPTY_PREFILL)
  const returnFocusRef = useRef(null)
  const close = useCallback(() => setOpen(false), [])
  useEffect(() => {
    // One delegated handler serves static triggers, without a shared island store.
    const onClick = event => {
      const trigger = event.target.closest('[data-booking-trigger]')
      if (!trigger) return
      returnFocusRef.current = trigger
      setPrefill(trigger.hasAttribute('data-booking-tasting') ? bookingPrefill : EMPTY_PREFILL)
      setOpen(true)
    }
    const onHash = () => scrollToId(window.location.hash)
    let active = true
    let scrollFrame
    const afterLayout = () => {
      if (!active) return
      cancelAnimationFrame(scrollFrame)
      scrollFrame = requestAnimationFrame(onHash)
    }
    document.addEventListener('click', onClick)
    window.addEventListener('hashchange', onHash)
    onHash()
    // Initial native fragment scrolling and font loading can happen after hydration.
    if (document.readyState === 'complete') afterLayout()
    else window.addEventListener('load', afterLayout, { once: true })
    document.fonts.ready.then(afterLayout)
    return () => {
      active = false
      cancelAnimationFrame(scrollFrame)
      window.removeEventListener('load', afterLayout)
      document.removeEventListener('click', onClick)
      window.removeEventListener('hashchange', onHash)
    }
  }, [bookingPrefill])

  return <>
    {fadeEffects && <FadeEffects />}
    <MobileNav />
    <BookingModal open={open} onClose={close} returnFocusRef={returnFocusRef}
      initialHours={hours} prefill={prefill} previewOnly />
  </>
}
