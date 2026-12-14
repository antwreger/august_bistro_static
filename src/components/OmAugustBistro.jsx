import { Link as RouterLink } from 'react-router-dom'
import { useBooking } from '../context/BookingContext'

export function OmAugustBistro({ LinkComponent: Link = RouterLink, children }) {
  const { openModal } = useBooking() || {}
  return (
    <section className="about-section fade-near-header-text" id="about">
      <div className="about-content">
        <h2>Välkommen till August Bistro</h2>
        <p>Här på August Bistro erbjuder vi whiskyprovningar och romprovningar. Oftast till följd av besök och utbildningar på destillerier i Skottland och på Irland. Campbeltown och Midleton ligger oss närmast hjärtat men vi erbjuder naturligtvis mycket mer i vårt stora utbud av whisky och rom.</p>
        <p>Vi tar mycket gärna emot privata abonneringar. <Link to={{ pathname: '/', hash: '#findus' }}>Kontakta oss</Link> för att planera er tillställning.</p>
        <p>Varmt välkomna till oss, där ägarna välkomnar er personligen!</p>
        {children}
        <div className="btn_row" aria-label="Knapprad">
          {/* The hero covers tastings and the menu, so table booking lives here in the page body. */}
          <button type="button" className="btn CTA_btn" data-booking-trigger onClick={(event) => openModal?.({}, event.currentTarget)}>
            Boka bord
          </button>
          <Link to={{ pathname: '/dryck', search: '?category=whiskey', hash: '#catalogue' }} className="btn">
            Whisky & Rom
          </Link>
        </div>
      </div>
    </section>
  )
}

export default OmAugustBistro
