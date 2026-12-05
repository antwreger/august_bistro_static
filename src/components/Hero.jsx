import { Link as RouterLink } from 'react-router-dom'
import HeroCarousel from './HeroCarousel'
import logo from '../images/logo-vit.png'
import { useBooking } from '../context/BookingContext'

import './hero.css'

export function Hero({ LinkComponent: Link = RouterLink, children }) {
  const { openModal } = useBooking() || {}
  return (
    <section className="hero-section" id="top">
      {children || <HeroCarousel />}
      <div className="hero-content fade-on-scroll">
        <h1 className="hero-logo">
          <img
            src={(logo.src || logo)}
            alt="August Bistro – whiskybar och bistro i Kungälv"
          />
        </h1>
        <span className="description">
          Liten intim krog med stort utbud i utkanten av Göteborg
        </span>

        <div className="hero-cta-group">
          <button type="button" className="btn CTA_btn" data-booking-trigger onClick={(event) => openModal?.({}, event.currentTarget)}>
            Boka bord
          </button>
          <Link to="/dryckesprovningar" className="btn">
            Provningar
          </Link>
        </div>
      </div>
    </section>
  )
}

export default Hero
