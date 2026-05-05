import { useBooking } from '../context/BookingContext'

export function BookingSektion() {
  const { openModal } = useBooking()

  return (
    <section className="booking-section" id="booking">
      <div className="booking-content fade-near-header-text">
        <h2>Boka en upplevelse</h2>
        <p>Reservera ett bord eller boka dryckesprovning.</p>
        <button onClick={() => openModal()} className="booking-btn">
          Boka
        </button>
      </div>
    </section>
  )
}

export default BookingSektion
