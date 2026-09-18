import React, { createContext, useContext, useState, useCallback, useRef } from 'react'
import BookingModal from '../components/BookingModal'

const BookingContext = createContext()
const BOOKING_PREFILL_KEYS = [
  'booking_type',
  'name',
  'email',
  'date',
  'time',
  'guests',
  'special_needs',
  'tastingTitle',
]

function normalizeBookingPrefill(initialData) {
  if (!initialData || typeof initialData !== 'object') {
    return {}
  }

  if (
    typeof initialData.preventDefault === 'function' ||
    typeof initialData.stopPropagation === 'function' ||
    Object.prototype.hasOwnProperty.call(initialData, 'nativeEvent')
  ) {
    return {}
  }

  const normalized = {}

  for (const key of BOOKING_PREFILL_KEYS) {
    const value = initialData[key]

    if (typeof value === 'string') {
      normalized[key] = value
    } else if (typeof value === 'number') {
      normalized[key] = value.toString()
    }
  }

  return normalized
}

export function useBooking() {
  return useContext(BookingContext)
}

export function BookingProvider({ children }) {
  const returnFocusRef = useRef(null)
  const [isOpen, setIsOpen] = useState(false)
  const [prefill, setPrefill] = useState({})

  const openModal = (initialData = {}, trigger) => {
    returnFocusRef.current = trigger || initialData?.currentTarget || document.activeElement
    setPrefill(normalizeBookingPrefill(initialData))
    setIsOpen(true)
  }

  const closeModal = useCallback(() => {
    setIsOpen(false)
    setPrefill({})
  }, [])

  return (
    <BookingContext.Provider value={{ openModal, closeModal }}>
      {children}
      <BookingModal returnFocusRef={returnFocusRef} open={isOpen} onClose={closeModal} prefill={prefill} />
    </BookingContext.Provider>
  )
}
