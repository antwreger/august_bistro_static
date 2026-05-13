import { Link } from 'react-router-dom'
import { useBooking } from '../context/BookingContext'

export function SpritSektion() {
  const { openModal } = useBooking()

  return (
    <section className="sprit-section" id="spritprovning">
      <div className="sprit-content">
        <div className="btn_row" aria-label="Knapprad">
          <Link to="/dryck?category=whiskey" className="btn">
            Whiskeysortiment
          </Link>
          <Link to="/dryck?category=rom" className="btn">
            Romsortiment
          </Link>
          <button onClick={() => openModal()} className="btn CTA_btn">
            Boka
          </button>
        </div>
      </div>
    </section>
  )
}

export default SpritSektion
