import MobileNav from '../components/MobileNav'
import useFadeOnScroll from '../hooks/useFadeOnScroll'
import useFadeNearHeader from '../hooks/useFadeNearHeader'
import useScrollToMiddle from '../hooks/useScrollToMiddle'
import Header from '../components/Header'
import { Link } from 'react-router-dom'
import { getTastings } from '../utils/dataProvider'
import HittaOss from '../components/HittaOss'
import React, { useState } from 'react'
import '../aktuellt.css'

export default function App() {
  useFadeOnScroll()
  useFadeNearHeader()
  useScrollToMiddle()
  const [tastings] = useState(() => getTastings())
  const perPage = 6
  const [currentPage, setCurrentPage] = useState(1)
  const totalPages = Math.max(1, Math.ceil(tastings.length / perPage))
  return (
    <div className="app-root">
      <Header />
      <MobileNav />

      <section className="news-section" id="news">
        <div className="news-content">
          <div className="news-header-content">
            <div className="news-header" role="banner">
              <h1>Kommande dryckesprovningar</h1>
            </div>
            <p className="description">
              Våra kommande dryckesprovningar — boka plats och läs mer om varje
              event.
            </p>
          </div>

          <div className="news-grid">
            {tastings
              .slice((currentPage - 1) * perPage, currentPage * perPage)
              .map((t) => (
                <Link to={`/tasting/${t.id}`} key={t.id}>
                  <article className="news-card">
                    <div class="news-wrapper">
                      <div className="news-meta">
                        <small className="news-date">{t.date}</small>
                      </div>
                      <h3 className="news-title">{t.title}</h3>
                      <p className="news-excerpt">{t.excerpt}</p>
                      <p className="more-info">Läs mer</p>
                    </div>
                  </article>
                </Link>
              ))}
          </div>

          <div className="news-grid-footer">
            <div className="news-grid-info">
              <small>{tastings.length} provningar</small>
            </div>
            <div className="pagination">
              <button
                className="page-btn"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
              >
                ‹
              </button>
              {Array.from({ length: totalPages }).map((_, idx) => {
                const page = idx + 1
                return (
                  <button
                    key={page}
                    className={`page-btn ${page === currentPage ? 'active' : ''}`}
                    onClick={() => setCurrentPage(page)}
                  >
                    {page}
                  </button>
                )
              })}
              <button
                className="page-btn"
                onClick={() =>
                  setCurrentPage((p) => Math.min(totalPages, p + 1))
                }
                disabled={currentPage === totalPages}
              >
                ›
              </button>
            </div>
          </div>
        </div>
      </section>
      <section className="booking-section" id="booking">
        <div className="booking-content fade-near-header-text">
          <h2>Boka en upplevelse</h2>
          <p>Reservera ett bord eller boka dryckesprovning.</p>

          <form
            className="booking-form"
            id="booking-form"
            method="POST"
            action="https://api.web3forms.com/submit"
          >
            {/* Web3Forms basics */}
            <input type="hidden" name="access_key" value="YOUR_WEB3FORMS_KEY" />
            <input
              type="hidden"
              id="booking-subject"
              name="subject"
              value="Bokningsförfrågan – Middag"
            />

            {/* Typ av bokning */}
            <div className="form-group">
              <label htmlFor="booking-type">Vad vill du boka?</label>
              <select
                id="booking-type"
                name="booking_type"
                required
                defaultValue="middag"
              >
                <option value="middag">Middag (Boka bord)</option>
                <option value="sprit-whiskey">Dryckesprovning – Whiskey</option>
                <option value="sprit-rom">Dryckesprovning – Rom</option>
              </select>
            </div>

            {/* Name */}
            <div className="form-group">
              <label htmlFor="booking-name">Namn:</label>
              <input type="text" id="booking-name" name="name" required />
            </div>

            {/* Email */}
            <div className="form-group">
              <label htmlFor="booking-email">E-post:</label>
              <input type="email" id="booking-email" name="email" required />
            </div>

            {/* Date, Time, Guests */}
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="booking-date">Datum:</label>
                <input type="date" id="booking-date" name="date" required />
              </div>

              <div className="form-group">
                <label htmlFor="booking-time">Tid:</label>
                <select id="booking-time" name="time" required defaultValue="">
                  <option value="">Välj tid</option>
                  <option value="17:00">17:00</option>
                  <option value="18:00">18:00</option>
                  <option value="19:00">19:00</option>
                  <option value="20:00">20:00</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="booking-guests">Personer:</label>
                <select
                  id="booking-guests"
                  name="guests"
                  required
                  defaultValue=""
                >
                  <option value="">Antal</option>
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="4">4</option>
                  <option value="6">6</option>
                </select>
              </div>
            </div>

            <button type="submit" className="booking-btn">
              Boka
            </button>
          </form>
        </div>
      </section>

      <section className="booking-hero">
        <img
          src={new URL('../images/table.jpg', import.meta.url).href}
          loading="lazy"
          className="booking-img"
          alt="August Bistro interiör"
        />
      </section>

      <HittaOss />

      <footer>
        <p>© 2025 August Bistro</p>
      </footer>
    </div>
  )
}
