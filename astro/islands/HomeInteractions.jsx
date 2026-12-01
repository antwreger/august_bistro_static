import { useCallback, useEffect, useRef, useState } from 'react'
import MobileNav from '../../src/components/MobileNav'
import BookingModal from '../../src/components/BookingModal'
import useFadeOnScroll from '../../src/hooks/useFadeOnScroll'
import useFadeNearHeader from '../../src/hooks/useFadeNearHeader'
import { scrollToId } from '../../src/hooks/useScrollToMiddle'

const EMPTY_PREFILL = {}

export default function HomeInteractions({ hours }) {
  const [open, setOpen] = useState(false)
  const returnFocusRef = useRef(null)
  const close = useCallback(() => setOpen(false), [])
  useFadeOnScroll()
  useFadeNearHeader()

  useEffect(() => {
    // One delegated handler serves static triggers, without a shared island store.
    const onClick = event => {
      const trigger = event.target.closest('[data-booking-trigger]')
      if (!trigger) return
      returnFocusRef.current = trigger
      setOpen(true)
    }
    const onHash = () => scrollToId(window.location.hash)
    document.addEventListener('click', onClick)
    window.addEventListener('hashchange', onHash)
    onHash()
    return () => {
      document.removeEventListener('click', onClick)
      window.removeEventListener('hashchange', onHash)
    }
  }, [])

  return <>
    <MobileNav />
    <BookingModal open={open} onClose={close} returnFocusRef={returnFocusRef}
      initialHours={hours} prefill={EMPTY_PREFILL} previewOnly />
  </>
}
