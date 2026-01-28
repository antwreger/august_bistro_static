import React, { createContext, useContext, useState } from 'react'
import BookingModal from '../components/BookingModal'

const BookingContext = createContext()

export function useBooking() {
  return useContext(BookingContext)
}

export function BookingProvider({ children }) {
  const [isOpen, setIsOpen] = useState(false)
  const [prefill, setPrefill] = useState({})

  const openModal = (initialData = {}) => {
    setPrefill(initialData)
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
