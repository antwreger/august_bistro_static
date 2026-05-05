import React, { createContext, useContext, useState } from 'react'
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
  'subject',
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
  const [isOpen, setIsOpen] = useState(false)
  const [prefill, setPrefill] = useState({})

  const openModal = (initialData = {}) => {
    setPrefill(normalizeBookingPrefill(initialData))
    setIsOpen(true)
  }

  const closeModal = () => {
    setIsOpen(false)
    setPrefill({})
  }

  return (
    <BookingContext.Provider value={{ openModal, closeModal }}>
      {children}
      <BookingModal open={isOpen} onClose={closeModal} prefill={prefill} />
    </BookingContext.Provider>
  )
}
